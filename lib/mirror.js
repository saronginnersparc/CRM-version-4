// Multi-table incremental mirror configuration (Supabase -> Google Sheets).
// Only tables with verified unique stable keys in both source and destination are enabled.
const { randomUUID } = require('node:crypto');
const MIRROR_TABLE_CONFIG = [
  {
    name: 'GMerged_Leads',
    sheetTab: 'GMerged_Leads',
    sheetGid: '1995941479',
    pk: 'id',
    group: 'required',
    cursorField: 'db_updated_at',
    enabled: true,
    columns: null // Uses full operational lead schema (verified baseline)
  },
  {
    name: 'Admin_Accounts',
    sheetTab: 'Admin_Accounts',
    sheetGid: '596312028',
    pk: 'id',
    group: 'required',
    cursorField: 'db_updated_at',
    enabled: true,
    columns: ['id', 'name', 'username', 'email', 'phone', 'pin', 'role', 'status', 'createdAt']
  },
  {
    name: 'Agent_Accounts',
    sheetTab: 'Agent_Accounts',
    sheetGid: '1654474071',
    pk: 'id',
    group: 'required',
    cursorField: 'db_updated_at',
    enabled: true,
    columns: ['id', 'name', 'username', 'email', 'phone', 'pin', 'role', 'status', 'createdAt']
  },
  {
    name: 'Agents',
    sheetTab: 'Agents',
    sheetGid: '1047525056',
    pk: 'email',
    group: 'required',
    cursorField: 'db_updated_at',
    enabled: true,
    columns: ['name', 'role', 'team', 'email', 'contact', 'birthDate', 'dateJoined', 'status']
  },
  {
    name: 'Landing_Page_Leads',
    sheetTab: 'Landing_Page_Leads',
    sheetGid: '1598600428',
    pk: 'id',
    group: 'required',
    cursorField: 'db_updated_at',
    enabled: true,
    columns: [
      'id', 'name', 'contact', 'email', 'temperature', 'source', 'stage', 'budget',
      'location', 'property', 'agent', 'notes', 'createdAt', 'sourcesheet',
      'leadSourcePage', 'createRequestId', 'stageEnteredAt', 'originalAgent',
      'queueStatus', 'primaryId', 'sourceRow'
    ]
  }
];
const TABLES = MIRROR_TABLE_CONFIG.filter(t => t.enabled);
const DISABLED = {
  Aftersales_Tracker: 'BLOCKED — destination Sheet has 2 duplicate IDs (AS1792636158201, AS1792636333328)',
  Lead_Activities: 'BLOCKED — source has 1 duplicate ID (ACT-0261) and Sheet has 626 duplicate IDs',
  FB_Page_Access: 'BLOCKED — destination Sheet has 5 empty page_id rows; dedicated writer owns projection',
  Lead_Transfer_Requests: 'BLOCKED — source and Sheet contain a row with empty requestId; contains sensitive token'
};
const EXCLUDED = {
  Agent_Calendar_Notes: 'EXCLUDED — legacy Calendar table (active CRM4 Calendar uses Facebook_Post_Log)',
  Notifications: 'EXCLUDED — Supabase-only notification store (no Sheet tab)',
  Push_Subscriptions: 'EXCLUDED — Supabase-only push endpoints/keys (must not export to Sheets)',
  crm_profiles: 'EXCLUDED — Supabase-only internal table (no Sheet tab)',
  crm_tasks: 'EXCLUDED — Supabase-only internal table (no Sheet tab)',
  crm_archive_log: 'EXCLUDED — Supabase-only archive ledger (no Sheet tab)'
};
const PAGE_SIZE = 25;
const counts = () => ({ inserted: 0, updated: 0, unchanged: 0, rejected: 0 });
const add = (a, b) => { for (const key of Object.keys(counts())) a[key] += b[key]; };
const total = c => Object.values(c).reduce((sum, n) => sum + n, 0);
const quote = s => '"' + String(s).replace(/[\\"]/g, '\\$&') + '"';

async function bridge(action, payload, fetchImpl = fetch, env = process.env) {
  if (!payload.backupSpreadsheetId) throw Error('Configure MIRROR_SPREADSHEET_ID for staging.');
  if (!env.MIRROR_BRIDGE_WEBAPP_URL || !env.MIRROR_BRIDGE_SECRET) throw Error('Configure the staging mirror endpoint and secret.');
  const response = await fetchImpl(env.MIRROR_BRIDGE_WEBAPP_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, action, bridgeSecret: env.MIRROR_BRIDGE_SECRET }),
    signal: AbortSignal.timeout(22000)
  });
  if (!response.ok) throw Error('Mirror bridge HTTP ' + response.status);
  let out;
  try { out = await response.json(); }
  catch { throw Error('Mirror bridge returned invalid JSON.'); }
  if (!out || out.ok !== true) {
    const e = Error(String(out?.error || 'Mirror bridge rejected the request.'));
    e.busy = out?.status === 'BUSY';
    throw e;
  }
  if (out.spreadsheetId !== payload.backupSpreadsheetId) throw Error('Mirror workbook identity mismatch.');
  if (action === 'mirrorControl' && (out.op !== payload.op || out.owner !== payload.owner ||
      (payload.op === 'save' && out.revision !== payload.revision))) throw Error('Mirror control acknowledgement mismatch.');
  return out;
}

function validateReceipt(req, res) {
  const specs = new Map(req.tables.map(t => [t.name, t]));
  if (res?.ok !== true || Object.hasOwn(res, 'error') || res.runId !== req.runId || res.batchId !== req.batchId ||
      res.spreadsheetId !== req.backupSpreadsheetId || !Array.isArray(res.results) ||
      specs.size !== req.tables.length || res.results.length !== specs.size) throw Error('Invalid mirror batch receipt.');
  const results = [];
  for (const r of res.results) {
    const spec = specs.get(r?.tableName);
    if (!spec || r.sheetName !== spec.name || r.spreadsheetId !== res.spreadsheetId ||
        !Number.isSafeInteger(r.inputRows) || r.inputRows !== spec.rows.length ||
        !Array.isArray(r.errors) || !r.errors.every(e => typeof e === 'string' && e.trim())) throw Error('Invalid mirror table receipt.');
    const c = counts();
    for (const key of Object.keys(c)) {
      if (!Number.isSafeInteger(r[key]) || r[key] < 0) throw Error('Invalid mirror counter: ' + key);
      c[key] = r[key];
    }
    if (total(c) !== r.inputRows) throw Error('Mirror row accounting mismatch.');
    specs.delete(spec.name);
    let error = r.errors.join(', ');
    if (Object.hasOwn(r, 'error')) error = String(r.error || 'Table error');
    if (c.rejected && !error) error = 'Rows rejected';
    results.push({ name: spec.name, counts: c, error });
  }
  return results;
}

function wireRows(rows, spec) {
  return rows.map(({ db_created_at, db_updated_at, _sheet_row, ...fields }) => {
    if (!spec || !Array.isArray(spec.columns)) return fields;
    const out = {};
    for (const col of spec.columns) {
      if (Object.hasOwn(fields, col)) out[col] = fields[col];
    }
    return out;
  });
}

async function sendBatch(call, dest, owner, runId, batchId, tables) {
  const req = { backupSpreadsheetId: dest, owner, runId, batchId, tables };
  return validateReceipt(req, await call('mirrorUpsertRows', req));
}

async function verifySourceKeys(read, name, pk, keys) {
  const check = new URLSearchParams({ select: pk, [pk]: 'in.(' + keys.map(quote).join(',') + ')', limit: String(keys.length) });
  const result = await read(name + '?' + check, { headers: { Prefer: 'count=exact' }, withMeta: true });
  const found = new Set(result?.data?.map(row => row[pk]));
  if (result?.contentRange?.split('/')[1] !== String(keys.length) || found.size !== keys.length ||
      !keys.every(key => found.has(key))) throw Error('Source keys are missing or ambiguous.');
}

// Two disjoint streams include older rows with only a creation timestamp.
// Keep the original database timestamp string (including microseconds) in cursors.
async function readPage(read, spec, window, position) {
  const { name, pk } = spec;
  const field = position.stream === 0 ? 'db_updated_at' : 'db_created_at';
  if (!position.cursor && position.stream === 0) {
    const invalid = await read(name + '?select=' + pk + '&or=(' + pk + '.is.null,' + pk +
      '.eq."",and(db_created_at.is.null,db_updated_at.is.null))&limit=1');
    if (!Array.isArray(invalid) || invalid.length) throw Error('Source contains an unpageable key or timestamp.');
  }
  const direction = position.mode === 'sample' ? '.desc' : '.asc';
  const selectCols = Array.isArray(spec.columns)
    ? Array.from(new Set([pk, 'db_created_at', 'db_updated_at', ...spec.columns])).join(',')
    : '*';
  const query = new URLSearchParams({ select: selectCols, order: field + direction + ',' + pk + direction, limit: String(PAGE_SIZE) });
  if (position.stream === 1) query.set('db_updated_at', 'is.null');
  query.append(field, 'lte.' + window.upper);
  if (window.lower) query.append(field, 'gte.' + window.lower);
  if (position.cursor) {
    const { stamp, key } = position.cursor;
    query.set('or', '(' + field + '.gt.' + quote(stamp) + ',and(' + field + '.eq.' + quote(stamp) + ',' + pk + '.gt.' + quote(key) + '))');
  }
  const rows = await read(name + '?' + query);
  if (!Array.isArray(rows) || rows.length > PAGE_SIZE) throw Error('Invalid source page.');
  if (!rows.length) return { rows, cursor: null };
  const keys = rows.map(r => r?.[pk]);
  if (keys.some(k => typeof k !== 'string' || !k.trim() || k !== k.trim()) ||
      new Set(keys).size !== keys.length || rows.some(r => !Number.isFinite(Date.parse(r[field])))) throw Error('Invalid or duplicate source key or timestamp.');
  // Detect duplicate keys beyond this page, including equal timestamps on its boundary.
  await verifySourceKeys(read, name, pk, keys);
  const last = rows.at(-1);
  return { rows, cursor: { stamp: last[field], key: last[pk] } };
}

function monitor(state) {
  if (!state || !state.latest || !Object.hasOwn(state, 'verified') ||
      (state.verified !== null && (!state.verified.runId || !Number.isFinite(Date.parse(state.verified.timestamp))))) {
    throw Error('Invalid mirror monitor state.');
  }
  const cleanLatest = (entry) => {
    if (!entry) return null;
    if (entry.status === 'BUSY' && entry.timestamp && (Date.now() - Date.parse(entry.timestamp) > 150000)) {
      return { ...entry, status: 'IDLE', staleBusy: true };
    }
    return entry;
  };
  return { lastSyncedAt: state.verified?.timestamp || '', verified: state.verified || null,
    automatic: cleanLatest(state.latest?.automatic), manual: cleanLatest(state.latest?.manual),
    tableCheckpoints: state.tableCheckpoints || {}, tableReports: state.tableReports || {} };
}

function freshRun(origin, mode, upper, state, tables) {
  const lower = {};
  const lowerByTable = {};
  const tableCheckpoints = state.tableCheckpoints || {};
  for (const group of ['required', 'optional']) {
    const checkpoint = state.checkpoints[group];
    const members = tables.filter(t => t.group === group).map(t => [t.name, t.pk]);
    const sameScope = checkpoint && JSON.stringify(checkpoint.members) === JSON.stringify(members);
    lower[group] = mode === 'delta' && sameScope ? new Date(Date.parse(checkpoint.upper) - 300000).toISOString() : null;
  }
  for (const t of tables) {
    let cpUpper = tableCheckpoints[t.name]?.upper || null;
    if (!cpUpper && t.name === 'GMerged_Leads' && state.checkpoints?.required?.upper) {
      cpUpper = state.checkpoints.required.upper;
    }
    lowerByTable[t.name] = mode === 'delta' && cpUpper ? new Date(Date.parse(cpUpper) - 300000).toISOString() : null;
  }
  return { runId: randomUUID(), origin, mode, upper, lower, lowerByTable, index: 0, stream: 0, cursor: null,
    tables: tables.map(t => [t.name, t.pk, t.group]), counts: counts(), tableCounts: {}, completed: [], pages: 0 };
}

async function runWindow({ origin, mode, dest, call = bridge, read, tables = TABLES, maxPages = 6, budgetMs = 18000 }) {
  // Required progress commits at the group boundary, irrespective of config order.
  tables = [...tables.filter(t => t.group === 'required'), ...tables.filter(t => t.group === 'optional')];
  const owner = randomUUID();
  const lane = origin + '-' + mode;
  const control = (op, extra = {}) => call('mirrorControl', { op, owner, origin, backupSpreadsheetId: dest, ...extra });
  let locked = false;
  let state, run, spec;
  const started = Date.now();
  const pageCounts = counts();
  function record(status, error = '', attempt = counts()) {
    const c = { ...run.counts };
    add(c, attempt);
    const tc = JSON.parse(JSON.stringify(run.tableCounts || {}));
    if (spec) {
      tc[spec.name] ||= counts();
      add(tc[spec.name], attempt);
    }
    const report = {
      runId: run.runId,
      timestamp: new Date().toISOString(),
      startedAt: run.upper,
      status,
      mode,
      origin,
      destination: dest,
      counts: c,
      currentTable: spec ? spec.name : '',
      tableIndex: spec ? tables.indexOf(spec) : tables.length,
      tableCount: tables.length,
      completedTables: run.completed.slice(),
      tableCounts: tc,
      failedTables: error && spec ? [spec.name] : [],
      error
    };
    state.latest[origin] = report;
    return report;
  }
  async function save() {
    // An ambiguous acknowledgement may mean the commit already succeeded.
    // Never follow it with a write derived from an older copy of state.
    await control('save', { state, revision: randomUUID() });
  }
  try {
    const claim = await control('claim');
    locked = true;
    state = claim.state;
    if (!state || !state.latest || !state.windows || !state.checkpoints || !Number.isFinite(Date.parse(claim.now))) throw Error('Invalid mirror progress state.');
    run = state.windows[lane] ||= freshRun(origin, mode, claim.now, state, tables);
    if (JSON.stringify(run.tables) !== JSON.stringify(tables.map(t => [t.name, t.pk, t.group]))) {
      // Table configuration changed: start a fresh incremental run preserving per-table checkpoints.
      run = state.windows[lane] = freshRun(origin, mode, claim.now, state, tables);
    }
    state.tableCheckpoints ||= {};
    state.tableReports ||= {};
    run.tableCounts ||= {};
    record('STARTED');
    await save();
    for (let n = 0; n < maxPages; n++) {
      spec = tables[run.index];
      run.tableCounts[spec.name] ||= counts();
      let page, receipt;
      try {
        const tableLower = run.lowerByTable ? run.lowerByTable[spec.name] : run.lower[spec.group];
        page = await readPage(read, spec, { upper: run.upper, lower: tableLower }, run);
        const results = await sendBatch(call, dest, owner, run.runId, run.runId + '-' + run.pages,
          [{ name: spec.name, pk: spec.pk, rows: wireRows(page.rows, spec) }]);
        receipt = results[0];
        if (receipt.error) throw Error(receipt.error);
      } catch (e) {
        const applied = receipt && (receipt.counts.inserted || receipt.counts.updated || receipt.counts.unchanged);
        const partial = applied || run.completed.length || total(run.counts) || spec.group === 'optional';
        const status = e.busy ? 'BUSY' : (partial ? 'PARTIAL' : 'FAILED');
        const report = record(status, String(e.message).slice(0, 500), receipt?.counts);
        state.tableReports[spec.name] = {
          table: spec.name, pk: spec.pk, status, error: String(e.message).slice(0, 500),
          counts: run.tableCounts[spec.name], lastSyncedAt: state.tableCheckpoints[spec.name]?.timestamp || ''
        };
        // Optional lanes retry from their own last fully committed watermark.
        if (spec.group === 'optional') delete state.windows[lane];
        await save();
        return { ...report, ok: false, retryable: true };
      }
      add(run.counts, receipt.counts);
      add(run.tableCounts[spec.name], receipt.counts);
      add(pageCounts, receipt.counts);
      state.tableReports[spec.name] = {
        table: spec.name, pk: spec.pk, status: 'STARTED', error: '',
        counts: { ...run.tableCounts[spec.name] },
        lastSyncedAt: state.tableCheckpoints[spec.name]?.timestamp || ''
      };
      run.pages++;
      run.cursor = page.cursor;
      if ((!page.rows.length && run.stream === 1) || (mode === 'sample' && page.rows.length)) {
        run.completed.push(spec.name);
        if (mode !== 'sample') {
          const tableTs = new Date().toISOString();
          state.tableCheckpoints[spec.name] = {
            upper: run.upper, timestamp: tableTs, pk: spec.pk, counts: { ...run.tableCounts[spec.name] }
          };
          state.tableReports[spec.name] = {
            table: spec.name, pk: spec.pk, status: 'SUCCESS', error: '',
            counts: { ...run.tableCounts[spec.name] }, lastSyncedAt: tableTs, upper: run.upper
          };
        }
        run.index++;
        run.stream = 0;
        run.cursor = null;
        if (mode !== 'sample' && tables[run.index]?.group !== spec.group) {
          if (origin === 'automatic') state.checkpoints[spec.group] = {
            upper: run.upper, members: tables.filter(t => t.group === spec.group).map(t => [t.name, t.pk])
          };
          if (spec.group === 'required') state.verified = { runId: run.runId, origin, timestamp: new Date().toISOString(), upper: run.upper, destination: dest };
        }
      } else if (!page.rows.length) {
        run.stream = 1;
      }
      const done = run.index === tables.length;
      const report = record(done ? 'SUCCESS' : 'STARTED');
      if (done) delete state.windows[lane];
      await save();
      if (done || n + 1 === maxPages || Date.now() - started >= budgetMs) return { ...report, ok: true, done, pageCounts, table: spec.name, tableIndex: tables.indexOf(spec), tableCount: tables.length };
    }
  } catch (e) {
    return { ok: false, status: e.busy ? 'BUSY' : 'FAILED', error: e.message, retryable: true };
  } finally {
    if (locked) await control('release').catch(() => {});
  }
}

module.exports = { MIRROR_TABLE_CONFIG, TABLES, DISABLED, EXCLUDED, bridge, sendBatch, validateReceipt, verifySourceKeys, quote, readPage, wireRows, runWindow, monitor, total, PAGE_SIZE };
