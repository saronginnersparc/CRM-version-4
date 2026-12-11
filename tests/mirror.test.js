// Offline integration tests. Load the actual sibling Apps Script candidate in a VM.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const mirror = require('../lib/mirror');
const project = path.resolve(__dirname, '../../CRM-version-4-appscript-bridge/current-head');
const gas = fs.readFileSync(path.join(project, 'DatabaseStorage.gs'), 'utf8');
const code = fs.readFileSync(path.join(project, 'Code.gs'), 'utf8');
const dispatcher = code.slice(code.indexOf('function handleBuyerPortalBridgePost_(')).split(/\nfunction /)[0];
const dest = 'fixture-workbook';
const stamp = '2024-02-01T12:00:00.123456Z';
const first = mirror.TABLES[0].name;
const second = 'Second_Table';

class Sheet {
  constructor(name, matrix) {
    this.name = name;
    this.matrix = matrix;
    this.formulas = new Map();
    this.formats = new Map();
    this.writes = [];
  }
  getName() { return this.name; }
  getLastColumn() { return this.matrix[0].length; }
  getLastRow() { return this.matrix.length; }
  getMaxRows() { return 10000; }
  getRange(row, col, height = 1, width = 1) {
    const cells = fn => Array.from({ length: height }, (_, i) =>
      Array.from({ length: width }, (_, j) => fn(row + i, col + j)));
    const write = (r, c, v, isRichText = false) => {
      let stored = v;
      if (isRichText && typeof v === 'string' && this.formats.get(r + ',' + c) !== '@' && /^-?\d+(\.\d+)?$/.test(v)) {
        stored = Number(v);
      }
      this.writes.push([r, c, stored]);
      (this.matrix[r - 1] ||= [])[c - 1] = stored;
      this.formulas.delete(r + ',' + c);
    };
    const range = {
      getValues: () => {
        this.beforeRead?.(row, col, height, width);
        return cells((r, c) => this.matrix[r - 1]?.[c - 1] ?? '');
      },
      getFormulas: () => cells((r, c) => this.formulas.get(r + ',' + c) || ''),
      setNumberFormat: fmt => { cells((r, c) => this.formats.set(r + ',' + c, fmt)); return range; },
      setRichTextValue: v => write(row, col, v.text, true),
      setRichTextValues: arr => cells((r, c) => write(r, c, arr[r-row][c-col].text, true)),
      setValue: v => write(row, col, v),
      clearContent: () => write(row, col, '')
    };
    return range;
  }
}

function fixture() {
  const props = new Map([['MIRROR_SPREADSHEET_ID', dest], ['MIRROR_BRIDGE_SECRET', 'fixture-secret'], ['CRM_BRIDGE_SECRET', 'other-fixture-secret']]);
  const sheets = new Map(mirror.TABLES.map(t => [t.name, new Sheet(t.name,
    [t.name === first ? ['id','name','createdAt','contact','sheetOwned'] : ['id','buyerName']])]));
  const ss = { getId: () => dest, getSheetByName: n => sheets.get(n) };
  let opens = 0;
  const ctx = vm.createContext({
    Date,
    window: {}, PropertiesService: { getScriptProperties: () => ({
      getProperty: k => props.get(k), setProperty: (k,v) => props.set(k,v), deleteProperty: k => props.delete(k)
    }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: {
      openById: key => { assert.equal(key, dest); opens++; return ss; },
      flush() {}, newRichTextValue: () => ({ setText: text => ({ build: () => ({ text }) }) })
    }, bridgeJsonOutput_: x => x
  });
  vm.runInContext(gas, ctx);
  vm.runInContext(dispatcher, ctx);
  const request = (action, args) => JSON.parse(JSON.stringify(ctx.handleBuyerPortalBridgePost_({
    postData: { contents: JSON.stringify({ action, bridgeSecret: 'fixture-secret', backupSpreadsheetId: dest, ...args }) }
  })));
  const call = (action,args) => mirror.bridge(action,args, async (_url,options) => {
    const p = JSON.parse(options.body);
    return Response.json(request(p.action,p));
  }, { MIRROR_BRIDGE_WEBAPP_URL:'https://mirror.invalid', MIRROR_BRIDGE_SECRET:'fixture-secret' });
  const batch = (rows, name = first) => {
    const claim = request('mirrorControl', { op:'claim', owner:'test', origin:'manual' });
    assert.ok(claim.ok);
    const res = request('mirrorUpsertRows', { owner:'test', runId:'run', batchId:'batch', tables:[{ name, pk:'id', rows }] });
    request('mirrorControl', { op:'release', owner:'test' });
    assert.ok(res.ok, res.error);
    return res.results[0];
  };
  return { ctx, props, sheets, request, call, batch, opens: () => opens,
    state: () => JSON.parse(props.get('mirror.v2.' + dest + '.state') || '{}') };
}

const names = [first, second];
const req = { backupSpreadsheetId:dest, runId:'run', batchId:'batch', tables:names.map(name => ({ name, pk:'id', rows:[{ id:'1' }] })) };
const receipt = () => ({ ok:true, spreadsheetId:dest, runId:'run', batchId:'batch',
  results:names.map(n => ({ tableName:n, sheetName:n, spreadsheetId:dest, inputRows:1, inserted:0, updated:0, unchanged:1, rejected:0, errors:[] })) });

test('HTTP 500 with a JSON success body fails; only the dedicated URL receives mirror traffic', async () => {
  const env = { MIRROR_BRIDGE_WEBAPP_URL:'https://mirror.invalid', COPY_BRIDGE_WEBAPP_URL:'https://shared.invalid', MIRROR_BRIDGE_SECRET:'fixture' };
  const fetch = async url => { assert.equal(url, env.MIRROR_BRIDGE_WEBAPP_URL); return new Response(JSON.stringify(receipt()), { status:500 }); };
  await assert.rejects(mirror.bridge('mirrorUpsertRows',req,fetch,env), /HTTP 500/);
  delete env.MIRROR_BRIDGE_WEBAPP_URL;
  await assert.rejects(mirror.bridge('mirrorUpsertRows',req,fetch,env), /Configure/);
});

for (const [label, change] of Object.entries({
  'bare ok': () => ({ ok:true }),
  'missing table': r => { r.results.pop(); },
  'duplicate table': r => { r.results[1] = r.results[0]; },
  'unexpected table': r => { r.results[0].tableName = 'Unknown'; },
  'wrong tab': r => { r.results[0].sheetName = 'Elsewhere'; },
  'wrong workbook': r => { r.spreadsheetId = 'wrong'; },
  'wrong run': r => { r.runId = 'other'; },
  'wrong batch': r => { r.batchId = 'other'; },
  'input/output accounting mismatch': r => { r.results[0].updated++; },
  'wrong submitted input count': r => { r.results[0].inputRows++; r.results[0].updated++; },
  'negative counter': r => { r.results[0].rejected--; },
  'fractional counter': r => { r.results[0].updated = 0.5; },
  'missing counter': r => { delete r.results[0].unchanged; },
  'numeric string counter': r => { r.results[0].inserted = '0'; }
})) {
  test('rejects ' + label, () => {
    const r = receipt();
    assert.throws(() => mirror.validateReceipt(req, change(r) || r));
  });
}

test('missing, duplicate, and malformed input keys reject the batch before any write', () => {
  for (const rows of [[{}], [{id:' '}], [{id:5}], [{id:'a'},{id:'a'}], [null]]) {
    const f = fixture(), r = f.batch(rows);
    assert.equal(r.rejected, rows.length);
    assert.ok(r.errors.length);
    assert.equal(f.sheets.get(first).writes.length, 0);
  }
});

test('duplicate destination key fails even for an empty source page', () => {
  const f = fixture(), s = f.sheets.get(first);
  s.matrix.push(['x'],['x']);
  for (const rows of [[],[{id:'x'}]]) {
    assert.match(f.batch(rows).errors[0], /duplicate destination/);
    assert.equal(s.writes.length, 0);
  }
});

test('same-sized reordered sheet rebuilds the key index; a moved target fails revalidation', () => {
  const f = fixture(), s = f.sheets.get(first);
  s.matrix.push(['a','A'],['b','B']);
  assert.equal(f.batch([{id:'a',name:'A'}]).unchanged,1);
  const swap = () => { [s.matrix[1],s.matrix[2]] = [s.matrix[2],s.matrix[1]]; };
  swap();
  assert.equal(f.batch([{id:'a',name:'new'}]).updated,1);
  assert.equal(s.matrix[2][1],'new');
  s.beforeRead = (r,c,h,w) => { if (r === 3 && w === 5) { swap(); s.beforeRead = null; } };
  assert.match(f.batch([{id:'a',name:'wrong'}]).errors[0], /moved/);
  assert.equal(s.matrix[2][1],'B');
});

test('formula, sheet-owned cell and adjacent unchanged row survive writes and replay', () => {
  const f = fixture(), s = f.sheets.get(first);
  s.matrix.push(['a','old','','formula value','leave'], ['b','same']);
  s.formulas.set('2,4','=123');
  const rows = [{ id:'a', name:'=literal', contact:'new contact' }, { id:'b', name:'same' }];
  const r = f.batch(rows);
  assert.equal(r.updated,1); assert.equal(r.unchanged,1);
  assert.deepEqual(s.writes,[[2,2,'=literal']]); assert.equal(s.formulas.get('2,4'),'=123');
  assert.equal(s.matrix[1][4],'leave');
  assert.equal(f.batch(rows).unchanged,2); assert.equal(s.writes.length,1);
});

test('timestamp comparison preserves time, offsets and sub-millisecond precision', () => {
  const f = fixture(), s = f.sheets.get(first);
  s.matrix.push(['a','',new Date('2024-02-01T12:00:00.123Z')]);
  assert.equal(f.batch([{id:'a',createdAt:'2024-02-01T13:00:00.123+01:00'}]).unchanged,1);
  assert.equal(f.batch([{id:'a',createdAt:stamp}]).updated,1);
  assert.equal(f.batch([{id:'a',createdAt:'2024-02-01T13:00:00.123456Z'}]).updated,1);
});

test('numeric-looking identifiers stay distinct, including during retry', () => {
  const f = fixture(), s = f.sheets.get(first);
  assert.equal(f.batch([{id:'001',contact:'001'},{id:'1',contact:'1'}]).inserted,2);
  assert.equal(f.batch([{id:'001',contact:'1'}]).updated,1);
  assert.deepEqual(s.matrix.slice(1).map(r=>r[0]),['001','1']);
  assert.equal(f.batch([{id:'001',contact:'1'}]).unchanged,1);
});

test('missing tab, missing key header, missing writable header and unknown source column reject', () => {
  const f = fixture(), s = f.sheets.get(first);
  assert.match(f.batch([{id:'a',unexpected:'x'}]).errors[0], /column/);
  assert.match(f.batch([{id:'a',notes:'x'}]).errors[0], /header/);
  s.matrix[0][0] = 'other';
  assert.match(f.batch([{id:'a'}]).errors[0], /header/);
  f.sheets.delete(first);
  assert.match(f.batch([{id:'a'}]).errors[0], /tab/);
});

test('explicitly disabled tables reject; wrong workbook, credential and lease never open a workbook', () => {
  assert.deepEqual(mirror.TABLES.map(t => t.name), ['GMerged_Leads', 'Admin_Accounts', 'Agent_Accounts', 'Agents', 'Landing_Page_Leads']);
  assert.ok(Object.hasOwn(mirror.DISABLED, 'Aftersales_Tracker'));
  assert.ok(Object.hasOwn(mirror.DISABLED, 'Lead_Activities'));
  assert.ok(Object.hasOwn(mirror.DISABLED, 'FB_Page_Access'));
  assert.ok(Object.hasOwn(mirror.DISABLED, 'Lead_Transfer_Requests'));
  const f = fixture();
  for (const name of Object.keys(mirror.DISABLED)) assert.equal(f.batch([{id:'abc'}],name).rejected,1);
  const before = f.opens();
  for (const args of [{ backupSpreadsheetId:'other' }, { bridgeSecret:'wrong' }, { owner:'late' }]) {
    assert.equal(f.request('mirrorUpsertRows',args).ok,false);
  }
  assert.equal(f.opens(),before);
});

test('readback mismatch fails an attempted write', () => {
  const f = fixture(), s = f.sheets.get(first);
  s.beforeRead = (r,c,h,w) => { if (r === 2 && w === 5 && s.writes.length) s.matrix[1][1] = 'wrong'; };
  const r = f.batch([{id:'a',name:'value'}]);
  assert.equal(r.rejected,1); assert.equal(r.inserted,0); assert.match(r.errors[0], /readback/);
});

test('runWindow isolates a single readback-mismatched row without blocking clean rows or subsequent tables', async () => {
  const f = fixture();
  const tables = withSecondTable(f, 'required');
  const s1 = f.sheets.get(first);
  const rows1 = Array.from({ length: 25 }, (_, i) => row(i));
  rows1[5].name = 'bad-readback';
  const rows2 = [{ ...row(100), buyerName: 'second-ok' }];
  s1.beforeRead = (r, c, h, w) => {
    if (w === 5 && s1.writes.length) {
      const idx = s1.matrix.findIndex(m => m && m[1] === 'bad-readback');
      if (idx >= 0) s1.matrix[idx][1] = 'corrupted-readback';
    }
  };
  const read = source({ [first]: rows1, [second]: rows2 });
  const r = await mirror.runWindow({ ...args(f), read, tables, maxPages: 10 });
  assert.equal(r.ok, true);
  assert.equal(r.done, true);
  assert.equal(r.counts.rejected, 1);
  assert.equal(r.counts.inserted + r.counts.unchanged, 25); // 24 clean rows in first + 1 row in second
  assert.equal(f.sheets.get(first).matrix.length, 26);
  assert.equal(f.sheets.get(second).matrix[1][1], 'second-ok');
});

// Emulates the PostgREST query contract, including exact key counts and upper/lower bounds.
function source(data, calls = []) {
  return async (url, options) => {
    const [table, search] = url.split('?'), q = new URLSearchParams(search);
    let rows = data[table] || [];
    if (q.get('id')?.startsWith('in.') || q.get('email')?.startsWith('in.')) {
      assert.equal(options.headers.Prefer,'count=exact');
      const rawIn = q.get('id') || q.get('email');
      const pkCol = q.get('id') ? 'id' : 'email';
      const ids = JSON.parse('[' + rawIn.slice(4,-1) + ']');
      const matches = rows.filter(r => ids.includes(r[pkCol]));
      return { data:matches.slice(0,+q.get('limit')).map(r=>({[pkCol]:r[pkCol]})), contentRange:'0-0/' + matches.length };
    }
    if (!q.has('order')) return rows.filter(r => !r.id || (!r.db_created_at && !r.db_updated_at)).slice(0,1);
    const field = q.get('order').split('.')[0];
    const desc = q.get('order').startsWith(field + '.desc,');
    if (!desc) assert.ok(q.get('order').startsWith(field + '.asc,'));
    if (field === 'db_created_at') { assert.equal(q.get('db_updated_at'),'is.null'); rows = rows.filter(r=>!r.db_updated_at); }
    const bounds = q.getAll(field);
    calls.push({table, bounds});
    rows = rows.filter(r => r[field] && bounds.every(b => b.startsWith('lte.') ? r[field] <= b.slice(4) : r[field] >= b.slice(4)));
    const or = q.get('or');
    if (or) {
      const [t,t2,id] = [...or.matchAll(/"(?:[^"\\]|\\.)*"/g)].map(m=>JSON.parse(m[0]));
      assert.equal(t,t2); rows = rows.filter(r=>r[field] > t || r[field] === t && r.id > id);
    }
    rows = rows.slice().sort((a,b) => a[field].localeCompare(b[field]) || (a.id > b.id ? 1 : -1));
    return (desc ? rows.reverse() : rows).slice(0,+q.get('limit'));
  };
}
const row = i => ({id:'ID-' + String(i).padStart(4,'0'), db_updated_at:stamp, db_created_at:stamp});
const args = f => ({ origin:'automatic', mode:'delta', dest, call:f.call, read:source({}), tables: [{ name: first, pk: 'id', group: 'required' }] });

test('backlog over 150, equal timestamps, short invocations and created-only rows reach exhaustion at one bound', async () => {
  const f = fixture(), calls = [], data = Array.from({length:183},(_,i)=>row(i)).reverse();
  data.push({...row(184),db_updated_at:null},{...row(185),db_updated_at:'2099-01-01T00:00:00Z'});
  const opt = {...args(f), read:source({[first]:data},calls), maxPages:2};
  let r;
  for (let i=0;i<20;i++) {
    r = await mirror.runWindow(opt); assert.ok(r.ok,r.error);
    if (r.done) break;
    assert.equal(f.state().checkpoints.required,undefined);
    assert.equal(f.state().verified,undefined);
  }
  assert.equal(r.status,'SUCCESS'); assert.equal(r.counts.inserted,184);
  assert.equal(new Set(calls.map(c=>c.bounds[0])).size,1);
  assert.equal(f.state().checkpoints.required.upper,r.startedAt); assert.ok(f.state().verified);
  assert.equal(f.sheets.get(first).getLastRow(),185);
});

test('interrupted page after destination write resumes durably and is idempotent', async () => {
  const f = fixture(), input = {...args(f), read:source({[first]:[row(1)]})};
  const r = await mirror.runWindow({...input, call:async (action,p) => {
    const reply = await f.call(action,p);
    if (action === 'mirrorUpsertRows') throw Error('response lost');
    return reply;
  }});
  assert.equal(r.status,'FAILED'); assert.equal(f.state().checkpoints.required,undefined);
  assert.equal(f.sheets.get(first).getLastRow(),2);
  const retry = await mirror.runWindow(input);
  assert.equal(retry.status,'SUCCESS'); assert.equal(retry.runId,r.runId); assert.equal(retry.counts.unchanged,1);
  assert.equal(f.sheets.get(first).getLastRow(),2);
});

function withSecondTable(f, group = 'required') {
  f.sheets.set(second, new Sheet(second, [['id', 'buyerName']]));
  vm.runInContext(`DB_MIRROR_ALLOWED_TABLES_[${JSON.stringify(second)}] = { tab: ${JSON.stringify(second)}, key: 'id', group: ${JSON.stringify(group)}, compare: 'typed', columns: ['id', 'buyerName'] };`, f.ctx);
  return [{ name: first, pk: 'id', group: 'required' }, { name: second, pk: 'id', group }];
}

test('required table error blocks checkpoint after earlier verified work; source errors also block', async () => {
  for (const fault of ['result','source']) {
    const f = fixture(), opt = { ...args(f), tables: withSecondTable(f, 'required') };
    if (fault === 'result') opt.call = async (a,p) => {
      const r = await f.call(a,p);
      if (p.tables?.[0].name === second) r.results[0].error = 'bad';
      return r;
    };
    else opt.read = async (...a) => { if (a[0].startsWith(second)) throw Error('read failed'); return source({})(...a); };
    const r = await mirror.runWindow(opt);
    assert.equal(r.status,'PARTIAL'); assert.deepEqual(r.failedTables,[second]);
    assert.equal(f.state().checkpoints.required,undefined); assert.equal(f.state().verified,undefined);
  }
});

test('optional error is PARTIAL; required verification survives with independent optional progress', async () => {
  const f = fixture();
  const opt = {...args(f), tables: withSecondTable(f, 'optional')};
  const r = await mirror.runWindow({...opt, call:async (a,p) => {
    const r = await f.call(a,p);
    if (p.tables?.[0].name === second) r.results[0].errors = ['fixture rejection'];
    return r;
  }});
  assert.equal(r.ok,false); assert.equal(r.status,'PARTIAL'); assert.deepEqual(r.failedTables,[second]);
  assert.ok(f.state().checkpoints.required); assert.equal(f.state().checkpoints.optional,undefined);
  assert.ok(f.state().verified);
  assert.equal((await mirror.runWindow(opt)).status,'SUCCESS'); assert.ok(f.state().checkpoints.optional);
});

test('manual sample cannot advance scheduled progress or verified time; exhaustive manual run has its own cursor', async () => {
  const f = fixture(), opt = {...args(f),read:source({[first]:[row(1)]})};
  const scheduled = await mirror.runWindow({...opt,maxPages:1});
  assert.equal(scheduled.status,'STARTED');
  const pending = f.state().windows['automatic-delta'];
  assert.equal((await mirror.runWindow({...opt,origin:'manual',mode:'sample'})).status,'SUCCESS');
  assert.deepEqual(f.state().checkpoints,{}); assert.equal(f.state().verified,undefined);
  assert.deepEqual(f.state().windows['automatic-delta'],pending);
  assert.equal((await mirror.runWindow({...opt,origin:'manual',mode:'full'})).status,'SUCCESS');
  assert.ok(f.state().verified); assert.deepEqual(f.state().checkpoints,{});
});

test('concurrent claim reports BUSY; stale owner cannot release or save another lease', async () => {
  const f = fixture();
  f.request('mirrorControl',{op:'claim',owner:'first'});
  assert.equal((await mirror.runWindow(args(f))).status,'BUSY');
  assert.equal(f.request('mirrorControl',{op:'status'}).state.latest.automatic.status,'BUSY');
  assert.equal(f.request('mirrorControl',{op:'release',owner:'other'}).ok,false);
  assert.equal(f.request('mirrorControl',{op:'save',owner:'other',state:{}}).ok,false);
});

test('monitor RPC ignores ordinary activity and legacy SUCCESS, retains raffle and distinguishes unavailable status', async () => {
  const handler = require('../api/rpc');
  const payload = Buffer.from(JSON.stringify({role:'it',exp:Date.now()+60000})).toString('base64url');
  const sig = crypto.createHmac('sha256',process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || 'crm-v4').update(payload).digest('base64url');
  const oldFetch = global.fetch;
  const env = ['MIRROR_BRIDGE_WEBAPP_URL','MIRROR_BRIDGE_SECRET','MIRROR_SPREADSHEET_ID'];
  const before = env.map(k=>process.env[k]);
  const f = fixture();
  let offline = false;
  try {
    [process.env[env[0]],process.env[env[1]],process.env[env[2]]] = ['https://mirror.invalid','fixture-secret',dest];
    global.fetch = async (url,opt) => {
      if (url === 'https://mirror.invalid') {
        if (offline) throw Error('offline');
        const body = JSON.parse(opt.body);
        return Response.json(f.request(body.action,body));
      }
      assert.match(url,/\/gviz\/tq/);
      const entries = url.includes('Lead_Activities') ? [['lead1','Note','2026-12-01','Agent','note'],
        ['SYS_CRON_SYNC','System','2026-12-02','SYSTEM','{"status":"SUCCESS"}']] : [];
      const table = {cols:['leadId','type','createdAt','agent','description'].map(label=>({label})),
        rows:entries.map(arr=>({c:arr.map(v=>({v}))}))};
      return new Response('cb('+ JSON.stringify({status:'ok',table}) +')');
    };
    async function report() {
      let result;
      await handler({method:'POST',body:{method:'getItSystemAndRaffleReport',args:[{token:payload+'.'+sig,forceRefresh:true}]}},
        {status(){return this;},json:r=>{result=r.result;}});
      assert.ok(result.ok,result.error); return result;
    }
    const r = await report();
    assert.equal(r.lastSyncedAt,null); assert.equal(r.totalRaffleTickets,1);
    assert.equal(r.jobLogs.length,0);
    offline = true; assert.equal((await report()).mirrorReport.unavailable,true);
  } finally {
    global.fetch = oldFetch;
    env.forEach((k,i)=>{ if (before[i] === undefined) delete process.env[k]; else process.env[k] = before[i]; });
  }
});

for (const defect of ['HTTP 500','invalid JSON','bare ok','missing result','misidentified batch','counter mismatch','transport']) {
  test(defect + ' leaves the durable required cursor and checkpoint unadvanced', async () => {
    const f = fixture(), opt = {...args(f),read:source({[first]:[row(1)]})};
    opt.call = (action,p) => {
      if (action !== 'mirrorUpsertRows') return f.call(action,p);
      return mirror.bridge(action,p,async () => {
        if (defect === 'transport') throw Error('offline');
        if (defect === 'invalid JSON') return new Response('not json');
        if (defect === 'bare ok') return Response.json({ok:true});
        const out = f.request(action,p);
        if (defect === 'missing result') out.results = [];
        if (defect === 'misidentified batch') out.batchId += '-other';
        if (defect === 'counter mismatch') out.results[0].unchanged++;
        return Response.json(out,{status:defect === 'HTTP 500' ? 500 : 200});
      },{MIRROR_BRIDGE_WEBAPP_URL:'https://fixture.invalid', MIRROR_BRIDGE_SECRET:'fixture-secret'});
    };
    const r = await mirror.runWindow(opt);
    assert.equal(r.ok,false); assert.equal(r.status,'FAILED');
    const state = f.state();
    assert.deepEqual(state.checkpoints,{}); assert.equal(state.verified,undefined);
    assert.equal(state.windows['automatic-delta'].cursor,null);
  });
}

test('source duplicate across a page boundary fails before that page writes', async () => {
  const f = fixture(), data = Array.from({length:mirror.PAGE_SIZE},(_,i)=>row(i));
  data.push({...data.at(-1)});
  const r = await mirror.runWindow({...args(f),read:source({[first]:data})});
  assert.equal(r.status,'FAILED'); assert.deepEqual(f.state().checkpoints,{});
  assert.equal(f.sheets.get(first).writes.length,0);
});

test('invalid commit acknowledgement cannot produce a reported successful page', async () => {
  const f = fixture(), opt = args(f);
  opt.call = (a,p) => {
    if (p.op !== 'save') return f.call(a,p);
    return mirror.bridge(a,p,async () => Response.json({ok:true,spreadsheetId:dest,owner:p.owner,op:p.op}),
      {MIRROR_BRIDGE_WEBAPP_URL:'https://fixture.invalid',MIRROR_BRIDGE_SECRET:'fixture-secret'});
  };
  assert.equal((await mirror.runWindow(opt)).ok,false);
  assert.equal(f.sheets.get(first).writes.length,0); assert.equal(f.state().verified,undefined);
});

test('an interrupted final checkpoint acknowledgement never overwrites a durable success with stale state', async () => {
  const f = fixture(), opt = args(f);
  const r = await mirror.runWindow({...opt,call:async (a,p) => {
    const out = await f.call(a,p);
    if (p.op === 'save' && p.state.latest.automatic.status === 'SUCCESS') throw Error('ack lost');
    return out;
  }});
  assert.equal(r.ok,false); assert.equal(f.state().latest.automatic.status,'SUCCESS');
  assert.ok(f.state().verified); assert.ok(f.state().checkpoints.required);
});

test('monitor UI shows empty, unavailable, and multi-table production status without Test Sync', () => {
  const html = fs.readFileSync(path.join(__dirname,'../Index.html'),'utf8');
  const dbHtml = fs.readFileSync(path.join(__dirname,'../modules/analytics-storage/DatabaseStoragePage.html'),'utf8');
  assert.equal(/Test Sync|Last Manual Sync Test/.test(html), false);
  assert.equal(/Test Sync|Last Manual Sync Test/.test(dbHtml), false);
  assert.match(dbHtml, /Sync Now/);
  assert.match(dbHtml, /Verify All Tables/);
  const js = fs.readFileSync(path.join(__dirname,'../Javascript.html'),'utf8');
  const start = js.indexOf('  function itBadgeHtml_(');
  const end = js.indexOf('  function triggerItVerifyAllTables', start);
  const values = {}, htmls = {};
  const ctx = vm.createContext({
    setText:(id,v)=>{values[id]=v;},
    escIt_:s=>String(s||''),
    formatItDateTime_:s=>s,
    document:{getElementById:id=>({set innerHTML(v){htmls[id]=v;}})}
  });
  vm.runInContext(js.slice(start,end),ctx);
  ctx.renderItMonitorAndRaffle_({mirrorReport:{}});
  assert.equal(values['it-last-synced-text'],'Supabase → Google Sheets: Never Verified');
  ctx.renderItMonitorAndRaffle_({mirrorReport:{unavailable:true}});
  assert.match(htmls['it-job-sync-status'],/Needs Attention/);
  const run = {timestamp:stamp,status:'PARTIAL',destination:dest,counts:{inserted:2,updated:3,unchanged:4,rejected:1},failedTables:[second]};
  ctx.renderItMonitorAndRaffle_({
    lastSyncedAt:stamp,
    mirrorDestinationId:dest,
    mirrorTablesConfig:{enabled:[{name:'GMerged_Leads',pk:'id'},{name:'Admin_Accounts',pk:'id'}],blocked:[{name:'Aftersales_Tracker',reason:'duplicate IDs'}]},
    mirrorReport:{automatic:run,tableReports:{GMerged_Leads:{status:'SUCCESS',counts:{inserted:0,updated:1,unchanged:10,rejected:0}}}}
  });
  assert.equal(values['it-last-synced-text'],'Supabase → Google Sheets: Needs Attention');
  assert.match(htmls['it-mirror-tables-body'],/GMerged_Leads/);
  assert.match(htmls['it-mirror-tables-body'],/Admin_Accounts/);
  assert.match(htmls['it-mirror-tables-body'],/Aftersales_Tracker/);
  assert.match(values['it-tech-details-body'], new RegExp(dest));
});

test('status remains readable and records BUSY while the spreadsheet writer holds the script lock', async () => {
  const f = fixture();
  f.ctx.LockService.getScriptLock = () => ({ tryLock:() => false });
  const r = await mirror.runWindow(args(f));
  assert.equal(r.status,'BUSY');
  const out = await f.call('mirrorControl',{op:'status',backupSpreadsheetId:dest});
  assert.equal(out.state.latest.automatic.status,'BUSY'); assert.equal(out.state.verified,null);
});

test('scheduled route resumes, admin full and IT Sync Now use independent progress through the actual RPC dispatcher', async () => {
  const f = fixture(), read = source({[first]:Array.from({length:110},(_,i)=>row(i))});
  for (const extra of ['Admin_Accounts', 'Agent_Accounts', 'Agents', 'Landing_Page_Leads']) {
    const pk = extra === 'Agents' ? 'email' : 'id';
    f.sheets.set(extra, new Sheet(extra, [[pk, 'name']]));
    vm.runInContext(`DB_MIRROR_ALLOWED_TABLES_[${JSON.stringify(extra)}] = { tab: ${JSON.stringify(extra)}, key: ${JSON.stringify(pk)}, group: 'required', compare: 'typed', columns: [${JSON.stringify(pk)}, 'name'] };`, f.ctx);
  }
  const env = { SUPABASE_URL:'https://source.invalid', SUPABASE_SERVICE_ROLE_KEY:'fixture-key',
    MIRROR_BRIDGE_WEBAPP_URL:'https://writer.invalid', MIRROR_BRIDGE_SECRET:'fixture-secret',
    MIRROR_SPREADSHEET_ID:dest, CRON_SECRET:'test-cron' };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
  const rpcPath = require.resolve('../api/rpc'), cronPath = require.resolve('../api/cron-sync');
  const previousRpc = require.cache[rpcPath], previousCron = require.cache[cronPath], previousFetch = global.fetch;
  try {
    Object.assign(process.env,env);
    global.fetch = async (url,opts) => {
      if (url === env.MIRROR_BRIDGE_WEBAPP_URL) {
        const p = JSON.parse(opts.body);
        return Response.json(f.request(p.action,p));
      }
      assert.ok(url.startsWith(env.SUPABASE_URL + '/rest/v1/'));
      assert.equal(opts.method,'GET');
      const result = await read(url.split('/rest/v1/')[1], opts);
      if (result.contentRange) return Response.json(result.data,{headers:{'content-range':result.contentRange}});
      return Response.json(result);
    };
    delete require.cache[rpcPath]; delete require.cache[cronPath];
    const rpc = require(rpcPath);
    rpc.autoCaptureMessengerContactsBatch = async () => ({ok:true});
    const cron = require(cronPath);
    const response = () => ({status(n){this.code=n; return this;},json(data){this.body=data;}});
    const token = role => {
      const payload = Buffer.from(JSON.stringify({role,exp:Date.now()+60000})).toString('base64url');
      return payload+'.'+crypto.createHmac('sha256',env.SUPABASE_SERVICE_ROLE_KEY).update(payload).digest('base64url');
    };
    async function invoke(method, ...args) {
      const res = response(); await rpc({method:'POST',body:{method,args}},res); return res.body.result;
    }
    const denied = await invoke('syncToBackupSpreadsheet',token('agent'),true);
    assert.equal(denied.ok,false); assert.deepEqual(f.state(),{});
    const deniedAdmin = await invoke('syncToBackupSpreadsheet',token('admin'),true);
    assert.equal(deniedAdmin.ok,false);
    const automatic = async () => { const r=response(); await cron({method:'GET',headers:{authorization:'Bearer test-cron'}},r); return r; };
    const pending = await automatic();
    assert.equal(pending.code,202); assert.equal(pending.body.status,'STARTED');
    const cursor = f.state().windows['automatic-delta'];
    const itFull = await invoke('syncToBackupSpreadsheet',token('it'),true);
    assert.equal(itFull.mode,'full'); assert.equal(itFull.done,false);
    assert.ok(f.state().windows['manual-full']); assert.deepEqual(f.state().windows['automatic-delta'],cursor);
    const syncNow = await invoke('runItManualSync',token('it'));
    assert.equal(syncNow.mode,'delta');
    assert.equal(syncNow.ok,true);
    let finish = await automatic();
    while (finish.code === 202 && !finish.body.done) { finish = await automatic(); }
    assert.equal(finish.code,200); assert.equal(finish.body.status,'SUCCESS');
    assert.equal(f.state().verified.runId,pending.body.runId);
    assert.equal(f.sheets.get(first).getLastRow(),111);
  } finally {
    global.fetch = previousFetch;
    for (const [k,v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k]=v; }
    if (previousRpc) require.cache[rpcPath]=previousRpc; else delete require.cache[rpcPath];
    if (previousCron) require.cache[cronPath]=previousCron; else delete require.cache[cronPath];
  }
});

test('workbook guard pins strictly to MIRROR_SPREADSHEET_ID for both staging and production', () => {
  const prodId = '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc';
  const stagingId = 'staging-workbook-id';

  const fStaging = fixture();
  fStaging.props.set('MIRROR_SPREADSHEET_ID', stagingId);
  const okStaging = fStaging.request('mirrorControl', { op: 'status', backupSpreadsheetId: stagingId });
  assert.equal(okStaging.ok, true);
  assert.equal(okStaging.spreadsheetId, stagingId);

  const rejectProdOnStaging = fStaging.request('mirrorControl', { op: 'status', backupSpreadsheetId: prodId });
  assert.equal(rejectProdOnStaging.ok, false);
  assert.match(rejectProdOnStaging.error, /configured mirror workbook/);

  const rejectRandomOnStaging = fStaging.request('mirrorControl', { op: 'status', backupSpreadsheetId: 'random-workbook-id' });
  assert.equal(rejectRandomOnStaging.ok, false);

  const fProd = fixture();
  fProd.props.set('MIRROR_SPREADSHEET_ID', prodId);
  const okProd = fProd.request('mirrorControl', { op: 'status', backupSpreadsheetId: prodId });
  assert.equal(okProd.ok, true);
  assert.equal(okProd.spreadsheetId, prodId);

  const rejectRandomOnProd = fProd.request('mirrorControl', { op: 'status', backupSpreadsheetId: 'random-workbook-id' });
  assert.equal(rejectRandomOnProd.ok, false);

  const fMissing = fixture();
  fMissing.props.delete('MIRROR_SPREADSHEET_ID');
  const failClosed = fMissing.request('mirrorControl', { op: 'status', backupSpreadsheetId: prodId });
  assert.equal(failClosed.ok, false);
  assert.match(failClosed.error, /configured mirror workbook/);
});

test('Buyer Portal actions route to BUYER_PORTAL_BRIDGE_URL while mirror actions stay isolated on MIRROR_BRIDGE_WEBAPP_URL', async () => {
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    COPY_BRIDGE_WEBAPP_URL: 'https://copy-bridge.invalid/exec',
    COPY_BRIDGE_SECRET: 'copy-secret',
    BUYER_PORTAL_BRIDGE_URL: 'https://buyer-portal.invalid/exec',
    BUYER_PORTAL_BRIDGE_SECRET: 'buyer-secret',
    MIRROR_BRIDGE_WEBAPP_URL: 'https://mirror-bridge.invalid/exec',
    MIRROR_BRIDGE_SECRET: 'mirror-secret',
    MIRROR_SPREADSHEET_ID: dest
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath], prevFetch = global.fetch;
  const calls = [];
  try {
    Object.assign(process.env, env);
    global.fetch = async (url, opts) => {
      const body = opts?.body ? JSON.parse(opts.body) : null;
      calls.push({ url, action: body?.action, secret: body?.bridgeSecret });
      if (url === env.MIRROR_BRIDGE_WEBAPP_URL) {
        return Response.json({ ok: true, spreadsheetId: dest, op: body.op, owner: body.owner, state: { latest: {}, verified: null } });
      }
      return Response.json({ ok: true, success: true, buyer: { ClientReferenceCode: 'REF1' }, milestones: [] });
    };
    delete require.cache[rpcPath];
    const rpc = require(rpcPath);
    const tokenPayload = Buffer.from(JSON.stringify({ role: 'agent', email: 'agent@test.local', exp: Date.now() + 60000 })).toString('base64url');
    const token = tokenPayload + '.' + crypto.createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update(tokenPayload).digest('base64url');
    const adminPayload = Buffer.from(JSON.stringify({ role: 'admin', email: 'admin@test.local', exp: Date.now() + 60000 })).toString('base64url');
    const adminToken = adminPayload + '.' + crypto.createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update(adminPayload).digest('base64url');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Admin is blocked from agent Add Lead creation
    const adminBlocked = await invoke('addLeadForSession', adminToken, { name: 'Should Fail' });
    assert.equal(adminBlocked.ok, false);
    assert.match(adminBlocked.error, /Only agents/);

    await invoke('uploadBuyerPortalFileForCRM', 'admin@test.local', 'admin', 'REF1', 'ms1', 'doc1', 1, 'data:text/plain;base64,QQ==', 'a.txt', 'text/plain', 'Receipt');
    await invoke('removeBuyerPortalFileForCRM', 'admin@test.local', 'admin', 'REF1', 'file1');
    await invoke('replaceBuyerPortalFileForCRM', 'admin@test.local', 'admin', 'REF1', 'file1', 'data:text/plain;base64,QQ==', 'b.txt', 'text/plain');
    await invoke('approveBuyerPortalMilestoneForCRM', 'admin@test.local', 'admin', 'REF1', 'ms1');
    await mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: dest });

    const buyerCalls = calls.filter(c => c.url === env.BUYER_PORTAL_BRIDGE_URL);
    assert.deepEqual(buyerCalls.map(c => c.action), ['uploadFile', 'removeFile', 'replaceFile', 'approveMilestone']);
    assert.ok(buyerCalls.every(c => c.secret === env.BUYER_PORTAL_BRIDGE_SECRET));

    const mirrorCalls = calls.filter(c => c.url === env.MIRROR_BRIDGE_WEBAPP_URL);
    assert.deepEqual(mirrorCalls.map(c => c.action), ['mirrorControl']);
    assert.ok(mirrorCalls.every(c => c.secret === env.MIRROR_BRIDGE_SECRET));
    assert.equal(calls.filter(c => c.url === env.COPY_BRIDGE_WEBAPP_URL).length, 0);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('addLeadForSession creates lead without waiting for slow secondary work, deduplicates double-clicks, and keeps Edit/Closed/mirror intact', async () => {
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    MIRROR_BRIDGE_WEBAPP_URL: 'https://mirror-bridge.invalid/exec',
    MIRROR_BRIDGE_SECRET: 'mirror-secret',
    MIRROR_SPREADSHEET_ID: dest
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath], prevFetch = global.fetch;
  const dbCalls = [];
  const bgPromises = [];
  const reqCtxSym = Symbol.for('@vercel/request-context');
  const prevCtx = globalThis[reqCtxSym];
  try {
    Object.assign(process.env, env);
    globalThis[reqCtxSym] = { get: () => ({ waitUntil: p => bgPromises.push(p) }) };
    global.fetch = async (url, opts) => {
      const method = (opts?.method || 'GET').toUpperCase();
      if (url === env.MIRROR_BRIDGE_WEBAPP_URL) {
        const b = JSON.parse(opts.body);
        if (b.action === 'mirrorControl') return Response.json({ ok: true, spreadsheetId: dest, op: b.op, owner: b.owner, state: { latest: {}, verified: null } });
        return Response.json({ ok: true, spreadsheetId: dest, runId: b.runId, batchId: b.batchId,
          results: [{ tableName: 'GMerged_Leads', sheetName: 'GMerged_Leads', spreadsheetId: dest, inputRows: 1, inserted: 1, updated: 0, unchanged: 0, rejected: 0, errors: [] }] });
      }
      const pathPart = url.split('/rest/v1/')[1] || '';
      dbCalls.push({ method, pathPart });
      if (pathPart.startsWith('Agent_Accounts')) return Response.json([{ email: 'agent@test.local', name: 'Agent Test', status: 'active' }]);
      if (pathPart.startsWith('Lead_Activities')) {
        await new Promise(r => setTimeout(r, 150));
        return Response.json([{ id: 'ACT-1' }]);
      }
      if (pathPart.startsWith('GMerged_Leads?select=*&createRequestId=')) return Response.json([]);
      if (pathPart.startsWith('GMerged_Leads') && method === 'POST') return Response.json(JSON.parse(opts.body));
      if (pathPart.startsWith('GMerged_Leads') && method === 'PATCH') return Response.json([{ id: 'LEAD-EDIT-1', name: 'Edited', stage: 'Inquiry Stage' }]);
      if (pathPart.startsWith('Aftersales_Tracker') && method === 'GET') return Response.json([]);
      if (pathPart.startsWith('Aftersales_Tracker') && method === 'POST') return Response.json([{ id: 'AS-1' }]);
      return Response.json([]);
    };
    delete require.cache[rpcPath];
    const rpc = require(rpcPath);
    const tokenPayload = Buffer.from(JSON.stringify({ role: 'agent', email: 'agent@test.local', exp: Date.now() + 60000 })).toString('base64url');
    const token = tokenPayload + '.' + crypto.createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update(tokenPayload).digest('base64url');
    const adminPayload = Buffer.from(JSON.stringify({ role: 'admin', email: 'admin@test.local', exp: Date.now() + 60000 })).toString('base64url');
    const adminToken = adminPayload + '.' + crypto.createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update(adminPayload).digest('base64url');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Admin is blocked from agent Add Lead creation
    const adminBlocked = await invoke('addLeadForSession', adminToken, { name: 'Should Fail' });
    assert.equal(adminBlocked.ok, false);
    assert.match(adminBlocked.error, /Only agents/);

    const t0 = Date.now();
    const created = await invoke('addLeadForSession', token, { name: 'Minimal Lead', notes: 'Simple note', createRequestId: 'req-1' });
    const elapsedMs = Date.now() - t0;
    assert.equal(created.ok, true);
    assert.match(created.id, /^LEAD-/);
    assert.equal(created.lead.name, 'Minimal Lead');
    assert.equal(created.lead.notes, 'Simple note');
    assert.equal(created.lead.temperature, 'Cold');
    assert.ok(elapsedMs < 120, 'addLeadForSession should not block on slow Lead_Activities (took ' + elapsedMs + 'ms)');

    // Double-click / duplicate createRequestId returns deduplicated result without second POST
    const postsBefore = dbCalls.filter(c => c.method === 'POST' && c.pathPart === 'GMerged_Leads').length;
    const dup = await invoke('addLeadForSession', token, { name: 'Minimal Lead', notes: 'Simple note', createRequestId: 'req-1' });
    assert.equal(dup.ok, true);
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.id, created.id);
    assert.equal(dbCalls.filter(c => c.method === 'POST' && c.pathPart === 'GMerged_Leads').length, postsBefore);

    // Edit Lead still works
    const edited = await invoke('updateLead', 'admin@test.local', 'LEAD-EDIT-1', { name: 'Edited' });
    assert.equal(edited.ok, true);
    assert.equal(edited.lead.name, 'Edited');

    // Closed Sales flow creates Aftersales_Tracker row and queues Buyer Portal sync in background
    const closed = await invoke('addLeadForSession', token, { name: 'Closed Lead', stage: 'Closed Sale', createRequestId: 'req-closed-1' });
    assert.equal(closed.ok, true);
    assert.ok(dbCalls.some(c => c.method === 'POST' && c.pathPart === 'Aftersales_Tracker'));
    assert.ok(bgPromises.length >= 1);
    await Promise.allSettled(bgPromises);
  } finally {
    global.fetch = prevFetch;
    if (prevCtx === undefined) delete globalThis[reqCtxSym]; else globalThis[reqCtxSym] = prevCtx;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Aftersales Approve Month enables after upload + forced refresh and enforces file/milestone/status rules', () => {
  const aftersalesJs = fs.readFileSync(path.join(__dirname, '../modules/aftersales/Aftersales.js.html'), 'utf8');
  const start = aftersalesJs.indexOf('  function loadBuyerPortalCaseDetails_(');
  const end = aftersalesJs.indexOf('  function asEscape_(', start);
  const renderStart = aftersalesJs.indexOf('  function renderBuyerPortalCaseDetails_(');
  const renderEnd = aftersalesJs.indexOf('  function renderBuyerPortalFile_(', renderStart);
  assert.ok(start > 0 && end > start && renderStart > 0 && renderEnd > renderStart);

  const trackerEl = { innerHTML: '' };
  let refreshCall = null;
  const ctx = vm.createContext({
    Date,
    window: {},
    AS_BUYER_CASE_CACHE: {
      'REF-TEST-1': {
        buyer: { ClientReferenceCode: 'REF-TEST-1', AccountStatus: 'ACTIVE', FullName: 'Test Buyer', Project: 'Savia', UnitBlockLot: 'B1', Email: 't@test.local', Phone: '0917' },
        milestones: [
          { id: 'requirements-submission', label: 'Requirements', status: 'APPROVED', requirements: [] },
          { id: 'downpayment', label: 'Downpayment', status: 'IN_PROGRESS', downpaymentTerm: 2,
            downpaymentMonths: [
              { monthIndex: 1, status: 'INCOMPLETE', files: [{ fileId: 'f1', fileName: 'r1.png', fileUrl: 'https://x' }] },
              { monthIndex: 2, status: 'EMPTY', files: [] }
            ] }
        ]
      }
    },
    AS_BUYER_CASE_CACHE_AT: { 'REF-TEST-1': Date.now() },
    AS_BUYER_CASE_CACHE_TTL: 60000,
    CURRENT_USER: { email: 'admin@test.local', role: 'admin' },
    document: { getElementById: id => (id === 'as-step-tracker' ? trackerEl : null) },
    asEscape_: s => String(s || ''),
    getBuyerPortalMilestoneIcon_: () => '',
    renderBuyerPortalFile_: f => '<div>' + f.fileName + '</div>',
    errorHtml_: e => '<div>ERROR:' + (e.error || e) + '</div>',
    google: { script: { run: {
      withSuccessHandler(fn) { this._ok = fn; return this; },
      withFailureHandler(fn) { this._err = fn; return this; },
      getBuyerPortalCaseDataForCRM(email, role, ref) { refreshCall = { email, role, ref, ok: this._ok, err: this._err }; }
    } } }
  });
  vm.runInContext(aftersalesJs.slice(start, end) + '\n' + aftersalesJs.slice(renderStart, renderEnd), ctx);

  // Forced refresh when refresh fails preserves cached UI instead of wiping it with errorHtml_
  ctx.loadBuyerPortalCaseDetails_('REF-TEST-1', true);
  assert.equal(refreshCall.ref, 'REF-TEST-1');
  refreshCall.err({ message: 'temporary timeout' });
  assert.doesNotMatch(trackerEl.innerHTML, /ERROR:/);
  assert.match(trackerEl.innerHTML, /onclick="approveDownpaymentMonth_\('REF-TEST-1', 1\)"/);
  // Month 2 has 0 files -> disabled
  assert.doesNotMatch(trackerEl.innerHTML, /approveDownpaymentMonth_\('REF-TEST-1', 2\)/);

  // Forced refresh succeeds with Month 1 COMPLETE and Month 2 WAITING_VERIFICATION + file -> Month 1 disabled, Month 2 enabled
  ctx.loadBuyerPortalCaseDetails_('REF-TEST-1', true);
  refreshCall.ok({ ok: true, data: {
    buyer: { ClientReferenceCode: 'REF-TEST-1', AccountStatus: 'ACTIVE', FullName: 'Test Buyer', Project: 'Savia', UnitBlockLot: 'B1', Email: 't@test.local', Phone: '0917' },
    milestones: [
      { id: 'requirements-submission', label: 'Requirements', status: 'APPROVED', requirements: [] },
      { id: 'downpayment', label: 'Downpayment', status: 'IN_PROGRESS', downpaymentTerm: 2,
        downpaymentMonths: [
          { monthIndex: 1, status: 'COMPLETE', files: [{ fileId: 'f1', fileName: 'r1.png', fileUrl: 'https://x' }] },
          { monthIndex: 2, status: 'WAITING_VERIFICATION', files: [{ fileId: 'f2', fileName: 'r2.png', fileUrl: 'https://x' }] }
        ] }
    ]
  } });
  assert.doesNotMatch(trackerEl.innerHTML, /approveDownpaymentMonth_\('REF-TEST-1', 1\)/);
  assert.match(trackerEl.innerHTML, /onclick="approveDownpaymentMonth_\('REF-TEST-1', 2\)"/);

  // Locked downpayment milestone renders no Approve Month button
  ctx.renderBuyerPortalCaseDetails_({
    buyer: { ClientReferenceCode: 'REF-TEST-1', AccountStatus: 'ACTIVE' },
    milestones: [{ id: 'downpayment', label: 'Downpayment', status: 'LOCKED', downpaymentTerm: 1,
      downpaymentMonths: [{ monthIndex: 1, status: 'INCOMPLETE', files: [{ fileId: 'f1', fileName: 'r1.png' }] }] }]
  });
  assert.doesNotMatch(trackerEl.innerHTML, /approveDownpaymentMonth_/);
  assert.match(aftersalesJs, /loadBuyerPortalCaseDetails_\(clientRef,\s*true\)/);
});

test('Add Lead Notes reuses Edit Lead rich-text editor without restoring classification/tag sections', () => {
  const leadsHtml = fs.readFileSync(path.join(__dirname, '../modules/leads/Leads.html'), 'utf8');
  const leadsJs = fs.readFileSync(path.join(__dirname, '../modules/leads/Leads.js.html'), 'utf8');
  const addSection = leadsHtml.slice(leadsHtml.indexOf('id="page-add-lead"'), leadsHtml.indexOf('id="modal-lead-activity"'));
  assert.match(addSection, /id="lead-notes" class="dl-rte-editor" contenteditable="true"/);
  for (const cmd of ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList', 'removeFormat']) {
    assert.ok(addSection.includes("leadNotesCmd('" + cmd + "')"), 'Missing toolbar command: ' + cmd);
  }
  assert.doesNotMatch(addSection, /id="tag-notes-block"/);
  assert.doesNotMatch(addSection, /id="sync-tags-btn"/);

  // Verify shared RTE serialization and Edit Lead compatibility in VM
  const start = leadsJs.indexOf('  function sanitizeNotesHtml_(');
  const end = leadsJs.indexOf('  // If the notes END with a generated bullet', start);
  const makeEl = (tag = 'DIV') => {
    const el = {
      tagName: tag, innerHTML: '', textContent: '',
      childNodes: [], firstChild: null, attributes: [],
      focus() {}, removeAttribute() {}, insertBefore() {}, removeChild() {}
    };
    return el;
  };
  const els = { 'lead-notes': makeEl('DIV'), 'dl-notes': makeEl('DIV') };
  const execCalls = [];
  const ctx = vm.createContext({
    escapeHtml: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    document: {
      getElementById: id => els[id] || null,
      createElement: () => makeEl('DIV'),
      execCommand: (cmd, ui, val) => execCalls.push({ cmd, ui, val })
    }
  });
  vm.runInContext(leadsJs.slice(start, end), ctx);

  // Plain text round-trip
  ctx.setAddLeadNotesContent_('Plain note\nLine 2');
  assert.equal(els['lead-notes'].innerHTML, 'Plain note<br>Line 2');
  els['lead-notes'].textContent = 'Plain note Line 2';
  const plainSaved = ctx.getAddLeadNotesContent_();
  ctx.setDetailsNotesContent_(plainSaved);
  assert.equal(els['dl-notes'].innerHTML, 'Plain note<br>Line 2');

  // Rich formatting round-trip (bold, italic, underline, ul, ol)
  const richHtml = '<b>Bold</b> <i>Italic</i> <u>Under</u><ul><li>Bullet</li></ul><ol><li>Number</li></ol>';
  els['lead-notes'].innerHTML = richHtml;
  els['lead-notes'].textContent = 'Bold Italic Under Bullet Number';
  const richSaved = ctx.getAddLeadNotesContent_();
  assert.equal(richSaved, richHtml);
  ctx.setDetailsNotesContent_(richSaved);
  assert.equal(els['dl-notes'].innerHTML, richHtml);

  // Toolbar commands dispatch execCommand on lead-notes
  for (const cmd of ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList', 'removeFormat']) {
    ctx.leadNotesCmd(cmd);
  }
  assert.deepEqual(execCalls.map(c => c.cmd), ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList', 'removeFormat']);
});

test('getAnalyticsReport supports 7/28/90 ranges, 10m cache, Refresh bypass, auth/timeout/missing-config failures, and empty reports without touching COPY_BRIDGE_WEBAPP_URL', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    COPY_BRIDGE_WEBAPP_URL: 'https://copy-bridge.invalid/exec',
    GA4_PROPERTY_ID: '123456789',
    GA4_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'ga4@test.iam.gserviceaccount.com', private_key: privateKey })
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath], prevFetch = global.fetch;
  let mode = 'ok', gaCalls = 0, oauthCalls = 0, sbAdminCalls = 0, copyBridgeCalls = 0;
  try {
    Object.assign(process.env, env);
    global.fetch = async url => {
      if (url === env.COPY_BRIDGE_WEBAPP_URL) { copyBridgeCalls++; return Response.json({ ok: false }); }
      if (url.startsWith(env.SUPABASE_URL + '/rest/v1/Admin_Accounts')) {
        sbAdminCalls++;
        return Response.json([{ email: 'it@test.local', status: 'active', role: 'IT' }]);
      }
      if (url === 'https://oauth2.googleapis.com/token') {
        oauthCalls++;
        if (mode === 'auth-fail') return Response.json({ error: 'invalid_grant', error_description: 'Bad key' }, { status: 401 });
        return Response.json({ access_token: 'ga-tok', expires_in: 3600 });
      }
      if (url.includes(':batchRunReports')) {
        gaCalls++;
        if (mode === 'timeout') { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
        if (mode === 'empty') return Response.json({ reports: [] });
        return Response.json({
          reports: [
            { rows: [{ metricValues: [{ value: '5' }, { value: '12' }, { value: '30' }, { value: '45' }] }] },
            { rows: [{ dimensionValues: [{ value: 'crm_opened' }], metricValues: [{ value: '12' }, { value: '5' }] }] },
            { rows: [{ dimensionValues: [{ value: '20261206' }], metricValues: [{ value: '12' }] }] },
            { rows: [{ dimensionValues: [{ value: 'Admin' }], metricValues: [{ value: '40' }] }] }
          ]
        });
      }
      return Response.json([]);
    };
    delete require.cache[rpcPath];
    const rpc = require(rpcPath);
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    for (const d of [7, 28, 90]) {
      const r = await invoke('getAnalyticsReport', 'it@test.local', d, false);
      assert.equal(r.ok, true);
      assert.equal(r.data.days, d);
      assert.equal(r.data.totals.activeUsers, 5);
    }
    assert.equal(gaCalls, 3);
    assert.equal(oauthCalls, 1); // token cached across ranges
    assert.equal(sbAdminCalls, 1); // Admin_Accounts memoized

    // Cached second request for 28 days makes 0 additional GA4/Supabase calls
    const cached = await invoke('getAnalyticsReport', 'it@test.local', 28, false);
    assert.equal(cached.ok, true);
    assert.equal(gaCalls, 3);

    // Refresh bypasses cache
    await invoke('getAnalyticsReport', 'it@test.local', 28, true);
    assert.equal(gaCalls, 4);

    // Empty report
    mode = 'empty';
    const empty = await invoke('getAnalyticsReport', 'it@test.local', 7, true);
    assert.equal(empty.ok, true);
    assert.equal(empty.data.totals.activeUsers, 0);

    // Timeout
    mode = 'timeout';
    const timedOut = await invoke('getAnalyticsReport', 'it@test.local', 7, true);
    assert.equal(timedOut.ok, false);

    // Missing config fails fast without hitting COPY_BRIDGE_WEBAPP_URL
    delete process.env.GA4_PROPERTY_ID;
    const missing = await invoke('getAnalyticsReport', 'it@test.local', 7, true);
    assert.equal(missing.ok, false);
    assert.match(missing.error, /GA4_PROPERTY_ID/);
    assert.equal(copyBridgeCalls, 0);

    // Auth failure (fresh module to clear token cache)
    process.env.GA4_PROPERTY_ID = '123456789';
    mode = 'auth-fail';
    delete require.cache[rpcPath];
    const rpc2 = require(rpcPath);
    const authFail = await new Promise(resolve => {
      rpc2({ method: 'POST', body: { method: 'getAnalyticsReport', args: ['it@test.local', 7, true] } },
        { status() { return this; }, json: r => resolve(r.result) });
    });
    assert.equal(authFail.ok, false);
    assert.match(authFail.error, /Bad key/);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('GoogleAnalytics UI renders Retry button on error/timeout and caches repeated opens for 10m', () => {
  const gaJs = fs.readFileSync(path.join(__dirname, '../modules/analytics-storage/GoogleAnalytics.js.html'), 'utf8');
  const start = gaJs.indexOf('function gaEsc_(');
  const end = gaJs.indexOf('function renderAnalyticsPage_(', start);
  const els = {
    'ga-status': { style: {}, innerHTML: '' },
    'ga-content': { style: {} },
    'ga-range': { value: '28' },
    'ga-last-updated': { textContent: '' }
  };
  let rpcCalls = 0, lastCb = null, timeoutFn = null;
  const ctx = vm.createContext({
    Date,
    isItRole: () => true,
    CURRENT_USER: { email: 'it@test.local' },
    beginLoad: () => 1,
    isStale: () => false,
    renderAnalyticsPage_: () => {},
    setTimeout: fn => { timeoutFn = fn; return 1; },
    clearTimeout: () => {},
    document: { getElementById: id => els[id] || null },
    google: { script: { run: {
      withSuccessHandler(fn) { this._ok = fn; return this; },
      withFailureHandler(fn) { this._err = fn; return this; },
      getAnalyticsReport() { rpcCalls++; lastCb = { ok: this._ok, err: this._err }; }
    } } }
  });
  vm.runInContext(gaJs.slice(start, end), ctx);

  ctx.loadAnalyticsPage(false);
  assert.equal(rpcCalls, 1);
  timeoutFn();
  assert.match(els['ga-status'].innerHTML, /Retry/);
  assert.doesNotMatch(els['ga-status'].innerHTML, /Loading analytics/);

  ctx.loadAnalyticsPage(true);
  lastCb.ok({ ok: true, data: { days: 28, fetchedAt: '2026-12-06T04:00:00.000Z', totals: {} } });
  assert.match(els['ga-last-updated'].textContent, /Last updated/);

  // Repeated page open hits 10m client cache without extra RPC
  ctx.loadAnalyticsPage(false);
  assert.equal(rpcCalls, 2);
});

test('Apps Script analytics bridge + Vercel ANALYTICS_BRIDGE_WEBAPP_URL route works without GA4_SERVICE_ACCOUNT_JSON', async () => {
  const gaGas = fs.readFileSync(path.join(project, 'GoogleAnalytics.gs'), 'utf8');
  const props = new Map([['ANALYTICS_BRIDGE_SECRET', 'analytics-sec'], ['GA4_PROPERTY_ID', '987654321']]);
  let gaMode = 'ok';
  const gasCtx = vm.createContext({
    Date,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props.get(k) }) },
    AnalyticsData: { Properties: { runReport: (body, prop) => {
      assert.equal(prop, 'properties/987654321');
      if (gaMode === 'error') throw new Error('GA4 quota exceeded');
      if (body.dimensions?.[0]?.name === 'eventName') return { rows: [{ dimensionValues: [{ value: 'crm_opened' }], metricValues: [{ value: '9' }, { value: '3' }] }] };
      if (body.dimensions?.[0]?.name === 'date') return { rows: [{ dimensionValues: [{ value: '20261206' }], metricValues: [{ value: '9' }] }] };
      if (body.dimensions?.[0]?.name === 'customEvent:user_role') return { rows: [{ dimensionValues: [{ value: 'Admin' }], metricValues: [{ value: '7' }] }] };
      return { rows: [{ metricValues: [{ value: '3' }, { value: '9' }, { value: '22' }, { value: '30' }] }] };
    } } },
    bridgeJsonOutput_: x => x
  });
  vm.runInContext(gaGas, gasCtx);
  vm.runInContext(dispatcher, gasCtx);

  const callBridge = payload => JSON.parse(JSON.stringify(gasCtx.handleBuyerPortalBridgePost_({
    postData: { contents: JSON.stringify({ action: 'getAnalyticsReport', ...payload }) }
  })));

  // Wrong secret rejected
  assert.equal(callBridge({ bridgeSecret: 'wrong', days: 7 }).ok, false);
  // Invalid days rejected directly at bridge
  assert.match(callBridge({ bridgeSecret: 'analytics-sec', days: 999 }).error, /Unsupported analytics range/);
  // Missing GA4_PROPERTY_ID returns explicit error
  props.delete('GA4_PROPERTY_ID');
  assert.match(callBridge({ bridgeSecret: 'analytics-sec', days: 28 }).error, /GA4_PROPERTY_ID/);
  props.set('GA4_PROPERTY_ID', '987654321');
  // GA4 API error returns explicit error
  gaMode = 'error';
  assert.match(callBridge({ bridgeSecret: 'analytics-sec', days: 28 }).error, /GA4 quota exceeded/);
  gaMode = 'ok';

  // Full Vercel -> ANALYTICS_BRIDGE_WEBAPP_URL -> Apps Script flow without GA4_SERVICE_ACCOUNT_JSON
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    ANALYTICS_BRIDGE_WEBAPP_URL: 'https://analytics-bridge.invalid/exec',
    ANALYTICS_BRIDGE_SECRET: 'analytics-sec',
    MIRROR_BRIDGE_WEBAPP_URL: 'https://mirror-bridge.invalid/exec',
    BUYER_PORTAL_BRIDGE_URL: 'https://buyer-portal.invalid/exec',
    COPY_BRIDGE_WEBAPP_URL: 'https://copy-bridge.invalid/exec',
    GA4_PROPERTY_ID: '',
    GA4_SERVICE_ACCOUNT_JSON: '',
    GOOGLE_SERVICE_ACCOUNT_JSON: ''
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath], prevFetch = global.fetch;
  let bridgeCalls = 0, sbMetricsCalls = 0, otherBridgeCalls = 0, timeoutMode = false;
  try {
    Object.assign(process.env, env);
    global.fetch = async (url, opts) => {
      if (url === env.ANALYTICS_BRIDGE_WEBAPP_URL) {
        bridgeCalls++;
        if (timeoutMode) { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
        return Response.json(callBridge(JSON.parse(opts.body)));
      }
      if (url.startsWith(env.SUPABASE_URL + '/rest/v1/Admin_Accounts')) {
        return Response.json([{ email: 'it@test.local', status: 'active', role: 'IT' }]);
      }
      if (url.startsWith(env.SUPABASE_URL)) { sbMetricsCalls++; return Response.json([]); }
      otherBridgeCalls++;
      return Response.json({ ok: false });
    };
    delete require.cache[rpcPath];
    const rpc = require(rpcPath);
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    for (const d of [7, 28, 90]) {
      const r = await invoke('getAnalyticsReport', 'it@test.local', d, false);
      assert.equal(r.ok, true);
      assert.equal(r.data.days, d);
      assert.equal(r.data.totals.activeUsers, 3);
      assert.equal(r.data.events[0].name, 'crm_opened');
      assert.equal(r.data.daily[0].date, '20261206');
      assert.equal(r.data.roles[0].role, 'Admin');
    }
    assert.equal(bridgeCalls, 3);
    assert.equal(sbMetricsCalls, 0);
    assert.equal(otherBridgeCalls, 0);

    // Cached second request does not call bridge
    const cached = await invoke('getAnalyticsReport', 'it@test.local', 28, false);
    assert.equal(cached.ok, true);
    assert.equal(bridgeCalls, 3);

    // Refresh bypasses cache
    await invoke('getAnalyticsReport', 'it@test.local', 28, true);
    assert.equal(bridgeCalls, 4);

    // Timeout returns clean error
    timeoutMode = true;
    const timedOut = await invoke('getAnalyticsReport', 'it@test.local', 7, true);
    assert.equal(timedOut.ok, false);
    assert.match(timedOut.error, /timed out/);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Role separation: Admin Leads Overview, Admin Calendar Overview, and IT-only backend guards', async () => {
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath], prevFetch = global.fetch;
  const queries = [];
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  try {
    Object.assign(process.env, env);
    global.fetch = async url => {
      const q = url.split('/rest/v1/')[1] || '';
      queries.push(q);
      if (q.startsWith('Admin_Accounts')) {
        return Response.json([
          { email: 'admin@test.local', name: 'Admin', status: 'active', role: 'Admin' },
          { email: 'it@test.local', name: 'IT', status: 'active', role: 'IT' }
        ]);
      }
      if (q.startsWith('Agent_Accounts')) {
        return Response.json([
          { email: 'bea@test.local', name: 'Bea Sarong', status: 'active' },
          { email: 'mark@test.local', name: 'Mark Reyes', status: 'active' }
        ]);
      }
      if (q.startsWith('GMerged_Leads')) {
        if (q.includes('agent=eq.Bea')) {
          return Response.json([
            { id: 'L1', name: 'Lead Inq', agent: 'Bea Sarong', stage: 'Inquiry Stage' },
            { id: 'L2', name: 'Lead Closed', agent: 'Bea Sarong', stage: 'Closed Sales' },
            { id: 'L3', name: 'Lead Tour', agent: 'Bea Sarong', stage: 'Site Tour' }
          ]);
        }
        return Response.json([
          { id: 'L1', agent: 'Bea Sarong', stage: 'Inquiry Stage', source: 'FB' },
          { id: 'L2', agent: 'Bea Sarong', stage: 'Closed Sales', source: 'FB' },
          { id: 'L3', agent: 'Bea Sarong', stage: 'Site Tour', source: 'Web' },
          { id: 'L4', agent: 'Mark Reyes', stage: 'Qualifying Stage', source: 'FB' }
        ]);
      }
      if (url.includes('1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk')) {
        const table = {
          cols: ['Email Address', 'Full Name', 'Team', 'Application Status', 'Suggested Password', 'Agent Image', 'Agent Status'].map(label => ({ label })),
          rows: [
            { c: ['bea@test.local', 'Bea Sarong', 'Alpha', 'Active', 'SECRET123', '', 'Class A'].map(v => ({ v })) },
            { c: ['mark@test.local', 'Mark Reyes', 'Alpha', 'Active', 'SECRET456', '', 'Class B'].map(v => ({ v })) },
            { c: ['zero@test.local', 'Zero Lead Agent', 'Beta', 'Active', 'SECRET789', '', 'New'].map(v => ({ v })) },
            { c: ['other@test.local', 'Inactive Other', 'Beta', 'Hold', 'SECRET000', '', 'Resigned'].map(v => ({ v })) }
          ]
        };
        return new Response('google.visualization.Query.setResponse(' + JSON.stringify({ status: 'ok', table }) + ')');
      }
      if (q.startsWith('Facebook_Post_Log')) {
        return Response.json([
          { _sheet_row: 1, submission: JSON.stringify({ __type: 'agent-calendar-note', id: 'N1', email: 'bea@test.local', date: today, text: 'Call Client A', time: '10:00', doneAt: 0 }) },
          { _sheet_row: 2, submission: JSON.stringify({ __type: 'agent-calendar-note', id: 'N2', email: 'bea@test.local', date: '2026-01-01', text: 'Overdue note', time: '09:00', doneAt: 0 }) }
        ]);
      }
      return Response.json([]);
    };
    delete require.cache[rpcPath];
    const rpc = require(rpcPath);
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const adminTok = mkToken('admin', 'admin@test.local');
    const agentTok = mkToken('agent', 'bea@test.local');
    const itTok = mkToken('it', 'it@test.local');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Agent cannot call Google Analytics, while Admin/IT can; Admin still cannot call IT-only sync/storage
    const agentGa = await invoke('getAnalyticsReport', 'bea@test.local', 7, false);
    assert.equal(agentGa.ok, false);
    assert.match(agentGa.error, /Admin or IT access required/);
    const adminSync = await invoke('runItManualSync', adminTok);
    assert.equal(adminSync.ok, false);

    // Agent cannot call Admin Leads Overview or Admin Calendar Overview
    assert.equal((await invoke('getAdminLeadsSummaryForSession', agentTok, {})).ok, false);
    assert.equal((await invoke('getAdminCalendarOverview', agentTok, {})).ok, false);

    // Admin Leads Summary uses minimal select (not select=*) and includes 0-lead Class A/B/C/New roster agents without passwords
    const summary = await invoke('getAdminLeadsSummaryForSession', adminTok, {});
    assert.equal(summary.ok, true);
    assert.equal(summary.agents[0].agent, 'Bea Sarong');
    assert.equal(summary.agents[0].total, 3);
    assert.equal(summary.agents[0].closedSales, 1);
    assert.equal(summary.agents[0].activePipeline, 2);
    const zeroAgent = summary.agents.find(a => a.agent === 'Zero Lead Agent');
    assert.ok(zeroAgent, 'Zero-lead New class roster agent must appear');
    assert.equal(zeroAgent.total, 0);
    assert.equal(summary.agents.some(a => a.agent === 'Inactive Other'), false);
    assert.doesNotMatch(JSON.stringify(summary), /SECRET/);
    assert.ok(queries.some(q => q.startsWith('GMerged_Leads?select=id,agent,stage,source,createdAt,db_created_at')));

    // Admin Agent Leads sorts in reversed pipeline order (Closed Sales -> Site Tour -> Inquiry Stage)
    const agentLeads = await invoke('getAdminAgentLeadsForSession', adminTok, 'Bea Sarong', {});
    assert.equal(agentLeads.ok, true);
    assert.deepEqual(agentLeads.data.map(l => l.stage), ['Closed Sales', 'Site Tour', 'Inquiry Stage']);

    // Admin Calendar Overview computes all-agent summary + per-agent grouping using canonical roster (3 active roster agents)
    const cal = await invoke('getAdminCalendarOverview', adminTok, { startDate: '2026-01-01', endDate: '2026-12-31' });
    assert.equal(cal.ok, true);
    assert.equal(cal.summary.agentsWithNotesToday, 1);
    assert.equal(cal.summary.agentsWithoutNotesToday, 2);
    assert.equal(cal.summary.totalFollowUpsToday, 1);
    assert.equal(cal.summary.overdueCount, 1);
    assert.equal(cal.agents[0].agentName, 'Bea Sarong');
    assert.equal(itTok.length > 10, true);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Calendar navigation is non-blocking and Admin Leads UI has no Date/Follow-up filters', () => {
  const js = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  const navBlock = js.slice(js.indexOf('/* ===================== NAV ===================== */'), js.indexOf('function loadPage('));
  assert.doesNotMatch(navBlock, /if\s*\(\s*CALENDAR\.busy\s*\|\|/);

  const calHtml = fs.readFileSync(path.join(__dirname, '../modules/calendar/AgentCalendar.html'), 'utf8');
  assert.match(calHtml, /beginLoad\('calendar'\)/);
  assert.match(calHtml, /if\s*\(isStale\(ticket\)\)\s*return;/);

  const leadsHtml = fs.readFileSync(path.join(__dirname, '../modules/leads/Leads.html'), 'utf8');
  const adminOv = leadsHtml.slice(leadsHtml.indexOf('id="admin-leads-overview"'), leadsHtml.indexOf('id="admin-agent-view-bar"'));
  assert.doesNotMatch(adminOv, /admin-leads-filter-date/);
  assert.doesNotMatch(adminOv, /admin-leads-filter-followup/);
  assert.doesNotMatch(adminOv, /value="most-closed"|value="name"/);
  assert.match(adminOv, /id="admin-leads-clear-filters"/);
  assert.match(leadsHtml, /<div id="admin-agent-view-bar" class="admin-agent-view-bar" hidden>/);
  assert.match(leadsHtml, /backToAdminLeadsOverview_\(\)/);

  const leadsJs = fs.readFileSync(path.join(__dirname, '../modules/leads/Leads.js.html'), 'utf8');
  assert.match(leadsJs, /function clearAdminLeadsFilters_\(\)/);
  assert.match(leadsJs, /class="admin-dist-row"/);
  assert.doesNotMatch(leadsJs, /text-decoration:underline;.*openAdminAgentLeads_/);
});

test('Profile RPCs: crmGetMyProfile, crmSaveMyProfile, crmChangeMyPin, crmGetMyPhotos, crmSaveMyPhoto, crmRemoveMyPhoto for Agent/Admin/IT', async () => {
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';

  const queries = [];
  const patches = [];
  const posts = [];
  const photoStore = new Map();
  const agentRow = { id: 'AG1', name: 'Bea Sarong', email: 'bea@test.com', username: 'beas', phone: '09171234567', pin: '1234', role: 'Agent', status: 'active' };
  const adminRow = { id: 'AD1', name: 'Admin User', email: 'admin@test.com', username: 'adminu', phone: '09170000001', pin: '2222', role: 'Admin', status: 'active' };
  const itRow = { id: 'IT1', name: 'IT User', email: 'it@test.com', username: 'itu', phone: '09170000002', pin: '3333', role: 'IT', status: 'active' };

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    if (u.includes('docs.google.com/spreadsheets/d/1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk')) {
      const payload = {
        status: 'ok',
        table: {
          cols: [
            { label: 'Email Address' },
            { label: 'Full Name' },
            { label: 'Team' },
            { label: 'Application Status' },
            { label: 'Agent Image' },
            { label: 'Agent Status' }
          ],
          rows: [
            { c: [{ v: 'bea@test.com' }, { v: 'Bea Sarong' }, { v: 'Alpha' }, { v: 'Hired' }, { v: 'https://i.imgur.com/kif3Vqa.png' }, { v: 'Class A' }] }
          ]
        }
      };
      return { ok: true, status: 200, text: async () => `google.visualization.Query.setResponse(${JSON.stringify(payload)});` };
    }
    const rel = u.split('/rest/v1/')[1] || u;
    if (method === 'GET') queries.push(rel);
    if (method === 'PATCH') {
      const body = JSON.parse(opts.body);
      patches.push({ rel, body });
      if (rel.startsWith('Agent_Accounts')) Object.assign(agentRow, body);
      if (rel.startsWith('Facebook_Post_Log')) {
        const m = rel.match(/_sheet_row=eq\.([^&]+)/);
        if (m) photoStore.set(decodeURIComponent(m[1]), { _sheet_row: Number(decodeURIComponent(m[1])), archivedAt: JSON.parse(body.submission).key ? `__profile_photo__:${JSON.parse(body.submission).key}` : '', submission: body.submission });
      }
      return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
    }
    if (method === 'POST') {
      const body = JSON.parse(opts.body);
      posts.push({ rel, body });
      if (rel.startsWith('Facebook_Post_Log') && Array.isArray(body) && body[0]) {
        photoStore.set(String(body[0]._sheet_row), body[0]);
      }
      return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
    }
    if (rel.startsWith('Agents')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ _sheet_row: 1, name: agentRow.name, email: agentRow.email, contact: agentRow.phone, status: 'Active', role: 'Agent', team: 'Alpha' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agent_Accounts')) {
      const wantEmail = decodeURIComponent((rel.match(/email=(?:eq|ilike)\.([^&]+)/) || [])[1] || '');
      const list = (!wantEmail || wantEmail.toLowerCase() === agentRow.email) ? [agentRow] : [];
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', `0-${list.length}/${list.length}`]]) };
    }
    if (rel.startsWith('Admin_Accounts')) {
      const wantEmail = decodeURIComponent((rel.match(/email=(?:eq|ilike)\.([^&]+)/) || [])[1] || '');
      const all = [adminRow, itRow];
      const list = wantEmail ? all.filter(r => r.email === wantEmail.toLowerCase()) : all;
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', `0-${list.length}/${list.length}`]]) };
    }
    if (rel.startsWith('Facebook_Post_Log')) {
      const marker = decodeURIComponent((rel.match(/archivedAt=eq\.([^&]+)/) || [])[1] || '');
      const list = Array.from(photoStore.values()).filter(r => r.archivedAt === marker);
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', `0-${list.length}/${list.length}`]]) };
    }
    return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const handler = require('../api/rpc.js');
    const invoke = async (method, ...args) => {
      let out = null;
      await handler({ method: 'POST', body: { method, args } }, { status: () => ({ json: (j) => { out = j; } }) });
      return out.result;
    };

    const agentTok = (await invoke('loginWithPin', 'bea@test.com', '1234')).calendarToken;
    const adminTok = (await invoke('loginWithPin', 'admin@test.com', '2222')).calendarToken;
    const itTok = (await invoke('loginWithPin', 'it@test.com', '3333')).calendarToken;

    // 1. Agent / Admin / IT crmGetMyProfile never exposes PIN and uses point lookup
    const agProf = await invoke('crmGetMyProfile', agentTok);
    assert.equal(agProf.ok, true);
    assert.equal(agProf.data.role, 'Agent');
    assert.equal(agProf.data.email, 'bea@test.com');
    assert.equal(agProf.data.pin, undefined);
    assert.ok(queries.some(q => q.includes('Agent_Accounts?select=id,name,email,username,phone,pin,role,status&email=eq.bea%40test.com')));

    const adProf = await invoke('crmGetMyProfile', adminTok);
    assert.equal(adProf.ok, true);
    assert.equal(adProf.data.role, 'Admin');

    const itProf = await invoke('crmGetMyProfile', itTok);
    assert.equal(itProf.ok, true);
    assert.equal(itProf.data.role, 'IT');

    // 2. crmGetMyPhotos falls back read-only to All Agents Agent Image for Agent, empty for Admin without photo
    const agPhotos0 = await invoke('crmGetMyPhotos', agentTok);
    assert.equal(agPhotos0.ok, true);
    assert.equal(agPhotos0.avatar, 'https://i.imgur.com/kif3Vqa.png');
    assert.equal(agPhotos0.cover, '');

    const adPhotos0 = await invoke('crmGetMyPhotos', adminTok);
    assert.equal(adPhotos0.ok, true);
    assert.equal(adPhotos0.avatar, '');

    // 3. crmSaveMyPhoto & crmRemoveMyPhoto persist JPEG data URLs
    const jpegUrl = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
    const savedCover = await invoke('crmSaveMyPhoto', agentTok, 'cover', jpegUrl);
    assert.equal(savedCover.ok, true);
    const agPhotos1 = await invoke('crmGetMyPhotos', agentTok);
    assert.equal(agPhotos1.cover, jpegUrl);

    const rmCover = await invoke('crmRemoveMyPhoto', agentTok, 'cover');
    assert.equal(rmCover.ok, true);
    const agPhotos2 = await invoke('crmGetMyPhotos', agentTok);
    assert.equal(agPhotos2.cover, '');

    // 4. crmSaveMyProfile & crmChangeMyPin verify current PIN and update cleanly
    const badSave = await invoke('crmSaveMyProfile', agentTok, { email: 'bea@test.com', username: 'bea_new', currentPin: '9999' });
    assert.equal(badSave.ok, false);
    const goodSave = await invoke('crmSaveMyProfile', agentTok, { email: 'bea@test.com', username: 'bea_new', currentPin: '1234' });
    assert.equal(goodSave.ok, true);
    assert.equal(goodSave.data.username, 'bea_new');

    const pinRes = await invoke('crmChangeMyPin', agentTok, '1234', '5678');
    assert.equal(pinRes.ok, true);
    assert.equal(agentRow.pin, '5678');

    // 5. Profile.html failure UI includes Retry button and no raw unmigrated message
    const profHtml = fs.readFileSync(path.join(__dirname, '../modules/profile-support/Profile.html'), 'utf8');
    assert.match(profHtml, /Profile information could not be loaded\./);
    assert.match(profHtml, /retryBtn\.textContent = 'Retry'/);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Admin 10-row server-side pagination, sidebar cleanup, and Leads Overview UI cleanup', async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  assert.doesNotMatch(indexHtml, /ADMIN ONLY|id="admin-only-label"/);
  const raffleMatches = indexHtml.match(/id="nav-it-raffle"/g) || [];
  assert.equal(raffleMatches.length, 1, 'Agent Activity & Raffle Rank must not be duplicated');
  assert.ok(indexHtml.indexOf('data-page="dashboard"') < indexHtml.indexOf('id="nav-it-raffle"'));
  assert.ok(indexHtml.indexOf('id="nav-it-raffle"') < indexHtml.indexOf('data-page="leads"'));
  assert.match(indexHtml, /id="agents-pagination"/);
  assert.match(indexHtml, /oninput="onAgentsSearchInput_\(\)"/);

  const leadsHtml = fs.readFileSync(path.join(__dirname, '../modules/leads/Leads.html'), 'utf8');
  assert.doesNotMatch(leadsHtml, /<h3>Lead Distribution<\/h3>/);
  assert.doesNotMatch(leadsHtml, /Click any row to inspect an agent's assigned leads/);
  assert.match(leadsHtml, /id="admin-leads-pagination"/);

  const asHtml = fs.readFileSync(path.join(__dirname, '../modules/aftersales/Aftersales.html'), 'utf8');
  assert.match(asHtml, /id="aftersales-pagination"/);
  assert.match(asHtml, /oninput="onAftersalesSearchInput_\(\)"/);

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED,
    BUYER_PORTAL_SHEET_ID: process.env.BUYER_PORTAL_SHEET_ID
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  process.env.BUYER_PORTAL_SHEET_ID = '';

  let sheetFetches = 0;
  const queries = [];
  const rosterRows = Array.from({ length: 15 }, (_, i) => ({
    c: [
      { v: `agent${i + 1}@test.com` },
      { v: `Agent ${String(i + 1).padStart(2, '0')}` },
      { v: 'Alpha' },
      { v: 'Hired' },
      { v: '' },
      { v: i < 12 ? 'Class A' : 'Class B' }
    ]
  }));
  const asRows = Array.from({ length: 14 }, (_, i) => ({
    id: `AS${i + 1}`,
    leadId: `L${i + 1}`,
    buyerName: `Buyer ${String(i + 1).padStart(2, '0')}`,
    project: i < 11 ? 'Lancaster New City' : 'Elisa Homes',
    houseModel: 'Alice',
    agent: 'Agent 01',
    clientReferenceCode: `REF-${i + 1}`,
    portalStageId: 'downpayment',
    portalStageLabel: 'Downpayment',
    overallStatus: 'In Progress',
    currentStep: 2,
    buyerPortalDeleted: false,
    _sheet_row: 100 - i
  }));

  const prevFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('docs.google.com/spreadsheets/d/1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk')) {
      sheetFetches++;
      const payload = {
        status: 'ok',
        table: {
          cols: [
            { label: 'Email Address' },
            { label: 'Full Name' },
            { label: 'Team' },
            { label: 'Application Status' },
            { label: 'Agent Image' },
            { label: 'Agent Status' }
          ],
          rows: rosterRows
        }
      };
      return { ok: true, status: 200, text: async () => `google.visualization.Query.setResponse(${JSON.stringify(payload)});` };
    }
    const rel = u.split('/rest/v1/')[1] || u;
    queries.push(rel);
    if (rel.startsWith('Admin_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ email: 'admin@test.com', name: 'Admin', role: 'Admin', status: 'active' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Aftersales_Tracker')) {
      return { ok: true, status: 200, text: async () => JSON.stringify(asRows), headers: new Map([['content-range', `0-${asRows.length}/${asRows.length}`]]) };
    }
    return { ok: true, status: 200, text: async () => '[]', headers: new Map([['content-range', '0-0/0']]) };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const adminTok = mkToken('admin', 'admin@test.com');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // All Agents: Page 1 = 10 rows, Page 2 = 5 rows, filtered Class B = 3 rows, sheet fetched once
    const agP1 = await invoke('getAllAgents', { page: 1, pageSize: 10 });
    assert.equal(agP1.ok, true);
    assert.equal(agP1.data.length, 10);
    assert.deepEqual(agP1.pagination, { page: 1, pageSize: 10, total: 15, totalPages: 2 });
    const agP2 = await invoke('getAllAgents', { page: 2, pageSize: 10 });
    assert.equal(agP2.data.length, 5);
    const agClassB = await invoke('getAllAgents', { page: 2, pageSize: 10, status: 'Class B' });
    assert.equal(agClassB.data.length, 3);
    assert.equal(agClassB.pagination.page, 1);
    assert.equal(sheetFetches, 1, 'External Google Sheet must be cached across pages/filters');

    // Leads Overview: Page 1 = 10 agents, Page 2 = 5 agents
    const loP1 = await invoke('getAdminLeadsSummaryForSession', adminTok, { page: 1, pageSize: 10 });
    assert.equal(loP1.ok, true);
    assert.equal(loP1.agents.length, 10);
    assert.deepEqual(loP1.pagination, { page: 1, pageSize: 10, total: 15, totalPages: 2 });
    const loP2 = await invoke('getAdminLeadsSummaryForSession', adminTok, { page: 2, pageSize: 10 });
    assert.equal(loP2.agents.length, 5);

    // Aftersales: explicit column select (no select=*), Page 1 = 10 cases, Page 2 = 4 cases
    const asP1 = await invoke('getMyAftersalesCases', 'admin@test.com', 'Admin', { page: 1, pageSize: 10 });
    assert.equal(asP1.ok, true);
    assert.equal(asP1.data.length, 10);
    assert.deepEqual(asP1.pagination, { page: 1, pageSize: 10, total: 14, totalPages: 2 });
    const asP2 = await invoke('getMyAftersalesCases', 'admin@test.com', 'Admin', { page: 2, pageSize: 10 });
    assert.equal(asP2.data.length, 4);
    assert.ok(queries.some(q => q.startsWith('Aftersales_Tracker?select=id,leadId,buyerName')));
    assert.equal(queries.some(q => q.startsWith('Aftersales_Tracker?select=*')), false);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Unified Calendar UI, calendarEscape defined, no Admin Overview/KPIs, and Google Analytics Admin restoration', async () => {
  const vm = require('node:vm');
  const calHtml = fs.readFileSync(path.join(__dirname, '../modules/calendar/AgentCalendar.html'), 'utf8');
  assert.doesNotMatch(calHtml, /id="admin-calendar-overview"/);
  assert.doesNotMatch(calHtml, /acal-kpi-card/);
  assert.doesNotMatch(calHtml, /Loading team calendar notes/);
  assert.doesNotMatch(calHtml, /getAdminCalendarOverview/);
  assert.match(calHtml, /function calendarEscape\(/);
  assert.match(calHtml, /id="calendar-note-title"/);
  assert.match(calHtml, /\+ Add Task \/ Reminder/);
  assert.match(calHtml, /id="calendar-assign-wrap"/);
  assert.match(calHtml, /id="calendar-type-picker"/);
  assert.match(calHtml, /calendar-assign-badge/);
  assert.match(calHtml, /is-overdue/);
  assert.match(calHtml, /is-done/);

  // Verify every <script> block in AgentCalendar.html parses cleanly without syntax errors
  const scriptMatch = calHtml.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(scriptMatch, 'AgentCalendar.html must contain a <script> block');
  new vm.Script(scriptMatch[1]);

  const js = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(js, /navAnalytics\.style\.display = \(itRole \|\| \(GOOGLE_ANALYTICS_UI_ENABLED && adminRole\)\) \? 'flex' : 'none'/);
  assert.match(js, /navDatabaseStorage\.style\.display = itRole \? 'flex' : 'none'/);
  assert.match(js, /navTechReports\.style\.display = itRole \? 'flex' : 'none'/);

  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  assert.equal((indexHtml.match(/id="nav-analytics"/g) || []).length, 1);
  assert.ok(indexHtml.indexOf('data-page="reports"') < indexHtml.indexOf('id="nav-analytics"'));
  assert.ok(indexHtml.indexOf('id="nav-analytics"') < indexHtml.indexOf('id="nav-agents"'));

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED,
    ANALYTICS_BRIDGE_WEBAPP_URL: process.env.ANALYTICS_BRIDGE_WEBAPP_URL,
    ANALYTICS_BRIDGE_SECRET: process.env.ANALYTICS_BRIDGE_SECRET
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  process.env.ANALYTICS_BRIDGE_WEBAPP_URL = 'https://script.google.com/macros/s/ga-test/exec';
  process.env.ANALYTICS_BRIDGE_SECRET = 'sec';

  const calQueries = [];
  const prevFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('script.google.com/macros/s/ga-test/exec')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, data: { rows: [] } }), text: async () => JSON.stringify({ ok: true, data: { rows: [] } }) };
    }
    if (u.includes('docs.google.com/spreadsheets/d/1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk')) {
      return { ok: true, status: 200, text: async () => 'google.visualization.Query.setResponse({"status":"ok","table":{"cols":[{"label":"Email Address"},{"label":"Full Name"},{"label":"Agent Status"}],"rows":[]}});' };
    }
    const rel = u.split('/rest/v1/')[1] || u;
    if (rel.startsWith('Facebook_Post_Log')) calQueries.push(rel);
    if (rel.startsWith('Admin_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ email: 'admin@test.com', name: 'Admin', role: 'Admin', status: 'active' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    return { ok: true, status: 200, text: async () => '[]', headers: new Map([['content-range', '0-0/0']]) };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const adminTok = mkToken('admin', 'admin@test.com');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const cal = await invoke('getAdminCalendarOverview', adminTok, {});
    assert.equal(cal.ok, true);
    assert.ok(calQueries.some(q => q.includes('submission=like.*%22__type%22%3A%22agent-calendar-note%22*')));
    assert.ok(calQueries.some(q => q.includes('%22date%22%3A%22')));

    const gaAdmin = await invoke('getAnalyticsReport', 'admin@test.com', 7, false);
    assert.equal(gaAdmin.ok, true);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Live Agent Activity 10-row pagination, GA4 Admin+IT frontend auth, and Calendar shared task assignment', async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  assert.match(indexHtml, /id="it-activity-pagination"/);
  assert.match(indexHtml, /margin-top:24px;[\s\S]*Live Agent Activity Audit Log/);

  const js = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(js, /if \(page === 'analytics' && !isItRole\(\) && \(!isAdmin\(\) \|\| !GOOGLE_ANALYTICS_UI_ENABLED\)\)/);
  assert.match(js, /renderServerPagination_\('it-activity-pagination'/);

  const gaJs = fs.readFileSync(path.join(__dirname, '../modules/analytics-storage/GoogleAnalytics.js.html'), 'utf8');
  assert.match(gaJs, /!isItRole\(\)\) && \(typeof isAdmin !== 'function' \|\| !isAdmin\(\)\)/);

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';

  const calRows = [];
  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    if (u.includes('docs.google.com/spreadsheets/d/1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk')) {
      const payload = {
        status: 'ok',
        table: {
          cols: [{ label: 'Email Address' }, { label: 'Full Name' }, { label: 'Agent Status' }],
          rows: [
            { c: [{ v: 'bea@test.com' }, { v: 'Bea Sarong' }, { v: 'Class A' }] },
            { c: [{ v: 'rayla@test.com' }, { v: 'Rayla Bautista' }, { v: 'Class A' }] },
            { c: [{ v: 'other@test.com' }, { v: 'Other Agent' }, { v: 'Class B' }] }
          ]
        }
      };
      return { ok: true, status: 200, text: async () => `google.visualization.Query.setResponse(${JSON.stringify(payload)});` };
    }
    const rel = u.split('/rest/v1/')[1] || u;
    if (method === 'POST' && rel.startsWith('Facebook_Post_Log')) {
      const body = JSON.parse(opts.body);
      if (Array.isArray(body)) body.forEach(r => calRows.push(r));
      return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
    }
    if (rel.startsWith('Facebook_Post_Log')) {
      const m = rel.match(/ilike\.\*([^&*]+)\*/);
      const needle = m ? decodeURIComponent(m[1]).toLowerCase() : '';
      const list = needle
        ? calRows.filter(r => String(r.submission || '').toLowerCase().includes(needle))
        : calRows.slice();
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', `0-${list.length}/${list.length}`]]) };
    }
    if (rel.startsWith('Admin_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ email: 'kyle@test.com', name: 'Kyle Admin', role: 'Admin', status: 'active' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agents')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ _sheet_row: 1, name: agentRow.name, email: agentRow.email, contact: agentRow.phone, status: 'Active', role: 'Agent', team: 'Alpha' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agent_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([
        { email: 'bea@test.com', name: 'Bea Sarong', status: 'active' },
        { email: 'rayla@test.com', name: 'Rayla Bautista', status: 'active' },
        { email: 'other@test.com', name: 'Other Agent', status: 'active' }
      ]), headers: new Map([['content-range', '0-3/3']]) };
    }
    return { ok: true, status: 200, text: async () => '[]', headers: new Map([['content-range', '0-0/0']]) };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const adminTok = mkToken('admin', 'kyle@test.com');
    const beaTok = mkToken('agent', 'bea@test.com');
    const raylaTok = mkToken('agent', 'rayla@test.com');
    const otherTok = mkToken('agent', 'other@test.com');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Participant options include Admin + canonical All Agents
    const optsRes = await invoke('getCalendarParticipantOptions', adminTok);
    assert.equal(optsRes.ok, true);
    assert.ok(optsRes.participants.some(p => p.email === 'bea@test.com'));

    // Admin creates shared task with explicit itemType='task' and title for Bea & Rayla
    const saveRes = await invoke('saveAgentCalendarNote', adminTok, '2026-12-10', 'Meet client at Savia Parkway', '', false, '10:00', [
      { email: 'bea@test.com', name: 'Bea Sarong' },
      { email: 'rayla@test.com', name: 'Rayla Bautista' }
    ], 'Site Visit', 'task');
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.note.isShared, true);
    assert.equal(saveRes.note.title, 'Site Visit');
    assert.equal(saveRes.note.itemType, 'task');

    // Legacy note without itemType defaults safely to 'note'
    calRows.push({
      _sheet_row: 999,
      submission: JSON.stringify({
        __type: 'agent-calendar-note',
        id: 'CAL-LEGACY-1',
        email: 'bea@test.com',
        date: '2026-12-11',
        text: 'Legacy untyped note',
        time: '',
        createdAt: 1000,
        updatedAt: 1000,
        doneAt: 0
      })
    });

    // Admin sees it
    const adminNotes = await invoke('getAgentCalendarNotes', adminTok, '2026-12');
    assert.equal((adminNotes.notes['2026-12-10'] || []).length, 1);

    // Bea & Rayla both see the same shared reminder
    const beaNotes = await invoke('getAgentCalendarNotes', beaTok, '2026-12');
    assert.equal((beaNotes.notes['2026-12-10'] || []).length, 1);
    assert.equal(beaNotes.notes['2026-12-10'][0].creatorName, 'Kyle Admin');
    assert.equal(beaNotes.notes['2026-12-10'][0].canEdit, false);
    assert.equal(beaNotes.notes['2026-12-10'][0].itemType, 'task');
    assert.equal(beaNotes.notes['2026-12-11'][0].itemType, 'note');

    const raylaNotes = await invoke('getAgentCalendarNotes', raylaTok, '2026-12');
    assert.equal((raylaNotes.notes['2026-12-10'] || []).length, 1);

    // Non-participant agent does NOT see it
    const otherNotes = await invoke('getAgentCalendarNotes', otherTok, '2026-12');
    assert.equal((otherNotes.notes['2026-12-10'] || []).length, 0);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Phase 1 Notification Center: Lead assignment, Calendar assignment, Tech Report transitions, Bell & Security', async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  assert.match(indexHtml, /id="crm-notif-mark-all"/);
  const js = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(js, /getNotificationsForSession/);
  assert.match(js, /crmNavigateNotification_/);
  assert.match(js, /90000/);

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';

  const notifTable = [];
  const leads = [{ id: 'L-101', name: 'Juan Dela Cruz', agent: 'Other Agent', originalAgent: 'Other Agent', stage: 'Inquiry Stage' }];
  const reports = [];
  const calRows = [];

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    const rel = u.split('/rest/v1/')[1] || u;

    if (rel.startsWith('Notifications')) {
      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        (Array.isArray(body) ? body : [body]).forEach(r => {
          if (r.dedupe_key && notifTable.some(x => x.dedupe_key === r.dedupe_key)) return;
          notifTable.push(r);
        });
        return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
      }
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const recMatch = rel.match(/recipient_email=eq\.([^&]+)/);
        const idMatch = rel.match(/id=eq\.([^&]+)/);
        const targetEmail = recMatch ? decodeURIComponent(recMatch[1]) : '';
        const targetId = idMatch ? decodeURIComponent(idMatch[1]) : '';
        notifTable.forEach(n => {
          if ((!targetEmail || n.recipient_email === targetEmail) && (!targetId || n.id === targetId)) {
            if (!rel.includes('read_at=is.null') || !n.read_at) Object.assign(n, body);
          }
        });
        return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
      }
      const dkMatch = rel.match(/dedupe_key=eq\.([^&]+)/);
      if (dkMatch) {
        const dk = decodeURIComponent(dkMatch[1]);
        const found = notifTable.filter(n => n.dedupe_key === dk);
        return { ok: true, status: 200, text: async () => JSON.stringify(found), headers: new Map() };
      }
      const recMatch = rel.match(/recipient_email=eq\.([^&]+)/);
      let list = recMatch ? notifTable.filter(n => n.recipient_email === decodeURIComponent(recMatch[1])) : notifTable.slice();
      if (rel.includes('read_at=is.null')) list = list.filter(n => !n.read_at);
      list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      const limMatch = rel.match(/limit=(\d+)/);
      if (limMatch) list = list.slice(0, Number(limMatch[1]));
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map() };
    }

    if (rel.startsWith('GMerged_Leads')) {
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        Object.assign(leads[0], body);
        return { ok: true, status: 200, text: async () => JSON.stringify([leads[0]]), headers: new Map() };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify(leads), headers: new Map([['content-range', '0-1/1']]) };
    }

    if (rel.startsWith('Support Reports') || rel.startsWith('Support%20Reports') || rel.startsWith('Support_Reports')) {
      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        (Array.isArray(body) ? body : [body]).forEach(r => reports.push(r));
        return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
      }
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        if (reports[0]) Object.assign(reports[0], body);
        return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify(reports), headers: new Map([['content-range', `0-${reports.length}/${reports.length}`]]) };
    }

    if (rel.startsWith('Facebook_Post_Log')) {
      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        (Array.isArray(body) ? body : [body]).forEach(r => calRows.push(r));
        return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify(calRows), headers: new Map([['content-range', `0-${calRows.length}/${calRows.length}`]]) };
    }

    if (rel.startsWith('Admin_Accounts')) {
      const list = [
        { email: 'kyle@test.com', name: 'Kyle Rayla Bautista', role: 'Admin', status: 'active' },
        { email: 'it@test.com', name: 'IT Support', role: 'IT', status: 'active' }
      ];
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', '0-2/2']]) };
    }

    if (rel.startsWith('Agents')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ _sheet_row: 1, name: agentRow.name, email: agentRow.email, contact: agentRow.phone, status: 'Active', role: 'Agent', team: 'Alpha' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agent_Accounts')) {
      const list = [
        { email: 'bea@test.com', name: 'Bea Sarong', status: 'active' },
        { email: 'rayla@test.com', name: 'Rayla Bautista', status: 'active' }
      ];
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map([['content-range', '0-2/2']]) };
    }

    return { ok: true, status: 200, text: async () => '[]', headers: new Map([['content-range', '0-0/0']]) };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const adminTok = mkToken('admin', 'kyle@test.com');
    const itTok = mkToken('it', 'it@test.com');
    const beaTok = mkToken('agent', 'bea@test.com');
    const raylaTok = mkToken('agent', 'rayla@test.com');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // 1. Lead Assignment notification + retry dedupe
    const tr1 = await invoke('forceTransferLead', 'kyle@test.com', 'L-101', 'Bea Sarong');
    assert.equal(tr1.ok, true);
    await invoke('forceTransferLead', 'kyle@test.com', 'L-101', 'Bea Sarong'); // retry same assignment -> no duplicate
    await new Promise(r => setTimeout(r, 20));
    const beaAfterLead = await invoke('getNotificationsForSession', beaTok, { limit: 20 });
    assert.equal(beaAfterLead.ok, true);
    assert.equal(beaAfterLead.notifications.length, 1);
    assert.equal(beaAfterLead.notifications[0].type, 'lead_assigned');
    assert.equal(beaAfterLead.notifications[0].entity_id, 'L-101');

    // 2. Calendar Assignment notification (Bea + Rayla get 1 each; Admin does not self-notify)
    await invoke('saveAgentCalendarNote', adminTok, '2026-12-10', 'Meet client', '', false, '15:00', [
      { email: 'kyle@test.com', name: 'Kyle Rayla Bautista' },
      { email: 'bea@test.com', name: 'Bea Sarong' },
      { email: 'rayla@test.com', name: 'Rayla Bautista' }
    ], 'Site Visit', 'task');
    await new Promise(r => setTimeout(r, 20));
    const adminCalNotifs = await invoke('getNotificationsForSession', adminTok, { limit: 20 });
    assert.equal(adminCalNotifs.notifications.length, 0);
    const raylaCalNotifs = await invoke('getNotificationsForSession', raylaTok, { limit: 20 });
    assert.equal(raylaCalNotifs.notifications.length, 1);
    assert.equal(raylaCalNotifs.notifications[0].type, 'calendar_task_assigned');

    // 3. Technical Report submission -> IT notified; status changes -> Reporter notified without duplicates
    const sr = await invoke('submitProblemReport', {
      accountEmail: 'bea@test.com',
      name: 'Bea Sarong',
      phone: '09171234567',
      email: 'bea@test.com',
      category: 'Dashboard',
      issue: 'Others (Please specify)',
      specify: 'Calendar button not working',
      description: 'Clicking the button does not open the editor.'
    });
    assert.equal(sr.ok, true);
    await new Promise(r => setTimeout(r, 20));
    const itNotifs = await invoke('getNotificationsForSession', itTok, { limit: 20 });
    assert.equal(itNotifs.notifications.length, 1);
    assert.equal(itNotifs.notifications[0].type, 'technical_report_created');

    const upd1 = await invoke('updateSupportReportStatus', 'it@test.com', sr.id, 'In Progress', 'Checking logs');
    assert.equal(upd1.ok, true);
    assert.equal(upd1.notified, true);
    const upd2 = await invoke('updateSupportReportStatus', 'it@test.com', sr.id, 'Resolved', 'Fixed in prod');
    assert.equal(upd2.ok, true);
    assert.equal(upd2.notified, true);
    await invoke('updateSupportReportStatus', 'it@test.com', sr.id, 'Resolved', 'Fixed in prod'); // repeat -> no dup
    await new Promise(r => setTimeout(r, 40));

    const beaFinal = await invoke('getNotificationsForSession', beaTok, { limit: 20 });
    assert.equal(beaFinal.unreadCount, 4); // lead + calendar + tech In Progress + tech Resolved

    // 4. Security & Read actions: Rayla cannot mark Bea's notification read; markAll clears unreadCount
    await invoke('markNotificationRead', raylaTok, beaFinal.notifications[0].id);
    assert.equal((await invoke('getUnreadNotificationCount', beaTok)).unreadCount, 4);
    await invoke('markNotificationRead', beaTok, beaFinal.notifications[0].id);
    assert.equal((await invoke('getUnreadNotificationCount', beaTok)).unreadCount, 3);
    await invoke('markAllNotificationsRead', beaTok);
    assert.equal((await invoke('getUnreadNotificationCount', beaTok)).unreadCount, 0);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Phase 2 PWA Web Push: VAPID/RFC8291 dispatch, multi-device, 410 revoke, device-only disable, sw.js & security', async () => {
  const vm = require('node:vm');
  const swJs = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
  new vm.Script(swJs);
  assert.match(swJs, /addEventListener\('push'/);
  assert.match(swJs, /addEventListener\('notificationclick'/);

  const sqlPush = fs.readFileSync(path.join(__dirname, '../sql/push_subscriptions_phase2.sql'), 'utf8');
  assert.match(sqlPush, /public\."Push_Subscriptions"/);
  assert.match(sqlPush, /GRANT ALL PRIVILEGES ON TABLE public\."Push_Subscriptions" TO service_role;/);

  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  assert.match(indexHtml, /id="crm-push-enable-btn"/);
  assert.match(indexHtml, /id="crm-push-disable-btn"/);

  const js = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(js, /crmEnableDevicePush_/);
  assert.match(js, /crmDisableDevicePush_/);
  assert.match(js, /en\.style\.display = showEnable \? 'inline-flex' : 'none'/);
  assert.match(js, /dis\.style\.display = showDisable \? 'inline-block' : 'none'/);
  assert.match(js, /CRM_NOTIFICATION_NAV/);

  // Generate ephemeral P-256 VAPID keypair + client subscription keypair
  const vapidKeys = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const vapidJwk = vapidKeys.privateKey.export({ format: 'jwk' });
  const pubBytes = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(vapidJwk.x, 'base64url'),
    Buffer.from(vapidJwk.y, 'base64url')
  ]);
  const privBytes = Buffer.from(vapidJwk.d, 'base64url');

  const dev1Ecdh = crypto.createECDH('prime256v1'); dev1Ecdh.generateKeys();
  const dev2Ecdh = crypto.createECDH('prime256v1'); dev2Ecdh.generateKeys();
  const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED,
    WEB_PUSH_VAPID_PUBLIC_KEY: process.env.WEB_PUSH_VAPID_PUBLIC_KEY,
    WEB_PUSH_VAPID_PRIVATE_KEY: process.env.WEB_PUSH_VAPID_PRIVATE_KEY,
    WEB_PUSH_VAPID_SUBJECT: process.env.WEB_PUSH_VAPID_SUBJECT
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  process.env.WEB_PUSH_VAPID_PUBLIC_KEY = b64u(pubBytes);
  process.env.WEB_PUSH_VAPID_PRIVATE_KEY = b64u(privBytes);
  process.env.WEB_PUSH_VAPID_SUBJECT = 'mailto:test@innersparc.com';

  const subs = [];
  const notifTable = [];
  const pushedEndpoints = [];
  const leads = [{ id: 'L-202', name: 'Maria Santos', agent: 'Other', originalAgent: 'Other', stage: 'Inquiry Stage' }];

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    if (u.startsWith('https://push.example.test/')) {
      pushedEndpoints.push({ url: u, auth: opts.headers && opts.headers.Authorization, enc: opts.headers && opts.headers['Content-Encoding'], bytes: opts.body ? opts.body.length : 0 });
      if (u.endsWith('/gone')) return { ok: false, status: 410, text: async () => 'Gone' };
      return { ok: true, status: 201, text: async () => '' };
    }
    const rel = u.split('/rest/v1/')[1] || u;
    if (rel.startsWith('Push_Subscriptions')) {
      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        (Array.isArray(body) ? body : [body]).forEach(r => subs.push(r));
        return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
      }
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const idM = rel.match(/id=eq\.([^&]+)/);
        const epM = rel.match(/endpoint=eq\.([^&]+)/);
        const emM = rel.match(/user_email=eq\.([^&]+)/);
        subs.forEach(s => {
          if (idM && s.id === decodeURIComponent(idM[1])) Object.assign(s, body);
          if (epM && emM && s.endpoint === decodeURIComponent(epM[1]) && s.user_email === decodeURIComponent(emM[1])) Object.assign(s, body);
        });
        return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
      }
      const epM = rel.match(/endpoint=eq\.([^&]+)/);
      if (epM) {
        const list = subs.filter(s => s.endpoint === decodeURIComponent(epM[1]));
        return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map() };
      }
      const emM = rel.match(/user_email=eq\.([^&]+)/);
      let list = emM ? subs.filter(s => s.user_email === decodeURIComponent(emM[1])) : subs.slice();
      if (rel.includes('revoked_at=is.null')) list = list.filter(s => !s.revoked_at);
      return { ok: true, status: 200, text: async () => JSON.stringify(list), headers: new Map() };
    }
    if (rel.startsWith('Notifications')) {
      if (method === 'POST') {
        const body = JSON.parse(opts.body);
        (Array.isArray(body) ? body : [body]).forEach(r => notifTable.push(r));
        return { ok: true, status: 201, text: async () => JSON.stringify(body), headers: new Map() };
      }
      return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
    }
    if (rel.startsWith('GMerged_Leads')) {
      if (method === 'PATCH') {
        Object.assign(leads[0], JSON.parse(opts.body));
        return { ok: true, status: 200, text: async () => JSON.stringify([leads[0]]), headers: new Map() };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify(leads), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Admin_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ email: 'kyle@test.com', name: 'Kyle Admin', role: 'Admin', status: 'active' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agents')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ _sheet_row: 1, name: agentRow.name, email: agentRow.email, contact: agentRow.phone, status: 'Active', role: 'Agent', team: 'Alpha' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    if (rel.startsWith('Agent_Accounts')) {
      return { ok: true, status: 200, text: async () => JSON.stringify([{ email: 'bea@test.com', name: 'Bea Sarong', status: 'active' }]), headers: new Map([['content-range', '0-1/1']]) };
    }
    return { ok: true, status: 200, text: async () => '[]', headers: new Map() };
  };

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  try {
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const beaTok = mkToken('agent', 'bea@test.com');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Public key endpoint returns ONLY publicKey, never privateKey
    const pk = await invoke('getPushPublicKey');
    assert.equal(pk.ok, true);
    assert.equal(pk.configured, true);
    assert.equal(pk.publicKey, process.env.WEB_PUSH_VAPID_PUBLIC_KEY);
    assert.equal(JSON.stringify(pk).includes(process.env.WEB_PUSH_VAPID_PRIVATE_KEY), false);

    // Register 2 devices for Bea (one normal, one /gone -> 410)
    const reg1 = await invoke('registerPushSubscription', beaTok, {
      endpoint: 'https://push.example.test/dev1',
      keys: { p256dh: b64u(dev1Ecdh.getPublicKey()), auth: b64u(crypto.randomBytes(16)) }
    }, { platform: 'Win32' });
    const reg2 = await invoke('registerPushSubscription', beaTok, {
      endpoint: 'https://push.example.test/gone',
      keys: { p256dh: b64u(dev2Ecdh.getPublicKey()), auth: b64u(crypto.randomBytes(16)) }
    }, { platform: 'Android' });
    assert.equal(reg1.ok, true);
    assert.equal(reg2.ok, true);
    assert.equal((await invoke('getPushSubscriptionStatus', beaTok, 'https://push.example.test/dev1')).activeDevices, 2);

    // Lead assignment dispatches encrypted RFC 8291 Web Push to both devices; 410 auto-revokes /gone
    const tr = await invoke('forceTransferLead', 'kyle@test.com', 'L-202', 'Bea Sarong');
    assert.equal(tr.ok, true);
    assert.equal(pushedEndpoints.length, 2);
    assert.ok(pushedEndpoints.every(p => p.enc === 'aes128gcm' && p.auth.startsWith('vapid t=') && p.bytes > 86));
    assert.equal((await invoke('getPushSubscriptionStatus', beaTok, 'https://push.example.test/dev1')).activeDevices, 1);

    // Disable on dev1 revokes dev1 only
    const rm = await invoke('removePushSubscription', beaTok, 'https://push.example.test/dev1');
    assert.equal(rm.ok, true);
    assert.equal((await invoke('getPushSubscriptionStatus', beaTok, 'https://push.example.test/dev1')).subscribed, false);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Agent Role Data Isolation: fail-closed canonical Agents.email resolution across Leads & Aftersales', async () => {
  const crypto = require('node:crypto');
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };

  process.env.SUPABASE_URL = 'https://sb.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-test-service-key-isolation';

  const masterAgents = [
    { name: 'Agent A', email: 'agenta@test.com', status: 'Active', role: 'Agent', team: 'Team 1' },
    { name: 'Agent B', email: 'agentb@test.com', status: 'Active', role: 'Agent', team: 'Team 2' }
  ];
  const agentAccounts = [
    { id: 'AG-A', name: 'Wrong Display Name A', email: 'agenta@test.com', status: 'active' },
    { id: 'AG-B', name: 'Agent B', email: 'agentb@test.com', status: 'active' }
  ];
  const adminAccounts = [
    { id: 'AD-1', name: 'Boss Admin', email: 'admin@test.com', status: 'active', role: 'Admin' }
  ];
  const leadsDb = [
    { id: 'L-A1', name: 'Lead A1', agent: 'Agent A', stage: 'Inquiry Stage', db_created_at: '2026-12-01T00:00:00Z' },
    { id: 'L-A2', name: 'Lead A2 Closed', agent: 'Agent A', stage: 'Closed Sales', db_created_at: '2026-12-02T00:00:00Z' },
    { id: 'L-B1', name: 'Lead B1', agent: 'Agent B', stage: 'Inquiry Stage', db_created_at: '2026-12-03T00:00:00Z' },
    { id: 'L-B2', name: 'Lead B2 Closed', agent: 'Agent B', stage: 'Closed Sales', db_created_at: '2026-12-04T00:00:00Z' },
    { id: 'L-U1', name: 'Lead Unassigned', agent: '', stage: 'Inquiry Stage', db_created_at: '2026-12-05T00:00:00Z' }
  ];
  const aftersalesDb = [
    { _sheet_row: 1, id: 'AS-A', leadId: 'L-A0', buyerName: 'Buyer A', agent: 'Agent A', clientReferenceCode: 'REF-A' },
    { _sheet_row: 2, id: 'AS-B', leadId: 'L-B0', buyerName: 'Buyer B', agent: 'Agent B', clientReferenceCode: 'REF-B' }
  ];

  const observedLeadQueries = [];
  global.fetch = async (url) => {
    const u = String(url);
    const jsonRes = (data, rangeTotal) => ({
      ok: true,
      status: 200,
      headers: { get: (h) => (String(h).toLowerCase() === 'content-range' && rangeTotal !== undefined ? `0-0/${rangeTotal}` : null) },
      text: async () => JSON.stringify(data)
    });
    if (u.includes('docs.google.com/spreadsheets') && u.includes('sheet=Buyers')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => 'google.visualization.Query.setResponse(' + JSON.stringify({
          status: 'ok',
          table: {
            cols: [{ label: 'ClientReferenceCode' }, { label: 'AccountStatus' }],
            rows: [
              { c: [{ v: 'REF-A' }, { v: 'ACTIVE' }] },
              { c: [{ v: 'REF-B' }, { v: 'ACTIVE' }] }
            ]
          }
        }) + ');'
      };
    }
    if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
    if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
    if (u.includes('/rest/v1/Admin_Accounts?')) return jsonRes(adminAccounts);
    if (u.includes('/rest/v1/Project%20Models?')) return jsonRes([]);
    if (u.includes('/rest/v1/Aftersales_Tracker?')) {
      const m = u.match(/agent=ilike\.([^&]+)/);
      const ag = m ? decodeURIComponent(m[1]).toLowerCase() : '';
      const filtered = ag ? aftersalesDb.filter(r => r.agent.toLowerCase() === ag) : aftersalesDb;
      return jsonRes(filtered);
    }
    if (u.includes('/rest/v1/GMerged_Leads?')) {
      observedLeadQueries.push(u);
      if (u.includes('id=eq.')) {
        const idM = u.match(/id=eq\.([^&]+)/);
        const tid = idM ? decodeURIComponent(idM[1]) : '';
        return jsonRes(leadsDb.filter(r => r.id === tid));
      }
      const agM = u.match(/agent=ilike\.([^&]+)/);
      const eqM = u.match(/agent=eq\.([^&]+)/);
      let filtered = leadsDb.slice();
      if (agM) filtered = filtered.filter(r => r.agent.toLowerCase() === decodeURIComponent(agM[1]).toLowerCase());
      else if (eqM) filtered = filtered.filter(r => r.agent === decodeURIComponent(eqM[1]));
      return jsonRes(filtered, filtered.length);
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const rpc = require('../api/rpc.js');
    const mkToken = (role, email) => {
      const p = Buffer.from(JSON.stringify({ role, email, exp: Date.now() + 60000 })).toString('base64url');
      return p + '.' + crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY).update(p).digest('base64url');
    };
    const agentATok = mkToken('agent', 'agenta@test.com');
    const ghostTok = mkToken('agent', 'ghost@test.com');
    const adminTok = mkToken('admin', 'admin@test.com');

    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Test 1: Login as Agent A -> resolves via Agents.email ('agent a'), returns ONLY Agent A leads, 0 unassigned
    const p1 = await invoke('getAgentLeadsPageForSession', agentATok, { page: 1, pageSize: 30, includeLookups: true });
    assert.equal(p1.ok, true);
    assert.deepEqual(p1.data.map(l => l.id), ['L-A1', 'L-A2']);
    assert.equal(p1.unassignedCount, 0);
    assert.deepEqual(p1.agents, ['agent a']);

    const pLegacy = await invoke('getLeadsPageDataForSession', agentATok);
    assert.equal(pLegacy.ok, true);
    assert.deepEqual(pLegacy.data.leads.map(l => l.id), ['L-A1', 'L-A2']);
    assert.deepEqual(pLegacy.data.unassigned, []);
    assert.equal(pLegacy.data.unassignedCount, 0);

    // Test 2: Agent A attempts cross-agent / admin / unassigned queries -> blocked
    assert.equal((await invoke('getAdminLeadsSummaryForSession', agentATok, {})).ok, false);
    assert.equal((await invoke('getAdminAgentLeadsForSession', agentATok, 'Agent B', {})).ok, false);
    assert.equal((await invoke('getUnassignedPageForSession', agentATok, {})).ok, false);
    assert.equal((await invoke('getLeadDetailsForSession', agentATok, 'L-B1')).ok, false);
    assert.equal((await invoke('getLeadDetailsForSession', agentATok, 'L-U1')).ok, false);

    // Test 3: Agent A Aftersales -> Agent A Aftersales cases and closed leads ONLY
    const asList = await invoke('getMyAftersalesCases', 'agenta@test.com', 'Agent', {});
    assert.equal(asList.ok, true);
    assert.deepEqual(asList.data.map(c => c.id), ['AS-A']);
    const asElig = await invoke('getEligibleLeadsForAftersales', agentATok);
    assert.equal(asElig.ok, true);
    assert.deepEqual(asElig.data.map(l => l.id), ['L-A2']);

    // Test 4: Unresolved Agent identity fails closed with 0 protected records
    const gPage = await invoke('getAgentLeadsPageForSession', ghostTok, {});
    assert.equal(gPage.ok, false);
    assert.match(gPage.error, /Unable to resolve your Agent account/i);
    assert.deepEqual(gPage.data, []);
    const gDash = await invoke('getFastDashboardForSession', ghostTok);
    assert.equal(gDash.ok, false);
    assert.match(gDash.error, /Unable to resolve your Agent account/i);
    const gAs = await invoke('getMyAftersalesCases', 'ghost@test.com', 'Agent', {});
    assert.equal(gAs.ok, false);
    assert.match(gAs.error, /Unable to resolve your Agent account/i);
    assert.deepEqual(gAs.data, []);
    const gElig = await invoke('getEligibleLeadsForAftersales', ghostTok);
    assert.equal(gElig.ok, false);
    assert.deepEqual(gElig.data, []);

    // Test 5: Admin global access preserved
    const admAll = await invoke('getAdminAgentLeadsForSession', adminTok, 'Agent B', {});
    assert.equal(admAll.ok, true);
    assert.deepEqual(admAll.data.map(l => l.id).sort(), ['L-B1', 'L-B2']);
    const admAs = await invoke('getMyAftersalesCases', 'admin@test.com', 'Admin', {});
    assert.equal(admAs.ok, true);
    assert.equal(admAs.data.length, 2);
    const admElig = await invoke('getEligibleLeadsForAftersales', adminTok);
    assert.equal(admElig.ok, true);
    assert.deepEqual(admElig.data.map(l => l.id), ['L-A2', 'L-B2']);

    // Test 6: Direct RPC invocation as Agent A supplying opts.agent = 'Agent B' -> overridden to Agent A
    const spoof = await invoke('getAgentLeadsPageForSession', agentATok, { agent: 'Agent B', page: 1, pageSize: 30 });
    assert.equal(spoof.ok, true);
    assert.deepEqual(spoof.data.map(l => l.id), ['L-A1', 'L-A2']);
    assert.ok(observedLeadQueries.some(q => q.includes('agent=ilike.agent%20a')));
    assert.equal(observedLeadQueries.some(q => q.includes('or=(agent.ilike') || q.includes('and=(or=')), false);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Canonical Agent Identity: login via Agent_Accounts resolves to canonical Agents record without alias OR queries', async () => {
  const agentIdentity = require('../lib/agent-identity');
  const lp = require('../lib/landing-pages');
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };

  process.env.SUPABASE_URL = 'https://sb.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-test-service-key-cynthia';

  const masterAgents = [
    { _sheet_row: 10, name: 'Cynthia Martin', email: 'martincynthia9210@gmail.com', contact: '9649080029', status: 'Active', role: 'Agent', team: 'Team C' },
    { _sheet_row: 11, name: 'Erwin Baguioan', email: 'irwindgonzales6@gmail.com', contact: '9171112222', status: 'Active', role: 'Agent', team: 'Team E' }
  ];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Mabilin Martin', email: 'mommypropertyfinder@gmail.com', phone: '9649080029', pin: '1234', status: 'active' },
    { id: 'U011', name: 'Erwin Baguioan', email: 'irwindgonzales6@gmail.com', phone: '9171112222', pin: '5678', status: 'active' },
    { id: 'U999', name: 'Unmapped Account', email: 'unmapped@test.com', phone: '9990001111', pin: '9999', status: 'active' }
  ];
  const leadsDb = [
    { id: 'LP-TEST-1207', name: 'CRM LP TEST 1207', agent: 'Cynthia Martin', originalAgent: 'Cynthia Martin', stage: 'Inquiry Stage', db_created_at: '2026-12-07T00:00:00Z' },
    { id: 'L-CYN-OLD2', name: 'Legacy Lead 2', agent: 'Cynthia Martin', originalAgent: 'Cynthia Martin', stage: 'Closed Sales', db_created_at: '2026-12-02T00:00:00Z' },
    { id: 'L-ERW-1', name: 'Erwin Lead', agent: 'Erwin Baguioan', originalAgent: 'Erwin Baguioan', stage: 'Inquiry Stage', db_created_at: '2026-12-03T00:00:00Z' }
  ];
  const aftersalesDb = [
    { _sheet_row: 1, id: 'AS-CYN', leadId: 'L-CYN-EXISTING', buyerName: 'Buyer Cyn', agent: 'Cynthia Martin', clientReferenceCode: 'REF-CYN' },
    { _sheet_row: 2, id: 'AS-ERW', leadId: 'L-ERW-9', buyerName: 'Erwin Buyer', agent: 'Erwin Baguioan', clientReferenceCode: 'REF-ERW' }
  ];

  // Unit check: resolveAccountToCanonicalAgent + Landing Page resolveCanonicalAgent (Agents only)
  const resolved = agentIdentity.resolveAccountToCanonicalAgent(agentAccounts[0], masterAgents, []);
  assert.equal(resolved.ok, true);
  assert.equal(resolved.matchMethod, 'phone');
  assert.equal(resolved.canonicalAgent.name, 'Cynthia Martin');
  assert.equal(resolved.canonicalAgent.email, 'martincynthia9210@gmail.com');

  const cynthiaSource = lp.LANDING_PAGE_SOURCE_REGISTRY.find(s => s.key === 'cynthia-leads');
  const lpRes = lp.resolveCanonicalAgent(cynthiaSource, masterAgents, []);
  assert.equal(lpRes.ok, true);
  assert.equal(lpRes.name, 'Cynthia Martin');
  assert.equal(lpRes.email, 'martincynthia9210@gmail.com');

  const persistedLinks = [];
  const observedUrls = [];
  global.fetch = async (url, opts) => {
    const u = String(url);
    observedUrls.push(u);
    const jsonRes = (data, rangeTotal) => ({
      ok: true,
      status: 200,
      headers: { get: (h) => (String(h).toLowerCase() === 'content-range' && rangeTotal !== undefined ? `0-0/${rangeTotal}` : null) },
      text: async () => JSON.stringify(data)
    });
    if (u.includes('docs.google.com/spreadsheets') && u.includes('sheet=Buyers')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => 'google.visualization.Query.setResponse(' + JSON.stringify({
          status: 'ok',
          table: {
            cols: [{ label: 'ClientReferenceCode' }, { label: 'AccountStatus' }],
            rows: [{ c: [{ v: 'REF-CYN' }, { v: 'ACTIVE' }] }, { c: [{ v: 'REF-ERW' }, { v: 'ACTIVE' }] }]
          }
        }) + ');'
      };
    }
    if (u.includes('/rest/v1/Admin_Accounts?')) return jsonRes([]);
    if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
    if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
    if (u.includes('/rest/v1/Project%20Models?')) return jsonRes([]);
    if (u.includes('/rest/v1/Facebook_Post_Log') && opts && opts.method === 'POST') {
      const body = JSON.parse(opts.body);
      persistedLinks.push(JSON.parse(body[0].submission));
      return jsonRes([]);
    }
    if (u.includes('/rest/v1/Aftersales_Tracker?')) {
      const m = u.match(/agent=ilike\.([^&]+)/);
      const ag = m ? decodeURIComponent(m[1]).toLowerCase() : '';
      return jsonRes(ag ? aftersalesDb.filter(r => r.agent.toLowerCase() === ag) : aftersalesDb);
    }
    if (u.includes('/rest/v1/GMerged_Leads?')) {
      const m = u.match(/agent=ilike\.([^&]+)/);
      const ag = m ? decodeURIComponent(m[1]).toLowerCase() : '';
      const filtered = ag ? leadsDb.filter(r => r.agent.toLowerCase() === ag) : leadsDb;
      return jsonRes(filtered, filtered.length);
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const rpc = require('../api/rpc.js');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // 1. Unresolved Agent_Accounts login fails closed!
    const badLogin = await invoke('loginWithPin', 'unmapped@test.com', '9999');
    assert.equal(badLogin.ok, false);
    assert.match(badLogin.error, /Unable to resolve your Agent account/i);

    // 2. Cynthia logs in via Agent_Accounts -> resolves to canonical Agents record ('Cynthia Martin') in session
    const loginRes = await invoke('loginWithPin', 'mommypropertyfinder@gmail.com', '1234');
    assert.equal(loginRes.ok, true);
    assert.equal(loginRes.canonicalAgent.name, 'Cynthia Martin');
    assert.equal(loginRes.canonicalAgent.email, 'martincynthia9210@gmail.com');
    const cynthiaTok = loginRes.calendarToken;

    // 3. Leads page uses single canonical filter agent=ilike.cynthia%20martin (NO alias OR query!)
    const page = await invoke('getAgentLeadsPageForSession', cynthiaTok, { page: 1, pageSize: 30 });
    assert.equal(page.ok, true);
    assert.deepEqual(page.data.map(l => l.id).sort(), ['L-CYN-OLD2', 'LP-TEST-1207']);
    assert.equal(page.data.some(l => l.id === 'L-ERW-1'), false);

    // 4. Aftersales & Eligible Leads scoped strictly to canonical Cynthia Martin
    const asList = await invoke('getMyAftersalesCases', 'mommypropertyfinder@gmail.com', 'Agent', {});
    assert.equal(asList.ok, true);
    assert.deepEqual(asList.data.map(c => c.id), ['AS-CYN']);

    const asElig = await invoke('getEligibleLeadsForAftersales', cynthiaTok);
    assert.equal(asElig.ok, true);
    assert.deepEqual(asElig.data.map(l => l.id), ['L-CYN-OLD2']);

    // 5. Verify zero malformed or=(agent.ilike / and=(or= PostgREST logic tree queries
    assert.equal(observedUrls.some(u => u.includes('or=(agent.ilike') || u.includes('and=(or=')), false);
    assert.ok(persistedLinks.some(l => l.accountId === 'U010' && l.canonicalAgentEmail === 'martincynthia9210@gmail.com'));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Recruitment Tab: separate Recruitment_Leads storage, duplicate protection, and Agent-scoped access', async () => {
  const recruitment = require('../lib/recruitment');
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };

  process.env.SUPABASE_URL = 'https://sb.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-test-service-key-recruitment';

  const masterAgents = [
    { _sheet_row: 1, name: 'Leniza Pasion', email: 'lenizapasion51@gmail.com', status: 'Active - Old', role: 'Sales Agent' },
    { _sheet_row: 2, name: 'Sheila Mae Fajutagana', email: 'sheilamaefajutagana09@gmail.com', status: 'Active - Old', role: 'Sales Agent' }
  ];
  const agentAccounts = [
    { id: 'U004', name: 'Leniza Flores Pasion', email: 'lenizapasion51@gmail.com', phone: '9177179863', pin: '1234', status: 'active' },
    { id: 'U005', name: 'Sheila Mae Fajutagana', email: 'sheilamaefajutagana09@gmail.com', phone: '9151082974', pin: '5678', status: 'active' }
  ];
  const adminAccounts = [
    { id: 'AD-1', name: 'Boss Admin', email: 'admin@test.com', pin: '2222', role: 'Admin', status: 'active' }
  ];

  const recruitmentDb = [];
  const gmergedWrites = [];

  // 1. Unit check: syncRecruitmentSources writes ONLY to Recruitment_Leads and deduplicates by createRequestId
  const lenizaSource = recruitment.RECRUITMENT_SOURCE_REGISTRY.find(s => s.key === 'recruit-leniza');
  const deps = {
    sbSelectAll: async (tbl) => (tbl === 'Agents' ? masterAgents : (tbl === 'Recruitment_Leads' ? recruitmentDb : [])),
    sbFetch: async (path, opts) => {
      if (path.startsWith('GMerged_Leads')) gmergedWrites.push(path);
      if (path.startsWith('Recruitment_Leads') && opts && opts.method === 'POST') recruitmentDb.push(...opts.body);
      return [];
    },
    fetchSheetTab: async () => ({
      headers: ['Timestamp', 'Applicant Name', 'Email', 'Mobile'],
      rows: [
        ['12/7/2026 10:00', 'Juan Applicant', 'juan@test.com', ''], // Phone optional -> valid
        ['12/7/2026 10:05', 'Incomplete NoEmail', '', '09171112222'] // Missing email -> skipped
      ]
    })
  };
  const sync1 = await recruitment.syncRecruitmentSources(deps, { registry: [lenizaSource] });
  assert.equal(sync1.inserted, 1);
  assert.equal(sync1.skippedIncomplete, 1);
  assert.equal(gmergedWrites.length, 0);
  assert.equal(recruitmentDb[0].assignedAgent, 'Leniza Pasion');
  assert.equal(recruitmentDb[0].phone, '');

  // Second run skips duplicate
  const sync2 = await recruitment.syncRecruitmentSources(deps, { registry: [lenizaSource] });
  assert.equal(sync2.inserted, 0);
  assert.equal(sync2.skippedDuplicates, 1);

  // Add a Sheila record to verify Agent-scoped isolation
  recruitmentDb.push({
    _sheet_row: 99,
    id: 'REC-SHEILA-1',
    name: 'Maria Applicant',
    email: 'maria@test.com',
    phone: '09181234567',
    assignedAgent: 'Sheila Mae Fajutagana',
    recruitmentSource: 'Sheila - Recruitment',
    dateSubmitted: '2026-12-07',
    status: 'New',
    importedAt: '2026-12-07T04:00:00Z',
    createRequestId: 'recruitment-import:sheila:1'
  });

  global.fetch = async (url) => {
    const u = String(url);
    const jsonRes = (data) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(data) });
    if (u.includes('/rest/v1/Admin_Accounts?')) return jsonRes(adminAccounts);
    if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
    if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
    if (u.includes('/rest/v1/Recruitment_Leads?')) {
      const m = u.match(/assignedAgent=ilike\.([^&]+)/);
      const ag = m ? decodeURIComponent(m[1]).toLowerCase() : '';
      return jsonRes(ag ? recruitmentDb.filter(r => r.assignedAgent.toLowerCase() === ag) : recruitmentDb);
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const rpc = require('../api/rpc.js');
    const invoke = (method, ...args) => new Promise(resolve => {
      rpc({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const lenizaTok = (await invoke('loginWithPin', 'lenizapasion51@gmail.com', '1234')).calendarToken;
    const adminTok = (await invoke('loginWithPin', 'admin@test.com', '2222')).calendarToken;

    // Agent sees ONLY own recruitment records, even if opts.agent spoofed
    const lenRecs = await invoke('getRecruitmentRecordsForSession', lenizaTok, { agent: 'Sheila Mae Fajutagana' });
    assert.equal(lenRecs.ok, true);
    assert.deepEqual(lenRecs.data.map(r => r.id), [recruitmentDb[0].id]);

    // Admin sees ALL recruitment records
    const admRecs = await invoke('getRecruitmentRecordsForSession', adminTok, {});
    assert.equal(admRecs.ok, true);
    assert.equal(admRecs.data.length, 2);

    // IT can Save & Enable a RECRUITMENT source in Landing Page Monitor, and it routes to Recruitment_Leads (never GMerged_Leads)
    const itAccounts = [{ id: 'AD-IT', name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'active' }];
    const prevFetch2 = global.fetch;
    const savedConfigs = [];
    global.fetch = async (url, opts) => {
      const u = String(url);
      const method = String((opts && opts.method) || 'GET').toUpperCase();
      const jsonRes = (data) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(data) });
      if (u.includes('/rest/v1/Admin_Accounts?')) return jsonRes(itAccounts);
      if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
      if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Facebook_Post_Log') && method === 'POST') {
        const body = JSON.parse(opts.body);
        savedConfigs.push(JSON.parse(body[0].submission));
        return jsonRes([]);
      }
      if (u.includes('/rest/v1/Facebook_Post_Log')) return jsonRes([]);
      return jsonRes([]);
    };
    const itTok = (await invoke('loginWithPin', 'it@test.com', '3333')).calendarToken;
    const saveRec = await invoke('saveLandingPageSource', itTok, {
      mode: 'save_and_enable',
      family: 'RECRUITMENT',
      ownershipType: 'AGENT',
      canonicalAgentEmail: 'lenizapasion51@gmail.com',
      label: 'Leniza Custom Recruitment',
      spreadsheetUrlOrId: '196sivh0MOzMVgVN6Kefhk5DKH-dKxNkD9JUDEHcDM5M',
      gid: 548915551,
      headerMap: { name: 'Applicant Name', email: 'Email', contact: 'Mobile' }
    });
    assert.equal(saveRec.ok, true);
    assert.equal(saveRec.source.family, 'RECRUITMENT');
    assert.equal(saveRec.source.enabled, true);
    assert.equal(saveRec.source.excluded, false);
    assert.equal(saveRec.source.status, 'VERIFIED_ENABLED');
    assert.equal(savedConfigs[0].family, 'RECRUITMENT');
    global.fetch = prevFetch2;
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Guided 7-Step Add/Edit Landing Page Source Modal', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');

  // All 7 steps exist in sequential order
  const stepTitles = [
    'Step 1 — Connect Google Sheet',
    'Step 2 — Select Source Tab',
    'Step 3 — Source Details',
    'Step 4 — Select Agent',
    'Step 5 — Map Required Fields',
    'Step 6 — Preview',
    'Step 7 — Save Source'
  ];
  let prevIdx = -1;
  for (const title of stepTitles) {
    const idx = indexHtml.indexOf(title);
    assert.ok(idx > prevIdx, `Expected "${title}" in sequential order`);
    prevIdx = idx;
  }

  // Advanced section hides manual spreadsheetId, gid, and tabName inside <details>
  assert.match(indexHtml, /<details class="lp-advanced-details" id="it-lp-advanced-details">/);
  assert.match(indexHtml, /id="it-lp-adv-spreadsheet-id"/);
  assert.match(indexHtml, /id="it-lp-add-gid"/);
  assert.match(indexHtml, /id="it-lp-add-tab"/);

  // Only Name, Email, and Phone/Contact (Optional) exist in Step 5 mapping
  assert.match(indexHtml, /id="it-lp-map-name-wrap"/);
  assert.match(indexHtml, /id="it-lp-map-email-wrap"/);
  assert.match(indexHtml, /id="it-lp-map-contact-wrap"/);
  assert.doesNotMatch(indexHtml, /id="it-lp-map-(timestamp|budget|location|property|notes)-wrap"/);

  // Stepper logic skips Step 4 when Ownership Type !== AGENT and gates Save & Enable
  assert.match(jsHtml, /own === 'AGENT' \? \[1, 2, 3, 4, 5, 6, 7\] : \[1, 2, 3, 5, 6, 7\]/);
  assert.match(jsHtml, /goItLpStep_\(own === 'AGENT' \? 4 : 5\)/);
  assert.match(jsHtml, /function refreshItLpStepButtons_\(\)/);

  // Step 3 grid alignment & collapsible family sections
  const stylesHtml = fs.readFileSync(path.join(__dirname, '../Styles.html'), 'utf8');
  assert.match(stylesHtml, /\.lp-modal-body \.gfb-form-grid \{ align-items: stretch; \}/);
  assert.match(stylesHtml, /\.lp-group-toggle\b/);
  assert.match(stylesHtml, /\.lp-group-chevron\b/);
  assert.match(jsHtml, /IT_LP_GROUP_DEFAULTS_\s*=\s*\{\s*LEADS_LANDING_PAGE:\s*true,\s*ALARA:\s*false,\s*SAVIA:\s*false,\s*RECRUITMENT:\s*false\s*\}/);
  assert.match(jsHtml, /function toggleItLpGroup_\(family\)/);
  assert.match(jsHtml, /aria-expanded="/);
  assert.match(jsHtml, /crm_it_lp_group_open_v1/);
});

test('Database Mirror Cancel Sync: cooperative stop, resume, idempotency, stale recovery, and IT-only guard', async () => {
  const dbPageHtml = fs.readFileSync(path.join(__dirname, '../modules/analytics-storage/DatabaseStoragePage.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(dbPageHtml, /id="it-btn-cancel-sync"/);
  assert.match(dbPageHtml, /id="it-mirror-cancel-modal"/);
  assert.match(dbPageHtml, /Cancel the current database sync\?/);
  assert.match(dbPageHtml, /Keep Syncing/);
  assert.match(jsHtml, /function confirmItCancelSync_\(\)/);
  assert.match(jsHtml, /cancelBackupMirror/);

  // Build 30 GMerged_Leads rows (> 1 PAGE_SIZE of 25) + 1 row in Admin_Accounts
  const leads = Array.from({ length: 30 }, (_, i) => ({
    id: `L-${String(i + 1).padStart(3, '0')}`,
    name: `Lead ${i + 1}`,
    db_updated_at: `2026-12-01T00:00:${String(i).padStart(2, '0')}.000Z`,
    db_created_at: `2026-12-01T00:00:${String(i).padStart(2, '0')}.000Z`
  }));
  const admins = [{
    id: 'AD-1',
    name: 'Admin 1',
    username: 'admin1',
    email: 'admin1@test.com',
    phone: '09170000000',
    pin: '1111',
    role: 'Admin',
    status: 'active',
    createdAt: '2026-12-01T00:00:00Z',
    db_updated_at: '2026-12-01T00:00:00Z',
    db_created_at: '2026-12-01T00:00:00Z'
  }];
  const tables = [
    { name: 'GMerged_Leads', pk: 'id', group: 'required' },
    { name: 'Admin_Accounts', pk: 'id', group: 'required' }
  ];

  // Shared mock bridge & destination sheet
  let lockOwner = null;
  let state = { latest: {}, windows: {}, checkpoints: {}, tableCheckpoints: {}, tableReports: {}, verified: null };
  const sheetRows = { GMerged_Leads: new Map(), Admin_Accounts: new Map() };
  let cancelFlag = false;
  let readCalls = [];

  const call = async (action, payload) => {
    if (action === 'mirrorControl') {
      if (payload.op === 'status') return { ok: true, op: 'status', owner: payload.owner, spreadsheetId: payload.backupSpreadsheetId, state: JSON.parse(JSON.stringify(state)) };
      if (payload.op === 'claim') {
        if (lockOwner && lockOwner !== payload.owner) throw Object.assign(Error('Mirror busy'), { busy: true });
        lockOwner = payload.owner;
        return { ok: true, op: 'claim', owner: payload.owner, spreadsheetId: payload.backupSpreadsheetId, now: '2026-12-07T06:00:00.000Z', state: JSON.parse(JSON.stringify(state)) };
      }
      if (payload.op === 'save') {
        if (lockOwner !== payload.owner) throw Error('Not lock owner');
        state = JSON.parse(JSON.stringify(payload.state));
        return { ok: true, op: 'save', owner: payload.owner, revision: payload.revision, spreadsheetId: payload.backupSpreadsheetId };
      }
      if (payload.op === 'release') {
        if (lockOwner === payload.owner) lockOwner = null;
        return { ok: true, op: 'release', owner: payload.owner, spreadsheetId: payload.backupSpreadsheetId };
      }
    }
    if (action === 'mirrorUpsertRows') {
      const results = payload.tables.map((t) => {
        const destMap = sheetRows[t.name];
        let inserted = 0, updated = 0, unchanged = 0;
        for (const r of t.rows) {
          const k = r[t.pk];
          if (!destMap.has(k)) { destMap.set(k, r); inserted++; }
          else if (JSON.stringify(destMap.get(k)) !== JSON.stringify(r)) { destMap.set(k, r); updated++; }
          else unchanged++;
        }
        return { tableName: t.name, sheetName: t.name, spreadsheetId: payload.backupSpreadsheetId, inputRows: t.rows.length, inserted, updated, unchanged, rejected: 0, errors: [] };
      });
      return { ok: true, runId: payload.runId, batchId: payload.batchId, spreadsheetId: payload.backupSpreadsheetId, results };
    }
    throw Error('Unexpected action ' + action);
  };

  const read = async (pathAndQuery) => {
    readCalls.push(pathAndQuery);
    const [tbl, qs] = pathAndQuery.split('?');
    const src = tbl === 'GMerged_Leads' ? leads : admins;
    const params = new URLSearchParams(qs);
    if (params.get('select') === 'id' && params.get('or')?.includes('is.null')) return [];
    if (params.get('select') === 'id' && params.get('id')?.startsWith('in.(')) {
      const ids = params.get('id').slice(4, -1).split(',').map(s => s.replace(/^"|"$/g, ''));
      return { data: ids.map(id => ({ id })), contentRange: `0-${ids.length - 1}/${ids.length}` };
    }
    if (params.get('db_updated_at') === 'is.null') return [];
    let rows = src.slice();
    const orStr = params.get('or');
    if (orStr) {
      const m = orStr.match(/db_updated_at\.gt\."([^"]+)"/);
      if (m) rows = rows.filter(r => r.db_updated_at > m[1]);
    }
    const limit = Number(params.get('limit') || 25);
    return rows.slice(0, limit);
  };

  // 9. Cancel while idle returns safe no-op
  const idleCancel = await mirror.cancelRun({ dest: 'SHEET-1', call, requestCancel: () => { cancelFlag = true; } });
  assert.equal(idleCancel.ok, true);
  assert.equal(idleCancel.status, 'IDLE');
  assert.equal(idleCancel.alreadyIdle, true);

  // 1-6 & 12. Start runWindow; request cancel during page 1 of GMerged_Leads
  // Page 1 (25 rows) completes and commits; Page 2 does NOT start; Admin_Accounts does NOT start.
  let pagesSeen = 0;
  const res1 = await mirror.runWindow({
    origin: 'manual',
    mode: 'delta',
    dest: 'SHEET-1',
    call: async (action, payload) => {
      const out = await call(action, payload);
      if (action === 'mirrorUpsertRows') {
        pagesSeen++;
        // Simulate IT clicking Cancel Sync mid-batch while lock is held!
        const midCancel = await mirror.cancelRun({ dest: 'SHEET-1', call, requestCancel: () => { cancelFlag = true; } });
        assert.equal(midCancel.status, 'CANCELLING');
        // 10. Repeated Cancel while CANCELLING is idempotent
        const midCancel2 = await mirror.cancelRun({ dest: 'SHEET-1', call, requestCancel: () => { cancelFlag = true; } });
        assert.equal(midCancel2.status, 'CANCELLING');
      }
      return out;
    },
    read,
    tables,
    maxPages: 6,
    isCancelled: () => cancelFlag,
    clearCancelled: () => { cancelFlag = false; }
  });

  assert.equal(res1.ok, true);
  assert.equal(res1.status, 'CANCELLED');
  assert.equal(res1.cancelled, true);
  assert.equal(pagesSeen, 1, 'Only batch 1 should run; next page must not start');
  assert.equal(lockOwner, null, 'Lock/lease must be released after cancellation');
  assert.equal(sheetRows.GMerged_Leads.size, 25, '25 completed rows must remain preserved');
  assert.equal(sheetRows.Admin_Accounts.size, 0, 'Other tables must not start after cancellation');

  // 10b. Repeated Cancel after CANCELLED returns safe IDLE no-op
  const postCancel = await mirror.cancelRun({ dest: 'SHEET-1', call });
  assert.equal(postCancel.ok, true);
  assert.equal(postCancel.status, 'IDLE');

  // 7 & 8. Resume continues from last checkpoint without duplicates
  const res2 = await mirror.runWindow({
    origin: 'manual',
    mode: 'delta',
    dest: 'SHEET-1',
    call,
    read,
    tables,
    maxPages: 10,
    isCancelled: () => cancelFlag,
    clearCancelled: () => { cancelFlag = false; }
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.done, true);
  assert.equal(res2.status, 'SUCCESS');
  assert.equal(sheetRows.GMerged_Leads.size, 30, 'All 30 rows synced after resume');
  assert.equal(sheetRows.Admin_Accounts.size, 1, 'Admin_Accounts synced after resume');
  assert.equal(res2.counts.inserted, 31, 'Cumulative run counts 30+1 without re-inserting duplicates');

  // 11. Stale RUNNING/STARTED state is recoverable
  const staleTs = new Date(Date.now() - 200000).toISOString();
  const monitored = mirror.monitor({
    verified: null,
    latest: {
      manual: { runId: 'RUN-STALE', status: 'STARTED', timestamp: staleTs, currentTable: 'GMerged_Leads' },
      automatic: null
    },
    tableReports: {
      GMerged_Leads: { table: 'GMerged_Leads', status: 'STARTED' }
    }
  });
  assert.equal(monitored.manual.status, 'CANCELLED');
  assert.equal(monitored.manual.staleRecovered, true);
  assert.equal(monitored.tableReports.GMerged_Leads.status, 'CANCELLED');

  // IT-only RPC guard on cancelBackupMirror
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  const prevFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    const jsonRes = (data) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(data) });
    if (u.includes('/rest/v1/Admin_Accounts?')) {
      return jsonRes([{ id: 'AD-1', name: 'Admin', email: 'admin@test.com', pin: '1111', role: 'Admin', status: 'active' }]);
    }
    return jsonRes([]);
  };
  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = async (method, args) => {
      let out;
      await handler({ method: 'POST', body: { method, args } }, { status: () => ({ json: (d) => { out = d; } }) });
      return out.result;
    };
    const admTok = (await callRpc('loginWithPin', ['admin@test.com', '1111'])).calendarToken;
    const denied = await callRpc('cancelBackupMirror', [admTok]);
    assert.equal(denied.ok, false);
    assert.match(denied.error, /Restricted to IT/i);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Recruitment Source Sync Status: Sheila 3 rows (3 new -> 0 new), Leniza isolated, and error persistence', async () => {
  const recruitment = require('../lib/recruitment.js');
  const masterAgents = [
    { name: 'Leniza Pasion', email: 'lenizapasion51@gmail.com', status: 'Active', role: 'Agent', team: 'Team A' },
    { name: 'Sheila Mae Fajutagana', email: 'sheilafajutagana@gmail.com', status: 'Active', role: 'Agent', team: 'Team A' }
  ];
  const recruitmentLeadsDb = [];
  const fbLog = [];

  const sbSelectAll = async (table, qs = '') => {
    if (table === 'Agents') return masterAgents;
    if (table === 'Recruitment_Leads') return recruitmentLeadsDb.slice();
    if (table === 'Facebook_Post_Log') {
      if (qs.includes('landing-page-sync-state')) {
        return fbLog.filter(r => String(r.submission || '').includes('landing-page-sync-state')).slice(-1);
      }
      return fbLog.slice();
    }
    return [];
  };
  const sbFetch = async (pathAndQuery, opts = {}) => {
    const method = String(opts.method || 'GET').toUpperCase();
    const tbl = pathAndQuery.split('?')[0];
    if (tbl === 'Recruitment_Leads' && method === 'POST') {
      const rows = Array.isArray(opts.body) ? opts.body : [opts.body];
      rows.forEach(r => recruitmentLeadsDb.push(r));
      return [];
    }
    if (tbl === 'Facebook_Post_Log' && method === 'POST') {
      const rows = Array.isArray(opts.body) ? opts.body : [opts.body];
      rows.forEach(r => fbLog.push(r));
      return [];
    }
    if (tbl === 'Facebook_Post_Log' && method === 'PATCH') {
      const m = pathAndQuery.match(/_sheet_row=eq\.(\d+)/);
      const id = m ? Number(m[1]) : null;
      const target = fbLog.find(r => r._sheet_row === id);
      if (target) Object.assign(target, opts.body);
      return [];
    }
    return [];
  };

  const registry = [
    {
      key: 'recruitment-1',
      family: 'RECRUITMENT',
      enabled: true,
      assignedAgent: 'Leniza Pasion',
      label: 'Leniza Recruitment',
      spreadsheetId: '196sivh0MOzMVgVN6Kefhk5DKH-dKxNkD9JUDEHcDM5M',
      gid: 548915551,
      headerMap: { name: 'Name', email: 'Email', contact: 'Phone' }
    },
    {
      key: 'recruitment-2',
      family: 'RECRUITMENT',
      enabled: true,
      assignedAgent: 'Sheila Mae Fajutagana',
      label: 'Sheila Recruitment',
      spreadsheetId: '1lEpMAxNnrpeYsPKMU1mpljxmK8onM5c4jXeAfRNV-fY',
      gid: 0,
      headerMap: { name: 'Name', email: 'Email', contact: 'Phone' }
    }
  ];

  const sheilaSheet = {
    headers: ['Name', 'Email', 'Phone'],
    rows: [
      ['Applicant 1', 'app1@test.com', '09170000001'],
      ['Applicant 2', 'app2@test.com', '09170000002'],
      ['Applicant 3', 'app3@test.com', '09170000003']
    ]
  };
  const lenizaSheet = {
    headers: ['Name', 'Email', 'Phone'],
    rows: [
      ['Len Applicant 1', 'len1@test.com', '09180000001'],
      ['Len Applicant 2', 'len2@test.com', '09180000002']
    ]
  };
  const fetchSheetTab = async (sid) => {
    if (sid === '1lEpMAxNnrpeYsPKMU1mpljxmK8onM5c4jXeAfRNV-fY') return sheilaSheet;
    if (sid === '196sivh0MOzMVgVN6Kefhk5DKH-dKxNkD9JUDEHcDM5M') return lenizaSheet;
    throw new Error('Unexpected sheet ' + sid);
  };

  // 1. Sync Sheila only -> 3 processed, 3 inserted, Leniza untouched
  const rep1 = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch, fetchSheetTab }, { registry, sourceKey: 'recruitment-2' });
  assert.equal(rep1.sourcesSynced, 1);
  assert.equal(rep1.inserted, 3);
  const state1 = JSON.parse(fbLog.at(-1).submission);
  assert.equal(state1.sources['recruitment-2'].processed, 3);
  assert.equal(state1.sources['recruitment-2'].inserted, 3);
  assert.ok(state1.sources['recruitment-2'].lastSuccessAt);
  assert.equal(state1.sources['recruitment-1'], undefined, 'Leniza status must remain isolated');

  // 2. Second sync of Sheila with same 3 rows -> 3 processed, 0 inserted
  const rep2 = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch, fetchSheetTab }, { registry, sourceKey: 'recruitment-2' });
  assert.equal(rep2.inserted, 0);
  const state2 = JSON.parse(fbLog.at(-1).submission);
  assert.equal(state2.sources['recruitment-2'].processed, 3);
  assert.equal(state2.sources['recruitment-2'].inserted, 0);
  assert.ok(state2.sources['recruitment-2'].lastSuccessAt);

  // 3. Sync Leniza -> 2 processed, 2 inserted, Sheila still 3 (0 new)
  const rep3 = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch, fetchSheetTab }, { registry, sourceKey: 'recruitment-1' });
  assert.equal(rep3.inserted, 2);
  const state3 = JSON.parse(fbLog.at(-1).submission);
  assert.equal(state3.sources['recruitment-1'].processed, 2);
  assert.equal(state3.sources['recruitment-1'].inserted, 2);
  assert.equal(state3.sources['recruitment-2'].processed, 3);
  assert.equal(state3.sources['recruitment-2'].inserted, 0);

  // 4. Error during Sheila sync preserves lastSuccessAt, records lastAttemptAt & error
  const failFetch = async () => { throw new Error('Sheet HTTP 500'); };
  const repErr = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch, fetchSheetTab: failFetch }, { registry, sourceKey: 'recruitment-2' });
  assert.equal(repErr.errors, 1);
  const stateErr = JSON.parse(fbLog.at(-1).submission);
  assert.equal(stateErr.sources['recruitment-2'].errors, 1);
  assert.match(stateErr.sources['recruitment-2'].error, /Sheet HTTP 500/);
  assert.ok(stateErr.sources['recruitment-2'].lastAttemptAt);
  assert.ok(stateErr.sources['recruitment-2'].lastSuccessAt);
});

test('Facebook Pages Plain-Language UI & Auto-Hide Completed Import Banner', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  const stylesHtml = fs.readFileSync(path.join(__dirname, '../Styles.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');

  // Only 2 primary actions in toolbar; global Verify/Update/More/Previous Import Result removed
  assert.doesNotMatch(indexHtml, /id="gfb-view-last-backfill-btn"/);
  assert.doesNotMatch(indexHtml, /id="gfb-verify-all-btn"/);
  assert.doesNotMatch(indexHtml, /id="gfb-refresh-tokens-btn"/);
  assert.doesNotMatch(indexHtml, /id="gfb-fix-access-btn"/);
  assert.doesNotMatch(indexHtml, /id="gfb-more-menu-btn"/);
  assert.doesNotMatch(indexHtml, /Check All Page Connections/);
  assert.doesNotMatch(indexHtml, /id="gfb-prev-import-details"/);
  assert.match(indexHtml, /id="gfb-backfill-btn"[^>]*>Sync Messenger Contacts<\/button>/);
  assert.match(indexHtml, /id="gfb-add-menu-btn"[^>]*>\+ Add Facebook Page/);

  // Auto-hide 15s & plain-language progress/summary labels
  assert.match(indexHtml, /id="gfb-bf-hide-btn"/);
  assert.match(stylesHtml, /\.it-sync-progress-card\.is-fading-out\b/);
  assert.match(stylesHtml, /\.gfb-row-needs-fix\b/);
  assert.match(jsHtml, /function scheduleGfbBackfillAutoHide_\(st, extra\)/);
  assert.match(jsHtml, /hideGfbBackfillCard_\(\);\s*\}, 15000\);/);
  assert.match(jsHtml, /function isGfbCompletedState_\(st, extra\)/);
  assert.match(jsHtml, /status === 'ERROR' \|\| status === 'PAUSED' \|\| status === 'CANCELLED' \|\| status === 'RUNNING'/);
  assert.match(jsHtml, /Syncing Messenger Contacts/);
  assert.match(jsHtml, /Messenger Contact Sync Completed/);
  assert.match(jsHtml, /Checking connected Pages/);
  assert.match(jsHtml, /Pages Checked:/);
  assert.match(jsHtml, /Existing Leads Updated:/);
  assert.match(jsHtml, /Duplicates Avoided:/);
  assert.match(jsHtml, /Ready:/);
  assert.match(jsHtml, /Needs Fix:/);

  // Single Status column (6 columns total), contextual Reconnect/Fix only when needed, no Check Connection button
  assert.match(indexHtml, /<th>Facebook Page<\/th>\s*<th>Page ID<\/th>\s*<th>Status<\/th>\s*<th>Assigned Agents<\/th>\s*<th>Actions<\/th>/);
  assert.doesNotMatch(indexHtml, /<th>Page Access<\/th>/);
  assert.doesNotMatch(indexHtml, /<th>Live Messenger Capture<\/th>/);
  assert.doesNotMatch(jsHtml, /Check Connection<\/button>/);
  assert.match(jsHtml, /statusLabel = isDisabled \? 'Disabled' : \(isSyncing \? 'Syncing' : \(hasIssue \? 'Needs Fix' : 'Ready'\)\)/);
  assert.match(jsHtml, /statusTone = statusLabel === 'Ready' \? 'green' : \(statusLabel === 'Syncing' \? 'blue' : \(statusLabel === 'Needs Fix' \? 'red' : 'gray'\)\)/);
  assert.match(jsHtml, /tokHealth === 'Expiring Soon'/);
  assert.match(jsHtml, /gfb-row-needs-fix/);
  assert.match(jsHtml, /class="gfb-row-detail-row /);
  assert.match(jsHtml, /class="gfb-row-detail-panel"/);
  assert.match(stylesHtml, /\.gfb-row-detail-row/);
  assert.match(stylesHtml, /\.gfb-row-detail-panel/);
  assert.match(jsHtml, /Contact Sync Stats/);
  assert.match(jsHtml, /Technical Details/);
  assert.match(jsHtml, /class="gfb-row-toggle"/);
  assert.match(jsHtml, /function toggleGfbRowDetail_\(btn, detailId\)/);
  assert.match(jsHtml, /function isGfbVerifyResultReady_\(res\)/);
  assert.match(indexHtml, /id="gfb-fix-all-btn"[^>]*hidden/);
  assert.match(indexHtml, /id="gfb-fix-all-progress-card"/);
  assert.match(jsHtml, /function runItFixAllFbPages\(\)/);
  assert.match(jsHtml, /function repairSingleFbPage_\(pageObj, callback\)/);
  assert.match(jsHtml, /Fixing Facebook Pages/);
  assert.match(jsHtml, /Facebook Page setup completed/);
  assert.match(jsHtml, /startGfbAutoRefreshPolling_\(\)/);
  assert.match(jsHtml, /loadGlobalFbPages_\(true\)/);
  assert.match(jsHtml, /eligible \(/);
});

test('Messenger Lead Capture: progressive enrichment, Page->Agent assignment, error classification, webhook, backfill, and GMerged_Leads mirror', async () => {
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED,
    FACEBOOK_PAGES_JSON: process.env.FACEBOOK_PAGES_JSON
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  process.env.FACEBOOK_PAGES_JSON = JSON.stringify([
    { id: '111000111', name: 'Cynthia Page', accessToken: 'tok_cynthia', agentEmails: ['cynthia@test.com'], status: 'active' },
    { id: '222000222', name: 'Shared Page', accessToken: 'tok_shared', agentEmails: [], status: 'active' }
  ]);

  const masterAgents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', status: 'Active', role: 'Agent', team: 'Team A' }
  ];
  const agentAccounts = [
    { id: 'AG-1', name: 'Cynthia Martin', email: 'cynthia@test.com', pin: '1234', role: 'Agent', status: 'active' }
  ];
  const itAccounts = [
    { id: 'AD-IT', name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'active' }
  ];
  const gmergedLeadsDb = [];
  const fbLog = [];
  const adminAccountsWrites = [];

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });

    if (u.startsWith('https://graph.facebook.com/')) {
      if (u.includes('/subscribed_apps')) return jsonRes({ data: [{ id: 'app1' }] });
      if (u.includes('111000111?fields=')) return jsonRes({ id: '111000111', name: 'Cynthia Page' });
      if (u.includes('222000222?fields=')) return jsonRes({ id: '222000222', name: 'Shared Page' });
      if (u.includes('999888777?fields=')) return jsonRes({ name: 'Maria Santos' });
      if (u.includes('111000111/conversations')) {
        return jsonRes({
          data: [
            {
              id: 't_hist_1',
              participants: { data: [{ id: '111000111', name: 'Cynthia Page' }, { id: '5550001', name: 'Juan Cruz' }] },
              messages: { data: [{ id: 'm1', from: { id: '5550001', name: 'Juan Cruz' }, created_time: '2026-12-07T01:00:00Z', message: 'Call me 09171234567' }] }
            },
            {
              id: 't_hist_err',
              participants: { data: [{ id: '111000111', name: 'Cynthia Page' }, { id: '5550002', name: 'Err User' }] },
              messages: { data: [{ id: 'm2', from: { id: '5550002', name: 'Err User' }, created_time: '2026-12-07T01:05:00Z', message: 'hi' }], paging: { next: 'https://graph.facebook.com/next', cursors: { after: 'cur1' } } }
            }
          ]
        });
      }
      if (u.includes('t_hist_err/messages')) {
        return jsonRes({ error: { message: 'Conversation inaccessible', code: 100 } }, 400);
      }
      if (u.includes('222000222/conversations')) {
        return jsonRes({
          data: [
            {
              id: 't_shared_1',
              participants: { data: [{ id: '222000222', name: 'Shared Page' }, { id: '6660001', name: 'Ana Reyes' }] },
              messages: { data: [{ id: 'm3', from: { id: '6660001', name: 'Ana Reyes' }, created_time: '2026-12-07T02:00:00Z', message: 'Email me ana@test.com' }] }
            }
          ]
        });
      }
      return jsonRes({ data: [] });
    }

    if (u.includes('/rest/v1/Admin_Accounts')) {
      if (method === 'POST' || method === 'PATCH') adminAccountsWrites.push(u);
      return jsonRes(itAccounts);
    }
    if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
    if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
    if (u.includes('/rest/v1/Facebook_Post_Log')) {
      if (method === 'POST') {
        const rows = JSON.parse(opts.body);
        (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
        return jsonRes([]);
      }
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const m = u.match(/_sheet_row=eq\.(\d+)/);
        const id = m ? Number(m[1]) : null;
        const target = fbLog.find(r => r._sheet_row === id);
        if (target) Object.assign(target, body);
        return jsonRes([]);
      }
      return jsonRes(fbLog.slice());
    }
    if (u.includes('/rest/v1/GMerged_Leads')) {
      if (method === 'POST') {
        const rows = JSON.parse(opts.body);
        (Array.isArray(rows) ? rows : [rows]).forEach(r => gmergedLeadsDb.push(Object.assign({}, r)));
        return jsonRes([]);
      }
      if (method === 'PATCH') {
        const patch = JSON.parse(opts.body);
        const m = u.match(/id=eq\.([^&]+)/);
        const id = m ? decodeURIComponent(m[1]) : '';
        const target = gmergedLeadsDb.find(r => r.id === id);
        if (target) Object.assign(target, patch);
        return jsonRes([]);
      }
      const reqM = u.match(/createRequestId=eq\.([^&]+)/);
      if (reqM) return jsonRes(gmergedLeadsDb.filter(r => r.createRequestId === decodeURIComponent(reqM[1])));
      const idM = u.match(/[?&]id=eq\.([^&]+)/);
      if (idM) return jsonRes(gmergedLeadsDb.filter(r => r.id === decodeURIComponent(idM[1])));
      const contactM = u.match(/contact=eq\.([^&]+)/);
      if (contactM) return jsonRes(gmergedLeadsDb.filter(r => r.contact === decodeURIComponent(contactM[1])));
      const emailM = u.match(/email=ilike\.([^&]+)/);
      if (emailM) return jsonRes(gmergedLeadsDb.filter(r => String(r.email || '').toLowerCase() === decodeURIComponent(emailM[1]).toLowerCase()));
      const likeM = u.match(/createRequestId=like\.([^&]+)/);
      if (likeM) {
        const pref = decodeURIComponent(likeM[1]).replace(/%$/, '');
        return jsonRes(gmergedLeadsDb.filter(r => String(r.createRequestId || '').startsWith(pref)));
      }
      return jsonRes([]);
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = (method, args) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // 1-4 & 10. Real-time Webhook progressive enrichment: Name only -> Phone -> Email = 1 lead (not 3)
    const wh1 = await handler.handleMessengerWebhookPayload_({
      object: 'page',
      entry: [{ id: '111000111', messaging: [{ sender: { id: '999888777' }, timestamp: 1733530000000, message: { mid: 'mid.1', text: 'Hello, interested in house' } }] }]
    });
    assert.equal(wh1.ok, true);
    assert.equal(wh1.leadsAffected, 1);
    assert.equal(gmergedLeadsDb.length, 1);
    assert.equal(gmergedLeadsDb[0].name, 'Maria Santos');
    assert.equal(gmergedLeadsDb[0].contact, '');
    assert.equal(gmergedLeadsDb[0].email, '');
    assert.equal(gmergedLeadsDb[0].agent, 'Cynthia Martin');
    assert.equal(gmergedLeadsDb[0].originalAgent, 'Cynthia Martin');

    // Message 2: Phone
    const wh2 = await handler.handleMessengerWebhookPayload_({
      object: 'page',
      entry: [{ id: '111000111', messaging: [{ sender: { id: '999888777' }, timestamp: 1733530005000, message: { mid: 'mid.2', text: 'My number is 09181112222' } }] }]
    });
    assert.equal(wh2.leadsAffected, 1);
    assert.equal(gmergedLeadsDb.length, 1, 'Phone follow-up must enrich same lead');
    assert.equal(gmergedLeadsDb[0].contact, '09181112222');

    // Message 3: Email + duplicate mid replay
    const wh3 = await handler.handleMessengerWebhookPayload_({
      object: 'page',
      entry: [{ id: '111000111', messaging: [
        { sender: { id: '999888777' }, timestamp: 1733530010000, message: { mid: 'mid.3', text: 'maria@santos.ph' } },
        { sender: { id: '999888777' }, timestamp: 1733530010000, message: { mid: 'mid.3', text: 'maria@santos.ph' } }
      ] }]
    });
    assert.equal(wh3.leadsAffected, 1);
    assert.equal(gmergedLeadsDb.length, 1, 'Email follow-up and duplicate mid must not create duplicate leads');
    assert.equal(gmergedLeadsDb[0].email, 'maria@santos.ph');

    // 7, 8, 9, 11. Historical backfill: Agent-assigned Page, Shared/Unassigned Page, per-conv error isolation, duplicate retry
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;
    const bf1 = await callRpc('runMessengerBackfillStep', [itTok, { restart: true }]);
    assert.equal(bf1.ok, true);
    assert.equal(bf1.state.done, true);
    assert.equal(bf1.state.leadsCreated, 2);
    assert.equal(bf1.state.errors, 1, 'Inaccessible conversation error must be counted without aborting');
    assert.equal(bf1.state.errorBreakdown['conversation inaccessible'], 1);

    const juan = gmergedLeadsDb.find(l => l.id === 'PM-111000111-5550001');
    const ana = gmergedLeadsDb.find(l => l.id === 'PM-222000222-6660001');
    assert.ok(juan);
    assert.equal(juan.agent, 'Cynthia Martin');
    assert.equal(juan.originalAgent, 'Cynthia Martin');
    assert.equal(juan.contact, '09171234567');
    assert.ok(ana);
    assert.equal(ana.agent, '', 'Shared/unassigned page must NOT fabricate an Agent');
    assert.equal(ana.originalAgent, '');
    assert.equal(ana.email, 'ana@test.com');

    // Retry historical backfill -> no new leads created or updated, no duplicate leads
    const bf2 = await callRpc('runMessengerBackfillStep', [itTok, { restart: true }]);
    assert.equal(bf2.state.leadsCreated, 0);
    assert.equal(bf2.state.leadsUpdated, 0);
    assert.equal(gmergedLeadsDb.length, 3);
    assert.equal(adminAccountsWrites.length, 0, 'Must NEVER write Messenger leads to Admin_Accounts');

    // 12. Supabase -> Google Sheets mirror picks up Messenger leads into GMerged_Leads tab (not Admin_Accounts)
    const mirroredSheets = { GMerged_Leads: [], Admin_Accounts: [] };
    let state = { latest: {}, windows: {}, checkpoints: {}, tableCheckpoints: {}, tableReports: {}, verified: null };
    const callMirror = async (action, payload) => {
      if (action === 'mirrorControl') {
        if (payload.op === 'claim') return { ok: true, op: 'claim', owner: payload.owner, spreadsheetId: payload.backupSpreadsheetId, now: '2026-12-07T10:00:00.000Z', state };
        if (payload.op === 'save') { state = payload.state; return { ok: true, op: 'save', owner: payload.owner, revision: payload.revision, spreadsheetId: payload.backupSpreadsheetId }; }
        if (payload.op === 'release') return { ok: true, op: 'release', owner: payload.owner, spreadsheetId: payload.backupSpreadsheetId };
      }
      if (action === 'mirrorUpsertRows') {
        const results = payload.tables.map(t => {
          t.rows.forEach(r => mirroredSheets[t.name].push(r));
          return { tableName: t.name, sheetName: t.name, spreadsheetId: payload.backupSpreadsheetId, inputRows: t.rows.length, inserted: t.rows.length, updated: 0, unchanged: 0, rejected: 0, errors: [] };
        });
        return { ok: true, runId: payload.runId, batchId: payload.batchId, spreadsheetId: payload.backupSpreadsheetId, results };
      }
      throw Error('Unexpected mirror action');
    };
    const readMirror = async (pq) => {
      const [tbl, qs] = pq.split('?');
      const params = new URLSearchParams(qs);
      if (params.get('select') === 'id' && params.get('or')?.includes('is.null')) return [];
      if (params.get('select') === 'id' && params.get('id')?.startsWith('in.(')) {
        const ids = params.get('id').slice(4, -1).split(',').map(s => s.replace(/^"|"$/g, ''));
        return { data: ids.map(id => ({ id })), contentRange: `0-${ids.length - 1}/${ids.length}` };
      }
      if (params.get('db_updated_at') === 'is.null' || params.get('or')) return [];
      return tbl === 'GMerged_Leads' ? gmergedLeadsDb.slice() : [];
    };
    const mRes = await mirror.runWindow({
      origin: 'manual',
      mode: 'delta',
      dest: '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc',
      call: callMirror,
      read: readMirror,
      tables: [{ name: 'GMerged_Leads', pk: 'id', group: 'required' }],
      maxPages: 5
    });
    assert.equal(mRes.ok, true);
    assert.equal(mRes.done, true);
    assert.equal(mirroredSheets.GMerged_Leads.length, 3);
    assert.equal(mirroredSheets.Admin_Accounts.length, 0);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Landing Page Monitor Dashboard UI & Temporary GA Navigation Hide for Agent/Admin', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  const stylesHtml = fs.readFileSync(path.join(__dirname, '../Styles.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');

  // Landing Page Monitor summary tiles & status panel
  assert.match(stylesHtml, /\.lp-mon-summary-grid\s*\{[^}]*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(stylesHtml, /\.lp-summary-tile\b/);
  assert.match(stylesHtml, /\.lp-status-panel\b/);
  assert.match(stylesHtml, /\.lp-sync-result\.is-success\b/);
  assert.match(indexHtml, /id="lp-mon-summary-cards" class="lp-mon-summary-grid"/);
  assert.match(indexHtml, /id="it-lp-sync-card"/);
  assert.match(indexHtml, /id="it-lp-status-badge"/);
  assert.match(indexHtml, /id="it-lp-status-meta"/);
  assert.match(indexHtml, /id="it-lp-metrics"/);
  assert.match(indexHtml, /id="it-lp-result"/);

  // Temporary GA hide via reversible feature flag without deleting GA HTML/JS
  assert.match(jsHtml, /var GOOGLE_ANALYTICS_UI_ENABLED = false;/);
  assert.match(jsHtml, /\(itRole \|\| \(GOOGLE_ANALYTICS_UI_ENABLED && adminRole\)\)/);
  assert.match(indexHtml, /id="nav-analytics"/);
  assert.match(indexHtml, /data-page="analytics"/);
});

test('Facebook Page Token Health, Error 190 Subcodes, /me/accounts Pagination, Safe Replacement, and UI', async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(jsHtml, /openGfbRefreshTokensModal_/);
  assert.match(indexHtml, /id="modal-gfb-reconnect"/);
  assert.match(jsHtml, /function submitGfbRefreshAllTokens_\(\)/);
  assert.match(jsHtml, /Reconnect Needed/);

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED,
    META_APP_ID: process.env.META_APP_ID,
    META_APP_SECRET: process.env.META_APP_SECRET,
    META_SYSTEM_USER_TOKEN: process.env.META_SYSTEM_USER_TOKEN,
    FACEBOOK_PAGES_JSON: process.env.FACEBOOK_PAGES_JSON
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';
  process.env.META_APP_ID = 'app_crm_123';
  process.env.META_APP_SECRET = 'app_secret_xyz';
  process.env.META_SYSTEM_USER_TOKEN = 'sys_user_tok_999';
  delete process.env.FACEBOOK_PAGES_JSON;

  const itAccounts = [{ id: 'AD-IT', name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'active' }];
  const fbLog = [
    { _sheet_row: 1, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1001', name: 'Valid Page', accessToken: 'RAW_TOK_VALID', version: 'v26.0', status: 'active' }) },
    { _sheet_row: 2, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1002', name: 'Expired Page', accessToken: 'RAW_TOK_EXP', version: 'v26.0', status: 'active' }) },
    { _sheet_row: 3, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1003', name: 'Revoked Page', accessToken: 'RAW_TOK_REV', version: 'v26.0', status: 'active' }) },
    { _sheet_row: 4, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1004', name: 'Wrong App Page', accessToken: 'RAW_TOK_WRONGAPP', version: 'v26.0', status: 'active' }) },
    { _sheet_row: 5, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1005', name: 'Perm Missing Page', accessToken: 'RAW_TOK_PERM', version: 'v26.0', status: 'active' }) },
    { _sheet_row: 6, submission: JSON.stringify({ __type: 'facebook-page-config', id: '1006', name: 'Inaccessible Page', accessToken: 'RAW_TOK_INACC', version: 'v26.0', status: 'active' }) }
  ];

  // Build 37 /me/accounts entries across 2 paginated pages (25 + 12)
  const metaPage1 = [
    { id: '1001', name: 'Valid Page', access_token: 'RAW_TOK_VALID' },
    { id: '1002', name: 'Expired Page', access_token: 'RAW_TOK_NEW_1002' },
    { id: '1003', name: 'Revoked Page', access_token: 'RAW_TOK_BAD_CANDIDATE' } // invalid candidate must NOT overwrite
  ];
  for (let k = 1; k <= 22; k++) {
    metaPage1.push({ id: String(2000 + k), name: `New Page ${k}`, access_token: `RAW_NEW_${k}` });
  }
  const metaPage2 = [];
  for (let k = 23; k <= 34; k++) {
    metaPage2.push({ id: String(2000 + k), name: `New Page ${k}`, access_token: `RAW_NEW_${k}` });
  }

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const auth = String((opts.headers && (opts.headers.Authorization || opts.headers.authorization)) || '').replace(/^Bearer\s+/i, '');
    const method = String(opts.method || 'GET').toUpperCase();
    const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });

    if (u.startsWith('https://graph.facebook.com/')) {
      if (u.includes('/debug_token')) {
        if (u.includes('RAW_TOK_WRONGAPP')) return jsonRes({ data: { is_valid: true, app_id: 'other_app_999', expires_at: 0, scopes: ['pages_messaging'] } });
        if (u.includes('RAW_TOK_EXP')) return jsonRes({ data: { is_valid: false, app_id: 'app_crm_123', error: { code: 190, subcode: 463, message: 'Session has expired' } } });
        if (u.includes('RAW_TOK_REV')) return jsonRes({ data: { is_valid: false, app_id: 'app_crm_123', error: { code: 190, subcode: 467, message: 'Token invalidated' } } });
        if (u.includes('RAW_TOK_BAD_CANDIDATE')) return jsonRes({ data: { is_valid: false, app_id: 'app_crm_123', error: { code: 190, subcode: 467, message: 'Bad candidate' } } });
        return jsonRes({ data: { is_valid: true, app_id: 'app_crm_123', expires_at: 0, scopes: ['pages_messaging', 'pages_read_engagement'] } });
      }
      if (u.includes('/me/accounts')) {
        if (u.includes('after=cursor_p2')) return jsonRes({ data: metaPage2 });
        return jsonRes({ data: metaPage1, paging: { cursors: { after: 'cursor_p2' }, next: 'https://graph.facebook.com/v26.0/me/accounts?after=cursor_p2' } });
      }
      if (auth === 'RAW_TOK_EXP') return jsonRes({ error: { code: 190, error_subcode: 463, message: 'Error validating access token: Session has expired' } }, 400);
      if (auth === 'RAW_TOK_REV' || auth === 'RAW_TOK_BAD_CANDIDATE') return jsonRes({ error: { code: 190, error_subcode: 467, message: 'Token has been invalidated' } }, 400);
      if (auth === 'RAW_TOK_PERM') {
        if (u.includes('/subscribed_apps') || u.includes('/conversations')) return jsonRes({ error: { code: 200, message: 'Missing pages_messaging permission' } }, 400);
        return jsonRes({ id: '1005', name: 'Perm Missing Page' });
      }
      if (auth === 'RAW_TOK_INACC') return jsonRes({ error: { code: 100, message: 'Unsupported get request. Page does not exist' } }, 400);
      if (u.includes('/subscribed_apps')) return jsonRes({ data: [{ id: 'app_crm_123', subscribed_fields: ['messages'] }] });
      if (u.includes('/conversations')) return jsonRes({ data: [{ id: 't_1' }] });
      const idMatch = u.match(/\/v\d+\.\d+\/(\d+)\?fields=/);
      if (idMatch) return jsonRes({ id: idMatch[1], name: `Page ${idMatch[1]}` });
      return jsonRes({ data: [] });
    }

    if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itAccounts);
    if (u.includes('/rest/v1/Facebook_Post_Log')) {
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const m = u.match(/_sheet_row=eq\.(\d+)/);
        const rowId = m ? Number(m[1]) : null;
        const target = fbLog.find(r => r._sheet_row === rowId);
        if (target) Object.assign(target, body);
        return jsonRes([]);
      }
      if (method === 'POST') {
        const rows = JSON.parse(opts.body);
        (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
        return jsonRes([]);
      }
      return jsonRes(fbLog.slice());
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = (method, args) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    // 1-6, 10, 11. Verify All Pages classifies every Page without stopping and never exposes raw tokens
    const dir = await callRpc('getFacebookPagesDirectory', [itTok, true]);
    assert.equal(dir.ok, true);
    assert.equal(dir.pages.length, 6);
    const byId = new Map(dir.pages.map(p => [p.id, p]));
    assert.equal(byId.get('1001').classification, 'VALID');
    assert.equal(byId.get('1001').readyForAutoCapture, true);
    assert.equal(byId.get('1002').classification, 'EXPIRED');
    assert.equal(byId.get('1002').errorCode, 190);
    assert.equal(byId.get('1002').errorSubcode, 463);
    assert.equal(byId.get('1002').webhookStatus, 'Not Checked');
    assert.equal(byId.get('1003').classification, 'REVOKED');
    assert.equal(byId.get('1004').classification, 'WRONG APP');
    assert.equal(byId.get('1005').classification, 'PERMISSION MISSING');
    assert.equal(byId.get('1006').classification, 'PAGE ACCESS REMOVED');

    const serializedDir = JSON.stringify(dir);
    assert.doesNotMatch(serializedDir, /RAW_TOK_|app_secret_xyz|sys_user_tok_999/);

    // 7, 8, 9. Refresh All Page Tokens paginates all 37 pages, validates before storing, updates only matched IDs, no duplicates
    const ref = await callRpc('refreshAllFacebookPageTokens', [itTok, {}]);
    assert.equal(ref.ok, true);
    assert.equal(ref.pagesDiscovered, 37, 'Must paginate all 37 Pages across multiple /me/accounts pages');
    assert.equal(ref.pagesMatched, 3);
    assert.equal(ref.tokensRefreshed, 1, 'Only 1002 should be replaced with validated RAW_TOK_NEW_1002');
    assert.equal(ref.alreadyValid, 1, '1001 already valid');
    assert.equal(ref.newPagesDiscovered, 34, 'Unconfigured Meta pages marked New Page Available, not silently added');
    assert.equal(fbLog.length, 6, 'No duplicate Page rows created');

    const p1002 = JSON.parse(fbLog.find(r => r._sheet_row === 2).submission);
    const p1003 = JSON.parse(fbLog.find(r => r._sheet_row === 3).submission);
    assert.equal(p1002.accessToken, 'RAW_TOK_NEW_1002');
    assert.equal(p1003.accessToken, 'RAW_TOK_REV', 'Invalid candidate token must NOT overwrite stored token');
    assert.doesNotMatch(JSON.stringify(ref), /RAW_TOK_|RAW_NEW_|app_secret_xyz|sys_user_tok_999/);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Shared Agent Account U006 (annalyn&manny): resolves to Manny Violenta, displays Manny / Annalyn Violenta, and scopes Leads/Aftersales/Recruitment', async () => {
  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    BACKUP_MIRROR_DISABLED: process.env.BACKUP_MIRROR_DISABLED
  };
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test_key';
  process.env.BACKUP_MIRROR_DISABLED = '1';

  const masterAgents = [
    { _sheet_row: 2, name: 'Manny Alberto Violenta', email: 'violentamanny@gmail.com', contact: '09170000001', status: 'Active', role: 'Agent', team: 'Fiery Achievers' },
    { _sheet_row: 3, name: 'Annalyn Salting Violenta', email: 'anniemazing2@gmail.com', contact: '09170000002', status: 'Active', role: 'Agent', team: 'Fiery Achievers' },
    { _sheet_row: 4, name: 'Cynthia Martin', email: 'cynthia@test.com', contact: '09170000003', status: 'Active', role: 'Agent', team: 'Team A' }
  ];
  const itAccounts = [
    { id: 'IT-1', name: 'IT Admin', email: 'it@test.com', pin: '9999', role: 'IT', status: 'active' },
    { id: 'AD-1', name: 'CRM Admin', email: 'admin@test.com', pin: '0000', role: 'Admin', status: 'active' }
  ];
  const agentAccounts = [
    { id: 'U006', name: 'Annalyn Salting Violenta, Manny Alberto Violenta', username: 'annalyn&manny', email: 'anniemazing2@gmail.com', pin: '1234', role: 'Agent', status: 'active' },
    { id: 'AG-2', name: 'Cynthia Martin', username: 'cynthia', email: 'cynthia@test.com', pin: '5678', role: 'Agent', status: 'active' }
  ];
  const leadsDb = [
    { id: 'L-MANNY-1', name: 'Manny LP Lead', agent: 'Manny Alberto Violenta', originalAgent: 'Manny Alberto Violenta', source: 'SAVIA', stage: 'Inquiry Stage' },
    { id: 'L-ANNALYN-1', name: 'Annalyn Lead', agent: 'Annalyn Salting Violenta', originalAgent: 'Annalyn Salting Violenta', source: 'SAVIA', stage: 'Inquiry Stage' },
    { id: 'L-CYNTHIA-1', name: 'Cynthia Lead', agent: 'Cynthia Martin', originalAgent: 'Cynthia Martin', source: 'SAVIA', stage: 'Inquiry Stage' },
    { id: 'L-UNASSIGNED-1', name: 'Global Unassigned', agent: '', originalAgent: '', source: 'SAVIA', stage: 'Inquiry Stage' }
  ];
  const aftersalesDb = [
    { id: 'AS-MANNY-1', name: 'Manny Client', agent: 'Manny Alberto Violenta', status: 'Ongoing', clientReferenceCode: 'REF-M1' },
    { id: 'AS-ANNALYN-1', name: 'Annalyn Client', agent: 'Annalyn Salting Violenta', status: 'Ongoing', clientReferenceCode: 'REF-A1' },
    { id: 'AS-CYNTHIA-1', name: 'Cynthia Client', agent: 'Cynthia Martin', status: 'Ongoing', clientReferenceCode: 'REF-C1' }
  ];
  const recruitmentDb = [
    { id: 'REC-MANNY-1', name: 'Manny Recruit', email: 'rec1@test.com', assignedAgent: 'Manny Alberto Violenta', status: 'New' },
    { id: 'REC-ANNALYN-1', name: 'Annalyn Recruit', email: 'rec3@test.com', assignedAgent: 'Annalyn Salting Violenta', status: 'New' },
    { id: 'REC-CYNTHIA-1', name: 'Cynthia Recruit', email: 'rec2@test.com', assignedAgent: 'Cynthia Martin', status: 'New' }
  ];
  const fbLog = [];

  const filterByQuery = (rows, u, field) => {
    const orMatch = u.match(/or=\(([^)]+)\)/);
    if (orMatch) {
      const decoded = decodeURIComponent(orMatch[1]);
      const vals = Array.from(decoded.matchAll(/\.ilike\."([^"]+)"/g)).map(m => m[1].toLowerCase());
      return rows.filter(r => vals.includes(String(r[field] || '').trim().toLowerCase()));
    }
    const m = u.match(new RegExp(field + '=ilike\\.([^&]+)'));
    const ag = m ? decodeURIComponent(m[1]).toLowerCase() : '';
    return ag ? rows.filter(r => String(r[field] || '').trim().toLowerCase() === ag) : rows;
  };

  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    if (u.includes('docs.google.com/spreadsheets') && u.includes('sheet=Buyers')) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => 'google.visualization.Query.setResponse(' + JSON.stringify({
          status: 'ok',
          table: {
            cols: [{ label: 'ClientReferenceCode' }, { label: 'AccountStatus' }],
            rows: [
              { c: [{ v: 'REF-M1' }, { v: 'ACTIVE' }] },
              { c: [{ v: 'REF-A1' }, { v: 'ACTIVE' }] },
              { c: [{ v: 'REF-C1' }, { v: 'ACTIVE' }] }
            ]
          }
        }) + ')'
      };
    }
    const jsonRes = (data) => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
    if (u.includes('/rest/v1/Admin_Accounts?')) return jsonRes(itAccounts);
    if (u.includes('/rest/v1/Agents?')) return jsonRes(masterAgents);
    if (u.includes('/rest/v1/Agent_Accounts?')) return jsonRes(agentAccounts);
    if (u.includes('/rest/v1/Facebook_Post_Log')) {
      if (method === 'POST') {
        const rows = JSON.parse(opts.body);
        (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
        return jsonRes([]);
      }
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const m = u.match(/_sheet_row=eq\.(\d+)/);
        const target = fbLog.find(r => r._sheet_row === Number(m && m[1]));
        if (target) Object.assign(target, body);
        return jsonRes([]);
      }
      return jsonRes(fbLog.slice());
    }
    if (u.includes('/rest/v1/GMerged_Leads')) {
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const m = u.match(/id=eq\.([^&]+)/);
        const idVal = m ? decodeURIComponent(m[1]) : '';
        const target = leadsDb.find(r => r.id === idVal);
        if (target) Object.assign(target, body);
        return jsonRes([]);
      }
      return jsonRes(filterByQuery(leadsDb, u, 'agent'));
    }
    if (u.includes('/rest/v1/Aftersales_Tracker?')) return jsonRes(filterByQuery(aftersalesDb, u, 'agent'));
    if (u.includes('/rest/v1/Recruitment_Leads?')) return jsonRes(filterByQuery(recruitmentDb, u, 'assignedAgent'));
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = (method, args) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // 1. Shared account login via annalyn&manny -> both canonical Agents + Primary Agent Manny Alberto Violenta
    const loginShared = await callRpc('loginWithPin', ['annalyn&manny', '1234']);
    assert.equal(loginShared.ok, true);
    assert.equal(loginShared.name, 'Manny / Annalyn Violenta');
    assert.equal(loginShared.canonicalAgent.name, 'Manny Alberto Violenta');
    assert.equal(loginShared.canonicalAgent.primaryName, 'Manny Alberto Violenta');
    assert.deepEqual(loginShared.canonicalAgent.memberNames, ['Manny Alberto Violenta', 'Annalyn Salting Violenta']);
    assert.equal(loginShared.canonicalAgent.displayName, 'Manny / Annalyn Violenta');
    assert.equal(loginShared.canonicalAgent.sharedAccount, true);

    // 2. Leads scoped to both Manny and Annalyn (no Cynthia, no Unassigned)
    const leadsRes = await callRpc('getLeadsForSession', [loginShared.calendarToken]);
    assert.equal(leadsRes.ok, true);
    assert.deepEqual(leadsRes.data.map(l => l.id), ['L-MANNY-1', 'L-ANNALYN-1']);

    // 3. Aftersales scoped to both Manny and Annalyn
    const asRes = await callRpc('getMyAftersalesCases', ['anniemazing2@gmail.com', 'Agent', {}]);
    assert.equal(asRes.ok, true);
    assert.deepEqual(asRes.data.map(a => a.id), ['AS-MANNY-1', 'AS-ANNALYN-1']);

    // 4. Recruitment scoped to both Manny and Annalyn
    const recRes = await callRpc('getRecruitmentRecordsForSession', [loginShared.calendarToken, { agent: 'Cynthia Martin' }]);
    assert.equal(recRes.ok, true);
    assert.deepEqual(recRes.data.map(r => r.id), ['REC-MANNY-1', 'REC-ANNALYN-1']);

    // 5. Claiming an unassigned lead with U006 stores Primary Agent ('Manny Alberto Violenta'), NOT display name
    const claimRes = await callRpc('claimLeadForSession', [loginShared.calendarToken, 'L-UNASSIGNED-1']);
    assert.equal(claimRes.ok, true);
    assert.equal(claimRes.agent, 'Manny Alberto Violenta');
    assert.equal(leadsDb.find(l => l.id === 'L-UNASSIGNED-1').agent, 'Manny Alberto Violenta');

    // 6. Admin-only Shared Agent Accounts controller: IT & Agent denied; Admin can list, save, edit, unpair without rewriting historical leads
    const fs = require('node:fs');
    const path = require('node:path');
    const idxHtml = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
    assert.equal(idxHtml.includes('id="it-shared-accounts-card"'), false, 'Shared CRM Accounts must be removed from IT Database Monitor');
    assert.ok(idxHtml.includes('id="agents-subtabs"'), 'Agents page must expose top-level tabs');
    assert.ok(idxHtml.includes('id="agents-tab-all"') && idxHtml.includes('id="agents-tab-shared"'), 'All Agents and Shared Agent Accounts tabs must exist');
    assert.ok(idxHtml.includes('id="agents-all-panel"'), 'All Agents table must be wrapped in its own tab panel');
    assert.ok(idxHtml.includes('id="admin-shared-accounts-card"'), 'Shared Agent Accounts must live under Admin Agents page');
    assert.ok(idxHtml.includes('Shared Agent Accounts'));
    assert.ok(idxHtml.includes('Account Pairing History'));

    const itTok = (await callRpc('loginWithPin', ['it@test.com', '9999'])).calendarToken;
    const itDenied = await callRpc('getSharedCrmAccountPairings', [itTok]);
    assert.equal(itDenied.ok, false);
    assert.match(itDenied.error, /Admin/);
    const agentDenied = await callRpc('saveSharedCrmAccountPairing', [loginShared.calendarToken, { accountId: 'U006' }]);
    assert.equal(agentDenied.ok, false);

    const adminTok = (await callRpc('loginWithPin', ['admin@test.com', '0000'])).calendarToken;
    const listBefore = await callRpc('getSharedCrmAccountPairings', [adminTok]);
    assert.equal(listBefore.ok, true);
    assert.equal(listBefore.pairings.some(p => p.accountId === 'U006'), true);

    const saveRes = await callRpc('saveSharedCrmAccountPairing', [adminTok, {
      accountId: 'U006',
      memberEmails: ['violentamanny@gmail.com', 'anniemazing2@gmail.com'],
      primaryEmail: 'anniemazing2@gmail.com',
      displayName: 'Annalyn / Manny Violenta',
      active: true
    }]);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.pairing.primaryName, 'Annalyn Salting Violenta');

    const unpairRes = await callRpc('deleteSharedCrmAccountPairing', [adminTok, 'U006', { action: 'unpair' }]);
    assert.equal(unpairRes.ok, true);
    // Historical lead ownership untouched after unpair
    assert.equal(leadsDb.find(l => l.id === 'L-MANNY-1').agent, 'Manny Alberto Violenta');
    assert.equal(leadsDb.find(l => l.id === 'L-ANNALYN-1').agent, 'Annalyn Salting Violenta');
    // Audit log recorded without PINs
    const afterList = await callRpc('getSharedCrmAccountPairings', [adminTok]);
    assert.equal(afterList.auditLogs.length >= 2, true);
    assert.equal(JSON.stringify(afterList.auditLogs).includes('1234'), false);

    // 5. Other Agents continue normal 1-to-1 canonical resolution
    const loginCynthia = await callRpc('loginWithPin', ['cynthia@test.com', '5678']);
    assert.equal(loginCynthia.ok, true);
    assert.equal(loginCynthia.name, 'Cynthia Martin');
    assert.equal(loginCynthia.canonicalAgent.name, 'Cynthia Martin');
    assert.equal(loginCynthia.canonicalAgent.sharedAccount, undefined);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('IT Navigation Rename, IT MONITORING Removal & Facebook/Messenger Module Guide Modal', () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');

  // Part 1: Renamed sidebar item, page title, and subtitle
  assert.match(indexHtml, /id="nav-it-fb-pages"[\s\S]*?Facebook &amp; Messenger Integration\s*<\/div>/);
  assert.match(indexHtml, /id="page-it-fb-pages"[\s\S]*?<h1>Facebook &amp; Messenger Integration<\/h1>/);
  assert.match(indexHtml, /Manage Facebook Pages and sync Messenger contact information to CRM\./);

  // Part 2: Redundant IT MONITORING label removed while keeping IT nav items
  assert.doesNotMatch(indexHtml, /id="it-only-label"/);
  assert.doesNotMatch(indexHtml, /IT MONITORING/);
  assert.doesNotMatch(jsHtml, /it-only-label/);
  assert.match(indexHtml, /id="nav-database-storage"[\s\S]*?Database &amp; Storage/);
  assert.match(indexHtml, /id="nav-it-lp-monitor"[\s\S]*?Landing Page Monitor/);

  // Part 3-11: ? Module Guide button and intern training modal sections
  assert.match(indexHtml, /id="gfb-guide-btn"[^>]*onclick="openModal\('modal-gfb-guide'\)"[^>]*>\? Module Guide<\/button>/);
  assert.match(indexHtml, /id="modal-gfb-guide"[\s\S]*?Facebook &amp; Messenger Integration Guide/);
  assert.match(indexHtml, /What this module is for/);
  assert.match(indexHtml, /Historical Import vs\. Live Capture/);
  assert.match(indexHtml, /Sync Messenger Contacts/);
  assert.match(indexHtml, /\+ Add Facebook Page/);
  assert.match(indexHtml, /Reconnect \/ Fix/);
  assert.match(indexHtml, /Table Columns/);
  assert.match(indexHtml, /Recommended Workflow/);
  assert.match(indexHtml, /Troubleshooting Guide/);
  assert.match(indexHtml, /Interns should NOT:/);
  assert.match(indexHtml, /Interns CAN:/);
  assert.match(indexHtml, /Technical Details/);
});

test('Contextual Fix Button: Setup incomplete runs verifySingleFacebookPage & subscribes webhook without token refresh', async () => {
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(jsHtml, /onclick="fixGlobalFbPage\(/);
  assert.match(jsHtml, /function fixGlobalFbPage\(pageId, btnEl\)/);
  assert.match(jsHtml, /if \(!isGfbPageConnectedOnly_\(p\)\) \{\s*openGfbRefreshTokensModal_\(pageId\);\s*return;\s*\}/);
  assert.match(jsHtml, /Messenger setup completed successfully\./);
  assert.match(jsHtml, /Cannot complete Messenger setup: pages_messaging permission is missing\./);
  assert.match(jsHtml, /Webhook subscription failed\. Reconnect this Page\./);
  assert.match(jsHtml, /\.verifySingleFacebookPage\(CURRENT_USER && CURRENT_USER\.calendarToken, pageId\)/);

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    META_APP_ID: process.env.META_APP_ID,
    META_APP_SECRET: process.env.META_APP_SECRET
  };
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
  process.env.META_APP_ID = 'app_crm_123';
  process.env.META_APP_SECRET = 'sec_crm_123';

  const itAccounts = [{ id: 'IT1', name: 'IT User', email: 'it@test.com', role: 'IT', pin: '3333', status: 'Active' }];
  const fbLog = [
    { _sheet_row: 2, submission: JSON.stringify({ __type: 'facebook-page-config', id: '7001', name: 'Setup Incomplete Page', version: 'v26.0', status: 'active', accessToken: 'RAW_TOK_7001' }) },
    { _sheet_row: 3, submission: JSON.stringify({ __type: 'facebook-page-config', id: '7002', name: 'No Perm Page', version: 'v26.0', status: 'active', accessToken: 'RAW_TOK_7002' }) }
  ];

  let subPostAttempted = false;
  let convChecked = false;
  let tokenRefreshCalled = false;
  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
    if (u.includes('/me/accounts')) { tokenRefreshCalled = true; return jsonRes({ data: [] }); }
    if (u.startsWith('https://graph.facebook.com/')) {
      if (u.includes('/debug_token')) {
        return jsonRes({ data: { is_valid: true, app_id: 'app_crm_123', expires_at: 0, scopes: ['pages_messaging', 'pages_manage_metadata'] } });
      }
      if (u.includes('/7001/subscribed_apps')) {
        if (method === 'POST') { subPostAttempted = true; return jsonRes({ success: true }); }
        return jsonRes({ data: [] });
      }
      if (u.includes('/7001/conversations')) { convChecked = true; return jsonRes({ data: [{ id: 't_1' }] }); }
      if (u.includes('/7002/subscribed_apps')) {
        return jsonRes({ error: { code: 200, message: 'Missing pages_messaging' } }, 400);
      }
      const m = u.match(/\/v\d+\.\d+\/(\d+)\?fields=/);
      if (m) return jsonRes({ id: m[1], name: m[1] === '7001' ? 'Setup Incomplete Page' : 'No Perm Page' });
      return jsonRes({ data: [] });
    }
    if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itAccounts);
    if (u.includes('/rest/v1/Facebook_Post_Log')) return jsonRes(fbLog.slice());
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = (method, args) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    const fixRes = await callRpc('verifySingleFacebookPage', [itTok, '7001']);
    assert.equal(fixRes.ok, true);
    assert.equal(subPostAttempted, true);
    assert.equal(convChecked, true);
    assert.equal(tokenRefreshCalled, false);
    assert.equal(fixRes.tokenStatus, 'Valid');
    assert.equal(fixRes.permissionsOk, true);
    assert.equal(fixRes.webhookStatus, 'Subscribed');
    assert.equal(fixRes.readyForAutoCapture, true);
    assert.equal(fixRes.readiness, 'Ready for Auto-Capture');

    const failRes = await callRpc('verifySingleFacebookPage', [itTok, '7002']);
    assert.equal(failRes.ok, true);
    assert.equal(failRes.permissionsOk, false);
    assert.equal(failRes.classification, 'PERMISSION MISSING');
    assert.equal(failRes.readyForAutoCapture, false);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Bulk Add Facebook Pages: auto-verifies imported/updated Pages via verifySingleFacebookPage and prevents duplicates', async () => {
  const jsHtml = fs.readFileSync(path.join(__dirname, '../Javascript.html'), 'utf8');
  assert.match(jsHtml, /function submitGlobalFbBulkImport\(\)/);
  assert.match(jsHtml, /Setting up Facebook Pages/);
  assert.match(jsHtml, /Checking Page /);
  assert.match(jsHtml, /Facebook Pages updated successfully/);
  assert.match(jsHtml, /loadGlobalFbPages_\(false,\s*function\s*\(\)/);
  assert.match(jsHtml, /applySinglePageVerifyToCache_\(t\.id,\s*vRes\)/);
  assert.match(jsHtml, /verifySingleFacebookPage\(token,\s*t\.id\)/);

  const rpcPath = require.resolve('../api/rpc.js');
  const prevRpc = require.cache[rpcPath];
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    META_APP_ID: process.env.META_APP_ID,
    META_APP_SECRET: process.env.META_APP_SECRET
  };
  process.env.SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_test';
  process.env.META_APP_ID = 'app_crm_123';
  process.env.META_APP_SECRET = 'sec_crm_123';

  const itAccounts = [{ id: 'IT1', name: 'IT User', email: 'it@test.com', role: 'IT', pin: '3333', status: 'Active' }];
  const fbLog = [
    { _sheet_row: 10, submission: JSON.stringify({ __type: 'facebook-page-config', id: '8001', name: 'Existing Page', version: 'v26.0', status: 'active', accessToken: 'OLD_TOK' }) }
  ];
  const subPosts = new Set();
  const prevFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    const u = String(url);
    const method = String(opts.method || 'GET').toUpperCase();
    const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
    if (u.startsWith('https://graph.facebook.com/')) {
      if (u.includes('/debug_token')) return jsonRes({ data: { is_valid: true, app_id: 'app_crm_123', expires_at: 0, scopes: ['pages_messaging', 'pages_manage_metadata'] } });
      if (u.includes('/8001/subscribed_apps') || u.includes('/8002/subscribed_apps')) {
        if (method === 'POST') { subPosts.add(u.includes('/8001/') ? '8001' : '8002'); return jsonRes({ success: true }); }
        const pid = u.includes('/8001/') ? '8001' : '8002';
        return jsonRes({ data: subPosts.has(pid) ? [{ id: 'app_crm_123', subscribed_fields: ['messages'] }] : [] });
      }
      if (u.includes('/8003/subscribed_apps')) return jsonRes({ error: { code: 200, message: 'Missing pages_messaging' } }, 400);
      if (u.includes('/conversations')) return jsonRes({ data: [{ id: 'c_1' }] });
      const m = u.match(/\/v\d+\.\d+\/(\d+)\?fields=/);
      if (m) return jsonRes({ id: m[1], name: `Page ${m[1]}` });
      return jsonRes({ data: [] });
    }
    if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itAccounts);
    if (u.includes('/rest/v1/Facebook_Post_Log')) {
      if (method === 'PATCH') {
        const body = JSON.parse(opts.body);
        const m = u.match(/_sheet_row=eq\.(\d+)/);
        const target = fbLog.find(r => r._sheet_row === Number(m && m[1]));
        if (target) Object.assign(target, body);
        return jsonRes([]);
      }
      if (method === 'POST') {
        const rows = JSON.parse(opts.body);
        (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
        return jsonRes([]);
      }
      return jsonRes(fbLog.slice());
    }
    return jsonRes([]);
  };

  try {
    delete require.cache[rpcPath];
    const handler = require('../api/rpc.js');
    const callRpc = (method, args) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    const bulkRes = await callRpc('bulkImportFacebookPages', [itTok, JSON.stringify({
      data: [
        { id: '8001', name: 'Existing Page', access_token: 'NEW_TOK_8001' },
        { id: '8002', name: 'New Ready Page', access_token: 'NEW_TOK_8002' },
        { id: '8003', name: 'Perm Issue Page', access_token: 'NEW_TOK_8003' }
      ]
    }), 'v26.0']);

    assert.equal(bulkRes.ok, true);
    assert.equal(bulkRes.updated, 1);
    assert.equal(bulkRes.imported, 2);
    assert.equal(fbLog.length, 3); // no duplicates created
    assert.equal(subPosts.has('8001'), true);
    assert.equal(subPosts.has('8002'), true);

    // Simulate frontend post-import verifySingleFacebookPage loop
    const v1 = await callRpc('verifySingleFacebookPage', [itTok, '8001']);
    const v2 = await callRpc('verifySingleFacebookPage', [itTok, '8002']);
    const v3 = await callRpc('verifySingleFacebookPage', [itTok, '8003']);
    assert.equal(v1.readyForAutoCapture, true);
    assert.equal(v1.webhookStatus, 'Subscribed');
    assert.equal(v2.readyForAutoCapture, true);
    assert.equal(v2.webhookStatus, 'Subscribed');
    assert.equal(v3.readyForAutoCapture, false);
    assert.equal(v3.classification, 'PERMISSION MISSING');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('Savia 3-Page isolation: editing 696491667437385 preserves 117931431221545 and 538348702701580 tokens, readiness, and expiresAt', async () => {
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'savia-isolation-secret',
    META_APP_ID: '123456',
    META_APP_SECRET: 'app-secret'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;

  const fbLog = [
    {
      _sheet_row: 101,
      db_updated_at: '2026-12-09T11:04:24.495Z',
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '117931431221545',
        name: 'Savia Parkway Tanza Cavite',
        accessToken: 'TOK_CAVITE_VALID',
        version: 'v26.0',
        status: 'active',
        classification: 'VALID',
        tokenStatus: 'Valid',
        tokenHealth: 'Valid',
        permissionsOk: true,
        webhookStatus: 'Subscribed',
        readiness: 'Ready for Auto-Capture',
        readyForAutoCapture: true,
        expiresAt: 'Never',
        lastVerifiedAt: '2026-12-09T11:04:24.495Z'
      })
    },
    {
      _sheet_row: 102,
      db_updated_at: '2026-12-09T11:00:29.105Z',
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '538348702701580',
        name: 'Savia  Parkway Tanza by Annie & Manny',
        accessToken: 'TOK_ANNIE_VALID',
        version: 'v26.0',
        status: 'active',
        classification: 'VALID',
        tokenStatus: 'Valid',
        tokenHealth: 'Valid',
        permissionsOk: true,
        webhookStatus: 'Subscribed',
        readiness: 'Ready for Auto-Capture',
        readyForAutoCapture: true,
        expiresAt: '2027-02-01T00:00:00.000Z',
        lastVerifiedAt: '2026-12-09T11:00:29.105Z'
      })
    },
    {
      _sheet_row: 103,
      db_updated_at: '2026-12-09T11:24:03.780Z',
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '696491667437385',
        name: 'Savia Parkway',
        accessToken: 'TOK_SAVIA_OLD_EXPIRED',
        version: 'v26.0',
        status: 'active',
        classification: 'EXPIRED',
        tokenStatus: 'Expired',
        tokenHealth: 'Expired',
        permissionsOk: false,
        webhookStatus: 'Not Checked',
        readiness: 'Expired',
        readyForAutoCapture: false,
        expiresAt: '',
        lastVerifiedAt: '2026-12-09T11:24:03.780Z'
      })
    }
  ];

  const itRow = [{ rowId: 1, name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'Active' }];

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itRow);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes([]);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/System_Logs')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.(\d+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('graph.facebook.com') && u.includes('/debug_token')) {
        return jsonRes({
          data: {
            is_valid: true,
            app_id: '123456',
            expires_at: 1800000000,
            scopes: ['pages_show_list', 'pages_messaging', 'pages_manage_metadata', 'pages_read_engagement']
          }
        });
      }
      if (u.includes('graph.facebook.com') && u.includes('696491667437385?fields=id,name')) {
        return jsonRes({ id: '696491667437385', name: 'Savia Parkway' });
      }
      if (u.includes('graph.facebook.com') && u.includes('538348702701580?fields=id,name')) {
        return jsonRes({ id: '538348702701580', name: 'Savia  Parkway Tanza by Annie & Manny' });
      }
      if (u.includes('graph.facebook.com') && u.includes('/permissions')) {
        return jsonRes({ data: [{ permission: 'pages_messaging', status: 'granted' }] });
      }
      if (u.includes('graph.facebook.com') && u.includes('/subscribed_apps')) {
        if (method === 'POST') return jsonRes({ success: true });
        return jsonRes({ data: [{ id: '123456', subscribed_fields: ['messages'] }] });
      }
      if (u.includes('graph.facebook.com') && u.includes('/conversations')) {
        return jsonRes({ data: [] });
      }
      return jsonRes({});
    };

    const handler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    // 1. Edit ONLY 696491667437385 with a fresh token
    const saveRes = await callRpc('connectFacebookPage', [itTok, {
      id: '696491667437385',
      name: 'Savia Parkway',
      accessToken: 'TOK_SAVIA_NEW_VALID',
      version: 'v26.0',
      status: 'active'
    }]);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.page.id, '696491667437385');
    assert.equal(saveRes.page.readyForAutoCapture, true);
    assert.equal(saveRes.page.webhookStatus, 'Subscribed');
    assert.ok(saveRes.page.expiresAt && saveRes.page.expiresAt !== '');

    // 2. Verify the other 2 Savia Pages in Facebook_Post_Log were NEVER touched
    const caviteCfg = JSON.parse(fbLog.find(r => r._sheet_row === 101).submission);
    const annieCfg = JSON.parse(fbLog.find(r => r._sheet_row === 102).submission);
    const saviaCfg = JSON.parse(fbLog.find(r => r._sheet_row === 103).submission);
    assert.equal(caviteCfg.accessToken, 'TOK_CAVITE_VALID');
    assert.equal(caviteCfg.expiresAt, 'Never');
    assert.equal(annieCfg.accessToken, 'TOK_ANNIE_VALID');
    assert.equal(annieCfg.expiresAt, '2027-02-01T00:00:00.000Z');
    assert.equal(saviaCfg.accessToken, 'TOK_SAVIA_NEW_VALID');

    // 3. Cached directory load (verifyLive = false) must preserve all 3 Pages' persisted Ready state & expiresAt
    const dir = await callRpc('getFacebookPagesDirectory', [itTok, false]);
    assert.equal(dir.ok, true);
    const byId = new Map(dir.pages.map(p => [p.id, p]));
    assert.equal(byId.get('117931431221545').readyForAutoCapture, true);
    assert.equal(byId.get('117931431221545').webhookStatus, 'Subscribed');
    assert.equal(byId.get('117931431221545').expiryStatus, 'NO_SCHEDULED_EXPIRY');
    assert.equal(byId.get('538348702701580').readyForAutoCapture, true);
    assert.equal(byId.get('538348702701580').expiresAt, '2027-02-01T00:00:00.000Z');
    assert.equal(byId.get('696491667437385').readyForAutoCapture, true);
    assert.equal(byId.get('696491667437385').webhookStatus, 'Subscribed');

    // 4. Verify single Page check preserves existing accessToken and expiresAt even if debug_token returns null
    const singleVerify = await callRpc('verifySingleFacebookPage', [itTok, '538348702701580']);
    assert.equal(singleVerify.ok, true);
    assert.equal(JSON.parse(fbLog.find(r => r._sheet_row === 102).submission).accessToken, 'TOK_ANNIE_VALID');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('Landing Page Step 4 Agent selector loads active Agent_Accounts, keeps U006 as one option, and preserves canonical ownership', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');
  assert.match(indexHtml, /Step 4 — Select Agent/);
  assert.match(indexHtml, /Select the Agent account for this Landing Page\./);
  assert.doesNotMatch(indexHtml, /Choose the canonical Agent from the Agents roster\./);
  assert.match(jsHtml, /getItLpAgentAccounts_/);
  assert.match(jsHtml, /Select the Agent account for this Landing Page\./);

  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'lp-agent-accounts-secret'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;

  const itRow = [{ rowId: 1, name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'Active' }];
  const agentsRows = [
    { name: 'Manny Alberto Violenta', email: 'violentamanny@gmail.com', team: 'Team A', role: 'Agent', status: 'Active' },
    { name: 'Annalyn Salting Violenta', email: 'anniemazing2@gmail.com', team: 'Team A', role: 'Agent', status: 'Active' },
    { name: 'Cynthia Martin', email: 'cynthia@test.com', team: 'Team B', role: 'Agent', status: 'Active' },
    { name: 'Inactive Person', email: 'inactive@test.com', team: 'Team B', role: 'Agent', status: 'Inactive' }
  ];
  const agentAccountsRows = [
    { id: 'U006', name: 'Annalyn Salting Violenta, Manny Alberto Violenta', username: 'annalyn&manny', email: 'anniemazing2@gmail.com', phone: '9170000006', role: 'Agent', team: 'Team A', status: 'Active' },
    { id: 'U010', name: 'Cynthia Mabilin Martin', username: 'cynthia', email: 'cynthia@test.com', phone: '9649080029', role: 'Agent', team: 'Team B', status: 'Active' },
    { id: 'U099', name: 'Inactive Login', username: 'inactive', email: 'inactive@test.com', phone: '9170000099', role: 'Agent', team: 'Team B', status: 'Inactive' }
  ];
  const fbLog = [
    {
      _sheet_row: 5001,
      submission: JSON.stringify({
        __type: 'agent-account-pairing',
        archivedAt: '__config__',
        accountId: 'U006',
        username: 'annalyn&manny',
        accountEmail: 'anniemazing2@gmail.com',
        primaryName: 'Manny Alberto Violenta',
        primaryEmail: 'violentamanny@gmail.com',
        displayName: 'Manny / Annalyn Violenta',
        active: true,
        memberNames: ['Manny Alberto Violenta', 'Annalyn Salting Violenta'],
        memberEmails: ['violentamanny@gmail.com', 'anniemazing2@gmail.com']
      })
    }
  ];

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itRow);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agentsRows);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccountsRows);
      if (u.includes('/rest/v1/System_Logs')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
          return jsonRes(rows);
        }
        return jsonRes(fbLog);
      }
      return jsonRes([]);
    };

    const handler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    const statusRes = await callRpc('getLandingPageSyncStatus', [itTok]);
    assert.equal(statusRes.ok, true);
    assert.ok(Array.isArray(statusRes.agentAccounts));

    const activeAccounts = statusRes.agentAccounts.filter(a => a.active && a.eligibleRole);
    assert.equal(activeAccounts.length, 2); // U006 + U010 only; U099 is Inactive
    const u006 = activeAccounts.find(a => a.id === 'U006');
    assert.ok(u006);
    assert.equal(u006.name, 'Manny / Annalyn Violenta');
    assert.equal(u006.isShared, true);
    assert.equal(u006.canonicalAgentEmail, 'violentamanny@gmail.com');
    assert.equal(activeAccounts.some(a => a.name === 'Manny Alberto Violenta'), false);
    assert.equal(activeAccounts.some(a => a.name === 'Annalyn Salting Violenta'), false);

    // Selecting U006 saves canonical Manny ownership without splitting U006
    const saveRes = await callRpc('saveLandingPageSource', [itTok, {
      mode: 'save',
      family: 'LEADS_LANDING_PAGE',
      label: 'Annie & Manny Shared Page',
      ownershipType: 'AGENT',
      agentAccountId: 'U006',
      canonicalAgentEmail: 'violentamanny@gmail.com',
      spreadsheetUrlOrId: '1abcDEFghiJKLmnoPQRstuVWXyz1234567890',
      gid: '0',
      tabName: 'Sheet1',
      headerMap: { name: 'Name', email: 'Email', contact: 'Phone' }
    }]);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.source.agentLabel, 'Manny Alberto Violenta');
    assert.equal(saveRes.source.canonicalAgentEmail, 'violentamanny@gmail.com');
    assert.equal(saveRes.source.agentAccountId, 'U006');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('FB token lifetime metadata: /debug_token self-fallback, expiryStatus cases, tokenFingerprint invalidation, and UI labels', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');
  assert.match(jsHtml, /No scheduled expiry reported by Meta/);
  assert.match(jsHtml, /Expiry not provided by Meta/);
  assert.match(jsHtml, /Unable to verify/);
  assert.doesNotMatch(jsHtml, /Not available/);

  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'fb-expiry-secret'
    // Intentionally omit META_APP_ID & META_APP_SECRET to test self-token /debug_token fallback
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const oldAppId = process.env.META_APP_ID;
  const oldAppSecret = process.env.META_APP_SECRET;
  delete process.env.META_APP_ID;
  delete process.env.META_APP_SECRET;
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;

  const fbLog = [
    {
      _sheet_row: 1796430590062,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '509365995824609',
        name: 'AMAIA Homes',
        accessToken: 'TOK_AMAIA_V1',
        version: 'v26.0',
        status: 'active',
        expiryStatus: 'TIMESTAMP',
        expiresAt: '2026-12-20T00:00:00.000Z',
        lastVerifiedAt: '2026-12-09T11:38:02.280Z'
      })
    },
    {
      _sheet_row: 1796430590063,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '999000111222',
        name: 'Healthy Other Page',
        accessToken: 'TOK_OTHER_HEALTHY',
        version: 'v26.0',
        status: 'active',
        expiryStatus: 'TIMESTAMP',
        expiresAt: '2027-03-01T00:00:00.000Z',
        issuedAt: '2026-12-01T00:00:00.000Z',
        lastVerifiedAt: '2026-12-09T11:38:02.280Z'
      })
    }
  ];
  const itRow = [{ rowId: 1, name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'Active' }];
  let debugMode = 'EXPIRES_ZERO';

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itRow);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes([]);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/System_Logs')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.(\d+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('graph.facebook.com') && u.includes('/debug_token')) {
        if (debugMode === 'EXPIRES_ZERO') {
          return jsonRes({
            data: {
              is_valid: true,
              app_id: '777',
              issued_at: 1765279200,
              expires_at: 0,
              data_access_expires_at: 1773055200,
              scopes: ['pages_show_list', 'pages_messaging', 'pages_manage_metadata']
            }
          });
        }
        if (debugMode === 'RATE_LIMIT') {
          return jsonRes({ error: { code: 4, message: '(#4) Application request limit reached' } }, 400);
        }
        return jsonRes({
          data: {
            is_valid: true,
            app_id: '777',
            issued_at: 1765279200,
            expires_at: 1800000000,
            data_access_expires_at: 1773055200,
            scopes: ['pages_show_list', 'pages_messaging', 'pages_manage_metadata']
          }
        });
      }
      if (u.includes('graph.facebook.com') && u.includes('509365995824609?fields=id,name')) {
        return jsonRes({ id: '509365995824609', name: 'AMAIA Homes' });
      }
      if (u.includes('graph.facebook.com') && u.includes('999000111222?fields=id,name')) {
        return jsonRes({ id: '999000111222', name: 'Healthy Other Page' });
      }
      if (u.includes('graph.facebook.com') && u.includes('/permissions')) {
        return jsonRes({ data: [{ permission: 'pages_messaging', status: 'granted' }] });
      }
      if (u.includes('graph.facebook.com') && u.includes('/subscribed_apps')) {
        return jsonRes({ data: [{ id: '777', subscribed_fields: ['messages'] }] });
      }
      if (u.includes('graph.facebook.com') && u.includes('/conversations')) {
        return jsonRes({ data: [] });
      }
      return jsonRes({});
    };

    const handler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    // 1. Replacing AMAIA token with extended token (expires_at = 0) works even without META_APP_SECRET
    debugMode = 'EXPIRES_ZERO';
    const saveZero = await callRpc('connectFacebookPage', [itTok, {
      id: '509365995824609',
      name: 'AMAIA Homes',
      accessToken: 'TOK_AMAIA_EXTENDED_V2',
      version: 'v26.0',
      status: 'active'
    }]);
    assert.equal(saveZero.ok, true);
    assert.equal(saveZero.page.expiryStatus, 'NO_SCHEDULED_EXPIRY');
    assert.equal(saveZero.page.expiresAt, '');
    assert.ok(saveZero.page.issuedAt);
    assert.ok(saveZero.page.dataAccessExpiresAt);

    // 2. Reload directory (verifyLive=false) preserves NO_SCHEDULED_EXPIRY and leaves Healthy Other Page untouched
    const dir = await callRpc('getFacebookPagesDirectory', [itTok, false]);
    const byId = new Map(dir.pages.map(p => [p.id, p]));
    assert.equal(byId.get('509365995824609').expiryStatus, 'NO_SCHEDULED_EXPIRY');
    assert.equal(byId.get('999000111222').expiryStatus, 'TIMESTAMP');
    assert.equal(byId.get('999000111222').expiresAt, '2027-03-01T00:00:00.000Z');

    // 3. If /debug_token hits rate limit (#4) during verifySingleFacebookPage on same token, persisted expiry is preserved
    debugMode = 'RATE_LIMIT';
    const vSame = await callRpc('verifySingleFacebookPage', [itTok, '509365995824609']);
    assert.equal(vSame.ok, true);
    assert.equal(vSame.expiryStatus, 'NO_SCHEDULED_EXPIRY');

    // 4. If user replaces AMAIA token while /debug_token fails, OLD expiry is NEVER reused for the new token
    const saveNewWhileRateLimited = await callRpc('connectFacebookPage', [itTok, {
      id: '509365995824609',
      name: 'AMAIA Homes',
      accessToken: 'TOK_AMAIA_V3_BRAND_NEW',
      version: 'v26.0',
      status: 'active'
    }]);
    assert.equal(saveNewWhileRateLimited.ok, true);
    assert.equal(saveNewWhileRateLimited.page.expiryStatus, 'UNABLE_TO_VERIFY');
    assert.equal(saveNewWhileRateLimited.page.expiresAt, '');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (oldAppId !== undefined) process.env.META_APP_ID = oldAppId; else delete process.env.META_APP_ID;
    if (oldAppSecret !== undefined) process.env.META_APP_SECRET = oldAppSecret; else delete process.env.META_APP_SECRET;
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('Landing Page auto-sync cron (/api/cron-landing-pages), overlap lock, AUTO_CRON vs MANUAL history, and vercel.json', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const lpCron = (vercelCfg.crons || []).find(c => c.path === '/api/cron-landing-pages');
  const mirrorCron = (vercelCfg.crons || []).find(c => c.path === '/api/cron-sync');
  assert.equal(lpCron, undefined, 'vercel.json must not contain /api/cron-landing-pages cron');
  assert.ok(vercelCfg.functions && vercelCfg.functions['api/cron-landing-pages.js'], 'api/cron-landing-pages.js function must remain configured');
  assert.ok(mirrorCron, 'vercel.json must keep /api/cron-sync daily cron');

  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'lp-cron-secret',
    CRON_SECRET: 'cron-secret-123'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const cronLpPath = require.resolve('../api/cron-landing-pages');
  const prevRpc = require.cache[rpcPath];
  const prevCronLp = require.cache[cronLpPath];
  const prevFetch = global.fetch;

  const fbLog = [];
  const itRow = [{ rowId: 1, name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'Active' }];

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];
    delete require.cache[cronLpPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(itRow);
      if (u.includes('/rest/v1/Agents')) return jsonRes([]);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes([]);
      if (u.includes('/rest/v1/GMerged_Leads')) return jsonRes([]);
      if (u.includes('/rest/v1/Landing_Page_Leads')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
          return jsonRes(rows);
        }
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.(\d+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      return jsonRes({});
    };

    const cronHandler = require('../api/cron-landing-pages');
    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      rpcHandler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // Reject unauthorized call without CRON_SECRET and reject query-string secret
    const unauthRes = await new Promise(resolve => {
      let code = 200;
      cronHandler({ method: 'GET', headers: {}, query: {} }, { status(c) { code = c; return this; }, json: b => resolve({ code, b }) });
    });
    assert.equal(unauthRes.code, 401);
    const querySecRes = await new Promise(resolve => {
      let code = 200;
      cronHandler({ method: 'GET', headers: {}, query: { secret: 'cron-secret-123' } }, { status(c) { code = c; return this; }, json: b => resolve({ code, b }) });
    });
    assert.equal(querySecRes.code, 401);

    // Authorized Vercel cron runs AUTO_CRON
    const autoRes = await new Promise(resolve => {
      let code = 200;
      cronHandler({ method: 'GET', headers: { 'x-vercel-cron': '1' }, query: {} }, { status(c) { code = c; return this; }, json: b => resolve({ code, b }) });
    });
    assert.equal(autoRes.code, 200);
    assert.equal(autoRes.b.ok, true);
    assert.equal(autoRes.b.triggerType, 'AUTO_CRON');

    // Manual run records MANUAL separately
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;
    const statusRes = await callRpc('getLandingPageSyncStatus', [itTok]);
    assert.equal(statusRes.autoSync.enabled, true);
    assert.equal(statusRes.autoSync.scheduler, 'Supabase Cron');
    assert.equal(statusRes.autoSync.schedule, '*/5 * * * *');
    assert.equal(statusRes.autoSync.lastAutoRun.triggerType, 'AUTO_CRON');

    // Active lock blocks overlapping manual run
    fbLog.unshift({
      _sheet_row: 99999,
      submission: JSON.stringify({
        __type: 'landing-page-sync-lock',
        active: true,
        lockId: 'active-auto',
        expiresAt: new Date(Date.now() + 60000).toISOString()
      })
    });
    const busyRes = await callRpc('runLandingPageSync', [itTok, {}]);
    assert.equal(busyRes.ok, false);
    assert.equal(busyRes.busy, true);
    assert.match(busyRes.error, /already running/);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
    if (prevCronLp) require.cache[cronLpPath] = prevCronLp; else delete require.cache[cronLpPath];
  }
});

test('Database & Storage IT auth (Pause/Resume/Sync), Egress tracker, and Safe Google Sheets read fallback', async () => {
  const env = {
    SUPABASE_URL: 'https://vrghumdniniprisqrvan.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'db-storage-fallback-secret',
    MIRROR_BRIDGE_WEBAPP_URL: 'https://mirror-bridge.invalid/exec',
    MIRROR_BRIDGE_SECRET: 'mirror-sec',
    MIRROR_SPREADSHEET_ID: '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc',
    SUPABASE_ACCESS_TOKEN: 'sbp_secret_pat_never_expose'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;

  const adminAccounts = [
    { rowId: 1, name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'Active' },
    { rowId: 2, name: 'Admin User', email: 'admin@test.com', pin: '1111', role: 'Admin', status: 'Active' }
  ];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Martin', email: 'cynthia@test.com', pin: '2222', role: 'Agent', status: 'Active' }
  ];
  const agents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', team: 'Team A', role: 'Agent', status: 'Active' }
  ];
  const fbLog = [];
  const auditLogs = [];
  let simulateSupabase402 = false;

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(adminAccounts);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/System_Logs')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => auditLogs.push(r));
        }
        return jsonRes(auditLogs);
      }
      if (u.includes('/rest/v1/rpc/get_supabase_storage_stats')) {
        return jsonRes({ db_size_mb: 120.5, quota_mb: 500, remaining_mb: 379.5, percent_used: 24.1, tables: [] });
      }
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
          return jsonRes(rows);
        }
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.(\d+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('/rest/v1/GMerged_Leads')) {
        if (simulateSupabase402) {
          return jsonRes({ message: 'Project restricted (402 Payment Required)' }, 402);
        }
        return jsonRes([{ id: 'L-SB-1', name: 'Live Lead', agent: 'Cynthia Martin', source: 'Landing Page', stage: 'Inquiry Stage' }]);
      }
      if (u.includes('docs.google.com/spreadsheets/d/')) {
        const payload = {
          status: 'ok',
          table: {
            cols: [{ label: 'id' }, { label: 'name' }, { label: 'agent' }, { label: 'source' }, { label: 'stage' }],
            rows: [
              { c: [{ v: 'L-BK-1' }, { v: 'Cynthia Backup Lead' }, { v: 'Cynthia Martin' }, { v: 'Landing Page' }, { v: 'Inquiry Stage' }] },
              { c: [{ v: 'L-BK-2' }, { v: 'Other Agent Lead' }, { v: 'Other Agent' }, { v: 'Landing Page' }, { v: 'Inquiry Stage' }] }
            ]
          }
        };
        return { ok: true, status: 200, text: async () => `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify(payload)});` };
      }
      if (u === env.MIRROR_BRIDGE_WEBAPP_URL) {
        return jsonRes({
          ok: true,
          op: 'status',
          spreadsheetId: '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc',
          state: {
            verified: { runId: 'auto-1', timestamp: '2026-12-09T00:00:05.000Z' },
            latest: {
              automatic: { runId: 'auto-1', status: 'COMPLETED', at: '2026-12-09T00:00:05.000Z', counts: { inserted: 3, updated: 2, unchanged: 100, rejected: 0 } },
              manual: { runId: 'man-1', status: 'COMPLETED', at: '2026-12-09T10:00:00.000Z', counts: { inserted: 1, updated: 0, unchanged: 100, rejected: 0 } }
            }
          }
        });
      }
      if (u.includes('api.supabase.com/v1/projects/')) return jsonRes({ organization_id: 'org_123' });
      if (u.includes('api.supabase.com/v1/organizations/org_123/usage')) {
        return jsonRes({
          period_start: '2026-12-01T00:00:00Z',
          period_end: '2027-01-01T00:00:00Z',
          usages: [{ metric: 'egress', usage: 2.5 * (1024 ** 3), capped_at: 5 * (1024 ** 3) }]
        });
      }
      if (u.includes('api.supabase.com/v1/organizations/org_123/billing/subscription')) {
        return jsonRes({ plan: { name: 'Free' }, spend_cap_enabled: true, current_period_start: '2026-12-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z' });
      }
      return jsonRes({});
    };

    const handler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    // 1. IT can Pause and Resume Auto-Archive without "Admin access required."
    const pauseRes = await callRpc('setAutoArchiveSettings', ['it@test.com', false]);
    assert.equal(pauseRes.ok, true);
    assert.equal(pauseRes.autoArchive.enabled, false);
    const resumeRes = await callRpc('setAutoArchiveSettings', ['it@test.com', true]);
    assert.equal(resumeRes.ok, true);
    assert.equal(resumeRes.autoArchive.enabled, true);

    // 2. Agent is denied Database & Storage controls
    const agentRes = await callRpc('setAutoArchiveSettings', ['cynthia@test.com', false]);
    assert.equal(agentRes, undefined); // rpc handler catches thrown error -> __rpcError, verified below via direct check
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;
    const cynthiaTok = (await callRpc('loginWithPin', ['cynthia@test.com', '2222'])).calendarToken;
    const agentSync = await callRpc('syncToBackupSpreadsheet', [cynthiaTok, false]);
    assert.equal(agentSync.ok, false);
    assert.match(agentSync.error, /IT/);

    // 3. Overview includes official Egress (without PAT) + Automatic Backup Sync proof + Fallback Readiness
    const ov = await callRpc('getDatabaseStorageOverview', ['it@test.com']);
    assert.equal(ov.ok, true);
    assert.equal(ov.egress.available, true);
    assert.equal(ov.egress.usedGb, 2.5);
    assert.equal(ov.egress.quotaGb, 5);
    assert.equal(ov.egress.percentUsed, 50);
    assert.equal(ov.egress.thresholdStatus, 'Healthy');
    assert.equal(JSON.stringify(ov).includes('sbp_secret_pat_never_expose'), false);
    assert.equal(ov.automaticBackupSync.lastAutoRun, '2026-12-09T00:00:05.000Z');
    assert.equal(ov.automaticBackupSync.lastManualRun, '2026-12-09T10:00:00.000Z');
    assert.equal(ov.fallbackReadiness.status, 'Ready');

    // 4. Safe Google Sheets read fallback activates on HTTP 402 and preserves Cynthia's canonical isolation
    simulateSupabase402 = true;
    const fbLeads = await callRpc('getAgentLeadsPageForSession', [cynthiaTok, { page: 1, pageSize: 30 }]);
    assert.equal(fbLeads.ok, true);
    assert.equal(fbLeads.backupMode, true);
    assert.equal(fbLeads.data.length, 1);
    assert.equal(fbLeads.data[0].id, 'L-BK-1');
    assert.equal(fbLeads.data[0].agent, 'Cynthia Martin');

    // 5. Audit log recorded IT actions in Facebook_Post_Log (__type: db-storage-audit), not System_Logs
    assert.equal(auditLogs.length, 0);
    assert.ok(fbLog.some(r => String(r.submission || '').includes('"__type":"db-storage-audit"') && String(r.submission || '').includes('pause_auto_archive')));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('Database Monitor clarity & DatabaseStorage 5-card UI structure', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const pageHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'analytics-storage', 'DatabaseStoragePage.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');
  assert.match(pageHtml, /Supabase Storage/);
  assert.match(pageHtml, /Egress \/ Bandwidth/);
  assert.match(pageHtml, /Automatic Backup Sync/);
  assert.match(pageHtml, /Backup Google Spreadsheet/);
  assert.match(pageHtml, /Fallback Readiness/);
  assert.match(pageHtml, /Transfer Old Records to Spreadsheet Database/);
  assert.match(jsHtml, /Additional Tables Blocked:/);
  assert.match(jsHtml, /historical archive row/);
  assert.match(jsHtml, /Differing records:/);
});


test('Messenger Inbox reply post-send auto-claim, failure safety, Agent protection, U006 Manny/Annalyn access, and Admin non-claim', async () => {
  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'messenger-reply-claim-secret'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  const prevFetch = global.fetch;

  const adminAccounts = [
    { id: 'AD-1', name: 'CRM Admin', email: 'admin@test.com', pin: '0000', role: 'Admin', status: 'active' }
  ];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Mabilin Martin', email: 'cynthia@test.com', pin: '1111', role: 'Agent', status: 'active' },
    { id: 'U020', name: 'Agent Bob', email: 'bob@test.com', pin: '2222', role: 'Agent', status: 'active' },
    { id: 'U006', name: 'Annalyn Salting Violenta, Manny Alberto Violenta', username: 'annalyn&manny', email: 'anniemazing2@gmail.com', pin: '3333', role: 'Agent', status: 'active' }
  ];
  const agents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', team: 'Team A', role: 'Agent', status: 'Active' },
    { name: 'Bob Cruz', email: 'bob@test.com', team: 'Team B', role: 'Agent', status: 'Active' },
    { name: 'Manny Alberto Violenta', email: 'violentamanny@gmail.com', team: 'Fiery Achievers', role: 'Agent', status: 'Active' },
    { name: 'Annalyn Salting Violenta', email: 'anniemazing2@gmail.com', team: 'Fiery Achievers', role: 'Agent', status: 'Active' }
  ];
  const fbLog = [
    {
      _sheet_row: 101,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '111000111',
        name: 'Shared Test Page',
        accessToken: 'PAGE_TOK_111',
        version: 'v26.0',
        status: 'active',
        agentEmails: ['cynthia@test.com', 'bob@test.com', 'anniemazing2@gmail.com']
      })
    },
    {
      _sheet_row: 102,
      submission: JSON.stringify({
        __type: 'agent-account-pairing',
        archivedAt: '__config__',
        accountId: 'U006',
        username: 'annalyn&manny',
        accountEmail: 'anniemazing2@gmail.com',
        primaryName: 'Manny Alberto Violenta',
        primaryEmail: 'violentamanny@gmail.com',
        displayName: 'Manny / Annalyn Violenta',
        active: true,
        memberNames: ['Manny Alberto Violenta', 'Annalyn Salting Violenta'],
        memberEmails: ['violentamanny@gmail.com', 'anniemazing2@gmail.com']
      })
    }
  ];

  // 5 distinct conversations mapped to 5 leads
  const leadsDb = [
    { id: 'PM-111000111-9001', name: 'Lead Unassigned 1', agent: '', originalAgent: '', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9001' },
    { id: 'PM-111000111-9002', name: 'Lead Unassigned Fail', agent: '', originalAgent: '', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9002' },
    { id: 'PM-111000111-9003', name: 'Lead Owned Cynthia', agent: 'Cynthia Martin', originalAgent: 'Cynthia Martin', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9003' },
    { id: 'PM-111000111-9004', name: 'Lead Owned Manny', agent: 'Manny Alberto Violenta', originalAgent: 'Manny Alberto Violenta', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9004' },
    { id: 'PM-111000111-9005', name: 'Lead Owned Annalyn', agent: 'Annalyn Salting Violenta', originalAgent: 'Annalyn Salting Violenta', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9005' },
    { id: 'PM-111000111-9006', name: 'Lead Unassigned U006', agent: '', originalAgent: '', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9006' },
    { id: 'PM-111000111-9007', name: 'Lead Unassigned Admin', agent: '', originalAgent: '', source: 'Facebook Messenger', createRequestId: 'messenger-import:messenger-111000111-9007' }
  ];

  const convToCustomer = {
    conv_1: { id: '9001', name: 'Lead Unassigned 1' },
    conv_2: { id: '9002', name: 'Lead Unassigned Fail' },
    conv_3: { id: '9003', name: 'Lead Owned Cynthia' },
    conv_4: { id: '9004', name: 'Lead Owned Manny' },
    conv_5: { id: '9005', name: 'Lead Owned Annalyn' },
    conv_6: { id: '9006', name: 'Lead Unassigned U006' },
    conv_7: { id: '9007', name: 'Lead Unassigned Admin' }
  };

  let failGraphSend = false;

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(adminAccounts);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) return jsonRes(fbLog);
      if (u.includes('/rest/v1/GMerged_Leads')) {
        if (method === 'PATCH') {
          const m = u.match(/id=eq\.([^&]+)/);
          const id = m ? decodeURIComponent(m[1]) : '';
          const body = JSON.parse(opts.body);
          const target = leadsDb.find(l => l.id === id);
          if (target) Object.assign(target, body);
          return jsonRes([target]);
        }
        const cr = u.match(/createRequestId=eq\.([^&]+)/);
        if (cr) return jsonRes(leadsDb.filter(l => l.createRequestId === decodeURIComponent(cr[1])));
        const idM = u.match(/id=eq\.([^&]+)/);
        if (idM) return jsonRes(leadsDb.filter(l => l.id === decodeURIComponent(idM[1])));
        const cM = u.match(/contact=eq\.([^&]+)/);
        if (cM) return jsonRes(leadsDb.filter(l => String(l.contact || '') === decodeURIComponent(cM[1])));
        const eM = u.match(/email=ilike\.([^&]+)/);
        if (eM) return jsonRes(leadsDb.filter(l => String(l.email || '').toLowerCase() === decodeURIComponent(eM[1]).toLowerCase()));
        if (u.includes('notes=ilike.') || u.includes('or=(')) return jsonRes([]);
        return jsonRes(leadsDb);
      }
      if (u.includes('graph.facebook.com')) {
        if (u.includes('/111000111/messages') && method === 'POST') {
          if (failGraphSend) {
            return jsonRes({ error: { message: 'Graph send failed', code: 100 } }, 400);
          }
          return jsonRes({ recipient_id: '9001', message_id: 'mid.ok' });
        }
        for (const [cid, cust] of Object.entries(convToCustomer)) {
          if (u.includes(`/${cid}/messages`)) {
            return jsonRes({
              data: [{ id: 'm_cust', from: { id: cust.id, name: cust.name }, created_time: new Date(Date.now() - 60000).toISOString() }]
            });
          }
          if (u.includes(`/${cid}`)) {
            return jsonRes({ id: cid, participants: { data: [{ id: '111000111', name: 'Shared Test Page' }, cust] } });
          }
        }
        return jsonRes({ data: [] });
      }
      return jsonRes({});
    };

    const handler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const cynthiaTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;
    const bobTok = (await callRpc('loginWithPin', ['bob@test.com', '2222'])).calendarToken;
    const u006Tok = (await callRpc('loginWithPin', ['annalyn&manny', '3333'])).calendarToken;
    const adminTok = (await callRpc('loginWithPin', ['admin@test.com', '0000'])).calendarToken;

    // Test 1: Unassigned lead + Agent sends successful CRM reply -> auto-claimed to Cynthia Martin
    failGraphSend = false;
    const t1 = await callRpc('sendMessengerReply', [cynthiaTok, '111000111', 'conv_1', 'Hello from CRM', 'req-test-1-1234567890']);
    assert.equal(t1.ok, true, t1.error);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9001').agent, 'Cynthia Martin');

    // Test 2: Unassigned lead + Graph send fails -> ownership remains blank
    failGraphSend = true;
    const t2 = await callRpc('sendMessengerReply', [cynthiaTok, '111000111', 'conv_2', 'Hello will fail', 'req-test-2-1234567890']);
    assert.equal(t2.ok, false);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9002').agent, '');

    // Test 3: Lead owned by Agent A (Cynthia) + Agent B (Bob) attempts CRM reply -> DENIED, owner unchanged
    failGraphSend = false;
    const t3 = await callRpc('sendMessengerReply', [bobTok, '111000111', 'conv_3', 'Bob stealing', 'req-test-3-1234567890']);
    assert.equal(t3.ok, false);
    assert.match(t3.error, /assigned to another agent/i);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9003').agent, 'Cynthia Martin');

    // Test 4: U006 + lead owned by Manny -> allowed
    const t4 = await callRpc('sendMessengerReply', [u006Tok, '111000111', 'conv_4', 'Reply Manny lead', 'req-test-4-1234567890']);
    assert.equal(t4.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9004').agent, 'Manny Alberto Violenta');

    // Test 5: U006 + lead owned by Annalyn -> allowed
    const t5 = await callRpc('sendMessengerReply', [u006Tok, '111000111', 'conv_5', 'Reply Annalyn lead', 'req-test-5-1234567890']);
    assert.equal(t5.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9005').agent, 'Annalyn Salting Violenta');

    // Test 6: U006 + Unassigned lead + successful reply -> owner = Manny Alberto Violenta
    const t6 = await callRpc('sendMessengerReply', [u006Tok, '111000111', 'conv_6', 'Claim U006 lead', 'req-test-6-1234567890']);
    assert.equal(t6.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9006').agent, 'Manny Alberto Violenta');

    // Test 7: Admin reply to Unassigned lead -> lead remains Unassigned
    const t7 = await callRpc('sendMessengerReply', [adminTok, '111000111', 'conv_7', 'Admin reply', 'req-test-7-1234567890']);
    assert.equal(t7.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9007').agent, '');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});


test('Messenger incremental checkpoint, 24h overlap, early pagination stop, code 4/17/32 backoff, 190 no-retry, revision polling, and cron-messenger-reconcile', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');
  const idxHtml = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
  const inboxHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'messenger-post', 'Inbox.html'), 'utf8');
  assert.match(jsHtml, /stepItMessengerBackfill_\(true, 'incremental'\)/);
  assert.match(jsHtml, /stepItMessengerBackfill_\(true, 'deep'\)/);
  assert.match(idxHtml, /Deep Historical Re-Sync/);
  assert.match(idxHtml, /gfb-auto-sync-card/);
  assert.match(inboxHtml, /getMessengerRevision/);

  const env = {
    SUPABASE_URL: 'https://source.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'fixture-key',
    SESSION_SECRET: 'messenger-incremental-secret',
    CRON_SECRET: 'cron-rec-sec',
    MESSENGER_RETRY_BASE_MS: '1'
  };
  const oldEnv = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]]));
  const rpcPath = require.resolve('../api/rpc');
  const cronRecPath = require.resolve('../api/cron-messenger-reconcile');
  const prevRpc = require.cache[rpcPath];
  const prevCronRec = require.cache[cronRecPath];
  const prevFetch = global.fetch;

  const adminAccounts = [
    { id: 'IT-1', name: 'IT User', email: 'it@test.com', pin: '3333', role: 'IT', status: 'active' }
  ];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Martin', email: 'cynthia@test.com', pin: '1111', role: 'Agent', status: 'active' }
  ];
  const agents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', team: 'Team A', role: 'Agent', status: 'Active' }
  ];
  const fbLog = [
    {
      _sheet_row: 101,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '111000111',
        name: 'Page One',
        accessToken: 'TOK_P1',
        version: 'v26.0',
        status: 'active',
        agentEmails: ['cynthia@test.com']
      })
    },
    {
      _sheet_row: 102,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '222000222',
        name: 'Page Two',
        accessToken: 'TOK_P2',
        version: 'v26.0',
        status: 'active',
        agentEmails: ['cynthia@test.com']
      })
    },
    {
      _sheet_row: 103,
      submission: JSON.stringify({
        __type: 'messenger-reconcile-state',
        archivedAt: '__config__',
        checkpoints: {
          '111000111': {
            pageId: '111000111',
            lastMessengerSyncAt: '2026-12-10T08:00:00.000Z',
            lastSuccessfulMessengerSyncAt: '2026-12-10T08:00:00.000Z'
          },
          '222000222': {
            pageId: '222000222',
            lastMessengerSyncAt: '2026-12-10T08:00:00.000Z',
            lastSuccessfulMessengerSyncAt: '2026-12-10T08:00:00.000Z'
          }
        },
        revisions: {}
      })
    }
  ];
  const leadsDb = [
    {
      id: 'PM-111000111-9001',
      name: 'Oct 2025 Lead',
      agent: 'Cynthia Martin',
      contact: '',
      email: '',
      source: 'Facebook Messenger',
      createRequestId: 'messenger-import:messenger-111000111-9001'
    }
  ];

  let convPage2Fetched = false;
  let throttleSequence = [];
  let failP2With190 = false;
  let p2Attempts = 0;

  try {
    Object.assign(process.env, env);
    delete require.cache[rpcPath];
    delete require.cache[cronRecPath];

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      const jsonRes = (data, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(data), json: async () => data });
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(adminAccounts);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.unshift(r));
          return jsonRes(rows);
        }
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.(\d+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('/rest/v1/GMerged_Leads')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => leadsDb.push(r));
          return jsonRes(rows);
        }
        if (method === 'PATCH') {
          const m = u.match(/id=eq\.([^&]+)/);
          const id = m ? decodeURIComponent(m[1]) : '';
          const body = JSON.parse(opts.body);
          const target = leadsDb.find(l => l.id === id);
          if (target) Object.assign(target, body);
          return jsonRes([target]);
        }
        const cr = u.match(/createRequestId=eq\.([^&]+)/);
        if (cr) return jsonRes(leadsDb.filter(l => l.createRequestId === decodeURIComponent(cr[1])));
        const idM = u.match(/id=eq\.([^&]+)/);
        if (idM) return jsonRes(leadsDb.filter(l => l.id === decodeURIComponent(idM[1])));
        const cM = u.match(/contact=eq\.([^&]+)/);
        if (cM) return jsonRes(leadsDb.filter(l => String(l.contact || '') === decodeURIComponent(cM[1])));
        const eM = u.match(/email=ilike\.([^&]+)/);
        if (eM) return jsonRes(leadsDb.filter(l => String(l.email || '').toLowerCase() === decodeURIComponent(eM[1]).toLowerCase()));
        if (u.includes('notes=ilike.') || u.includes('or=(')) return jsonRes([]);
        return jsonRes(leadsDb);
      }
      if (u.includes('graph.facebook.com')) {
        if (u.includes('111000111/conversations')) {
          if (throttleSequence.length) {
            const code = throttleSequence.shift();
            return jsonRes({ error: { code, message: `Throttle ${code}` } }, 400);
          }
          if (u.includes('after=CURSOR_OLD')) {
            convPage2Fetched = true;
            return jsonRes({
              data: [
                {
                  id: 'conv_old_page2',
                  updated_time: '2025-10-01T00:00:00.000Z',
                  participants: { data: [{ id: '111000111' }, { id: '9003', name: 'Very Old Lead' }] },
                  messages: { data: [{ id: 'm_old', from: { id: '9003', name: 'Very Old Lead' }, created_time: '2025-10-01T00:00:00.000Z', message: 'Call me 09171234568' }] }
                }
              ]
            });
          }
          return jsonRes({
            data: [
              {
                // Old conversation created Oct 2025, updated within 24h overlap (Dec 9 10:00Z >= Dec 9 08:00Z cutoff)
                id: 'conv_oct_reactivated',
                updated_time: '2026-12-09T10:00:00.000Z',
                participants: { data: [{ id: '111000111' }, { id: '9001', name: 'Oct 2025 Lead' }] },
                messages: { data: [{ id: 'm_react', from: { id: '9001', name: 'Oct 2025 Lead' }, created_time: '2026-12-09T10:00:00.000Z', message: 'Call me 09171234567' }] }
              },
              {
                // Below cutoff (Dec 8 < Dec 9 08:00Z) -> triggers early pagination stop!
                id: 'conv_below_cutoff',
                updated_time: '2026-12-08T00:00:00.000Z',
                participants: { data: [{ id: '111000111' }, { id: '9002', name: 'Below Cutoff' }] },
                messages: { data: [{ id: 'm_below', from: { id: '9002', name: 'Below Cutoff' }, created_time: '2026-12-08T00:00:00.000Z', message: '09170009002' }] }
              }
            ],
            paging: { cursors: { after: 'CURSOR_OLD' }, next: 'https://graph.facebook.com/next' }
          });
        }
        if (u.includes('222000222/conversations')) {
          if (u.includes('limit=1')) return jsonRes({ data: [] });
          p2Attempts++;
          if (failP2With190) {
            return jsonRes({ error: { code: 190, message: 'Token expired' } }, 400);
          }
          return jsonRes({ data: [] });
        }
        if (u.includes('111000111?fields=id,name')) return jsonRes({ id: '111000111', name: 'Page One' });
        if (u.includes('222000222?fields=id,name')) return jsonRes({ id: '222000222', name: 'Page Two' });
        if (u.includes('/subscribed_apps')) return jsonRes({ data: [{ subscribed_fields: ['messages'] }] });
        if (u.includes('/111000111/messages') && method === 'POST') return jsonRes({ message_id: 'mid.reply.ok' });
        if (u.includes('/conv_oct_reactivated')) {
          if (u.includes('/messages')) return jsonRes({ data: [{ id: 'm_c', from: { id: '9001', name: 'Oct 2025 Lead' }, created_time: new Date(Date.now() - 60000).toISOString() }] });
          return jsonRes({ id: 'conv_oct_reactivated', participants: { data: [{ id: '111000111' }, { id: '9001', name: 'Oct 2025 Lead' }] } });
        }
        if (u.includes('9001?fields=')) return jsonRes({ name: 'Oct 2025 Lead' });
        return jsonRes({ data: [] });
      }
      return jsonRes({});
    };

    const handler = require('../api/rpc');
    const cronRecHandler = require('../api/cron-messenger-reconcile');
    const callRpc = (method, args = []) => new Promise(resolve => {
      handler({ method: 'POST', body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;
    const cynthiaTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;

    // 1–4 & 9–12: Incremental mode with code 4, 17, 32 transient retries on Page 1, early stop at cutoff, and 190 no-retry on Page 2
    throttleSequence = [4, 17, 32];
    failP2With190 = true;
    p2Attempts = 0;
    const incRes = await callRpc('runMessengerBackfillStep', [itTok, { restart: true, mode: 'incremental' }]);
    assert.equal(incRes.ok, true);
    assert.equal(convPage2Fetched, false, 'Incremental mode must stop pagination at cutoff and NOT fetch page 2');
    assert.equal(leadsDb.find(l => l.id === 'PM-111000111-9001').contact, '09171234567', 'Oct 2025 conv with recent updated_time must be enriched');
    assert.equal(leadsDb.some(l => l.id === 'PM-111000111-9002'), false, 'Conv below 24h cutoff must be skipped');
    assert.equal(p2Attempts, 1, 'Code 190 expired token must NOT be retried as throttle');

    const recRow = fbLog.find(r => r._sheet_row === 103);
    const recState = JSON.parse(recRow.submission);
    assert.notEqual(recState.checkpoints['111000111'].lastMessengerSyncAt, '2026-12-10T08:00:00.000Z', 'Successful Page checkpoint must advance');
    assert.equal(recState.checkpoints['222000222'].lastMessengerSyncAt, '2026-12-10T08:00:00.000Z', 'Failed Page checkpoint must NOT advance');
    assert.equal(recState.checkpoints['222000222'].lastIncrementalStatus, 'TOKEN_EXPIRED');

    // 5. Deep Historical Re-Sync still scans full history (fetches page 2)
    failP2With190 = false;
    convPage2Fetched = false;
    let deepRes = await callRpc('runMessengerBackfillStep', [itTok, { restart: true, mode: 'deep' }]);
    while (deepRes.ok && deepRes.state && !deepRes.state.done) {
      deepRes = await callRpc('runMessengerBackfillStep', [itTok, { restart: false, mode: 'deep' }]);
    }
    assert.equal(convPage2Fetched, true, 'Deep Historical Re-Sync must scan older conversation pages');
    assert.equal(leadsDb.some(l => l.id === 'PM-111000111-9003'), true);

    // 13–17. Webhook updates revision + enriches email + stamps db_updated_at; CRM reply updates revision
    const revBefore = (await callRpc('getMessengerRevision', [cynthiaTok, '111000111'])).revision;
    await handler.handleMessengerWebhookPayload_({
      object: 'page',
      entry: [{
        id: '111000111',
        messaging: [{
          sender: { id: '9001' },
          timestamp: Date.now(),
          message: { mid: 'mid.wh.1', text: 'Email me at oct2025@test.com' }
        }]
      }]
    });
    const revAfterWebhook = (await callRpc('getMessengerRevision', [cynthiaTok, '111000111'])).revision;
    assert.notEqual(revAfterWebhook, revBefore, 'Webhook must bump Page revision');
    const enrichedLead = leadsDb.find(l => l.id === 'PM-111000111-9001');
    assert.equal(enrichedLead.email, 'oct2025@test.com');
    assert.ok(enrichedLead.db_updated_at);

    await new Promise(r => setTimeout(r, 5));
    const replyRes = await callRpc('sendMessengerReply', [cynthiaTok, '111000111', 'conv_oct_reactivated', 'Thanks!', 'req-rev-1234567890']);
    assert.equal(replyRes.ok, true);
    const revAfterReply = (await callRpc('getMessengerRevision', [cynthiaTok, '111000111'])).revision;
    assert.notEqual(revAfterReply, revAfterWebhook, 'Successful CRM reply must bump Page revision');

    // Scheduled hourly reconciliation endpoint auth & execution
    const unauthCron = await new Promise(resolve => {
      let code = 200;
      cronRecHandler({ method: 'GET', headers: {}, query: {} }, { status(c) { code = c; return this; }, json: b => resolve({ code, b }) });
    });
    assert.equal(unauthCron.code, 401);
    const authCron = await new Promise(resolve => {
      let code = 200;
      cronRecHandler({ method: 'POST', headers: { authorization: 'Bearer cron-rec-sec' }, query: {} }, { status(c) { code = c; return this; }, json: b => resolve({ code, b }) });
    });
    assert.equal(authCron.code, 200);
    assert.equal(authCron.b.ok, true);
    assert.equal(authCron.b.triggerType, 'AUTO_CRON');
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
    if (prevCronRec) require.cache[cronRecPath] = prevCronRec; else delete require.cache[cronRecPath];
  }
});

test('Messenger Auto Sync tracker: health states, AUTO_CRON vs MANUAL_INCREMENTAL vs MANUAL_DEEP separation, 10-run history, per-page details, and UI', async () => {
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET,
    CRON_SECRET: process.env.CRON_SECRET
  };
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  process.env.SESSION_SECRET = 'mock-auth-secret-123456';
  process.env.CRON_SECRET = 'cron-tracker-sec';

  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];

  const adminAccounts = [{ id: 'IT1', name: 'IT User', email: 'it@test.com', role: 'IT', status: 'active', pin: '3333' }];
  const agentAccounts = [{ id: 'AG1', name: 'Agent User', email: 'agent@test.com', role: 'Agent', status: 'active', pin: '1111' }];
  const agents = [{ id: 'A1', name: 'Agent User', email: 'agent@test.com', role: 'Sales Agent', status: 'Active' }];
  const fbLog = [
    {
      _sheet_row: 1,
      submission: JSON.stringify({
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: '222000222',
        name: 'Tracker Test Page',
        accessToken: 'TOK_TRACKER_SECRET',
        version: 'v26.0',
        status: 'active',
        readyForAutoCapture: true,
        webhookStatus: 'Subscribed',
        permissionsOk: true,
        tokenStatus: 'Valid'
      })
    }
  ];
  const leadsDb = [];
  const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  try {
    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(adminAccounts);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
          return jsonRes(rows);
        }
        if (method === 'PATCH') {
          const m = u.match(/_sheet_row=eq\.([^&]+)/);
          const sr = m ? Number(m[1]) : 0;
          const body = JSON.parse(opts.body);
          const idx = fbLog.findIndex(r => r._sheet_row === sr);
          if (idx >= 0) fbLog[idx] = { ...fbLog[idx], ...body };
          return jsonRes([fbLog[idx]]);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('/rest/v1/GMerged_Leads')) return jsonRes(leadsDb);
      if (u.includes('graph.facebook.com')) {
        if (u.includes('/222000222?')) return jsonRes({ id: '222000222', name: 'Tracker Test Page' });
        if (u.includes('/222000222/subscribed_apps')) return jsonRes({ data: [{ subscribed_fields: ['messages'] }] });
        if (u.includes('/222000222/permissions')) return jsonRes({ data: [{ permission: 'pages_messaging', status: 'granted' }] });
        if (u.includes('/222000222/conversations')) return jsonRes({ data: [] });
        return jsonRes({ data: [] });
      }
      return jsonRes([]);
    };

    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      const req = { method: 'POST', headers: { 'content-type': 'application/json' }, body: { method, args } };
      const res = { status() { return this; }, json: r => resolve(r.result) };
      rpcHandler(req, res);
    });
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;
    const agentTok = (await callRpc('loginWithPin', ['agent@test.com', '1111'])).calendarToken;

    // IT-only guard
    const denied = await callRpc('getMessengerReconcileStatus', [agentTok]);
    assert.equal(denied.ok, false);

    // Initial Not Configured state
    const initRes = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(initRes.ok, true);
    assert.equal(initRes.reconcileStatus.health, 'Not Configured');
    assert.equal(initRes.reconcileStatus.scheduleLabel, 'Every 60 minutes');

    // Run automatic reconciliation (AUTO_CRON)
    const autoRun = await rpcHandler.runScheduledMessengerReconcile({ stepBudgetMs: 10000, maxChunks: 5 });
    assert.equal(autoRun.ok, true);
    assert.equal(autoRun.triggerType, 'AUTO_CRON');

    const afterAuto = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(afterAuto.reconcileStatus.health, 'Active');
    assert.ok(afterAuto.reconcileStatus.lastAutoRun);
    assert.equal(afterAuto.reconcileStatus.lastAutoRun.runId, autoRun.runId);
    assert.equal(afterAuto.reconcileStatus.lastManualRun, null);
    assert.equal(afterAuto.reconcileStatus.lastDeepRun, null);

    // Run Manual Incremental Sync -> updates lastManualRun, NOT lastAutoRun
    const manRes = await callRpc('runMessengerBackfillStep', [itTok, { restart: true, mode: 'incremental' }]);
    assert.equal(manRes.ok, true);
    const afterMan = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(afterMan.reconcileStatus.lastAutoRun.runId, autoRun.runId);
    assert.ok(afterMan.reconcileStatus.lastManualRun);
    assert.equal(afterMan.reconcileStatus.lastManualRun.triggerType, 'MANUAL_INCREMENTAL');

    // Run Deep Historical Re-Sync -> updates lastDeepRun, NOT lastAutoRun or lastManualRun
    const deepRes = await callRpc('runMessengerBackfillStep', [itTok, { restart: true, mode: 'deep' }]);
    assert.equal(deepRes.ok, true);
    const afterDeep = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(afterDeep.reconcileStatus.lastAutoRun.runId, autoRun.runId);
    assert.equal(afterDeep.reconcileStatus.lastManualRun.runId, manRes.state.runId);
    assert.ok(afterDeep.reconcileStatus.lastDeepRun);
    assert.equal(afterDeep.reconcileStatus.lastDeepRun.triggerType, 'MANUAL_DEEP');
    assert.equal(afterDeep.reconcileStatus.recentRuns.length, 3);

    // Per-page details in getFacebookPagesDirectory
    const dirRes = await callRpc('getFacebookPagesDirectory', [itTok, false]);
    assert.equal(dirRes.ok, true);
    const pg = dirRes.pages.find(p => p.id === '222000222');
    assert.ok(pg);
    assert.ok(pg.lastIncrementalSyncAt);
    assert.ok(pg.lastAutoReconcileAt);
    assert.equal(pg.checkpointStatus, 'Up to date');

    // Running, Delayed, Error, and 10-run history cap checks via reconcile state row
    const recRow = fbLog.find(r => String(r.submission || '').includes('messenger-reconcile-state'));
    const recState = JSON.parse(recRow.submission);
    recState.recentRuns = Array.from({ length: 12 }, (_, i) => ({
      runId: 'R-' + i,
      triggerType: 'AUTO_CRON',
      mode: 'incremental',
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: 1200,
      status: 'SUCCESS',
      pagesChecked: 1
    }));
    recState.activeRun = {
      runId: 'RUN-ACTIVE',
      triggerType: 'AUTO_CRON',
      mode: 'incremental',
      startedAt: new Date().toISOString(),
      lastProgressAt: new Date().toISOString(),
      currentIndex: 13,
      eligiblePages: 37,
      pagesProcessed: 13,
      currentPageId: '222000222',
      currentPageName: 'Tracker Test Page',
      done: false
    };
    recRow.submission = JSON.stringify(recState);
    const runningRes = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(runningRes.reconcileStatus.health, 'Running');
    assert.equal(runningRes.reconcileStatus.recentRuns.length, 10);

    // Delayed (>90m ago)
    recState.activeRun = null;
    recState.lastAutoRun = Object.assign({}, recState.lastAutoRun, {
      status: 'SUCCESS',
      finishedAt: new Date(Date.now() - 100 * 60 * 1000).toISOString()
    });
    recRow.submission = JSON.stringify(recState);
    const delayedRes = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(delayedRes.reconcileStatus.health, 'Delayed');

    // Error state + safe failedPages (no secrets)
    recState.lastAutoRun = Object.assign({}, recState.lastAutoRun, {
      status: 'ERROR',
      finishedAt: new Date().toISOString(),
      errors: 1,
      failedPages: [{ pageId: '222000222', pageName: 'Tracker Test Page', category: 'Rate limited', timestamp: new Date().toISOString() }]
    });
    recRow.submission = JSON.stringify(recState);
    const errRes = await callRpc('getMessengerReconcileStatus', [itTok]);
    assert.equal(errRes.reconcileStatus.health, 'Error');
    const serialized = JSON.stringify(errRes);
    assert.ok(!serialized.includes('TOK_TRACKER_SECRET'));
    assert.ok(!serialized.includes('cron-tracker-sec'));

    // UI structural checks
    const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
    const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');
    assert.ok(indexHtml.includes('id="gfb-auto-sync-card"'));
    assert.ok(indexHtml.includes('View Sync Details'));
    assert.ok(indexHtml.includes('Recent Sync History'));
    assert.ok(indexHtml.includes('View Errors'));
    assert.ok(jsHtml.includes('getMessengerReconcileStatus'));
    assert.ok(jsHtml.includes('45000'));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Agent Post Add-Page removal, clickable Lead rows, authorized soft-delete, U006 shared delete, and Lead_Activities audit', async () => {
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET
  };
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  process.env.SESSION_SECRET = 'mock-auth-secret-123456';

  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];

  const adminAccounts = [{ id: 'ADM1', name: 'Admin User', email: 'admin@test.com', role: 'Admin', status: 'active', pin: '2222' }];
  const itAccounts = [{ id: 'IT1', name: 'IT User', email: 'it@test.com', role: 'IT', status: 'active', pin: '3333' }];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Agent', status: 'active', pin: '1111' },
    { id: 'U006', name: 'Manny / Annalyn Violenta', email: 'anniemazing2@gmail.com', username: 'annalyn&manny', role: 'Agent', status: 'active', pin: '6666' },
    { id: 'U020', name: 'Other Agent', email: 'other@test.com', role: 'Agent', status: 'active', pin: '4444' }
  ];
  const agents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', team: 'Team A', role: 'Sales Agent', status: 'Active' },
    { name: 'Manny Alberto Violenta', email: 'violentamanny@gmail.com', team: 'Team B', role: 'Sales Agent', status: 'Active' },
    { name: 'Annalyn Salting Violenta', email: 'anniemazing2@gmail.com', team: 'Team B', role: 'Sales Agent', status: 'Active' },
    { name: 'Other Agent', email: 'other@test.com', team: 'Team C', role: 'Sales Agent', status: 'Active' }
  ];
  const leadsDb = [
    { id: 'L-CYN-1', name: 'Cynthia Lead', agent: 'Cynthia Martin', lead_status: 'active', source: 'Landing Page', stage: 'Inquiry Stage', db_created_at: '2026-12-01T00:00:00.000Z' },
    { id: 'L-OTH-1', name: 'Other Lead', agent: 'Other Agent', lead_status: 'active', source: 'Facebook Messenger', stage: 'Inquiry Stage', db_created_at: '2026-12-01T00:00:00.000Z' },
    { id: 'L-U006-1', name: 'Shared Lead', agent: 'Manny Alberto Violenta', lead_status: 'active', source: 'Landing Page', stage: 'Inquiry Stage', db_created_at: '2026-12-01T00:00:00.000Z' },
    { id: 'L-UNAS-1', name: 'Unassigned Lead', agent: '', lead_status: 'active', source: 'Facebook Messenger', stage: 'Inquiry Stage', db_created_at: '2026-12-01T00:00:00.000Z' }
  ];
  const activitiesDb = [];
  const fbLog = [];
  const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  try {
    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      const method = (opts.method || 'GET').toUpperCase();
      if (u.includes('/rest/v1/Admin_Accounts')) {
        if (u.includes('it%40test.com')) return jsonRes(itAccounts);
        return jsonRes(adminAccounts.concat(itAccounts));
      }
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/FB_Page_Access')) return jsonRes([]);
      if (u.includes('/rest/v1/Lead_Activities')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => activitiesDb.push(r));
          return jsonRes(rows);
        }
        return jsonRes(activitiesDb);
      }
      if (u.includes('/rest/v1/Facebook_Post_Log')) {
        if (method === 'POST') {
          const rows = JSON.parse(opts.body);
          (Array.isArray(rows) ? rows : [rows]).forEach(r => fbLog.push(r));
          return jsonRes(rows);
        }
        return jsonRes(fbLog);
      }
      if (u.includes('/rest/v1/GMerged_Leads')) {
        if (method === 'PATCH') {
          const m = u.match(/id=eq\.([^&]+)/);
          const id = m ? decodeURIComponent(m[1]) : '';
          const body = JSON.parse(opts.body);
          const row = leadsDb.find(l => l.id === id);
          if (row) Object.assign(row, body);
          return jsonRes(row ? [row] : []);
        }
        const m = u.match(/id=eq\.([^&]+)/);
        if (m) return jsonRes(leadsDb.filter(l => l.id === decodeURIComponent(m[1])));
        return jsonRes(leadsDb);
      }
      if (u.includes('graph.facebook.com')) {
        if (u.includes('/333000333?')) return jsonRes({ id: '333000333', name: 'IT Added Page' });
        if (u.includes('/333000333/subscribed_apps')) return jsonRes({ data: [{ subscribed_fields: ['messages'] }] });
        if (u.includes('/333000333/permissions')) return jsonRes({ data: [{ permission: 'pages_messaging', status: 'granted' }] });
        return jsonRes({ data: [] });
      }
      return jsonRes([]);
    };

    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      const req = { method: 'POST', headers: { 'content-type': 'application/json' }, body: { method, args } };
      const res = { status() { return this; }, json: r => resolve(r.result) };
      rpcHandler(req, res);
    });

    const cynthiaTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;
    const u006Tok = (await callRpc('loginWithPin', ['annalyn&manny', '6666'])).calendarToken;
    const itTok = (await callRpc('loginWithPin', ['it@test.com', '3333'])).calendarToken;

    // 1-4. Agent cannot Add Page on backend; IT can Add Page; Agent can Request Facebook Page Access
    const agentAdd = await callRpc('connectFacebookPage', [cynthiaTok, { id: '333000333', accessToken: 'TOK', version: 'v26.0' }]);
    assert.equal(agentAdd.ok, false);
    const itAdd = await callRpc('connectFacebookPage', [itTok, { id: '333000333', accessToken: 'TOK_SECRET_IT', version: 'v26.0' }]);
    assert.equal(itAdd.ok, true);
    const reqAccess = await callRpc('submitFacebookPageAccessRequest', [cynthiaTok, { pageName: 'Savia Page', currentManager: 'Bea Sarong' }]);
    assert.equal(reqAccess.ok, true);

    // 7. Agent can soft-delete own authorized lead + audit logged
    const delOwn = await callRpc('deleteLeadForSession', [cynthiaTok, 'L-CYN-1']);
    assert.equal(delOwn.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'L-CYN-1').lead_status, 'deleted');
    const cynLeadsAfter = await callRpc('getLeadsPageDataForSession', [cynthiaTok]);
    assert.equal(cynLeadsAfter.ok, true);
    const cynRows = (cynLeadsAfter.data && cynLeadsAfter.data.leads) || [];
    assert.equal(cynRows.some(l => l.id === 'L-CYN-1'), false);
    assert.ok(activitiesDb.some(a => a.leadId === 'L-CYN-1' && a.type === 'Lead Deleted' && a.description.includes('DELETE_LEAD') && !a.description.includes('1111')));

    // 8. Agent cannot delete another Agent's lead or Unassigned lead
    const delForeign = await callRpc('deleteLeadForSession', [cynthiaTok, 'L-OTH-1']);
    assert.equal(delForeign.ok, false);
    assert.equal(leadsDb.find(l => l.id === 'L-OTH-1').lead_status, 'active');
    const delUnassigned = await callRpc('deleteLeadForSession', [cynthiaTok, 'L-UNAS-1']);
    assert.equal(delUnassigned.ok, false);
    assert.equal(leadsDb.find(l => l.id === 'L-UNAS-1').lead_status, 'active');

    // 9. Shared account U006 authorization follows existing member rules
    const u006Foreign = await callRpc('deleteLeadForSession', [u006Tok, 'L-OTH-1']);
    assert.equal(u006Foreign.ok, false);
    const u006Own = await callRpc('deleteLeadForSession', [u006Tok, 'L-U006-1']);
    assert.equal(u006Own.ok, true);
    assert.equal(leadsDb.find(l => l.id === 'L-U006-1').lead_status, 'deleted');

    // 1-3, 5-6, 10-11. UI structural checks (Post.html, Leads.html, Leads.js.html)
    const postHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'messenger-post', 'Post.html'), 'utf8');
    const leadsHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'leads', 'Leads.html'), 'utf8');
    const leadsJs = fs.readFileSync(path.join(__dirname, '..', 'modules', 'leads', 'Leads.js.html'), 'utf8');
    assert.ok(postHtml.includes('#post-add-page[hidden]{display:none!important}'));
    assert.ok(postHtml.includes("addBtn.style.display=admin?'':'none'"));
    assert.ok(postHtml.includes('id="post-request-page-access"'));
    assert.ok(leadsHtml.includes('Delete this lead?'));
    assert.ok(leadsHtml.includes('This lead will be removed from the active CRM leads list.'));
    assert.ok(leadsHtml.includes('cursor:pointer'));
    assert.ok(leadsJs.includes('onLeadRowClick(event,'));
    assert.ok(leadsJs.includes('openDetailsModalById(leadId)'));
    assert.ok(leadsJs.includes('canDeleteLead_(l)'));
    assert.ok(leadsJs.includes('>Delete Lead</button>'));
    assert.ok(leadsJs.includes('removeDeletedLeadFromLocalState_(id)'));
    assert.ok(leadsJs.includes("showToast('Lead deleted successfully.')"));
    assert.ok(leadsJs.includes('deleteLeadForSession'));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Merged Database & Storage: sidebar cleanup, 3 tabs (Overview | Sync Monitor | Archive & Fallback), it-monitor redirect, and Agent denial', async () => {
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'Index.html'), 'utf8');
  const dbPageHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'analytics-storage', 'DatabaseStoragePage.html'), 'utf8');
  const dbJsHtml = fs.readFileSync(path.join(__dirname, '..', 'modules', 'analytics-storage', 'DatabaseStorage.js.html'), 'utf8');
  const jsHtml = fs.readFileSync(path.join(__dirname, '..', 'Javascript.html'), 'utf8');

  // 1. Database Monitor removed from sidebar; Database & Storage remains
  assert.ok(!indexHtml.includes('id="nav-it-monitor"'));
  assert.ok(!indexHtml.includes('id="page-it-monitor"'));
  assert.ok(indexHtml.includes('id="nav-database-storage"'));

  // 2-5. Three tabs + side-by-side cards + Egress always visible + Sync Monitor + Archive & Fallback
  assert.ok(dbPageHtml.includes('id="db-global-health-bar"'));
  assert.ok(dbPageHtml.includes("switchDbStorageTab('overview')"));
  assert.ok(dbPageHtml.includes("switchDbStorageTab('sync-monitor')"));
  assert.ok(dbPageHtml.includes("switchDbStorageTab('archive-fallback')"));
  assert.ok(dbPageHtml.includes('id="db-tab-overview"'));
  assert.ok(dbPageHtml.includes('id="db-tab-sync-monitor"'));
  assert.ok(dbPageHtml.includes('id="db-tab-archive-fallback"'));
  assert.ok(dbPageHtml.includes('id="db-egress-card"'));
  assert.ok(dbPageHtml.includes('Sync Backup Now'));
  assert.ok(dbPageHtml.includes('Backup Sync Monitor'));
  assert.ok(dbPageHtml.includes('id="it-btn-verify"'));
  assert.ok(dbPageHtml.includes('id="it-btn-sync"'));
  assert.ok(dbPageHtml.includes('id="it-btn-cancel-sync"'));
  assert.ok(dbPageHtml.includes('id="it-mirror-tables-body"'));
  assert.ok(dbPageHtml.includes('id="db-af-archive-badge"'));
  assert.ok(dbPageHtml.includes('Transfer Old Records to Spreadsheet Database'));
  assert.ok(dbPageHtml.includes('Fallback Readiness'));

  // 6-8. Tab switching, global health, manual cancelled clarity, and old it-monitor redirect
  assert.ok(dbJsHtml.includes('function switchDbStorageTab('));
  assert.ok(dbJsHtml.includes('function renderDbGlobalHealth_('));
  assert.ok(jsHtml.includes("if (pageName === 'it-monitor')"));
  assert.ok(jsHtml.includes("switchDbStorageTab('sync-monitor')"));
  assert.ok(jsHtml.includes('manualCancelledNote'));

  // 14. Agent denied from backend database & monitor controls
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET
  };
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  process.env.SESSION_SECRET = 'mock-auth-secret-123456';
  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];
  const jsonRes = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

  try {
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes([{ id: 'IT1', name: 'IT User', email: 'it@test.com', role: 'IT', status: 'active', pin: '3333' }]);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes([{ id: 'U010', name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Agent', status: 'active', pin: '1111' }]);
      if (u.includes('/rest/v1/Agents')) return jsonRes([{ name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Sales Agent', status: 'Active' }]);
      return jsonRes([]);
    };
    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      rpcHandler({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { method, args } }, { status() { return this; }, json: r => resolve(r && r.__rpcError ? { ok: false, error: r.__rpcError } : r.result) });
    });
    const agentTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;
    const agOverview = await callRpc('getDatabaseStorageOverview', ['cynthia@test.com']);
    assert.equal(agOverview.ok, false);
    const agArchive = await callRpc('setAutoArchiveSettings', ['cynthia@test.com', false]);
    assert.equal(agArchive.ok, false);
    const agCancel = await callRpc('cancelItManualSync', [agentTok]);
    assert.equal(agCancel.ok, false);
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Hybrid Data Architecture: Admin server-side pagination, Dashboard aggregation, SQL-filtered Reports, U006, and Google Sheets archive fallback', async () => {
  const prevFetch = global.fetch;
  const oldEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET,
    HOT_DATA_RETENTION_DAYS: process.env.HOT_DATA_RETENTION_DAYS
  };
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
  process.env.SESSION_SECRET = 'mock-auth-secret-123456';
  process.env.HOT_DATA_RETENTION_DAYS = '90';

  const rpcPath = require.resolve('../api/rpc');
  const prevRpc = require.cache[rpcPath];
  delete require.cache[rpcPath];

  const adminAccounts = [{ id: 'ADM1', name: 'Admin User', email: 'admin@test.com', role: 'Admin', status: 'active', pin: '2222' }];
  const agentAccounts = [
    { id: 'U010', name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Agent', status: 'active', pin: '1111' },
    { id: 'U006', name: 'Manny / Annalyn Violenta', email: 'anniemazing2@gmail.com', username: 'annalyn&manny', role: 'Agent', status: 'active', pin: '6666' }
  ];
  const agents = [
    { name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Sales Agent', status: 'Active' },
    { name: 'Manny Alberto Violenta', email: 'violentamanny@gmail.com', role: 'Sales Agent', status: 'Active' },
    { name: 'Annalyn Salting Violenta', email: 'anniemazing2@gmail.com', role: 'Sales Agent', status: 'Active' }
  ];

  const sbLeads = [
    { id: 'L-SB-1', name: 'Live Cynthia', contact: '09171111111', email: 'c1@test.com', agent: 'Cynthia Martin', stage: 'Inquiry Stage', temperature: 'Hot', budget: '3000000', source: 'Landing Page', createRequestId: 'req-1', lead_status: 'active', db_created_at: '2026-12-10T00:00:00.000Z' },
    { id: 'L-SB-2', name: 'Live Manny', contact: '09172222222', email: 'm1@test.com', agent: 'Manny Alberto Violenta', stage: 'Closed Sales', temperature: 'Warm', budget: '5000000', source: 'Facebook Messenger', createRequestId: 'req-2', lead_status: 'active', db_created_at: '2026-12-09T00:00:00.000Z' },
    { id: 'L-SB-3', name: 'Live Annalyn', contact: '09173333333', email: 'a1@test.com', agent: 'Annalyn Salting Violenta', stage: 'Site Tour', temperature: 'Cold', budget: '2000000', source: 'Referral', createRequestId: 'req-3', lead_status: 'active', db_created_at: '2026-12-08T00:00:00.000Z' }
  ];
  const gvizSheetRows = [
    // Duplicate of L-SB-1 (should dedupe against Supabase)
    ['L-SB-1', 'Live Cynthia', '09171111111', 'c1@test.com', 'Cynthia Martin', 'Inquiry Stage', 'Hot', '3000000', 'Landing Page', 'req-1', '2026-12-10'],
    // Historical Cynthia lead only in Google Sheets
    ['L-ARC-CYN', 'Archived Cynthia', '09174444444', 'arc_cyn@test.com', 'Cynthia Martin', 'Closed Sales', 'Cold', '4000000', 'Landing Page', 'req-arc-1', '2025-05-01'],
    // Historical Manny lead only in Google Sheets
    ['L-ARC-MAN', 'Archived Manny', '09175555555', 'arc_man@test.com', 'Manny Alberto Violenta', 'Closed Sales', 'Warm', '6000000', 'Facebook Messenger', 'req-arc-2', '2025-04-01']
  ];
  const gvizCols = ['id', 'name', 'contact', 'email', 'agent', 'stage', 'temperature', 'budget', 'source', 'createRequestId', 'createdAt'];
  const gvizPayload = 'google.visualization.Query.setResponse(' + JSON.stringify({
    status: 'ok',
    table: {
      cols: gvizCols.map(l => ({ label: l })),
      rows: gvizSheetRows.map(r => ({ c: r.map(v => ({ v })) }))
    }
  }) + ');';

  const recordedUrls = [];
  const jsonRes = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...extraHeaders } });

  try {
    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      recordedUrls.push(u);
      if (u.includes('docs.google.com/spreadsheets')) {
        return new Response(gvizPayload, { status: 200, headers: { 'content-type': 'text/plain' } });
      }
      if (u.includes('/rest/v1/Admin_Accounts')) return jsonRes(adminAccounts);
      if (u.includes('/rest/v1/Agent_Accounts')) return jsonRes(agentAccounts);
      if (u.includes('/rest/v1/Agents')) return jsonRes(agents);
      if (u.includes('/rest/v1/Project%20Models') || u.includes('/rest/v1/Project_Models')) return jsonRes([]);
      if (u.includes('/rest/v1/rpc/crm_admin_dashboard_summary')) {
        return jsonRes({
          total: 3,
          budget: 10000000,
          unassignedCount: 0,
          stages: [{ stage: 'Inquiry Stage', count: 1 }, { stage: 'Closed Sales', count: 1 }, { stage: 'Site Tour', count: 1 }],
          temperatures: [{ temperature: 'Hot', count: 1 }, { temperature: 'Warm', count: 1 }, { temperature: 'Cold', count: 1 }],
          recent: sbLeads.slice(0, 2),
          timeline: [{ date: '2026-12-10', count: 1 }]
        });
      }
      if (u.includes('/rest/v1/GMerged_Leads')) {
        let rows = sbLeads.slice();
        const decoded = decodeURIComponent(u);
        if (decoded.includes('Cynthia Martin') && !decoded.includes('Manny')) {
          rows = rows.filter(r => r.agent === 'Cynthia Martin');
        } else if (decoded.includes('Manny Alberto Violenta') && decoded.includes('Annalyn Salting Violenta')) {
          rows = rows.filter(r => r.agent === 'Manny Alberto Violenta' || r.agent === 'Annalyn Salting Violenta');
        }
        const orSearch = decoded.match(/or=\(name\.ilike\.\*([^*]+)\*/);
        if (orSearch) {
          const q = orSearch[1].toLowerCase();
          rows = rows.filter(r => (r.name + ' ' + r.id + ' ' + r.email).toLowerCase().includes(q));
        }
        const idEq = decoded.match(/id=eq\.([^&]+)/);
        if (idEq) rows = rows.filter(r => r.id === idEq[1]);
        const total = rows.length;
        const limM = u.match(/limit=(\d+)/);
        const offM = u.match(/offset=(\d+)/);
        const off = offM ? Number(offM[1]) : 0;
        const lim = limM ? Number(limM[1]) : rows.length;
        const sliced = rows.slice(off, off + lim);
        return jsonRes(sliced, 200, { 'content-range': `0-${Math.max(0, sliced.length - 1)}/${total}` });
      }
      return jsonRes([]);
    };

    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      rpcHandler({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });

    const adminTok = (await callRpc('loginWithPin', ['admin@test.com', '2222'])).calendarToken;
    const cynTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;
    const u006Tok = (await callRpc('loginWithPin', ['annalyn&manny', '6666'])).calendarToken;

    // 1-4, 12. Admin server-side pagination, search, sort, and Agent denial
    const deniedAdminPage = await callRpc('getAdminLeadsPageForSession', [cynTok, { page: 1, pageSize: 2 }]);
    assert.equal(deniedAdminPage.ok, false);

    const admPage1 = await callRpc('getAdminLeadsPageForSession', [adminTok, { page: 1, pageSize: 2, sort: 'az' }]);
    assert.equal(admPage1.ok, true);
    assert.equal(admPage1.data.length, 2);
    assert.equal(admPage1.total, 3);
    assert.equal(admPage1.totalPages, 2);
    assert.equal(admPage1.dataSource, 'supabase');
    assert.ok(recordedUrls.some(u => u.includes('limit=2') && u.includes('offset=0') && u.includes('order=name.asc')));

    // 5. Admin Dashboard uses aggregate RPC (no full-table download)
    const dash = await callRpc('getFastDashboardForSession', [adminTok]);
    assert.equal(dash.ok, true);
    assert.equal(dash.aggregated, true);
    assert.equal(dash.data.total, 3);
    assert.equal(dash.data.budget, 10000000);

    // 6-7. Agent & U006 SQL-filtered reports + historical merge & dedupe
    const cynCurrentRep = await callRpc('getLeadReportData', [cynTok, { dateFrom: '2026-12-01' }]);
    assert.equal(cynCurrentRep.ok, true);
    assert.equal(cynCurrentRep.source, 'supabase');
    assert.deepEqual(cynCurrentRep.data.map(r => r.id), ['L-SB-1']);

    const cynHistRep = await callRpc('getLeadReportData', [cynTok, { dateFrom: '2025-01-01' }]);
    assert.equal(cynHistRep.ok, true);
    assert.equal(cynHistRep.source, 'hybrid');
    // L-SB-1 deduped (kept once from Supabase), L-ARC-CYN merged from Sheets, Manny/Annalyn excluded
    assert.deepEqual(cynHistRep.data.map(r => r.id).sort(), ['L-ARC-CYN', 'L-SB-1']);

    const u006Rep = await callRpc('getLeadReportData', [u006Tok, { dateFrom: '2025-01-01' }]);
    assert.equal(u006Rep.ok, true);
    assert.deepEqual(u006Rep.data.map(r => r.id).sort(), ['L-ARC-MAN', 'L-SB-2', 'L-SB-3']);

    // 8-11, 13. Hybrid search: Supabase first, Google Sheets fallback with readOnly & source tag, Agent isolation
    const sbSearch = await callRpc('searchLeadsHybridForSession', [cynTok, 'Live Cynthia']);
    assert.equal(sbSearch.ok, true);
    assert.equal(sbSearch.source, 'supabase');
    assert.equal(sbSearch.readOnlyArchive, false);
    assert.equal(sbSearch.data[0].id, 'L-SB-1');

    const arcSearch = await callRpc('searchLeadsHybridForSession', [cynTok, 'L-ARC-CYN']);
    assert.equal(arcSearch.ok, true);
    assert.equal(arcSearch.source, 'google_sheets_archive');
    assert.equal(arcSearch.readOnlyArchive, true);
    assert.equal(arcSearch.data[0].dataSource, 'google_sheets_archive');
    assert.equal(arcSearch.data[0]._archived, true);

    const crossAgentSearch = await callRpc('searchLeadsHybridForSession', [cynTok, 'L-ARC-MAN']);
    assert.equal(crossAgentSearch.ok, true);
    assert.equal(crossAgentSearch.data.length, 0);

    const arcDetails = await callRpc('getLeadDetailsForSession', [cynTok, 'L-ARC-CYN']);
    assert.equal(arcDetails.ok, true);
    assert.equal(arcDetails.source, 'google_sheets_archive');
    assert.equal(arcDetails.readOnly, true);

    const deniedDetails = await callRpc('getLeadDetailsForSession', [cynTok, 'L-ARC-MAN']);
    assert.equal(deniedDetails.ok, false);

    // 14-15. Structural checks: Leads.js.html Admin pagination, SQL file, and LEAD_DEDUPE_SELECT in rpc.js
    const leadsJs = fs.readFileSync(path.join(__dirname, '..', 'modules', 'leads', 'Leads.js.html'), 'utf8');
    const rpcSrc = fs.readFileSync(path.join(__dirname, '..', 'api', 'rpc.js'), 'utf8');
    const sqlSrc = fs.readFileSync(path.join(__dirname, '..', 'sql', 'hybrid_egress_optimization.sql'), 'utf8');
    assert.ok(leadsJs.includes('getAdminLeadsPageForSession'));
    assert.ok(rpcSrc.includes('LEAD_DEDUPE_SELECT'));
    assert.ok(rpcSrc.includes('HOT_DATA_RETENTION_DAYS'));
    assert.ok(rpcSrc.includes('verifyLeadEligibleForArchive_'));
    assert.ok(sqlSrc.includes('crm_admin_dashboard_summary'));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];
  }
});

test('Phase 1 Direct Google Sheets API foundation: config validation, key normalization, read-only scope, IT-only RPC, and no secret leakage', async () => {
  const prevFetch = global.fetch;
  const oldEnv = {
    DIRECT_SHEETS_API_ENABLED: process.env.DIRECT_SHEETS_API_ENABLED,
    GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL: process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL,
    GOOGLE_SHEETS_PRIVATE_KEY: process.env.GOOGLE_SHEETS_PRIVATE_KEY,
    GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID: process.env.GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SESSION_SECRET: process.env.SESSION_SECRET
  };

  try {
    const gs = require('../lib/google-sheets');

    // 1-3. Missing config checks
    assert.throws(() => gs.createSheetsAuthClient({ email: '', privateKey: 'k', spreadsheetId: 's' }), /GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL/);
    assert.throws(() => gs.createSheetsAuthClient({ email: 'sa@test.iam.gserviceaccount.com', privateKey: '', spreadsheetId: 's' }), /GOOGLE_SHEETS_PRIVATE_KEY/);
    assert.throws(() => gs.createSheetsAuthClient({ email: 'sa@test.iam.gserviceaccount.com', privateKey: 'k', spreadsheetId: '' }), /GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID/);

    // 4. Escaped \n normalization
    const norm = gs.normalizePrivateKey('"-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n"');
    assert.equal(norm, '-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----');

    // 5. Read-only scope & client initialization
    let capturedAuthOpts = null;
    class MockAuth {
      constructor(opts) { capturedAuthOpts = opts; }
      async getRequestHeaders() { return { Authorization: 'Bearer ya29.SECRET_MOCK_TOKEN' }; }
    }
    const client = await gs.createDirectSheetsClient({
      email: 'sa@test.iam.gserviceaccount.com',
      privateKey: '-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----',
      spreadsheetId: '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc',
      AuthCtor: MockAuth
    });
    assert.deepEqual(capturedAuthOpts.scopes, ['https://www.googleapis.com/auth/spreadsheets.readonly']);
    assert.equal(client.scope, 'https://www.googleapis.com/auth/spreadsheets.readonly');

    // 6. Disabled by default when DIRECT_SHEETS_API_ENABLED is unset/false
    delete process.env.DIRECT_SHEETS_API_ENABLED;
    const disabledRes = await gs.testDirectSheetsConnection({ AuthCtor: MockAuth });
    assert.equal(disabledRes.ok, false);
    assert.equal(disabledRes.errorCategory, 'DISABLED');

    // Enabled + mocked Google Sheets v4 GET
    process.env.DIRECT_SHEETS_API_ENABLED = 'true';
    process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL = 'sa@test.iam.gserviceaccount.com';
    process.env.GOOGLE_SHEETS_PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\\nKEY\\n-----END PRIVATE KEY-----';
    process.env.GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID = '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc';

    global.fetch = async (url, opts = {}) => {
      const u = String(url);
      assert.equal((opts.method || 'GET').toUpperCase(), 'GET');
      if (u.includes('/values/')) {
        return new Response(JSON.stringify({ values: [['id', 'name', 'agent'], ['L1', 'Test', 'Cynthia']] }), { status: 200 });
      }
      return new Response(JSON.stringify({
        properties: { title: 'Copy of Inner SPARC CRM Database for CRM4' },
        sheets: [{ properties: { title: 'GMerged_Leads' } }]
      }), { status: 200 });
    };

    const okRes = await gs.testDirectSheetsConnection({ AuthCtor: MockAuth });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.connected, true);
    assert.equal(okRes.spreadsheetAccessible, true);
    assert.equal(okRes.sheetExists, true);
    assert.equal(okRes.headerColumnCount, 3);
    assert.equal(okRes.rowSampleCount, 1);
    const okJson = JSON.stringify(okRes);
    assert.ok(!okJson.includes('ya29.SECRET_MOCK_TOKEN'));
    assert.ok(!okJson.includes('BEGIN PRIVATE KEY'));

    // 7-8. Sanitized error + no credential leakage
    global.fetch = async () => new Response(JSON.stringify({
      error: { message: 'Caller does not have permission with Bearer ya29.LEAK_ATTEMPT and -----BEGIN PRIVATE KEY-----\nSECRET\n-----END PRIVATE KEY-----' }
    }), { status: 403 });
    const errRes = await gs.testDirectSheetsConnection({ AuthCtor: MockAuth });
    assert.equal(errRes.ok, false);
    assert.equal(errRes.errorCategory, 'PERMISSION_DENIED');
    assert.ok(!errRes.error.includes('ya29.LEAK_ATTEMPT'));
    assert.ok(!errRes.error.includes('SECRET'));

    // 9. IT-only RPC guard
    process.env.SUPABASE_URL = 'https://mock.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'mock-service-key';
    process.env.SESSION_SECRET = 'mock-auth-secret-123456';
    const rpcPath = require.resolve('../api/rpc');
    const prevRpc = require.cache[rpcPath];
    delete require.cache[rpcPath];
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/rest/v1/Agent_Accounts')) return new Response(JSON.stringify([{ id: 'U010', name: 'Cynthia', email: 'cynthia@test.com', role: 'Agent', status: 'active', pin: '1111' }]), { status: 200 });
      if (u.includes('/rest/v1/Agents')) return new Response(JSON.stringify([{ name: 'Cynthia Martin', email: 'cynthia@test.com', role: 'Sales Agent', status: 'Active' }]), { status: 200 });
      return new Response(JSON.stringify([]), { status: 200 });
    };
    const rpcHandler = require('../api/rpc');
    const callRpc = (method, args = []) => new Promise(resolve => {
      rpcHandler({ method: 'POST', headers: { 'content-type': 'application/json' }, body: { method, args } }, { status() { return this; }, json: r => resolve(r.result) });
    });
    const cynTok = (await callRpc('loginWithPin', ['cynthia@test.com', '1111'])).calendarToken;
    const denied = await callRpc('testDirectGoogleSheetsConnection', [cynTok]);
    assert.equal(denied.ok, false);
    if (prevRpc) require.cache[rpcPath] = prevRpc; else delete require.cache[rpcPath];

    // Roadmap file check
    const roadmap = fs.readFileSync(path.join(__dirname, '..', 'docs', 'CRM_DATA_ARCHITECTURE_ROADMAP.md'), 'utf8');
    assert.ok(roadmap.includes('1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'));
    assert.ok(!roadmap.includes('BEGIN PRIVATE KEY'));
  } finally {
    global.fetch = prevFetch;
    for (const [k, v] of Object.entries(oldEnv)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
