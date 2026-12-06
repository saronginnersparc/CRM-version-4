// The staging mirror currently owns only GMerged_Leads. Enabling another table
// requires data reconciliation and a reviewed writable-column policy on Apps Script.
const { randomUUID } = require('node:crypto');
const TABLES = [
  { name: 'GMerged_Leads', pk: 'id', group: 'required' }
];
const DISABLED = {
  Aftersales_Tracker: 'Destination duplicate IDs must be reconciled before enabling',
  Lead_Activities: 'Historic activity identity is unresolved',
  Admin_Accounts: 'Account projection and revocation policy pending',
  Agent_Accounts: 'Account projection and revocation policy pending',
  Agents: 'Directory ownership and stable identity pending',
  Agent_Calendar_Notes: 'Calendar source ownership pending',
  FB_Page_Access: 'Dedicated page-access writer owns this projection',
  Landing_Page_Leads: 'Landing import ownership pending',
  Lead_Transfer_Requests: 'Transfer identity and writable fields pending'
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

function wireRows(rows) {
  return rows.map(({ db_created_at, db_updated_at, _sheet_row, ...fields }) => fields);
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
  const query = new URLSearchParams({ select: '*', order: field + direction + ',' + pk + direction, limit: String(PAGE_SIZE) });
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
  return { lastSyncedAt: state.verified?.timestamp || '', verified: state.verified || null,
    automatic: state.latest?.automatic || null, manual: state.latest?.manual || null };
}

function freshRun(origin, mode, upper, state, tables) {
  const lower = {};
  for (const group of ['required', 'optional']) {
    const checkpoint = state.checkpoints[group];
    const members = tables.filter(t => t.group === group).map(t => [t.name, t.pk]);
    const sameScope = checkpoint && JSON.stringify(checkpoint.members) === JSON.stringify(members);
    lower[group] = mode === 'delta' && sameScope ? new Date(Date.parse(checkpoint.upper) - 300000).toISOString() : null;
  }
  return { runId: randomUUID(), origin, mode, upper, lower, index: 0, stream: 0, cursor: null,
    tables: tables.map(t => [t.name, t.pk, t.group]), counts: counts(), completed: [], pages: 0 };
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
    const report = { runId: run.runId, timestamp: new Date().toISOString(), startedAt: run.upper,
      status, mode, origin, destination: dest, counts: c, failedTables: error && spec ? [spec.name] : [], error };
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
    if (JSON.stringify(run.tables) !== JSON.stringify(tables.map(t => [t.name, t.pk, t.group]))) throw Error('Table configuration changed during an active window.');
    record('STARTED');
    await save();
    for (let n = 0; n < maxPages; n++) {
      spec = tables[run.index];
      let page, receipt;
      try {
        page = await readPage(read, spec, { upper: run.upper, lower: run.lower[spec.group] }, run);
        const results = await sendBatch(call, dest, owner, run.runId, run.runId + '-' + run.pages,
          [{ name: spec.name, pk: spec.pk, rows: wireRows(page.rows) }]);
        receipt = results[0];
        if (receipt.error) throw Error(receipt.error);
      } catch (e) {
        const applied = receipt && (receipt.counts.inserted || receipt.counts.updated || receipt.counts.unchanged);
        const partial = applied || run.completed.length || total(run.counts) || spec.group === 'optional';
        const status = e.busy ? 'BUSY' : (partial ? 'PARTIAL' : 'FAILED');
        const report = record(status, String(e.message).slice(0, 500), receipt?.counts);
        // Optional lanes retry from their own last fully committed watermark.
        if (spec.group === 'optional') delete state.windows[lane];
        await save();
        return { ...report, ok: false, retryable: true };
      }
      add(run.counts, receipt.counts);
      add(pageCounts, receipt.counts);
      run.pages++;
      run.cursor = page.cursor;
      if ((!page.rows.length && run.stream === 1) || (mode === 'sample' && page.rows.length)) {
        run.completed.push(spec.name);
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

module.exports = { TABLES, DISABLED, bridge, sendBatch, validateReceipt, verifySourceKeys, quote, readPage, wireRows, runWindow, monitor, total, PAGE_SIZE };
