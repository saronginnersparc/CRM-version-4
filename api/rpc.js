// Plain Node.js Vercel Serverless API for Inner SPARC CRM v4
// Connects directly to Supabase (vrghumdniniprisqrvan) REST API using Vercel Environment Variables.
// Staging mirror runs use lib/mirror and a pinned, isolated bridge.
// Legacy shared Bridge Spreadsheet: 1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc (gid=596312028; Agent_Accounts, Admin_Accounts, Lead_Activities, etc.).
// Strictly READ-ONLY on All Agents (1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk) & Buyer's Portal (1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho).
// Old Main Lead Center spreadsheet is retired and never accessed.
// Includes in-flight & short-window duplicate-lead guards for addLeadForSession.
const crypto = require('crypto');
const landingPages = require('../lib/landing-pages');
const agentIdentity = require('../lib/agent-identity');
const recruitment = require('../lib/recruitment');
const googleSheets = require('../lib/google-sheets');

const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '');

function assertSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.');
  }
}

async function sbFetch(pathAndQuery, options = {}) {
  const mutating = String(options.method || 'GET').toUpperCase() !== 'GET';
  if (!mutating) return sbFetchInner(pathAndQuery, options);
  // Any write invalidates cached full-table reads of that table (clean cache invalidation on writes).
  const tableName = decodeURIComponent(String(pathAndQuery).split('?')[0]);
  try {
    const out = await sbFetchInner(pathAndQuery, options);
    enqueueBackupMirror(tableName, String(options.method).toUpperCase(), pathAndQuery, options.body);
    return out;
  } finally {
    invalidateMemo(`sb:${tableName}:`);
  }
}

async function sbFetchInner(pathAndQuery, options = {}) {
  assertSupabase();
  const headers = Object.assign({
    apikey: SUPABASE_KEY,
    'Content-Type': 'application/json'
  }, options.headers || {});
  if (!SUPABASE_KEY.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  }
  let body = options.body;
  const method = options.method || 'GET';
  const dropped = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    if (res.ok) {
      if (dropped.length) console.warn(`[sbFetch] ${pathAndQuery.split('?')[0]}: dropped unknown columns (run supabase_schema_parity.sql): ${dropped.join(', ')}`);
      const parsed = text ? JSON.parse(text) : null;
      if (options.withMeta) return { data: parsed, contentRange: res.headers.get('content-range') || '' };
      return parsed;
    }
    // PGRST204 = column missing in Supabase table. Drop that key and retry instead of failing the whole save.
    if (res.status === 400 && body && /PGRST204/.test(text)) {
      const m = text.match(/Could not find the '([^']+)' column/);
      if (m) {
        const col = m[1];
        const strip = o => { if (o && typeof o === 'object') delete o[col]; };
        if (Array.isArray(body)) body.forEach(strip); else strip(body);
        dropped.push(col);
        continue;
      }
    }
    if (options.mirrorRead) throw new Error('Mirror source read failed (HTTP ' + res.status + ').');
    if (res.status >= 400 && /54000|disk full|storage|quota|exceeded|out of space/i.test(text)) {
      if (typeof maybeAutoArchiveWhenNearQuota === 'function') {
        maybeAutoArchiveWhenNearQuota('quota-error').catch(() => {});
      }
    }
    throw new Error(`Supabase ${res.status}: ${text}`);
  }
  throw new Error('Supabase request failed after dropping unknown columns: ' + dropped.join(', '));
}

const MEMO_CACHE = new Map();

async function memoRead(key, ttlMs, fn) {
  const now = Date.now();
  const entry = MEMO_CACHE.get(key);
  if (entry && entry.promise && entry.expiresAt > now) {
    return entry.promise;
  }
  const promise = Promise.resolve().then(fn).catch(err => {
    MEMO_CACHE.delete(key);
    throw err;
  });
  MEMO_CACHE.set(key, { promise, expiresAt: now + ttlMs });
  return promise;
}

function invalidateMemo(prefix) {
  for (const k of MEMO_CACHE.keys()) {
    if (!prefix || k.startsWith(prefix)) MEMO_CACHE.delete(k);
  }
}

// ---------- Backup Spreadsheet mirror (Supabase -> Backup Google Spreadsheet via Copy CRM bridge) ----------
// Writes to these tables are queued by sbFetch, then flushed AFTER the RPC response is sent so the UI stays fast.
const mirror = require('../lib/mirror');
const MIRROR_TABLES = Object.fromEntries(mirror.TABLES.map(t => [t.name, t.pk]));
const mirrorDestination = () => String(process.env.MIRROR_SPREADSHEET_ID || '').trim();
const MIRROR_PENDING = { pks: new Map(), filters: new Map() };
const PENDING_BG_TASKS = [];

const COPY_BRIDGE_SPREADSHEET_ID = '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc';


function backupSheetId() {
  return String(
    process.env.BACKUP_SPREADSHEET_ID ||
    process.env.AY_SOURCE_SPREADSHEET_ID ||
    COPY_BRIDGE_SPREADSHEET_ID
  ).trim();
}

function enqueueBackupMirror(table, method, pathAndQuery, body) {
  try {
    if (process.env.BACKUP_MIRROR_DISABLED === '1' || !mirrorDestination() || !process.env.MIRROR_BRIDGE_WEBAPP_URL) return;
    const pk = MIRROR_TABLES[table];
    if (!pk || method === 'DELETE') return;
    if (method === 'POST') {
      const list = Array.isArray(body) ? body : (body ? [body] : []);
      if (!MIRROR_PENDING.pks.has(table)) MIRROR_PENDING.pks.set(table, new Set());
      const set = MIRROR_PENDING.pks.get(table);
      list.forEach(r => { if (r && r[pk] !== undefined && r[pk] !== null && String(r[pk]) !== '') set.add(String(r[pk])); });
    } else {
      const q = String(pathAndQuery).split('?')[1] || '';
      if (!q || !/(^|&)[A-Za-z_"]+=(eq|in)\./.test(q)) return; // only row-targeted updates are mirrored
      if (!MIRROR_PENDING.filters.has(table)) MIRROR_PENDING.filters.set(table, new Set());
      MIRROR_PENDING.filters.get(table).add(q);
    }
  } catch (ignore) {}
}

async function flushBackupMirror() {
  const pkMap = MIRROR_PENDING.pks;
  const filterMap = MIRROR_PENDING.filters;
  if (!pkMap.size && !filterMap.size) return null;
  MIRROR_PENDING.pks = new Map();
  MIRROR_PENDING.filters = new Map();
  const dest = mirrorDestination();
  const owner = crypto.randomUUID();
  const control = op => mirror.bridge('mirrorControl', { op, backupSpreadsheetId: dest, owner, origin: 'background' });
  let locked = false;
  try {
    await control('claim');
    locked = true;
    // Immediate delivery is best effort. Broad changes are picked up by the
    // resumable scheduled window, which is the sole owner of scheduled progress.
    for (const spec of mirror.TABLES) {
      const table = spec.name;
      const pk = spec.pk;
      const filters = Array.from(filterMap.get(table) || []);
      const ids = Array.from(pkMap.get(table) || []);
      for (let i = 0; i < ids.length; i += mirror.PAGE_SIZE) {
        const list = ids.slice(i, i + mirror.PAGE_SIZE).map(mirror.quote).join(',');
        filters.push(new URLSearchParams({ [pk]: 'in.(' + list + ')' }).toString());
      }
      for (const filter of filters) {
        const query = new URLSearchParams(filter);
        query.set('select', Array.isArray(spec.columns) ? Array.from(new Set([pk, ...spec.columns])).join(',') : '*');
        query.set('limit', String(mirror.PAGE_SIZE + 1));
        const rows = await readMirrorSource(table + '?' + query);
        if (!Array.isArray(rows)) throw Error('Invalid background source response.');
        if (!rows.length || rows.length > mirror.PAGE_SIZE) continue;
        await mirror.verifySourceKeys(readMirrorSource, table, pk, rows.map(r => r[pk]));
        const batch = { name: table, pk, rows: mirror.wireRows(rows, spec) };
        const [result] = await mirror.sendBatch(mirror.bridge, dest, owner, owner, crypto.randomUUID(), [batch]);
        if (result.error) throw Error(result.error);
      }
    }
  } catch (err) {
    console.warn('[backup-mirror] Background write deferred to scheduled coverage:', err.message);
  } finally {
    if (locked) await control('release').catch(() => {});
  }
}

function runIncrementalCopySync(options = {}) {
  const sample = options.force === true;
  return mirror.runWindow({ origin: sample ? 'manual' : 'automatic', mode: sample ? 'sample' : 'delta',
    dest: mirrorDestination(), read: readMirrorSource });
}

function readMirrorSource(path, options = {}) {
  return sbFetchInner(path, { ...options, mirrorRead: true });
}

async function syncToBackupSpreadsheet(token, fullOrLegacyTableIndex, _legacyOffset, legacyFull) {
  const session = verifySession(token);
  if (session.role !== 'it') {
    return { ok: false, error: 'Only IT accounts can sync to the Backup Spreadsheet.' };
  }
  const actor = { email: session.email, role: session.role };
  const full = fullOrLegacyTableIndex === true || legacyFull === true;
  const result = await mirror.runWindow({ origin: 'manual', mode: full ? 'full' : 'delta',
    dest: mirrorDestination(), read: readMirrorSource, maxPages: 1 });
  if (!result.ok) {
    await logDatabaseStorageAudit_(full ? 'full_resync_spreadsheet' : 'sync_spreadsheet_now', actor, `error: ${result.error || 'failed'}`);
    return result;
  }
  const c = result.pageCounts;
  if (result.done) {
    await logDatabaseStorageAudit_(full ? 'full_resync_spreadsheet' : 'sync_spreadsheet_now', actor, `done: inserted=${c.inserted}, updated=${c.updated}, unchanged=${c.unchanged}`);
  }
  return { ...result, overallProcessed: mirror.total(result.counts), processed: mirror.total(c),
    synced: c.inserted, updated: c.updated, skipped: c.unchanged, nextTableIndex: result.tableIndex, nextOffset: 0 };
}

// Big tables are read in full by many RPCs (Leads, Dashboard, Unassigned, Aftersales eligibility).
// Cache unfiltered scans briefly and share one in-flight scan between concurrent requests.
const SB_CACHED_TABLES = new Set(['GMerged_Leads', 'Aftersales_Tracker']);
const SB_READ_TTL_MS = 60000;
const SB_PAGE_CONCURRENCY = 6;

async function sbSelectAllUncached(table, query) {
  const base = `${encodeURIComponent(table)}?${query}&limit=1000`;
  // First page also returns the exact total (Content-Range) so the rest can be fetched in parallel.
  const first = await sbFetch(`${base}&offset=0`, { headers: { Prefer: 'count=exact' }, withMeta: true });
  const rows = Array.isArray(first.data) ? first.data.slice() : [];
  if (rows.length < 1000) return rows;

  const m = String(first.contentRange || '').match(/\/(\d+)$/);
  const total = m ? Number(m[1]) : NaN;
  if (!isFinite(total)) {
    for (let offset = 1000; ; offset += 1000) {
      const page = await sbFetch(`${base}&offset=${offset}`);
      if (!Array.isArray(page) || page.length === 0) break;
      rows.push(...page);
      if (page.length < 1000) break;
    }
    return rows;
  }

  const offsets = [];
  for (let offset = 1000; offset < total; offset += 1000) offsets.push(offset);
  for (let i = 0; i < offsets.length; i += SB_PAGE_CONCURRENCY) {
    const batch = offsets.slice(i, i + SB_PAGE_CONCURRENCY);
    const pages = await Promise.all(batch.map(offset => sbFetch(`${base}&offset=${offset}`)));
    pages.forEach(page => { if (Array.isArray(page)) rows.push(...page); });
  }
  return rows;
}

async function sbSelectAll(table, query = 'select=*') {
  const filtered = /(^|&)[a-zA-Z_]+=(eq|neq|like|ilike|in|gt|gte|lt|lte)\./.test(query);
  if (!SB_CACHED_TABLES.has(table) || filtered) return sbSelectAllUncached(table, query);
  const rows = await memoRead(`sb:${table}:${query}`, SB_READ_TTL_MS, () => sbSelectAllUncached(table, query));
  // Callers get their own row objects so in-place edits never leak into the cache.
  return rows.map(r => Object.assign({}, r));
}

// HMAC-signed session token (stateless, works across Vercel serverless invocations)
function signSession(email, role, extra = null) {
  const payloadObj = {
    email: String(email || '').trim().toLowerCase(),
    role: String(role || '').trim().toLowerCase(),
    exp: Date.now() + 12 * 60 * 60 * 1000
  };
  if (extra && extra.canonicalAgent && typeof extra.canonicalAgent === 'object') {
    payloadObj.canonicalAgent = extra.canonicalAgent;
  }
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SUPABASE_KEY || 'crm-v4').update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    throw new Error('SESSION_EXPIRED: Your session is invalid or missing.');
  }
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SUPABASE_KEY || 'crm-v4').update(payload).digest('base64url');
  if (sig !== expected) {
    throw new Error('SESSION_EXPIRED: Invalid session signature.');
  }
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (!data.exp || Date.now() > data.exp) {
    throw new Error('SESSION_EXPIRED: Your session has expired.');
  }
  return data;
}

function normalizePinStr(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  return /^\d{1,4}$/.test(s) ? s.padStart(4, '0') : s;
}

function matchAccountIdentifier(row, idLower) {
  if (!row || !idLower) return false;
  return (
    String(row.email || '').trim().toLowerCase() === idLower ||
    String(row.username || '').trim().toLowerCase() === idLower ||
    String(row.name || '').trim().toLowerCase() === idLower
  );
}

async function readCopyBridgeAccounts(sheetName) {
  return memoRead(`sheetAcct:${sheetName}`, 30000, async () => {
    try {
      const sheetId = backupSheetId();
      const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const text = await res.text();
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start < 0 || end < 0) return [];
      const json = JSON.parse(text.slice(start, end + 1));
      if (json.status !== 'ok' || !json.table) return [];
      const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim().toLowerCase());
      const idx = name => cols.indexOf(name);
      const cellStr = (r, i) => {
        if (i < 0) return '';
        const c = r.c && r.c[i];
        if (!c || c.v === undefined || c.v === null) return '';
        return String(c.f !== undefined && c.f !== null ? c.f : c.v).trim();
      };
      return (json.table.rows || []).map(r => ({
        id: cellStr(r, idx('id')),
        name: cellStr(r, idx('name')),
        username: cellStr(r, idx('username')),
        email: cellStr(r, idx('email')),
        phone: cellStr(r, idx('phone')),
        pin: cellStr(r, idx('pin')),
        role: cellStr(r, idx('role')),
        status: cellStr(r, idx('status')) || 'active',
        createdAt: cellStr(r, idx('createdat'))
      })).filter(a => a.email || a.username || a.name);
    } catch (e) {
      return [];
    }
  });
}

async function findAccountAcrossSources(identifier) {
  const idLower = String(identifier || '').trim().toLowerCase();
  if (!idLower) return null;

  // 1. Check Supabase (vrghumdniniprisqrvan)
  for (const [table, role] of [['Admin_Accounts', 'Admin'], ['Agent_Accounts', 'Agent']]) {
    const rows = await sbSelectAll(table, 'select=*');
    const match = rows.find(r => matchAccountIdentifier(r, idLower));
    if (match) return { source: 'supabase', table, role, match };
  }

  // 2. Fallback to Copy/Bridge Spreadsheet (1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc)
  for (const [table, role] of [['Admin_Accounts', 'Admin'], ['Agent_Accounts', 'Agent']]) {
    const rows = await readCopyBridgeAccounts(table);
    const match = rows.find(r => matchAccountIdentifier(r, idLower));
    if (match) return { source: 'sheet', table, role, match };
  }
  return null;
}

const PIN_RESET_CODES = new Map();

async function loginWithPin(identifier, pin) {
  if (!identifier || !pin) return { ok: false, error: 'Please enter your email/name and PIN.' };
  const idLower = String(identifier).trim().toLowerCase();
  const pinStr = normalizePinStr(pin);

  // Check Supabase first, then Copy/Bridge Spreadsheet if missing or PIN out of sync
  let inactiveError = null;
  let wrongPinFound = false;

  const sources = [
    ['supabase', 'Admin_Accounts', 'Admin'],
    ['supabase', 'Agent_Accounts', 'Agent'],
    ['sheet', 'Admin_Accounts', 'Admin'],
    ['sheet', 'Agent_Accounts', 'Agent']
  ];

  for (const [source, table, role] of sources) {
    const rows = source === 'supabase'
      ? await sbSelectAll(table, 'select=*')
      : await readCopyBridgeAccounts(table);
    const match = rows.find(r => matchAccountIdentifier(r, idLower));
    if (!match) continue;

    const status = String(match.status || 'active').trim().toLowerCase();
    if (status !== 'active') {
      inactiveError = 'This account is inactive. Contact an admin.';
      continue;
    }
    if (normalizePinStr(match.pin) !== pinStr) {
      wrongPinFound = true;
      continue;
    }

    const email = String(match.email || '').trim();
    const name = String(match.name || '').trim();
    const phone = String(match.phone || '').trim();
    const resolvedRole = (table === 'Admin_Accounts' && String(match.role || '').trim().toUpperCase() === 'IT')
      ? 'IT'
      : role;

    // If authenticated via Copy/Bridge sheet, sync into Supabase in the background
    if (source === 'sheet') {
      const syncRow = {
        _sheet_row: Date.now(),
        id: match.id || ((resolvedRole === 'Agent' ? 'AG' : 'AD') + Date.now()),
        name,
        email,
        username: String(match.username || '').trim(),
        phone,
        pin: pinStr,
        role: resolvedRole,
        status: 'active',
        createdAt: match.createdAt || new Date().toISOString().split('T')[0]
      };
      sbFetch(table, { method: 'POST', body: [syncRow] }).then(() => invalidateMemo('acct:')).catch(() => {});
    }

    let canonicalAgent = null;
    if (resolvedRole === 'Agent') {
      const resolved = await resolveCanonicalAgentIdentityForSession(String(match.username || '').trim() || email || name);
      if (!resolved.ok || !resolved.canonicalAgent) {
        return { ok: false, error: resolved.reason || 'Unable to resolve your Agent account. Please contact IT.' };
      }
      canonicalAgent = resolved.canonicalAgent;
    }

    return {
      ok: true,
      email: email || name,
      name: canonicalAgent ? (canonicalAgent.displayName || canonicalAgent.name) : name,
      phone,
      role: resolvedRole,
      canonicalAgent,
      calendarToken: signSession(email || name, resolvedRole, canonicalAgent ? { canonicalAgent } : null)
    };
  }

  if (inactiveError && !wrongPinFound) return { ok: false, error: inactiveError };
  if (wrongPinFound) return { ok: false, error: 'Incorrect PIN.' };
  return { ok: false, error: 'Invalid email or PIN.' };
}

async function requestPinResetCode(identifier) {
  try {
    const found = await findAccountAcrossSources(identifier);
    if (!found) return { ok: false, error: 'No matching account found.' };
    const { table, role, match } = found;
    if (String(match.status || 'active').trim().toLowerCase() !== 'active') {
      return { ok: false, error: 'This account is inactive. Contact an admin.' };
    }
    const email = String(match.email || '').trim();
    if (!email || !email.includes('@')) {
      return { ok: false, error: 'This account has no email on file. Use "Request admin reset" below.' };
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const key = String(identifier).trim().toLowerCase();
    PIN_RESET_CODES.set(key, {
      code,
      exp: Date.now() + 15 * 60 * 1000,
      table,
      role,
      id: match.id,
      email,
      match
    });

    const subject = 'Inner SPARC CRM — Your PIN Reset Code';
    const html = `<p>Hi ${String(match.name || email).replace(/</g, '&lt;')},</p><p>Your 6-digit PIN reset code is: <strong style="font-size:20px;letter-spacing:3px;">${code}</strong></p><p>This code expires in 15 minutes.</p>`;
    const plain = `Your Inner SPARC CRM 6-digit PIN reset code is: ${code} (expires in 15 minutes).`;
    const res = await callBuyerPortalWebApp('sendBridgeEmailBatch', {
      replyTo: email,
      messages: [{ to: email, subject, html, plain }]
    });
    if (!res || !res.ok) {
      return { ok: false, error: (res && res.error) || 'Could not send reset email. Try "Request admin reset" below.' };
    }
    const masked = email.replace(/(^[^@]{1,2})[^@]*(@.*$)/, '$1***$2');
    return { ok: true, message: `6-digit code sent to ${masked}. Check your inbox.` };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function confirmPinReset(identifier, code, newPin) {
  try {
    const key = String(identifier || '').trim().toLowerCase();
    const entry = PIN_RESET_CODES.get(key);
    if (!entry || entry.exp < Date.now()) {
      return { ok: false, error: 'Reset code expired or not found. Request a new code.' };
    }
    if (String(code || '').trim() !== entry.code) {
      return { ok: false, error: 'Invalid 6-digit code.' };
    }
    const pinStr = String(newPin || '').trim();
    if (!/^\d{4}$/.test(pinStr)) {
      return { ok: false, error: 'PIN must be 4 digits.' };
    }

    const existing = entry.id
      ? await sbSelectAll(entry.table, `select=id&id=eq.${encodeURIComponent(entry.id)}`)
      : [];
    if (existing.length > 0) {
      await sbFetch(`${entry.table}?id=eq.${encodeURIComponent(entry.id)}`, {
        method: 'PATCH',
        body: { pin: pinStr }
      });
    } else {
      await sbFetch(entry.table, {
        method: 'POST',
        body: [{
          _sheet_row: Date.now(),
          id: entry.id || ((entry.role === 'Admin' ? 'AD' : 'AG') + Date.now()),
          name: String(entry.match.name || '').trim(),
          email: entry.email,
          username: String(entry.match.username || '').trim(),
          phone: String(entry.match.phone || '').trim(),
          pin: pinStr,
          role: entry.role,
          status: 'active',
          createdAt: entry.match.createdAt || new Date().toISOString().split('T')[0]
        }]
      });
    }
    PIN_RESET_CODES.delete(key);
    invalidateMemo('acct:');
    invalidateMemo('sheetAcct:');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function submitPinResetRequest(payload) {
  try {
    const u = String((payload && payload.usernameOrEmail) || '').trim();
    const phone = String((payload && payload.phone) || '').trim();
    if (!u || !phone) return { ok: false, error: 'Account identifier and phone are required.' };
    await addLeadActivity(u, 'PIN_RESET', 'PIN Reset Request', `User: ${u} | Phone: ${phone}`).catch(() => {});
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getAgents() {
  const rows = await sbSelectAll('Agents', 'select=name,email,contact,status');
  const active = rows
    .filter(r => {
      const s = String(r.status || 'active').trim().toLowerCase();
      return String(r.name || '').trim() && (s === 'active' || s === 'active - old' || s === 'active - new');
    })
    .map(r => ({
      name: String(r.name || '').trim(),
      email: String(r.email || '').trim(),
      phone: String(r.contact || '').trim()
    }));
  return { ok: true, data: active };
}

function parseTcpNumber(v) {
  if (typeof v === 'number') return isFinite(v) && v > 0 ? v : null;
  const s = String(v == null ? '' : v).trim().toLowerCase().replace(/₱|,|\s|php/g, '');
  const m = s.match(/^([0-9]*\.?[0-9]+)(m|k)?$/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === 'm') n *= 1e6;
  else if (m[2] === 'k') n *= 1e3;
  return n > 0 ? n : null;
}

async function getCachedAgentsAccounts() {
  return memoRead('acct:agents', 20000, () => sbSelectAll('Agent_Accounts', 'select=id,email,name,phone,username,status'));
}

async function getCachedAdminAccounts() {
  return memoRead('acct:admins', 20000, () => sbSelectAll('Admin_Accounts', 'select=email,name,status,role'));
}

async function getLookups() {
  return memoRead('lookups:all', 30000, async () => {
    const [agentsRes, modelRows] = await Promise.all([
      getAgents(),
      sbSelectAll('Project Models', 'select=*')
    ]);
    const projectModels = modelRows
      .map(r => ({
        project: String(r.project || '').trim(),
        houseModel: String(r.houseModel || '').trim()
      }))
      .filter(pm => pm.project);

    // Build projectTcp from Project Models if TCP columns are present; otherwise empty (uniqueProjects falls back to PROJECT_MODELS)
    const tcpByKey = {};
    const tcpOrder = [];
    modelRows.forEach(r => {
      const p = String(r.project || '').trim();
      if (!p) return;
      const minVal = parseTcpNumber(r.min_tcp ?? r['Minimum TCP'] ?? r.minTcp);
      const maxVal = parseTcpNumber(r.max_tcp ?? r['Maximum TCP'] ?? r.maxTcp);
      if (minVal === null && maxVal === null) return;
      const k = p.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!tcpByKey[k]) { tcpByKey[k] = { project: p, min: null, max: null }; tcpOrder.push(k); }
      if (minVal !== null && (tcpByKey[k].min === null || minVal < tcpByKey[k].min)) tcpByKey[k].min = minVal;
      if (maxVal !== null && (tcpByKey[k].max === null || maxVal > tcpByKey[k].max)) tcpByKey[k].max = maxVal;
    });

    return {
      ok: true,
      data: {
        agents: agentsRes.data,
        projectModels,
        projectTcp: tcpOrder.map(k => tcpByKey[k]),
        projectTcpOk: true
      }
    };
  });
}

async function getCachedMasterAgents() {
  return memoRead('master:agents', 20000, () => sbSelectAll('Agents', 'select=name,email,contact,status,role,team,_sheet_row'));
}

async function getCachedPersistedAgentLinks() {
  return memoRead('master:agentLinks', 20000, async () => {
    const rows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"agent-identity-link"')}*&order=_sheet_row.desc`
    ).catch(() => []);
    const links = [];
    for (const r of rows) {
      try {
        const p = JSON.parse(r.submission || '{}');
        if (p && p.__type === 'agent-identity-link') links.push(p);
      } catch {}
    }
    return links;
  });
}

async function getCachedAgentPairings() {
  return memoRead('master:agentPairings', 20000, async () => {
    const rows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"agent-account-pairing"')}*&order=_sheet_row.desc`
    ).catch(() => []);
    const byAccountId = new Map();
    for (const r of rows) {
      try {
        const p = JSON.parse(r.submission || '{}');
        if (p && p.__type === 'agent-account-pairing' && p.accountId) {
          const k = String(p.accountId).trim().toUpperCase();
          if (!byAccountId.has(k)) {
            byAccountId.set(k, Object.assign({}, p, { _sheet_row: r._sheet_row }));
          }
        }
      } catch {}
    }
    return Array.from(byAccountId.values());
  });
}

function buildIdentityFromCanonical(ca, matchMethod, primaryObj) {
  const primaryName = String((ca && (ca.primaryName || ca.name)) || (primaryObj && primaryObj.name) || '').trim();
  const primaryEmail = String((ca && (ca.primaryEmail || ca.email)) || (primaryObj && primaryObj.email) || '').trim().toLowerCase();
  const memberNamesRaw = Array.isArray(ca && ca.memberNames) && ca.memberNames.length
    ? ca.memberNames
    : (primaryName ? [primaryName] : []);
  const canonicalNames = Array.from(new Set(memberNamesRaw.map(n => String(n || '').trim().toLowerCase()).filter(Boolean)));
  const memberEmailsRaw = Array.isArray(ca && ca.memberEmails) && ca.memberEmails.length
    ? ca.memberEmails
    : (primaryEmail ? [primaryEmail] : []);
  const canonicalEmails = Array.from(new Set(memberEmailsRaw.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)));
  return {
    ok: true,
    canonicalName: primaryName.toLowerCase(),
    canonicalNames,
    primaryAgentName: primaryName,
    canonicalDisplayName: String((ca && (ca.displayName || ca.name)) || primaryName).trim(),
    canonicalEmail: primaryEmail,
    canonicalEmails,
    canonicalAgent: ca,
    canonicalAgents: Array.isArray(ca && ca.canonicalAgents) ? ca.canonicalAgents : (ca ? [ca] : []),
    matchMethod: matchMethod || 'session'
  };
}

function buildAgentOwnershipFilterClause(identity, field = 'agent') {
  const names = (identity && Array.isArray(identity.canonicalNames) && identity.canonicalNames.length)
    ? identity.canonicalNames
    : (identity && identity.canonicalName ? [identity.canonicalName] : []);
  if (!names.length) return '';
  if (names.length === 1) return `${field}=ilike.${encodeURIComponent(names[0])}`;
  const terms = names.map(n => {
    const escaped = String(n).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `${field}.ilike."${escaped}"`;
  });
  return `or=(${terms.map(t => encodeURIComponent(t)).join(',')})`;
}

function isLeadOwnedByIdentity(ownerVal, identity) {
  const o = String(ownerVal || '').trim().toLowerCase();
  if (!o || !identity) return false;
  const names = Array.isArray(identity.canonicalNames) && identity.canonicalNames.length
    ? identity.canonicalNames
    : (identity.canonicalName ? [identity.canonicalName] : []);
  return names.includes(o);
}

async function resolveCanonicalAgentIdentityForSession(sessionOrIdentifier) {
  if (sessionOrIdentifier && typeof sessionOrIdentifier === 'object') {
    const ca = sessionOrIdentifier.canonicalAgent;
    if (ca && String(ca.name || '').trim()) {
      return buildIdentityFromCanonical(ca, 'session');
    }
    sessionOrIdentifier = sessionOrIdentifier.email || '';
  }

  const idLower = String(sessionOrIdentifier || '').trim().toLowerCase();
  if (!idLower) return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };

  const [accounts, masterAgents, persistedLinks, pairings] = await Promise.all([
    getCachedAgentsAccounts(),
    getCachedMasterAgents(),
    getCachedPersistedAgentLinks(),
    getCachedAgentPairings()
  ]);

  const matchedAccount = (accounts || []).find(r => matchAccountIdentifier(r, idLower));
  if (matchedAccount) {
    const res = agentIdentity.resolveAccountToCanonicalAgent(matchedAccount, masterAgents, persistedLinks, pairings);
    if (!res.ok) return { ok: false, reason: res.reason || 'Unable to resolve your Agent account. Please contact IT.' };

    // Auto-persist resolved canonical link once so future sessions don't re-guess
    if (res.matchMethod !== 'persisted_link' && res.matchMethod !== 'explicit_roster_id' && res.matchMethod !== 'shared_account_mapping' && res.matchMethod !== 'shared_account_pairing') {
      const accId = String(matchedAccount.id || '').trim();
      const accEmail = String(matchedAccount.email || '').trim().toLowerCase();
      const alreadySaved = persistedLinks.some(l =>
        l && ((accId && String(l.accountId || '') === accId) || (accEmail && String(l.accountEmail || '').toLowerCase() === accEmail))
      );
      if (!alreadySaved) {
        const linkPayload = {
          __type: 'agent-identity-link',
          archivedAt: '__config__',
          accountId: accId,
          accountEmail: accEmail,
          accountName: String(matchedAccount.name || '').trim(),
          canonicalAgentEmail: String(res.canonical.email || '').trim().toLowerCase(),
          canonicalAgentName: String(res.canonical.name || '').trim(),
          canonicalSheetRow: res.canonical._sheet_row || null,
          matchMethod: res.matchMethod,
          linkedAt: new Date().toISOString()
        };
        PENDING_BG_TASKS.push(
          sbFetch('Facebook_Post_Log', {
            method: 'POST',
            body: [{ _sheet_row: Date.now(), submission: JSON.stringify(linkPayload) }]
          }).then(() => invalidateMemo('master:agentLinks')).catch(() => {})
        );
      }
    }

    return buildIdentityFromCanonical(res.canonicalAgent, res.matchMethod, res.canonical);
  }

  // Fallback for master Agents email directly (without Agent_Accounts row)
  if (idLower.includes('@')) {
    const byEmail = (masterAgents || []).filter(r => r && String(r.email || '').trim().toLowerCase() === idLower);
    if (byEmail.length === 1) {
      const c = byEmail[0];
      const cname = String(c.name || '').trim().toLowerCase();
      if (cname) {
        return buildIdentityFromCanonical(agentIdentity.toCanonicalAgentObject(c), 'master_email', c);
      }
    }
  }

  return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
}

async function getAgentNameByEmail(email) {
  const res = await resolveCanonicalAgentIdentityForSession(email);
  return res.ok ? res.canonicalName : '';
}

// App field name -> exact Master Sheet / Supabase column header (spaced / title-case headers).
const LEAD_DB_COLUMN_ALIASES = {
  leadSourcePage: 'Lead Source Page',
  sourceSheet: 'Source Sheet',
  companyNameChat: 'Company Name (Chat)',
  jobTitleChat: 'Job Title (Chat)'
};

function normalizeLeadFromDb(row) {
  if (!row || typeof row !== 'object') return row;
  const out = Object.assign({}, row);
  Object.keys(LEAD_DB_COLUMN_ALIASES).forEach(appKey => {
    const dbKey = LEAD_DB_COLUMN_ALIASES[appKey];
    if (out[appKey] === undefined && out[dbKey] !== undefined) out[appKey] = out[dbKey];
  });
  return out;
}

function toDbLeadRow(data) {
  const out = Object.assign({}, data || {});
  Object.keys(LEAD_DB_COLUMN_ALIASES).forEach(appKey => {
    const dbKey = LEAD_DB_COLUMN_ALIASES[appKey];
    if (Object.prototype.hasOwnProperty.call(out, appKey)) {
      if (out[dbKey] === undefined) out[dbKey] = out[appKey];
      delete out[appKey];
    }
  });
  return out;
}

function isInactiveLead(row) {
  if (!row || typeof row !== 'object') return false;
  const st = String(row.lead_status || row.status || '').trim().toLowerCase();
  return st === 'inactive' || st === 'archived' || st === 'deleted';
}

const LEAD_LIST_SELECT = 'select=id,name,contact,email,temperature,source,stage,budget,employment,financing,salaryRange,civilStatus,location,property,agent,lastContact,notes,dpPaid,dpProgress,createdAt,created_time,inbox_url,lead_status,followUpDate,createRequestId,stageEnteredAt,originalAgent,db_created_at,%22Lead%20Source%20Page%22,%22Source%20Sheet%22';
const LEAD_LIST_SELECT_LEAN = 'select=id,name,contact,email,temperature,source,stage,budget,employment,financing,salaryRange,civilStatus,location,property,agent,lastContact,dpPaid,dpProgress,createdAt,created_time,inbox_url,lead_status,followUpDate,createRequestId,stageEnteredAt,originalAgent,db_created_at,%22Lead%20Source%20Page%22,%22Source%20Sheet%22';
const LEAD_DEDUPE_SELECT = 'select=id,name,contact,email,agent,notes,createRequestId,lead_status,stage,temperature,source,db_created_at,%22Lead%20Source%20Page%22';
const HOT_DATA_RETENTION_DAYS = Math.max(1, Number(process.env.HOT_DATA_RETENTION_DAYS || 90) || 90);

function getHotRetentionCutoffIso_(days = HOT_DATA_RETENTION_DAYS, nowMs = Date.now()) {
  const d = Math.max(1, Number(days) || HOT_DATA_RETENTION_DAYS);
  return new Date(nowMs - d * 86400000).toISOString();
}

function dedupeHybridLeads_(sbRows = [], sheetRows = []) {
  const out = [];
  const seenIds = new Set();
  const seenReqIds = new Set();
  const seenPhones = new Set();
  const seenEmails = new Set();
  const normPhone = v => String(v || '').replace(/\D/g, '').slice(-10);

  const register = (row, dataSource) => {
    if (!row || typeof row !== 'object') return;
    const id = String(row.id || '').trim();
    const reqId = String(row.createRequestId || '').trim();
    const ph = normPhone(row.contact);
    const em = String(row.email || '').trim().toLowerCase();

    if (id && seenIds.has(id)) return;
    if (reqId && seenReqIds.has(reqId)) return;
    if (!id && !reqId) {
      if (ph && ph.length >= 9 && seenPhones.has(ph)) return;
      if (em && seenEmails.has(em)) return;
    }

    if (id) seenIds.add(id);
    if (reqId) seenReqIds.add(reqId);
    if (ph && ph.length >= 9) seenPhones.add(ph);
    if (em) seenEmails.add(em);

    out.push(Object.assign({}, row, {
      dataSource,
      _dataSource: dataSource,
      _archived: dataSource === 'google_sheets_archive'
    }));
  };

  (sbRows || []).forEach(r => register(r, 'supabase'));
  (sheetRows || []).forEach(r => register(r, 'google_sheets_archive'));
  return out;
}

function verifyLeadEligibleForArchive_(leadRow, sheetMap, cutoffIso) {
  if (!leadRow || !leadRow.id) return { eligible: false, reason: 'Missing lead ID' };
  const id = String(leadRow.id).trim();
  const sheetRow = sheetMap && typeof sheetMap.get === 'function' ? sheetMap.get(id) : null;
  if (!sheetRow) return { eligible: false, reason: 'Record not found in Google Sheets backup' };
  if (String(sheetRow.id || '').trim() !== id) return { eligible: false, reason: 'Unique ID mismatch in backup' };
  if (String(leadRow.name || '').trim() !== String(sheetRow.name || '').trim()) {
    return { eligible: false, reason: 'Required field name mismatch' };
  }
  if (String(leadRow.agent || '').trim() !== String(sheetRow.agent || '').trim()) {
    return { eligible: false, reason: 'Required field agent mismatch' };
  }
  const ts = Date.parse(leadRow.db_created_at || leadRow.createdAt || '');
  const cutMs = Date.parse(cutoffIso || getHotRetentionCutoffIso_());
  if (!Number.isFinite(ts) || (Number.isFinite(cutMs) && ts >= cutMs)) {
    return { eligible: false, reason: 'Record is within active retention window' };
  }
  const funnel = typeof getSalesFunnelStage === 'function' ? getSalesFunnelStage(leadRow.stage) : String(leadRow.stage || '');
  const st = String(leadRow.lead_status || '').trim().toLowerCase();
  const closedOrInactive = funnel === 'Closed Sales' || funnel === 'Lost Sales' || st === 'inactive' || st === 'archived' || st === 'deleted';
  if (!closedOrInactive) {
    return { eligible: false, reason: 'Active open-pipeline lead is protected from archival' };
  }
  return { eligible: true, reason: '' };
}

const ADMIN_STAGE_ORDER = ['Closed Sales', 'Site Tour', 'Presentation Stage', 'Qualifying Stage', 'Inquiry Stage'];
const ADMIN_SUMMARY_SELECT = 'select=id,agent,stage,source,createdAt,db_created_at';
const CANONICAL_ROSTER_CLASSES = new Set(['class a', 'class b', 'class c', 'new']);
let LAST_GOOD_ROSTER = null;

async function getCanonicalAgentRoster_(forceRefresh) {
  const cacheKey = 'roster:allAgents:v1';
  if (forceRefresh === true) invalidateMemo(cacheKey);
  try {
    const roster = await memoRead(cacheKey, 600000, async () => {
      const url = `https://docs.google.com/spreadsheets/d/${ALL_AGENTS_SHEET_ID}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent('All Agents')}`;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      let res;
      try {
        res = await fetch(url, { signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
      if (!res.ok) throw new Error(`All Agents sheet read failed (${res.status})`);
      const text = await res.text();
      const start = text.indexOf('{');
      const end = text.lastIndexOf('}');
      if (start < 0 || end < 0) throw new Error('Unexpected All Agents sheet response.');
      const json = JSON.parse(text.slice(start, end + 1));
      if (json.status !== 'ok' || !json.table) throw new Error('All Agents sheet query failed.');

      const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim());
      const findCol = patterns => cols.findIndex(c => patterns.some(p => p.test(c.toLowerCase())));
      const iEmail = findCol([/^email\s*address$/, /^email/, /e-mail/]);
      const iName = findCol([/^full\s*name$/, /^name$/, /agent\s*name/]);
      const iTeam = findCol([/^team$/]);
      const iAppStatus = findCol([/^application\s*status$/, /app\s*status/]);
      const iImage = findCol([/^agent\s*image$/, /^image/, /^profile/, /^photo/]);
      const iAgentStatus = findCol([/^agent\s*status$/]);

      const cellStr = (r, idx) => {
        if (idx < 0) return '';
        const cell = r.c && r.c[idx];
        if (!cell || cell.v === undefined || cell.v === null) return '';
        return String(cell.f || cell.v).trim();
      };

      const rows = (json.table.rows || []).map(r => ({
        email: cellStr(r, iEmail).toLowerCase(),
        name: cellStr(r, iName),
        team: cellStr(r, iTeam),
        applicationStatus: cellStr(r, iAppStatus),
        image: cellStr(r, iImage),
        agentStatus: cellStr(r, iAgentStatus)
      })).filter(a => {
        const cls = String(a.agentStatus || '').replace(/\s+/g, ' ').trim().toLowerCase();
        return (a.name || a.email) && CANONICAL_ROSTER_CLASSES.has(cls);
      });
      return rows;
    });
    LAST_GOOD_ROSTER = roster;
    return { ok: true, roster, stale: false };
  } catch (err) {
    const msg = String((err && err.message) || err || '');
    const isAbort = (err && err.name === 'AbortError') || /aborted/i.test(msg);
    if (LAST_GOOD_ROSTER) {
      return { ok: true, roster: LAST_GOOD_ROSTER, stale: true, error: isAbort ? '' : msg };
    }
    try {
      const sbAgents = await sbSelectAll('Agents', 'select=name,email,team,status');
      const fallbackRoster = (sbAgents || []).map(a => ({
        email: String(a.email || '').trim().toLowerCase(),
        name: String(a.name || '').trim(),
        team: String(a.team || '').trim(),
        applicationStatus: '',
        image: '',
        agentStatus: String(a.status || '').trim()
      })).filter(a => {
        const cls = String(a.agentStatus || '').replace(/\s+/g, ' ').trim().toLowerCase();
        return (a.name || a.email) && CANONICAL_ROSTER_CLASSES.has(cls);
      });
      if (fallbackRoster.length) {
        LAST_GOOD_ROSTER = fallbackRoster;
        return { ok: true, roster: fallbackRoster, stale: true, error: '' };
      }
    } catch (ignore) {}
    return { ok: false, roster: [], error: isAbort ? '' : msg };
  }
}

async function getAdminLeadsSummaryForSession(token, filters = {}) {
  const s = verifySession(token);
  if (s.role !== 'admin') return { ok: false, error: 'Restricted to Admin accounts.' };

  const [rosterRes, agentAccounts, rawRows] = await Promise.all([
    getCanonicalAgentRoster_(filters.forceRefresh === true),
    getCachedAgentsAccounts().catch(() => []),
    memoRead('adminLeads:summaryRaw', 30000, () =>
      sbSelectAll('GMerged_Leads', `${ADMIN_SUMMARY_SELECT}&order=db_created_at.desc,id.desc`)
    )
  ]);

  const fStage = String(filters.stage || '').trim();
  const fSource = String(filters.source || '').trim().toLowerCase();
  const byAgent = new Map();
  const keyLookup = new Map();
  const accountNameByEmail = new Map();
  (agentAccounts || []).forEach(a => {
    const em = String(a.email || '').trim().toLowerCase();
    const nm = String(a.name || '').trim();
    if (em && nm) accountNameByEmail.set(em, nm);
  });

  const ensureAgentRec = (name, meta = {}) => {
    if (!byAgent.has(name)) {
      byAgent.set(name, {
        agent: name,
        email: meta.email || '',
        team: meta.team || '',
        agentStatus: meta.agentStatus || '',
        applicationStatus: meta.applicationStatus || '',
        image: meta.image || '',
        isUnassigned: !!meta.isUnassigned,
        total: 0,
        closedSales: 0,
        siteTour: 0,
        presentation: 0,
        qualifying: 0,
        inquiry: 0,
        activePipeline: 0
      });
    }
    return byAgent.get(name);
  };

  (rosterRes.roster || []).forEach(ra => {
    const displayName = ra.name || accountNameByEmail.get(ra.email) || ra.email;
    ensureAgentRec(displayName, ra);
    if (ra.name) keyLookup.set(ra.name.trim().toLowerCase(), displayName);
    if (ra.email) keyLookup.set(ra.email.trim().toLowerCase(), displayName);
    const accName = ra.email ? accountNameByEmail.get(ra.email) : '';
    if (accName) keyLookup.set(accName.toLowerCase(), displayName);
  });

  const sourceSet = new Set();
  let unassignedCount = 0;
  let totalLeads = 0;

  for (const r of rawRows) {
    if (isInactiveLead(r)) continue;
    const rawAgent = String(r.agent || '').trim();
    const isUnassigned = !rawAgent || rawAgent.toLowerCase() === 'unassigned';
    const mappedName = isUnassigned ? 'Unassigned' : (keyLookup.get(rawAgent.toLowerCase()) || rawAgent);
    const funnel = getSalesFunnelStage(r.stage);
    const src = String(r.source || '').trim();
    if (src) sourceSet.add(src);

    if (fStage && funnel !== fStage) continue;
    if (fSource && src.toLowerCase() !== fSource) continue;

    totalLeads++;
    if (isUnassigned) unassignedCount++;
    const rec = ensureAgentRec(mappedName, { isUnassigned });
    rec.total++;
    if (funnel === 'Closed Sales') rec.closedSales++;
    else if (funnel === 'Site Tour') { rec.siteTour++; rec.activePipeline++; }
    else if (funnel === 'Presentation Stage') { rec.presentation++; rec.activePipeline++; }
    else if (funnel === 'Qualifying Stage') { rec.qualifying++; rec.activePipeline++; }
    else if (funnel === 'Inquiry Stage') { rec.inquiry++; rec.activePipeline++; }
  }

  const fAgent = String(filters.agent || '').trim();
  const fSort = String(filters.sort || 'most-leads').trim();
  let agents = Array.from(byAgent.values());
  agents.sort((a, b) => {
    if (fSort === 'fewest-leads') return a.total - b.total || a.agent.localeCompare(b.agent);
    return b.total - a.total || a.agent.localeCompare(b.agent);
  });
  const agentOptions = agents.map(a => ({ agent: a.agent, total: a.total }));
  if (fAgent) agents = agents.filter(a => a.agent === fAgent);

  const pageSize = Math.max(1, Math.min(50, Number(filters.pageSize) || 10));
  const total = agents.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasPage = filters.page !== undefined && filters.page !== null && filters.page !== '';
  const page = hasPage ? Math.min(Math.max(1, Number(filters.page) || 1), totalPages) : 1;
  const pagedAgents = hasPage ? agents.slice((page - 1) * pageSize, page * pageSize) : agents;

  return {
    ok: true,
    agents: pagedAgents,
    agentOptions,
    unassignedCount,
    totalLeads,
    rosterOk: rosterRes.ok,
    rosterError: rosterRes.error || '',
    sources: Array.from(sourceSet).sort((a, b) => a.localeCompare(b)),
    pagination: { page, pageSize, total, totalPages }
  };
}

async function getAdminAgentLeadsForSession(token, agentName, filters = {}) {
  const s = verifySession(token);
  if (s.role !== 'admin') return { ok: false, error: 'Restricted to Admin accounts.' };
  const target = String(agentName || '').trim();
  if (!target) return { ok: false, error: 'Agent name is required.' };

  const isUnassigned = target.toLowerCase() === 'unassigned';
  const agentFilter = isUnassigned
    ? 'or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)'
    : `agent=eq.${encodeURIComponent(target)}`;
  const rows = (await sbSelectAll('GMerged_Leads', `${LEAD_LIST_SELECT}&${agentFilter}&order=db_created_at.desc,id.desc`))
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r));

  const fStage = String(filters.stage || '').trim();
  const fSource = String(filters.source || '').trim().toLowerCase();
  const fDate = String(filters.date || '').trim();
  const fSearch = String(filters.search || '').trim().toLowerCase();

  const filtered = rows.filter(r => {
    const funnel = getSalesFunnelStage(r.stage);
    if (fStage && funnel !== fStage) return false;
    if (fSource && String(r.source || '').trim().toLowerCase() !== fSource) return false;
    if (fDate && !String(r.createdAt || r.db_created_at || '').startsWith(fDate)) return false;
    if (fSearch) {
      const hay = `${r.name || ''} ${r.contact || ''} ${r.email || ''} ${r.location || ''} ${r.property || ''}`.toLowerCase();
      if (!hay.includes(fSearch)) return false;
    }
    return true;
  });

  const rankOf = stage => {
    const idx = ADMIN_STAGE_ORDER.indexOf(getSalesFunnelStage(stage));
    return idx === -1 ? 99 : idx;
  };
  filtered.sort((a, b) => rankOf(a.stage) - rankOf(b.stage));
  return { ok: true, agent: target, data: filtered };
}

async function getLeadsForRole(email, isAdmin) {
  const all = (await sbSelectAll('GMerged_Leads', `${LEAD_LIST_SELECT}&order=db_created_at.asc,id.asc`))
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r));
  if (isAdmin) return all;
  const identity = await resolveCanonicalAgentIdentityForSession(email);
  if (!identity.ok) return [];
  return all.filter(r => isLeadOwnedByIdentity(r.agent, identity));
}

async function getUnassignedLeadsForRole(email, isAdmin) {
  // Filter at the database so only unassigned rows cross the network (JS filter below stays as a safety net).
  const all = (await sbSelectAll('GMerged_Leads', `${LEAD_LIST_SELECT}&or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)&order=db_created_at.asc,id.asc`))
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r));
  return all.filter(r => {
    const a = String(r.agent || '').trim().toLowerCase();
    return a === '' || a === 'unassigned';
  });
}

const SALES_FUNNEL_STAGE_MAP = {
  'inquiry stage': 'Inquiry Stage', 'qualifying stage': 'Qualifying Stage',
  'presentation stage': 'Presentation Stage', 'site tour': 'Site Tour',
  'closed sales': 'Closed Sales', 'closed lost': 'Lost Sales',
  'inquiry': 'Inquiry Stage', 'intake': 'Inquiry Stage',
  'qualifying': 'Qualifying Stage', 'qualified': 'Qualifying Stage',
  'presentation': 'Presentation Stage',
  'tripping': 'Site Tour', 'site viewing': 'Site Tour', 'siteviewing': 'Site Tour',
  'lost sales': 'Lost Sales',
  'closed sale': 'Closed Sales', 'closed won': 'Closed Sales', 'closed': 'Closed Sales',
  'converted': 'Closed Sales', 'sold': 'Closed Sales',
  'lost': 'Lost Sales', 'dead': 'Lost Sales', 'dropped': 'Lost Sales'
};

function getSalesFunnelStage(leadStage) {
  const key = String(leadStage == null ? '' : leadStage).trim().toLowerCase();
  if (!key) return 'Inquiry Stage';
  return SALES_FUNNEL_STAGE_MAP[key] || 'Unknown';
}

function isUnassignedLeadOwner(agent) {
  const a = String(agent || '').trim().toLowerCase();
  return a === '' || a === 'unassigned';
}

function buildUnassignedLeadVisibility(userEmail, isAdmin, pages) {
  const email = String(userEmail || '').trim().toLowerCase();
  const pageList = Array.isArray(pages) ? pages : [];
  return (lead) => {
    if (isAdmin) return true;
    const key = String(lead.createRequestId || '');
    const notes = String(lead.notes || '');
    const match =
      key.match(/^messenger-import:messenger-(\d+)-\d+$/) ||
      notes.match(/(?:^|\n)Messenger Page ID: (\d+)(?:\r?\n|$)/);
    const pageName = String(lead.leadSourcePage || '').trim();
    const messenger = /^facebook messenger$/i.test(String(lead.source || '').trim());
    if (!match && !pageName && !messenger) return true;
    const candidates = pageList.filter(page =>
      match ? String(page.id) === match[1] : String(page.name || '').trim() === pageName
    );
    if (!candidates.length) return !match && !messenger;
    return candidates.every(page =>
      (page.agentEmails || []).some(ae => String(ae || '').trim().toLowerCase() === email)
    );
  };
}

async function getUnassignedPageForSession(token, options) {
  const started = Date.now();
  const timings = {};
  let mark = started;
  function timing(name) {
    const now = Date.now();
    timings[name] = now - mark;
    mark = now;
  }

  try {
    const session = verifySession(token);
    const isAdmin = session.role === 'admin';
    if (!isAdmin) {
      return { ok: false, error: 'Restricted to Admin accounts.', data: [], total: 0 };
    }
    const userEmail = String(session.email || '').trim().toLowerCase();
    timing('accountCheckMs');

    const opts = options && typeof options === 'object' ? options : {};
    const page = Math.max(1, Math.min(100000, Math.floor(Number(opts.page) || 1)));

    let stages = null;
    const stage = String(opts.stage || '');
    if (stage) {
      stages = Object.keys(SALES_FUNNEL_STAGE_MAP).filter(raw =>
        (raw === 'closed lost' ? 'Closed Lost' : getSalesFunnelStage(raw)) === stage
      );
      if (stage === 'Inquiry Stage') stages.push('');
      if (stage === 'Unknown') throw new Error('Select a recognized stage for Unassigned leads.');
    }

    const allPages = isAdmin ? [] : await loadAllFacebookPages();
    const pages = isAdmin ? [] : allPages.map(p => ({
      id: String(p.id),
      name: String(p.name || ''),
      allowed: (p.agentEmails || []).some(ae => String(ae || '').trim().toLowerCase() === userEmail)
    }));
    timing('prepareAndPageAccessMs');

    const search = String(opts.search || '').slice(0, 500);
    const source = String(opts.source || '');
    const temperature = String(opts.temperature || '');
    const sourcePage = String(opts.sourcePage || '');
    const followupIds = Array.isArray(opts.followupIds) ? opts.followupIds.map(String) : null;

    let data;
    try {
      data = await sbFetch('rpc/crm_unassigned_page', {
        method: 'POST',
        body: {
          p_admin: isAdmin,
          p_pages: pages,
          p_offset: (page - 1) * 30,
          p_search: search,
          p_source: source,
          p_temperature: temperature,
          p_source_page: sourcePage,
          p_stages: stages,
          p_followup_ids: followupIds
        }
      });
    } catch (rpcErr) {
      const msg = String((rpcErr && rpcErr.message) || rpcErr || '');
      if (!/PGRST202|404|Could not find the function/i.test(msg)) throw rpcErr;
      // Fallback if Postgres rpc/crm_unassigned_page is unavailable
      const visible = buildUnassignedLeadVisibility(userEmail, isAdmin, allPages);
      const q = search.trim().toLowerCase();
      const stageSet = stages ? new Set(stages.map(s => String(s).trim().toLowerCase())) : null;
      const followupSet = followupIds ? new Set(followupIds) : null;
      const all = (await sbSelectAll('GMerged_Leads', `${LEAD_LIST_SELECT_LEAN}&or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)&order=db_created_at.desc,id.desc`))
        .map(normalizeLeadFromDb)
        .filter(l => !isInactiveLead(l) && isUnassignedLeadOwner(l.agent) && visible(l))
        .filter(l => {
          if (source && String(l.source || '') !== source) return false;
          if (temperature && String(l.temperature || '') !== temperature) return false;
          if (sourcePage && String(l.leadSourcePage || '') !== sourcePage) return false;
          if (stageSet && !stageSet.has(String(l.stage || '').trim().toLowerCase())) return false;
          if (followupSet && !followupSet.has(String(l.leadId || l.id || ''))) return false;
          if (q) {
            const hay = [l.name, l.email, l.contact, l.property, l.source, l.leadSourcePage, l.notes]
              .map(v => String(v || '').toLowerCase()).join(' ');
            if (!hay.includes(q)) return false;
          }
          return true;
        });
      const offset = (page - 1) * 30;
      data = { leads: all.slice(offset, offset + 30), total: all.length };
    }
    timing('supabaseMs');

    if (data && data.databaseMs !== undefined) timings.databaseMs = Number(data.databaseMs);
    const leads = (Array.isArray(data && data.leads) ? data.leads : []).map(normalizeLeadFromDb);
    const visible = buildUnassignedLeadVisibility(userEmail, isAdmin, allPages);
    if (leads.some(l => !isUnassignedLeadOwner(l.agent) || !visible(l))) {
      throw new Error('Unassigned visibility verification failed.');
    }
    timing('mappingAndVisibilityMs');

    return {
      ok: true,
      data: leads,
      total: Number(data && data.total) || 0,
      page,
      elapsedMs: Date.now() - started,
      timings
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getFastDashboardForSession(token) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  const selectCols = 'select=id,name,contact,email,stage,temperature,budget,agent,property,source,lead_status,createdAt,created_time,db_created_at';

  if (isAdmin) {
    const adminDash = await memoRead('dash:admin:v2', 45000, async () => {
      try {
        const rpcRes = await sbFetch('rpc/crm_admin_dashboard_summary', { method: 'POST', body: {} });
        if (rpcRes && typeof rpcRes.total === 'number') {
          return { ok: true, aggregated: true, data: rpcRes };
        }
      } catch (rpcErr) {
        const msg = String((rpcErr && rpcErr.message) || rpcErr || '');
        if (!/PGRST202|404|Could not find the function/i.test(msg)) {
          // Non-404 error falls through to lean PostgREST aggregation
        }
      }
      const activeClause = 'and=(or(lead_status.is.null,lead_status.not.in.(inactive,archived,deleted,Inactive,Archived,Deleted)))';
      const [unassignedMeta, recentRows, aggRows] = await Promise.all([
        sbFetch(`GMerged_Leads?select=id&${activeClause}&or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)&limit=1`, {
          headers: { Prefer: 'count=exact' },
          withMeta: true
        }),
        sbFetch(`GMerged_Leads?${selectCols}&${activeClause}&order=db_created_at.desc,id.desc&limit=8`),
        sbSelectAll('GMerged_Leads', `select=stage,temperature,budget,createdAt,created_time,db_created_at&${activeClause}`)
      ]);
      const uMatch = String((unassignedMeta && unassignedMeta.contentRange) || '').match(/\/(\d+)$/);
      const unassignedCount = uMatch ? Number(uMatch[1]) : 0;
      const stageMap = {};
      const tempMap = { Hot: 0, Warm: 0, Cold: 0 };
      const timelineMap = {};
      let totalBudget = 0;
      (aggRows || []).forEach(l => {
        const st = String(l.stage || '').trim();
        stageMap[st] = (stageMap[st] || 0) + 1;
        const t = String(l.temperature || '').trim();
        if (t === 'Hot' || t === 'Warm' || t === 'Cold') tempMap[t]++;
        const b = parseFloat(String(l.budget || '').replace(/[^0-9.]/g, ''));
        if (isFinite(b)) totalBudget += b;
        const rawDate = String(l.createdAt || l.created_time || l.db_created_at || '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
          timelineMap[rawDate] = (timelineMap[rawDate] || 0) + 1;
        }
      });
      return {
        ok: true,
        aggregated: true,
        data: {
          total: (aggRows || []).length,
          budget: totalBudget,
          unassignedCount,
          stages: Object.keys(stageMap).map(stage => ({ stage, count: stageMap[stage] })),
          temperatures: Object.keys(tempMap).map(temperature => ({ temperature, count: tempMap[temperature] })),
          recent: Array.isArray(recentRows) ? recentRows : [],
          timeline: Object.keys(timelineMap).sort().map(date => ({ date, count: timelineMap[date] }))
        }
      };
    });
    return adminDash;
  }

  let leads = [];
  let unassignedCount = 0;
  {
    const identity = await resolveCanonicalAgentIdentityForSession(session);
    if (!identity.ok) {
      return {
        ok: false,
        error: identity.reason || 'Unable to resolve your Agent account. Please contact IT.',
        data: { total: 0, budget: 0, unassignedCount: 0, stages: [], temperatures: [], recent: [], timeline: [] }
      };
    }
    const agentClause = buildAgentOwnershipFilterClause(identity, 'agent');
    const agentRows = await sbSelectAll('GMerged_Leads', `${selectCols}&${agentClause}&order=db_created_at.asc,id.asc`);
    leads = agentRows.filter(r => !isInactiveLead(r) && isLeadOwnedByIdentity(r.agent, identity));
    unassignedCount = 0;
  }

  const stageMap = {};
  const tempMap = { Hot: 0, Warm: 0, Cold: 0 };
  const timelineMap = {};
  let totalBudget = 0;

  leads.forEach(l => {
    const st = String(l.stage || '').trim();
    stageMap[st] = (stageMap[st] || 0) + 1;
    const t = String(l.temperature || '').trim();
    if (t === 'Hot' || t === 'Warm' || t === 'Cold') tempMap[t]++;
    const b = parseFloat(String(l.budget || '').replace(/[^0-9.]/g, ''));
    if (isFinite(b)) totalBudget += b;
    const rawDate = String(l.createdAt || l.created_time || l.db_created_at || '').slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      timelineMap[rawDate] = (timelineMap[rawDate] || 0) + 1;
    }
  });

  return {
    ok: true,
    data: {
      total: leads.length,
      budget: totalBudget,
      unassignedCount,
      stages: Object.keys(stageMap).map(stage => ({ stage, count: stageMap[stage] })),
      temperatures: Object.keys(tempMap).map(temperature => ({ temperature, count: tempMap[temperature] })),
      recent: leads.slice(-8).reverse(),
      timeline: Object.keys(timelineMap).sort().map(date => ({ date, count: timelineMap[date] }))
    }
  };
}

function isSupabaseOutageOrRestrictionError_(err) {
  if (!err) return false;
  const status = Number(err.status || err.code || 0);
  const msg = String(err.message || err || '');
  if (status === 402 || status >= 500) return true;
  if (/\b(402|500|502|503|504)\b|payment required|quota exceeded|restricted|fetch failed|econnrefused|etimedout|aborted/i.test(msg)) {
    return true;
  }
  return false;
}

async function getBackupFallbackConfig_() {
  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"crm-backup-fallback-config"')}*&order=_sheet_row.desc&limit=3`
  ).catch(() => []);
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'crm-backup-fallback-config') {
        return { emergencyMode: Boolean(p.emergencyMode), updatedAt: String(p.updatedAt || ''), updatedBy: String(p.updatedBy || ''), _sheet_row: r._sheet_row };
      }
    } catch {}
  }
  return { emergencyMode: false, updatedAt: '', updatedBy: '', _sheet_row: null };
}

async function readLeadsFromBackupSheetForSession_(isAdmin, identity) {
  const sheetId = String(
    process.env.BACKUP_SPREADSHEET_ID ||
    process.env.AY_SOURCE_SPREADSHEET_ID ||
    '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'
  ).trim();
  const rawRows = await readBackupTabCached(sheetId, 'GMerged_Leads');
  const normalized = (Array.isArray(rawRows) ? rawRows : [])
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r));
  const leads = isAdmin ? normalized : normalized.filter(r => isLeadOwnedByIdentity(r.agent, identity));
  const mirrorReport = await mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: mirrorDestination() })
    .then(r => mirror.monitor(r.state)).catch(() => null);
  const backupLastSyncedAt = (mirrorReport && ((mirrorReport.scheduled && mirrorReport.scheduled.verifiedAt) || (mirrorReport.manual && mirrorReport.manual.verifiedAt) || (mirrorReport.verified && mirrorReport.verified.timestamp))) || '';
  return { leads, backupLastSyncedAt };
}

async function getLeadsPageDataForSession(token) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  const identity = isAdmin ? null : await resolveCanonicalAgentIdentityForSession(session);
  if (!isAdmin && (!identity || !identity.ok)) {
    return {
      ok: false,
      error: (identity && identity.reason) || 'Unable to resolve your Agent account. Please contact IT.',
      data: { leads: [], unassigned: [], unassignedCount: 0, agents: [], projectModels: [], projectTcp: [], projectTcpOk: true, followUps: [] }
    };
  }
  const fbCfg = await getBackupFallbackConfig_().catch(() => ({ emergencyMode: false }));
  if (fbCfg.emergencyMode) {
    const fb = await readLeadsFromBackupSheetForSession_(isAdmin, identity);
    const unassigned = isAdmin ? fb.leads.filter(r => { const a = String(r.agent || '').trim().toLowerCase(); return a === '' || a === 'unassigned'; }) : [];
    return {
      ok: true,
      backupMode: true,
      backupLastSyncedAt: fb.backupLastSyncedAt,
      data: {
        leads: fb.leads,
        unassigned,
        unassignedCount: unassigned.length,
        agents: isAdmin ? [] : [identity.canonicalName],
        projectModels: [],
        projectTcp: [],
        projectTcpOk: true,
        followUps: []
      }
    };
  }
  const leadQuery = isAdmin
    ? `${LEAD_LIST_SELECT_LEAN}&order=db_created_at.asc,id.asc`
    : `${LEAD_LIST_SELECT_LEAN}&${buildAgentOwnershipFilterClause(identity, 'agent')}&order=db_created_at.asc,id.asc`;

  try {
    const [allRaw, lookups] = await Promise.all([
      sbSelectAll('GMerged_Leads', leadQuery),
      getLookups()
    ]);
    const all = allRaw.map(normalizeLeadFromDb).filter(r => !isInactiveLead(r));
    const leads = isAdmin
      ? all
      : all.filter(r => isLeadOwnedByIdentity(r.agent, identity));
    const unassigned = isAdmin
      ? all.filter(r => {
          const a = String(r.agent || '').trim().toLowerCase();
          return a === '' || a === 'unassigned';
        })
      : [];
    return {
      ok: true,
      data: {
        leads,
        unassigned,
        unassignedCount: unassigned.length,
        agents: isAdmin ? ((lookups.data && lookups.data.agents) || []) : [identity.canonicalName],
        projectModels: (lookups.data && lookups.data.projectModels) || [],
        projectTcp: (lookups.data && lookups.data.projectTcp) || [],
        projectTcpOk: lookups.data ? lookups.data.projectTcpOk !== false : true,
        followUps: []
      }
    };
  } catch (err) {
    if (!isSupabaseOutageOrRestrictionError_(err)) throw err;
    const fb = await readLeadsFromBackupSheetForSession_(isAdmin, identity);
    const unassigned = isAdmin ? fb.leads.filter(r => { const a = String(r.agent || '').trim().toLowerCase(); return a === '' || a === 'unassigned'; }) : [];
    return {
      ok: true,
      backupMode: true,
      backupLastSyncedAt: fb.backupLastSyncedAt,
      data: {
        leads: fb.leads,
        unassigned,
        unassignedCount: unassigned.length,
        agents: isAdmin ? [] : [identity.canonicalName],
        projectModels: [],
        projectTcp: [],
        projectTcpOk: true,
        followUps: []
      }
    };
  }
}

async function getAgentLeadsPageForSession(token, opts = {}) {
  const session = verifySession(token);
  if (session.role === 'admin') return { ok: true, legacy: true };
  const identity = await resolveCanonicalAgentIdentityForSession(session);
  const page = Math.max(1, Number(opts.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 30));
  if (!identity.ok) {
    return { ok: false, error: identity.reason || 'Unable to resolve your Agent account. Please contact IT.', data: [], total: 0, page, pageSize, totalPages: 1, sortApplied: String(opts.sort || 'recent') };
  }

  const parts = [
    LEAD_LIST_SELECT_LEAN,
    buildAgentOwnershipFilterClause(identity, 'agent'),
    'and=(or(lead_status.is.null,lead_status.not.in.(inactive,archived,deleted,Inactive,Archived,Deleted)))'
  ];

  const temp = String(opts.temperature || '').trim();
  if (temp) parts.push(`temperature=eq.${encodeURIComponent(temp)}`);

  const source = String(opts.source || '').trim();
  if (source) parts.push(`source=eq.${encodeURIComponent(source)}`);

  const sourcePage = String(opts.sourcePage || '').trim();
  if (sourcePage === '__missing__') {
    parts.push('and=(or(%22Lead%20Source%20Page%22.is.null,%22Lead%20Source%20Page%22.eq.))');
  } else if (sourcePage) {
    parts.push(`%22Lead%20Source%20Page%22=eq.${encodeURIComponent(sourcePage)}`);
  }

  const stageFilter = String(opts.stage || '').trim();
  if (stageFilter) {
    const rawStages = Object.keys(SALES_FUNNEL_STAGE_MAP)
      .filter(k => SALES_FUNNEL_STAGE_MAP[k] === stageFilter);
    const allStageVariants = Array.from(new Set([
      stageFilter,
      ...rawStages,
      ...rawStages.map(s => s.replace(/\b\w/g, c => c.toUpperCase()))
    ]));
    const inList = allStageVariants.map(s => `"${String(s).replace(/"/g, '\\"')}"`).join(',');
    parts.push(`stage=in.(${encodeURIComponent(inList)})`);
  }

  const rawSearch = String(opts.search || '').trim().replace(/[*(),]/g, ' ').trim();
  if (rawSearch) {
    const pat = encodeURIComponent(`*${rawSearch}*`);
    parts.push(`or=(name.ilike.${pat},contact.ilike.${pat},email.ilike.${pat},id.ilike.${pat},property.ilike.${pat})`);
  }

  const sort = String(opts.sort || 'recent').trim();
  const orderClause = sort === 'az'
    ? 'order=name.asc,id.asc'
    : (sort === 'za' ? 'order=name.desc,id.desc' : 'order=db_created_at.desc,id.desc');
  parts.push(orderClause);

  const offset = (page - 1) * pageSize;
  parts.push(`limit=${pageSize}`);
  parts.push(`offset=${offset}`);

  const queryUrl = `GMerged_Leads?${parts.join('&')}`;
  const fbCfg = await getBackupFallbackConfig_().catch(() => ({ emergencyMode: false }));
  if (fbCfg.emergencyMode) {
    const fb = await readLeadsFromBackupSheetForSession_(false, identity);
    const filtered = fb.leads.filter(r => {
      if (temp && String(r.temperature || '') !== temp) return false;
      if (source && String(r.source || '') !== source) return false;
      if (rawSearch) {
        const hay = [r.id, r.name, r.contact, r.email, r.property].join(' ').toLowerCase();
        if (!hay.includes(rawSearch.toLowerCase())) return false;
      }
      return true;
    });
    const totalFb = filtered.length;
    const totalPagesFb = Math.max(1, Math.ceil(totalFb / pageSize));
    const sliced = filtered.slice(offset, offset + pageSize);
    return {
      ok: true,
      backupMode: true,
      backupLastSyncedAt: fb.backupLastSyncedAt,
      data: sliced,
      total: totalFb,
      page,
      pageSize,
      totalPages: totalPagesFb,
      sortApplied: sort === 'az' || sort === 'za' ? sort : 'recent',
      unassignedCount: 0
    };
  }
  let resMeta;
  let lookupsRes;
  try {
    [resMeta, lookupsRes] = await Promise.all([
      sbFetch(queryUrl, { headers: { Prefer: 'count=exact' }, withMeta: true }),
      opts.includeLookups ? getLookups() : Promise.resolve(null)
    ]);
  } catch (err) {
    if (!isSupabaseOutageOrRestrictionError_(err)) throw err;
    const fb = await readLeadsFromBackupSheetForSession_(false, identity);
    const totalFb = fb.leads.length;
    return {
      ok: true,
      backupMode: true,
      backupLastSyncedAt: fb.backupLastSyncedAt,
      data: fb.leads.slice(offset, offset + pageSize),
      total: totalFb,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalFb / pageSize)),
      sortApplied: sort === 'az' || sort === 'za' ? sort : 'recent',
      unassignedCount: 0
    };
  }

  const rows = (Array.isArray(resMeta && resMeta.data) ? resMeta.data : [])
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r) && isLeadOwnedByIdentity(r.agent, identity));

  const cr = String((resMeta && resMeta.contentRange) || '');
  const m = cr.match(/\/(\d+)$/);
  const total = m ? Number(m[1]) : rows.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const out = {
    ok: true,
    data: rows,
    total,
    page,
    pageSize,
    totalPages,
    sortApplied: sort === 'az' || sort === 'za' ? sort : 'recent',
    unassignedCount: 0
  };
  if (lookupsRes && lookupsRes.data) {
    out.agents = [identity.canonicalName];
    out.projectModels = lookupsRes.data.projectModels || [];
    out.projectTcp = lookupsRes.data.projectTcp || [];
    out.projectTcpOk = lookupsRes.data.projectTcpOk !== false;
  }
  return out;
}

function buildLeadFilterParts_(opts = {}, extraParts = []) {
  const parts = [
    LEAD_LIST_SELECT_LEAN,
    'and=(or(lead_status.is.null,lead_status.not.in.(inactive,archived,deleted,Inactive,Archived,Deleted)))',
    ...(Array.isArray(extraParts) ? extraParts : [])
  ];

  const temp = String(opts.temperature || '').trim();
  if (temp) parts.push(`temperature=eq.${encodeURIComponent(temp)}`);

  const source = String(opts.source || '').trim();
  if (source) parts.push(`source=eq.${encodeURIComponent(source)}`);

  const sourcePage = String(opts.sourcePage || '').trim();
  if (sourcePage === '__missing__') {
    parts.push('and=(or(%22Lead%20Source%20Page%22.is.null,%22Lead%20Source%20Page%22.eq.))');
  } else if (sourcePage) {
    parts.push(`%22Lead%20Source%20Page%22=eq.${encodeURIComponent(sourcePage)}`);
  }

  const stageFilter = String(opts.stage || '').trim();
  if (stageFilter) {
    const rawStages = Object.keys(SALES_FUNNEL_STAGE_MAP)
      .filter(k => SALES_FUNNEL_STAGE_MAP[k] === stageFilter);
    const allStageVariants = Array.from(new Set([
      stageFilter,
      ...rawStages,
      ...rawStages.map(s => s.replace(/\b\w/g, c => c.toUpperCase()))
    ]));
    const inList = allStageVariants.map(s => `"${String(s).replace(/"/g, '\\"')}"`).join(',');
    parts.push(`stage=in.(${encodeURIComponent(inList)})`);
  }

  const dateFrom = String(opts.dateFrom || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(dateFrom)) {
    parts.push(`db_created_at=gte.${encodeURIComponent(dateFrom.slice(0, 10) + 'T00:00:00.000Z')}`);
  }
  const dateTo = String(opts.dateTo || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(dateTo)) {
    parts.push(`db_created_at=lte.${encodeURIComponent(dateTo.slice(0, 10) + 'T23:59:59.999Z')}`);
  }

  const rawSearch = String(opts.search || '').trim().replace(/[*(),]/g, ' ').trim();
  if (rawSearch) {
    const pat = encodeURIComponent(`*${rawSearch}*`);
    parts.push(`or=(name.ilike.${pat},contact.ilike.${pat},email.ilike.${pat},id.ilike.${pat},createRequestId.ilike.${pat},property.ilike.${pat})`);
  }

  const sort = String(opts.sort || 'recent').trim();
  const orderClause = sort === 'az'
    ? 'order=name.asc,id.asc'
    : (sort === 'za' ? 'order=name.desc,id.desc' : 'order=db_created_at.desc,id.desc');
  parts.push(orderClause);
  return parts;
}

async function searchGoogleSheetsArchiveLeads_(query, opts = {}) {
  const q = String(query || '').trim().toLowerCase();
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 30));
  const rawRows = await readBackupTabCached(mirrorDestination(), 'GMerged_Leads').catch(() => []);
  const out = [];
  for (const raw of rawRows) {
    const r = normalizeLeadFromDb(raw);
    if (opts.identity && !isLeadOwnedByIdentity(r.agent, opts.identity)) continue;
    if (opts.agent) {
      const ag = String(r.agent || '').trim().toLowerCase();
      if (opts.agent === '__unassigned__' || opts.agent.toLowerCase() === 'unassigned') {
        if (ag !== '' && ag !== 'unassigned') continue;
      } else if (ag !== opts.agent.trim().toLowerCase()) {
        continue;
      }
    }
    if (q) {
      const idMatch = String(r.id || '').trim().toLowerCase() === q;
      const reqMatch = String(r.createRequestId || '').trim().toLowerCase() === q;
      const hay = [r.id, r.createRequestId, r.name, r.contact, r.email, r.property, r.notes]
        .map(v => String(v || '').toLowerCase()).join(' ');
      if (!idMatch && !reqMatch && !hay.includes(q)) continue;
    }
    out.push(Object.assign({}, r, {
      dataSource: 'google_sheets_archive',
      _dataSource: 'google_sheets_archive',
      _archived: true,
      _readOnly: true
    }));
    if (out.length >= limit) break;
  }
  return out;
}

async function getAdminLeadsPageForSession(token, opts = {}) {
  const session = verifySession(token);
  if (session.role !== 'admin') {
    return { ok: false, error: 'Restricted to Admin accounts.' };
  }
  const page = Math.max(1, Number(opts.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(opts.pageSize) || 30));
  const offset = (page - 1) * pageSize;
  const sort = String(opts.sort || 'recent').trim();

  const extra = [];
  const agentFilter = String(opts.agent || '').trim();
  if (agentFilter === '__unassigned__' || agentFilter.toLowerCase() === 'unassigned') {
    extra.push('or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)');
  } else if (agentFilter) {
    extra.push(`agent=eq.${encodeURIComponent(agentFilter)}`);
  }

  const parts = buildLeadFilterParts_(opts, extra);
  parts.push(`limit=${pageSize}`, `offset=${offset}`);
  const queryUrl = `GMerged_Leads?${parts.join('&')}`;

  const [resMeta, lookupsRes] = await Promise.all([
    sbFetch(queryUrl, { headers: { Prefer: 'count=exact' }, withMeta: true }),
    opts.includeLookups ? getLookups() : Promise.resolve(null)
  ]);

  let rows = (Array.isArray(resMeta && resMeta.data) ? resMeta.data : [])
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r))
    .map(r => Object.assign({}, r, { dataSource: 'supabase', _dataSource: 'supabase' }));

  const cr = String((resMeta && resMeta.contentRange) || '');
  const m = cr.match(/\/(\d+)$/);
  let total = m ? Number(m[1]) : rows.length;
  let dataSource = 'supabase';

  // Hybrid fallback: if Admin searches and Supabase has 0 matches, check Google Sheets historical archive
  const searchTxt = String(opts.search || '').trim();
  if (searchTxt && total === 0 && opts.archiveFallback !== false) {
    const archivedMatches = await searchGoogleSheetsArchiveLeads_(searchTxt, {
      limit: pageSize,
      agent: agentFilter
    });
    if (archivedMatches.length) {
      rows = archivedMatches;
      total = archivedMatches.length;
      dataSource = 'google_sheets_archive';
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const out = {
    ok: true,
    data: rows,
    total,
    page,
    pageSize,
    totalPages,
    sortApplied: sort === 'az' || sort === 'za' ? sort : 'recent',
    dataSource,
    source: dataSource
  };
  if (lookupsRes && lookupsRes.data) {
    out.agents = lookupsRes.data.agents || [];
    out.projectModels = lookupsRes.data.projectModels || [];
    out.projectTcp = lookupsRes.data.projectTcp || [];
    out.projectTcpOk = lookupsRes.data.projectTcpOk !== false;
  }
  return out;
}

async function searchLeadsHybridForSession(token, query, opts = {}) {
  const session = verifySession(token);
  const q = String(query || '').trim();
  if (!q) return { ok: true, data: [], source: 'supabase', readOnlyArchive: false };
  const isAdmin = session.role === 'admin';
  const identity = isAdmin ? null : await resolveCanonicalAgentIdentityForSession(session);
  if (!isAdmin && (!identity || !identity.ok)) {
    return { ok: false, error: (identity && identity.reason) || 'Unauthorized.' };
  }
  const limit = Math.min(50, Math.max(1, Number(opts.limit) || 20));
  const extra = isAdmin ? [] : [buildAgentOwnershipFilterClause(identity, 'agent')];
  const parts = buildLeadFilterParts_({ search: q, sort: 'recent' }, extra);
  parts.push(`limit=${limit}`);
  const sbRaw = await sbFetch(`GMerged_Leads?${parts.join('&')}`).catch(() => []);
  const sbRows = (Array.isArray(sbRaw) ? sbRaw : [])
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r) && (isAdmin || isLeadOwnedByIdentity(r.agent, identity)));

  if (sbRows.length && opts.includeArchive !== true) {
    return {
      ok: true,
      data: dedupeHybridLeads_(sbRows, []),
      source: 'supabase',
      readOnlyArchive: false
    };
  }
  const sheetRows = await searchGoogleSheetsArchiveLeads_(q, {
    limit,
    identity: isAdmin ? null : identity
  });
  const merged = dedupeHybridLeads_(sbRows, sheetRows);
  const src = sbRows.length && sheetRows.length ? 'hybrid'
    : (sheetRows.length ? 'google_sheets_archive' : 'supabase');
  return {
    ok: true,
    data: merged,
    source: src,
    readOnlyArchive: src !== 'supabase'
  };
}

async function getLeadDetailsForSession(token, leadId) {
  const session = verifySession(token);
  const id = String(leadId || '').trim();
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  const rows = await sbFetch(`GMerged_Leads?select=*&id=eq.${encodeURIComponent(id)}&limit=1`).catch(() => []);
  const raw = Array.isArray(rows) && rows[0] ? rows[0] : null;
  if (raw) {
    const lead = normalizeLeadFromDb(raw);
    if (session.role !== 'admin') {
      const identity = await resolveCanonicalAgentIdentityForSession(session);
      if (!identity.ok || !isLeadOwnedByIdentity(lead.agent, identity)) {
        return { ok: false, error: 'Not authorized to view this lead.' };
      }
    }
    return { ok: true, lead, source: 'supabase', readOnly: false };
  }
  const identity = session.role === 'admin' ? null : await resolveCanonicalAgentIdentityForSession(session);
  if (session.role !== 'admin' && (!identity || !identity.ok)) {
    return { ok: false, error: 'Not authorized to view this lead.' };
  }
  const archived = await searchGoogleSheetsArchiveLeads_(id, { limit: 5, identity });
  const exactArchived = archived.find(r => String(r.id || '').trim() === id) || null;
  if (!exactArchived) return { ok: false, error: 'Lead not found.' };
  return { ok: true, lead: exactArchived, source: 'google_sheets_archive', readOnly: true };
}

async function getLeadActivities(userEmail, leadId) {
  const rows = await sbSelectAll('Lead_Activities', `select=*&leadId=eq.${encodeURIComponent(String(leadId || ''))}`);
  rows.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return { ok: true, data: rows };
}

async function resolveActorDisplayName(actor, fallbackName) {
  const raw = String(actor || '').trim();
  const fb = String(fallbackName || '').trim();
  if (!raw) return fb;
  if (raw.toUpperCase() === 'SYSTEM') return 'SYSTEM';
  const lower = raw.toLowerCase();
  try {
    const [agents, admins] = await Promise.all([
      getCachedAgentsAccounts().catch(() => []),
      getCachedAdminAccounts().catch(() => [])
    ]);
    const match = agents.concat(admins).find(u =>
      String(u.email || '').trim().toLowerCase() === lower ||
      String(u.username || '').trim().toLowerCase() === lower ||
      String(u.name || '').trim().toLowerCase() === lower
    );
    if (match && String(match.name || '').trim()) return String(match.name).trim();
  } catch (ignore) {}
  return fb || raw;
}

async function addLeadActivity(userEmail, leadId, type, description, agentNameOpt) {
  if (!description || !String(description).trim()) return { ok: false, error: 'Description is required.' };
  const id = 'ACT-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const createdAt = new Date().toISOString();
  const actor = String(userEmail || '').trim();
  const agentDisplay = await resolveActorDisplayName(actor, agentNameOpt);
  const row = {
    id,
    leadId: String(leadId || ''),
    type: String(type || 'Note'),
    description: String(description).trim(),
    agent: agentDisplay || actor,
    createdAt,
    _sheet_row: Date.now(),
    author: actor || agentDisplay
  };
  await sbFetch('Lead_Activities', { method: 'POST', body: [row] });
  return { ok: true, id };
}

async function logSystemExecution(jobId, status, message, counts) {
  const nowIso = new Date().toISOString();
  const payload = {
    status: String(status || 'INFO').toUpperCase(),
    message: String(message || ''),
    counts: counts && typeof counts === 'object' ? counts : {},
    timestamp: nowIso
  };
  const row = {
    _sheet_row: Date.now(),
    id: 'SYS-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    leadId: String(jobId || 'SYS_JOB'),
    type: 'System',
    description: JSON.stringify(payload),
    agent: 'SYSTEM',
    author: 'SYSTEM',
    createdAt: nowIso
  };
  await sbFetch('Lead_Activities', { method: 'POST', body: [row] });
  return { ok: true, timestamp: nowIso, row };
}

function isClosedStage(stage) {
  const s = String(stage || '').trim().toLowerCase();
  return (
    s === 'closed sale' ||
    s === 'closed sales' ||
    s === 'closed won' ||
    s === 'closed' ||
    s === 'converted' ||
    s === 'sold'
  );
}

function generateBuyerReference(lead, usedRefs) {
  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  const project = normalize(lead && lead.location);
  const fullName = String((lead && lead.name) || '').trim();
  if (!project || !fullName) {
    throw new Error('Aftersales saved. Add buyer name and project, then save the lead again to create the Buyer Portal account.');
  }

  const nameParts = fullName.split(/\s+/);
  const lastName = normalize(
    (lead && (lead.lastName || lead.lastname)) ||
    (fullName.indexOf(',') >= 0 ? fullName.split(',')[0] : nameParts[nameParts.length - 1])
  );
  if (!lastName) {
    throw new Error('Valid buyer last name is required.');
  }

  const used = new Set((usedRefs || []).map(v => String(v || '').trim().toUpperCase()).filter(Boolean));
  const prefix = `${project}-${lastName}-`;
  // Match Main Lead Center crm3GenerateBuyerReference_: PROJECT-LASTNAME-4DIGITS
  for (let attempt = 0; attempt < 200; attempt++) {
    const digits = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    const candidate = prefix + digits;
    if (!used.has(candidate)) return candidate;
  }
  for (let n = 0; n < 10000; n++) {
    const candidate = prefix + String(n).padStart(4, '0');
    if (!used.has(candidate)) return candidate;
  }
  throw new Error(`No available 4-digit Buyer Portal codes left for ${project}-${lastName}.`);
}

async function collectUsedBuyerReferences() {
  const used = [];
  const [asRows, leadRows, buyerRows] = await Promise.all([
    sbSelectAll('Aftersales_Tracker', 'select=clientReferenceCode').catch(() => []),
    sbSelectAll('GMerged_Leads', 'select=clientReferenceCode').catch(() => []),
    BUYER_PORTAL_SHEET_ID ? readBuyerPortalTab('Buyers').catch(() => []) : Promise.resolve([])
  ]);
  asRows.forEach(r => { if (r && r.clientReferenceCode) used.push(r.clientReferenceCode); });
  leadRows.forEach(r => { if (r && r.clientReferenceCode) used.push(r.clientReferenceCode); });
  buyerRows.forEach(r => {
    const ref = r && (r.ClientReferenceCode || r.ClientRef || r.clientReferenceCode);
    if (ref) used.push(ref);
  });
  return used;
}

async function ensureAftersalesForClosedLead(leadInput, userEmail, explicitClientRef) {
  const lead = normalizeLeadFromDb(leadInput);
  if (!lead || !lead.id || !isClosedStage(lead.stage)) return null;

  const existing = await sbSelectAll('Aftersales_Tracker', `select=*&leadId=eq.${encodeURIComponent(String(lead.id))}`);
  let row = existing[0];

  if (!row) {
    const asId = 'AS-' + Date.now();
    row = {
      id: asId,
      leadId: String(lead.id),
      buyerName: String(lead.name || ''),
      project: String(lead.location || ''),
      houseModel: String(lead.property || ''),
      agent: String(lead.agent || ''),
      clientReferenceCode: '',
      currentStep: 'Requirement Stage',
      overallStatus: 'In Progress',
      portalStageLabel: 'Not linked',
      createdAt: new Date().toISOString()
    };
    await sbFetch('Aftersales_Tracker', { method: 'POST', body: [row] });
  }

  let clientRef = String(row.clientReferenceCode || explicitClientRef || '').trim().toUpperCase();
  if (row.clientReferenceCode && explicitClientRef && String(row.clientReferenceCode).trim().toUpperCase() !== String(explicitClientRef).trim().toUpperCase()) {
    return { ok: false, error: 'This case is already linked to another Buyer Portal account.' };
  }

  // If already linked in Aftersales_Tracker, verify Buyer Portal account exists (or create if missing)
  let existingBuyer = null;
  if (clientRef && BUYER_PORTAL_SHEET_ID) {
    const buyers = await readBuyerPortalTab('Buyers').catch(() => []);
    existingBuyer = buyers.find(b => String(b.ClientReferenceCode || '').trim().toUpperCase() === clientRef) || null;
  }

  if (clientRef && existingBuyer) {
    return {
      ok: true,
      skipped: true,
      existing: true,
      portalLinked: true,
      id: row.id,
      aftersalesCaseId: row.id,
      clientReferenceCode: clientRef
    };
  }

  if (!String(lead.name || '').trim() || !String(lead.location || '').trim()) {
    return {
      ok: false,
      error: 'Aftersales saved. Add buyer name and project, then save the lead again to create the Buyer Portal account.'
    };
  }

  if (!clientRef || (!existingBuyer && !/^[A-Z0-9]+(?:-[A-Z0-9]+)*-[0-9]{4}$/.test(clientRef))) {
    const usedRefs = await collectUsedBuyerReferences();
    clientRef = generateBuyerReference(lead, usedRefs);
  }

  // Persist generated clientReferenceCode before calling Buyer Portal
  await sbFetch(`Aftersales_Tracker?leadId=eq.${encodeURIComponent(String(lead.id))}`, {
    method: 'PATCH',
    body: {
      clientReferenceCode: clientRef,
      db_updated_at: new Date().toISOString()
    }
  }).catch(() => {});

  let accountCreated = false;
  if (!existingBuyer) {
    const portalRes = await callBuyerPortalWebApp('createBuyerAccount', {
      userEmail: String(userEmail || ''),
      clientRef,
      password: '123456',
      fullName: String(lead.name || ''),
      email: String(lead.email || ''),
      phone: String(lead.contact || ''),
      project: String(lead.location || ''),
      houseModel: String(lead.property || ''),
      unitBlockLot: String(lead.unitBlockLot || ''),
      agentInCharge: String(lead.agent || ''),
      targetTurnover: ''
    });

    if (!portalRes || (!portalRes.ok && !portalRes.success && !portalRes.alreadyExists)) {
      return {
        ok: false,
        error: (portalRes && (portalRes.error || portalRes.message)) || 'Buyer Portal creation failed. Save the lead again to retry.'
      };
    }
    accountCreated = portalRes.alreadyExists !== true;
    clientRef = String(portalRes.clientRef || portalRes.clientReferenceCode || clientRef).trim().toUpperCase();
  }

  // Best-effort milestone initialization (if Web App exposes a separate action)
  await callBuyerPortalWebApp('ensureBuyerMilestones', { clientRef }).catch(() => {});

  await sbFetch(`Aftersales_Tracker?leadId=eq.${encodeURIComponent(String(lead.id))}`, {
    method: 'PATCH',
    body: {
      clientReferenceCode: clientRef,
      portalStageLabel: 'Requirements',
      overallStatus: 'In Progress',
      db_updated_at: new Date().toISOString()
    }
  });

  return {
    ok: true,
    id: row.id,
    aftersalesCaseId: row.id,
    clientReferenceCode: clientRef,
    portalLinked: true,
    portalAccountCreated: accountCreated
  };
}

async function getAgentDisplayNameByEmail(email) {
  const res = await resolveCanonicalAgentIdentityForSession(email).catch(() => null);
  if (res && res.ok && res.primaryAgentName) return res.primaryAgentName;
  const rows = await getCachedAgentsAccounts();
  const found = rows.find(r => String(r.email || '').trim().toLowerCase() === String(email || '').trim().toLowerCase());
  return found ? String(found.name || '').trim() : '';
}

const INFLIGHT_LEAD_CREATES = new Map();
const RECENT_LEAD_CREATES = new Map();
const LEAD_DEDUP_WINDOW_MS = 30000;

function getLeadDedupFingerprint(sessionEmail, payload) {
  const name = String((payload && payload.name) || '').trim().toLowerCase();
  const contact = String((payload && payload.contact) || '').trim().toLowerCase();
  const email = String((payload && payload.email) || '').trim().toLowerCase();
  if (!name) return '';
  return `${String(sessionEmail || '').trim().toLowerCase()}|${name}|${contact}|${email}`;
}

async function addLeadForSession(token, data) {
  const session = verifySession(token);
  if (session.role !== 'agent') {
    return { ok: false, error: 'Only agents can create leads from the Add Lead screen.' };
  }
  const isAdmin = false;
  const payload = Object.assign({}, data || {});

  if (!isAdmin) {
    const owner = await getAgentDisplayNameByEmail(session.email);
    if (!owner) return { ok: false, error: 'Your agent account has no name. Ask an admin to update your account.' };
    payload.agent = owner;
  }

  const reqId = String(payload.createRequestId || '').trim();
  if (reqId && INFLIGHT_LEAD_CREATES.has(reqId)) {
    return INFLIGHT_LEAD_CREATES.get(reqId);
  }

  const fp = getLeadDedupFingerprint(session.email, payload);
  const recentEntry = fp ? RECENT_LEAD_CREATES.get(fp) : null;
  if (recentEntry && (Date.now() - recentEntry.ts) < LEAD_DEDUP_WINDOW_MS) {
    return Object.assign({}, recentEntry.result, { deduplicated: true });
  }

  const runCreate = (async () => {
    if (reqId) {
      const dup = await sbFetch(`GMerged_Leads?select=*&createRequestId=eq.${encodeURIComponent(reqId)}&limit=1`).catch(() => []);
      if (Array.isArray(dup) && dup.length > 0) {
        const normalizedDup = normalizeLeadFromDb(dup[0]);
        return { ok: true, id: normalizedDup.id, data: normalizedDup, lead: normalizedDup, deduplicated: true };
      }
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const id = String(payload.id || ('LEAD-' + Date.now()));
    const row = Object.assign({}, payload, {
      id,
      stage: String(payload.stage || 'Inquiry Stage').trim() || 'Inquiry Stage',
      temperature: String(payload.temperature || 'Cold').trim() || 'Cold',
      createdAt: String(payload.createdAt || today),
      stageEnteredAt: String(payload.stageEnteredAt || nowIso),
      originalAgent: String(payload.originalAgent || payload.agent || '')
    });

    const dbRow = toDbLeadRow(row);
    await sbFetch('GMerged_Leads', { method: 'POST', body: [dbRow] });

    // Defer non-critical activity logging and Buyer Portal sync to background (waitUntil)
    // so Save Lead returns immediately once the primary Supabase record is created.
    PENDING_BG_TASKS.push(
      addLeadActivity(session.email, id, 'Note', `Lead created (${row.stage})`, row.agent || '')
        .catch(err => console.warn('[addLeadForSession] background activity failed:', err && err.message))
    );
    if (isClosedStage(row.stage)) {
      const existingAs = await sbFetch(
        `Aftersales_Tracker?select=id,leadId,clientReferenceCode&leadId=eq.${encodeURIComponent(id)}&limit=1`
      ).catch(() => []);
      if (!Array.isArray(existingAs) || !existingAs.length) {
        await sbFetch('Aftersales_Tracker', {
          method: 'POST',
          body: [{
            id: 'AS-' + Date.now(),
            leadId: id,
            buyerName: String(row.name || ''),
            project: String(row.location || ''),
            houseModel: String(row.property || ''),
            agent: String(row.agent || ''),
            clientReferenceCode: '',
            currentStep: 'Requirement Stage',
            overallStatus: 'In Progress',
            portalStageLabel: 'Not linked',
            createdAt: nowIso
          }]
        }).catch(err => console.warn('[addLeadForSession] Aftersales_Tracker insert failed:', err && err.message));
      }
      PENDING_BG_TASKS.push(
        ensureAftersalesForClosedLead(row, session.email)
          .catch(err => console.warn('[addLeadForSession] background Buyer Portal sync failed:', err && err.message))
      );
    }

    const normalizedRow = normalizeLeadFromDb(row);
    maybeAutoArchiveWhenNearQuota('lead-write').catch(() => {});
    const result = { ok: true, id, data: normalizedRow, lead: normalizedRow, aftersalesSync: null };
    if (fp) RECENT_LEAD_CREATES.set(fp, { ts: Date.now(), result });
    return result;
  })();

  if (reqId) INFLIGHT_LEAD_CREATES.set(reqId, runCreate);
  try {
    return await runCreate;
  } finally {
    if (reqId) INFLIGHT_LEAD_CREATES.delete(reqId);
  }
}

async function notifyLeadAssigned_({ leadId, leadName, oldAgentName, newAgentName, actorEmail }) {
  const nextName = String(newAgentName || '').trim();
  const prevName = String(oldAgentName || '').trim();
  if (!nextName || nextName.toLowerCase() === 'unassigned') return;
  if (prevName && prevName.toLowerCase() === nextName.toLowerCase()) return;

  const [agents, admins, rosterRes] = await Promise.all([
    getCachedAgentsAccounts().catch(() => []),
    getCachedAdminAccounts().catch(() => []),
    getCanonicalAgentRoster_(false).catch(() => ({ roster: [] }))
  ]);
  const targetLower = nextName.toLowerCase();
  const agMatch = (agents || []).find(a => String(a.name || '').trim().toLowerCase() === targetLower || String(a.email || '').trim().toLowerCase() === targetLower)
    || (rosterRes.roster || []).find(a => String(a.name || '').trim().toLowerCase() === targetLower || String(a.email || '').trim().toLowerCase() === targetLower);
  const destEmail = agMatch ? String(agMatch.email || '').trim().toLowerCase() : '';
  const actorLower = String(actorEmail || '').trim().toLowerCase();
  if (!destEmail || destEmail === actorLower) return;

  const actorRec = [...(admins || []), ...(agents || [])].find(a => String(a.email || '').trim().toLowerCase() === actorLower);
  const actorName = (actorRec && actorRec.name) ? String(actorRec.name).trim() : (actorEmail || 'Admin');
  const displayLead = String(leadName || 'A lead').trim();
  const bucket = Math.floor(Date.now() / 60000);

  await notifyUser(destEmail, {
    recipient_role: 'Agent',
    type: 'lead_assigned',
    title: 'New Lead Assigned',
    message: `${displayLead} has been assigned to you by ${actorName}.`,
    entity_type: 'lead',
    entity_id: String(leadId),
    action_target: 'lead-details',
    priority: 'normal',
    dedupe_key: `lead_assigned:${leadId}:${destEmail}:${bucket}`,
    actor_email: actorLower,
    actor_name: actorName
  });
}

async function updateLead(userEmail, id, data) {
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  const leadId = String(id);
  const patch = toDbLeadRow(Object.assign({}, data || {}, { db_updated_at: new Date().toISOString() }));
  delete patch.id;

  let prevAgent = '';
  if (patch.agent) {
    const prevRows = await sbFetch(`GMerged_Leads?select=agent&id=eq.${encodeURIComponent(leadId)}&limit=1`).catch(() => []);
    prevAgent = Array.isArray(prevRows) && prevRows[0] ? String(prevRows[0].agent || '').trim() : '';
  }

  const updatedRows = await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: patch
  });
  const savedLead = Array.isArray(updatedRows) && updatedRows[0]
    ? normalizeLeadFromDb(updatedRows[0])
    : normalizeLeadFromDb(Object.assign({ id: leadId }, data || {}));
  if (patch.agent && savedLead.agent && prevAgent.toLowerCase() !== String(savedLead.agent).trim().toLowerCase()) {
    await notifyLeadAssigned_({
      leadId,
      leadName: savedLead.name,
      oldAgentName: prevAgent,
      newAgentName: savedLead.agent,
      actorEmail: userEmail
    }).catch(() => {});
  }
  if (userEmail) {
    const desc = patch.stage ? `Lead updated (Stage: ${patch.stage})` : 'Lead details updated';
    addLeadActivity(userEmail, leadId, 'Update', desc, savedLead.agent || '').catch(() => {});
  }

  if (isClosedStage(patch.stage)) {
    // Fast exact-ID check & insert in Aftersales_Tracker (limit=1, no full-table scan)
    const existingAs = await sbFetch(
      `Aftersales_Tracker?select=id,leadId,clientReferenceCode&leadId=eq.${encodeURIComponent(leadId)}&limit=1`
    ).catch(() => []);
    if (!Array.isArray(existingAs) || !existingAs.length) {
      await sbFetch('Aftersales_Tracker', {
        method: 'POST',
        body: [{
          id: 'AS-' + Date.now(),
          leadId,
          buyerName: String(savedLead.name || ''),
          project: String(savedLead.location || ''),
          houseModel: String(savedLead.property || ''),
          agent: String(savedLead.agent || ''),
          clientReferenceCode: '',
          currentStep: 'Requirement Stage',
          overallStatus: 'In Progress',
          portalStageLabel: 'Not linked',
          createdAt: new Date().toISOString()
        }]
      }).catch(err => console.warn('[updateLead] Aftersales_Tracker insert failed:', err && err.message));
    }
    // Defer slow Buyer Portal / bridge sync so Save Changes returns immediately
    const bgTask = ensureAftersalesForClosedLead(savedLead, userEmail)
      .catch(err => console.warn('[updateLead] background Buyer Portal sync failed:', err && err.message));
    const ctx = globalThis[Symbol.for('@vercel/request-context')];
    const waitUntil = ctx && typeof ctx.get === 'function' && ctx.get() && ctx.get().waitUntil;
    if (typeof waitUntil === 'function') waitUntil(bgTask);
  }

  return { ok: true, lead: savedLead, aftersalesSync: null };
}

async function updateLeadForSession(token, id, data) {
  const session = verifySession(token);
  return updateLead(session.email, id, data);
}

async function authorizeAndSoftDeleteLead_(actorEmail, actorRole, id) {
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  const email = String(actorEmail || '').trim().toLowerCase();
  const role = String(actorRole || '').trim().toLowerCase();
  if (!email) return { ok: false, error: 'Unauthorized.' };

  const rows = await sbFetch(`GMerged_Leads?select=id,name,agent,lead_status&id=eq.${encodeURIComponent(String(id))}&limit=1`);
  const lead = Array.isArray(rows) ? rows[0] : null;
  if (!lead || isInactiveLead(lead)) {
    return { ok: false, error: 'Lead not found.' };
  }

  let actorDisplay = email;
  if (role === 'admin') {
    await requireActiveAdmin(email);
  } else if (role === 'agent') {
    const identity = await resolveCanonicalAgentIdentityForSession(email);
    if (!identity.ok) {
      return { ok: false, error: 'Unauthorized: unable to resolve Agent identity.' };
    }
    if (isUnassignedLeadOwner(lead.agent) || !isLeadOwnedByIdentity(lead.agent, identity)) {
      return { ok: false, error: 'Unauthorized: you can only delete your own leads.' };
    }
    actorDisplay = identity.displayName || identity.canonicalName || email;
  } else {
    return { ok: false, error: 'Unauthorized role for lead deletion.' };
  }

  const nowIso = new Date().toISOString();
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: { lead_status: 'deleted', db_updated_at: nowIso }
  });
  invalidateMemo('leads:');
  invalidateMemo('dashboard:');

  const auditPayload = {
    action: 'DELETE_LEAD',
    leadId: String(lead.id),
    actor: email,
    role,
    timestamp: nowIso
  };
  await addLeadActivity(email, String(lead.id), 'Lead Deleted', JSON.stringify(auditPayload), actorDisplay).catch(() => {});
  return { ok: true, id: String(lead.id), deletedAt: nowIso };
}

async function deleteLeadForSession(token, id) {
  try {
    const session = verifySession(token);
    return await authorizeAndSoftDeleteLead_(session.email, session.role, id);
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function deleteLead(userEmail, id) {
  try {
    const email = String(userEmail || '').trim().toLowerCase();
    if (!email) return { ok: false, error: 'Unauthorized.' };
    const admins = await sbSelectAll('Admin_Accounts', `select=email,role,status&email=ilike.${encodeURIComponent(email)}&limit=5`).catch(() => []);
    const activeAdmin = (admins || []).find(a =>
      String(a.email || '').trim().toLowerCase() === email &&
      String(a.role || '').trim().toLowerCase() === 'admin' &&
      !String(a.status || '').trim().toLowerCase().startsWith('inactive')
    );
    const role = activeAdmin ? 'admin' : 'agent';
    return await authorizeAndSoftDeleteLead_(email, role, id);
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function claimLeadForSession(token, leadId) {
  const session = verifySession(token);
  const owner = await getAgentDisplayNameByEmail(session.email);
  if (!owner) return { ok: false, error: 'Your agent account has no name.' };
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(leadId))}`, {
    method: 'PATCH',
    body: { agent: owner, db_updated_at: new Date().toISOString() }
  });
  await addLeadActivity(session.email, leadId, 'Note', `Lead claimed by ${owner}`).catch(() => {});
  return { ok: true, agent: owner };
}

async function getTransferAgentAccounts(token) {
  try {
    verifySession(token);
    const rows = await getCachedAgentsAccounts();
    const agents = (rows || [])
      .filter(a => {
        const st = String(a.status || 'active').trim().toLowerCase();
        return !!String(a.name || '').trim() && !st.startsWith('inactive');
      })
      .map(a => ({
        name: String(a.name || '').trim(),
        email: String(a.email || '').trim().toLowerCase(),
        team: String(a.team || '').trim(),
        role: String(a.role || 'Agent').trim(),
        status: String(a.status || '').trim()
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, agents };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function forceTransferLead(adminEmail, leadId, newAgentName) {
  try {
    await requireActiveAdmin(adminEmail);
    if (!leadId) return { ok: false, error: 'Lead ID is required.' };
    const destInput = String(newAgentName || '').trim();
    if (!destInput) return { ok: false, error: 'A destination agent is required.' };

    const [leadRows, agents] = await Promise.all([
      sbFetch(`GMerged_Leads?select=*&id=eq.${encodeURIComponent(String(leadId))}&limit=1`),
      getCachedAgentsAccounts()
    ]);
    const current = Array.isArray(leadRows) ? leadRows[0] : null;
    if (!current) return { ok: false, error: 'Lead not found.' };

    const dest = (agents || []).find(a => String(a.name || '').trim().toLowerCase() === destInput.toLowerCase());
    if (!dest) return { ok: false, error: `Agent "${destInput}" not found.` };
    const destName = String(dest.name || '').trim();
    const oldAgent = String(current.agent || '').trim();

    const updatedRows = await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(leadId))}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        agent: destName,
        originalAgent: current.originalAgent || oldAgent || destName,
        db_updated_at: new Date().toISOString()
      }
    });
    const savedLead = Array.isArray(updatedRows) && updatedRows[0]
      ? normalizeLeadFromDb(updatedRows[0])
      : normalizeLeadFromDb(Object.assign({}, current, { agent: destName }));

    await addLeadActivity(adminEmail, leadId, 'Note', `Force transferred from ${oldAgent || 'Unassigned'} to ${destName} by ${adminEmail}`).catch(() => {});
    await notifyLeadAssigned_({
      leadId,
      leadName: savedLead.name,
      oldAgentName: oldAgent,
      newAgentName: destName,
      actorEmail: adminEmail
    }).catch(() => {});
    sbFetch(`Aftersales_Tracker?leadId=eq.${encodeURIComponent(String(leadId))}`, {
      method: 'PATCH',
      body: { agent: destName, db_updated_at: new Date().toISOString() }
    }).catch(() => {});

    return { ok: true, leadId: String(leadId), toAgent: destName, lead: savedLead };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function manualTransferLead(agentEmail, leadId, newAgentName) {
  try {
    if (!leadId) return { ok: false, error: 'Lead ID is required.' };
    const emailLower = String(agentEmail || '').trim().toLowerCase();
    const agents = await getCachedAgentsAccounts();
    const actor = (agents || []).find(a => String(a.email || '').trim().toLowerCase() === emailLower);
    const actorName = actor ? String(actor.name || '').trim() : '';

    const leadRows = await sbFetch(`GMerged_Leads?select=*&id=eq.${encodeURIComponent(String(leadId))}&limit=1`);
    const current = Array.isArray(leadRows) ? leadRows[0] : null;
    if (!current) return { ok: false, error: 'Lead not found.' };

    const oldAgent = String(current.agent || '').trim();
    const isUnassigned = !oldAgent || oldAgent.toLowerCase() === 'unassigned';
    const destInput = String(newAgentName || '').trim();
    let destName = '';
    if (isUnassigned && !destInput) {
      if (!actorName) return { ok: false, error: 'Your agent account has no name.' };
      destName = actorName;
    } else {
      if (!isUnassigned && actorName && oldAgent.toLowerCase() !== actorName.toLowerCase()) {
        return { ok: false, error: 'You can only transfer leads currently assigned to you.' };
      }
      const dest = (agents || []).find(a => String(a.name || '').trim().toLowerCase() === destInput.toLowerCase());
      if (!dest) return { ok: false, error: `Agent "${destInput}" not found.` };
      destName = String(dest.name || '').trim();
    }

    const updatedRows = await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(leadId))}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: {
        agent: destName,
        originalAgent: current.originalAgent || oldAgent || destName,
        db_updated_at: new Date().toISOString()
      }
    });
    const savedLead = Array.isArray(updatedRows) && updatedRows[0]
      ? normalizeLeadFromDb(updatedRows[0])
      : normalizeLeadFromDb(Object.assign({}, current, { agent: destName }));

    await addLeadActivity(agentEmail, leadId, 'Note', isUnassigned ? `Lead claimed by ${destName}` : `Lead transferred from ${oldAgent} to ${destName}`).catch(() => {});
    if (!isUnassigned || destName.toLowerCase() !== actorName.toLowerCase()) {
      await notifyLeadAssigned_({
        leadId,
        leadName: savedLead.name,
        oldAgentName: oldAgent,
        newAgentName: destName,
        actorEmail: agentEmail
      }).catch(() => {});
    }
    return { ok: true, leadId: String(leadId), toAgent: destName, lead: savedLead };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function sendForceTransferReminderEmail() {
  return { ok: true };
}

// ---------- Google Analytics (GA4) Report with 120s Cache ----------
const GA_TRACKED_EVENTS = [
  'crm_opened', 'login', 'logout', 'dashboard_opened', 'leads_opened', 'aftersales_opened', 'agents_opened',
  'admin_opened', 'dp_tracker_opened', 'analytics_opened', 'lead_created', 'lead_edited', 'lead_deleted',
  'lead_claimed', 'lead_transferred', 'email_automation_triggered'
];

const GA_CACHE_TTL_MS = 10 * 60 * 1000;
let GA4_TOKEN_CACHE = { token: '', exp: 0, keyHash: '' };

async function getGoogleServiceAccountAccessToken_(saJson) {
  const sa = typeof saJson === 'string' ? JSON.parse(saJson) : saJson;
  if (!sa || !sa.client_email || !sa.private_key) throw new Error('Invalid GA4 service account JSON.');
  const keyHash = crypto.createHash('sha256').update(sa.client_email + '|' + sa.private_key).digest('hex');
  if (GA4_TOKEN_CACHE.token && GA4_TOKEN_CACHE.keyHash === keyHash && Date.now() < GA4_TOKEN_CACHE.exp - 60000) {
    return GA4_TOKEN_CACHE.token;
  }
  const now = Math.floor(Date.now() / 1000);
  const b64url = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = b64url({ alg: 'RS256', typ: 'JWT' });
  const claim = b64url({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/analytics.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  });
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const sig = signer.sign(sa.private_key, 'base64url');
  const jwt = `${header}.${claim}.${sig}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${encodeURIComponent(jwt)}`,
      signal: ctrl.signal
    });
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || tokenJson.error || 'Failed to get Google OAuth token.');
    }
    GA4_TOKEN_CACHE = {
      token: tokenJson.access_token,
      exp: Date.now() + (Number(tokenJson.expires_in || 3600) * 1000),
      keyHash
    };
    return tokenJson.access_token;
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('Google OAuth token request timed out after 8s.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGa4DirectBatch_(pid, days, accessToken) {
  const dateRanges = [{ startDate: `${days}daysAgo`, endDate: 'today' }];
  const evFilter = { filter: { fieldName: 'eventName', inListFilter: { values: GA_TRACKED_EVENTS } } };
  const requests = [
    { dateRanges, metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }, { name: 'eventCount' }] },
    { dateRanges, dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }], dimensionFilter: evFilter, orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }] },
    { dateRanges, dimensions: [{ name: 'date' }], metrics: [{ name: 'eventCount' }], dimensionFilter: evFilter, orderBys: [{ dimension: { dimensionName: 'date' } }] },
    { dateRanges, dimensions: [{ name: 'customEvent:user_role' }], metrics: [{ name: 'eventCount' }], dimensionFilter: evFilter }
  ];

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(pid)}:batchRunReports`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
      signal: ctrl.signal
    });
    const body = await res.json();
    if (!res.ok) {
      throw new Error((body && body.error && body.error.message) || `GA4 API HTTP ${res.status}`);
    }
    const reports = body.reports || [];
    const parseRows = rep => ((rep && rep.rows) || []).map(r => ({
      d: (r.dimensionValues || []).map(x => x.value),
      m: (r.metricValues || []).map(x => Number(x.value))
    }));
    const tot = parseRows(reports[0])[0] || { m: [0, 0, 0, 0] };
    const events = parseRows(reports[1]).map(r => ({ name: r.d[0], count: r.m[0], users: r.m[1] }));
    const daily = parseRows(reports[2]).map(r => ({ date: r.d[0], count: r.m[0] }));
    const roles = parseRows(reports[3]).map(r => ({ role: r.d[0], count: r.m[0] }));
    return {
      ok: true,
      data: {
        days,
        totals: { activeUsers: tot.m[0], sessions: tot.m[1], pageViews: tot.m[2], eventCount: tot.m[3] },
        events,
        daily,
        roles,
        rolesNote: ''
      }
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callAnalyticsBridge_(days) {
  const bridgeUrl = String(process.env.ANALYTICS_BRIDGE_WEBAPP_URL || '').trim();
  if (!bridgeUrl) return null;
  const bridgeSecret = String(process.env.ANALYTICS_BRIDGE_SECRET || '').trim();
  if (!bridgeSecret) throw new Error('ANALYTICS_BRIDGE_SECRET is not configured.');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(bridgeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({ action: 'getAnalyticsReport', days, bridgeSecret }),
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`Analytics bridge HTTP ${res.status}`);
    const json = await res.json();
    if (!json || !json.ok) throw new Error((json && json.error) || 'Analytics bridge rejected request.');
    return json;
  } catch (err) {
    if (err && err.name === 'AbortError') throw new Error('Analytics bridge request timed out after 10s.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getAnalyticsReport(adminEmail, days, forceRefresh) {
  try {
    await requireActiveAdminOrIt(adminEmail);
    const d = [7, 28, 90].includes(Number(days)) ? Number(days) : 28;
    const cacheKey = `ga4:${d}`;
    if (forceRefresh === true) invalidateMemo(cacheKey);

    return await memoRead(cacheKey, GA_CACHE_TTL_MS, async () => {
      if (String(process.env.ANALYTICS_BRIDGE_WEBAPP_URL || '').trim()) {
        const bridged = await callAnalyticsBridge_(d);
        if (bridged && bridged.data && !bridged.data.fetchedAt) {
          bridged.data.fetchedAt = new Date().toISOString();
        }
        return bridged;
      }

      const pid = String(process.env.GA4_PROPERTY_ID || '').trim();
      const saRaw = String(process.env.GA4_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
      if (!pid || !saRaw) {
        throw new Error('GA4 analytics is not configured (set ANALYTICS_BRIDGE_WEBAPP_URL or GA4_PROPERTY_ID + GA4_SERVICE_ACCOUNT_JSON).');
      }
      const accessToken = await getGoogleServiceAccountAccessToken_(saRaw);
      const report = await fetchGa4DirectBatch_(pid, d, accessToken);
      if (report && report.data) report.data.fetchedAt = new Date().toISOString();
      return report;
    });
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

// ---------- Agent Calendar Notes (stored in Facebook_Post_Log, DB-filtered & cached) ----------
async function loadAllCalendarNotes_(opts = {}) {
  const month = /^\d{4}-\d{2}$/.test(String(opts.month || '')) ? String(opts.month) : '';
  const agentEmail = String(opts.agentEmail || '').trim().toLowerCase();
  const cacheKey = `calNotes:${month || 'all'}:${agentEmail || 'all'}`;
  return memoRead(cacheKey, 45000, async () => {
    let query = 'select=submission,_sheet_row&submission=like.*%22__type%22%3A%22agent-calendar-note%22*';
    if (month) {
      query += `&submission=like.*${encodeURIComponent(`"date":"${month}-`)}*`;
    }
    if (agentEmail) {
      query += `&submission=ilike.*${encodeURIComponent(`"${agentEmail}"`)}*`;
    }
    query += '&order=_sheet_row.desc';
    const rows = await sbSelectAll('Facebook_Post_Log', query).catch(() => []);
    const list = [];
    rows.forEach(r => {
      const cfg = parsePostJsonCell(r.submission);
      if (cfg && cfg.__type === 'agent-calendar-note' && cfg.id) {
        list.push(Object.assign({}, cfg, { _sheet_row: r._sheet_row }));
      }
    });
    return list;
  });
}

async function getAdminCalendarOverview(token, params = {}) {
  try {
    const s = verifySession(token);
    if (s.role !== 'admin') return { ok: false, error: 'Restricted to Admin accounts.' };

    const manilaNow = new Date(Date.now() + 8 * 3600 * 1000);
    const today = manilaNow.toISOString().slice(0, 10);
    const curYear = Number(today.slice(0, 4));
    const curMonth = Number(today.slice(5, 7));
    const lastDayOfMonth = new Date(Date.UTC(curYear, curMonth, 0)).toISOString().slice(0, 10);
    const defaultStart = today.slice(0, 7) + '-01';
    const defaultEnd = lastDayOfMonth;

    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(params.startDate || '')) ? String(params.startDate) : defaultStart;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(params.endDate || '')) ? String(params.endDate) : defaultEnd;
    const filterEmail = String(params.agentEmail || '').trim().toLowerCase();
    const search = String(params.search || '').trim().toLowerCase();

    const cacheKey = `calOverview:${startDate}:${endDate}:${filterEmail || 'all'}`;
    const baseData = await memoRead(cacheKey, 45000, async () => {
      const sameMonth = startDate.slice(0, 7) === endDate.slice(0, 7) && today.slice(0, 7) === startDate.slice(0, 7);
      const [allNotes, agentAccounts, rosterRes] = await Promise.all([
        loadAllCalendarNotes_({ month: sameMonth ? startDate.slice(0, 7) : '', agentEmail: filterEmail }),
        getCachedAgentsAccounts().catch(() => []),
        getCanonicalAgentRoster_(params.forceRefresh === true)
      ]);

      const nameByEmail = new Map();
      const activeAgentsMap = new Map();
      (rosterRes.roster || []).forEach(ra => {
        const em = String(ra.email || '').trim().toLowerCase();
        const nm = String(ra.name || em).trim();
        if (!em) return;
        nameByEmail.set(em, nm);
        activeAgentsMap.set(em, { email: em, name: nm, agentStatus: ra.agentStatus || '' });
      });
      (agentAccounts || []).forEach(a => {
        const em = String(a.email || '').trim().toLowerCase();
        const nm = String(a.name || em).trim();
        if (!em) return;
        if (!nameByEmail.has(em)) nameByEmail.set(em, nm);
        if (!rosterRes.ok && String(a.status || 'active').trim().toLowerCase() === 'active' && !activeAgentsMap.has(em)) {
          activeAgentsMap.set(em, { email: em, name: nm, agentStatus: '' });
        }
      });
      const activeAgents = Array.from(activeAgentsMap.values());

      const agentsWithToday = new Set();
      let totalFollowUpsToday = 0;
      let upcomingFollowUps = 0;
      let overdueCount = 0;
      const scopedNotes = [];

      for (const n of allNotes) {
        const email = String(n.email || '').trim().toLowerCase();
        const date = String(n.date || '').trim();
        const text = String(n.text || '').trim();
        const doneAt = Number(n.doneAt) || 0;
        if (!email || !date) continue;
        if (filterEmail && email !== filterEmail) continue;

        if (date === today) {
          agentsWithToday.add(email);
          totalFollowUpsToday++;
        } else if (date > today && date <= endDate) {
          upcomingFollowUps++;
        } else if (date < today && date >= startDate && !doneAt) {
          overdueCount++;
        }

        if (date < startDate || date > endDate) continue;
        const agentName = nameByEmail.get(email) || email;
        scopedNotes.push({
          id: String(n.id),
          email,
          agentName,
          date,
          time: String(n.time || ''),
          text,
          doneAt,
          status: doneAt ? 'Done' : (date < today ? 'Overdue' : 'Scheduled')
        });
      }

      const agentsWithNotesToday = activeAgents.filter(a => agentsWithToday.has(a.email)).length;
      const agentsWithoutNotesToday = Math.max(0, activeAgents.length - agentsWithNotesToday);

      return {
        today,
        startDate,
        endDate,
        summary: {
          agentsWithNotesToday,
          agentsWithoutNotesToday,
          totalFollowUpsToday,
          upcomingFollowUps,
          overdueCount
        },
        agentOptions: activeAgents.sort((a, b) => a.name.localeCompare(b.name)),
        scopedNotes
      };
    });

    const filtered = search
      ? baseData.scopedNotes.filter(item =>
          item.text.toLowerCase().includes(search) || item.agentName.toLowerCase().includes(search) || item.email.includes(search)
        )
      : baseData.scopedNotes.slice();

    filtered.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.agentName.localeCompare(b.agentName));
    const byAgent = new Map();
    for (const item of filtered) {
      if (!byAgent.has(item.email)) byAgent.set(item.email, { email: item.email, agentName: item.agentName, total: 0, byDate: {} });
      const rec = byAgent.get(item.email);
      rec.total++;
      if (!rec.byDate[item.date]) rec.byDate[item.date] = [];
      rec.byDate[item.date].push(item);
    }

    return {
      ok: true,
      today: baseData.today,
      startDate: baseData.startDate,
      endDate: baseData.endDate,
      summary: baseData.summary,
      agentOptions: baseData.agentOptions,
      agents: Array.from(byAgent.values()).sort((a, b) => b.total - a.total || a.agentName.localeCompare(b.agentName)),
      chronological: filtered
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getCalendarParticipantOptions(token) {
  try {
    const s = verifySession(token);
    if (s.role !== 'admin') return { ok: false, error: 'Restricted to Admin accounts.' };
    const [rosterRes, admins] = await Promise.all([
      getCanonicalAgentRoster_(false),
      getCachedAdminAccounts().catch(() => [])
    ]);
    const byEmail = new Map();
    (admins || []).forEach(a => {
      const em = String(a.email || '').trim().toLowerCase();
      const st = String(a.status || 'active').trim().toLowerCase();
      if (!em || st !== 'active') return;
      byEmail.set(em, {
        email: em,
        name: String(a.name || em).trim(),
        role: String(a.role || 'Admin').trim(),
        agentStatus: ''
      });
    });
    (rosterRes.roster || []).forEach(ra => {
      const em = String(ra.email || '').trim().toLowerCase();
      if (!em) return;
      if (!byEmail.has(em)) {
        byEmail.set(em, {
          email: em,
          name: String(ra.name || em).trim(),
          role: 'Agent',
          agentStatus: String(ra.agentStatus || '')
        });
      }
    });
    const list = Array.from(byEmail.values()).sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, participants: list };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

function calNormalizeItemType_(rawType, rawTime) {
  const t = String(rawType || '').trim().toLowerCase();
  if (t === 'note' || t === 'reminder' || t === 'task') return t;
  return String(rawTime || '').trim() ? 'reminder' : 'note';
}

function calNoteMatchesUser_(n, emailLower) {
  if (!n || !emailLower) return false;
  if (String(n.email || '').trim().toLowerCase() === emailLower) return true;
  if (String(n.creatorEmail || '').trim().toLowerCase() === emailLower) return true;
  return Array.isArray(n.participantEmails) && n.participantEmails.some(p => String(p || '').trim().toLowerCase() === emailLower);
}

async function getAgentCalendarNotes(token, month) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const isAdminSess = String(session.role || '').trim().toLowerCase() === 'admin';
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) throw new Error('Invalid month format (expected YYYY-MM).');
    const all = await loadAllCalendarNotes_({ month: m, agentEmail: email });
    const notes = {};
    all.forEach(n => {
      if (!calNoteMatchesUser_(n, email)) return;
      const date = String(n.date || '').trim();
      if (date.slice(0, 7) !== m) return;
      if (!notes[date]) notes[date] = [];
      const creatorEmail = String(n.creatorEmail || n.email || '').trim().toLowerCase();
      const participantEmails = Array.isArray(n.participantEmails) ? n.participantEmails : [];
      const participantNames = Array.isArray(n.participantNames) ? n.participantNames : [];
      notes[date].push({
        id: String(n.id),
        itemType: calNormalizeItemType_(n.itemType, n.time),
        title: String(n.title || ''),
        text: String(n.text || ''),
        time: String(n.time || ''),
        createdAt: Number(n.createdAt) || 0,
        updatedAt: Number(n.updatedAt) || 0,
        doneAt: Number(n.doneAt) || 0,
        creatorEmail,
        creatorName: String(n.creatorName || ''),
        creatorRole: String(n.creatorRole || ''),
        participantEmails,
        participantNames,
        isShared: participantEmails.length > 0,
        canEdit: creatorEmail === email || isAdminSess
      });
    });
    Object.keys(notes).forEach(d => {
      notes[d].sort((a, b) => b.updatedAt - a.updatedAt);
    });
    return { ok: true, notes };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getAgentCalendarActivities(token, month) {
  try {
    verifySession(token);
    const m = String(month || '').trim();
    if (!/^\d{4}-\d{2}$/.test(m)) throw new Error('Invalid month format (expected YYYY-MM).');
    return { ok: true, notes: {} };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function saveAgentCalendarNote(token, date, note, noteId, remove, time, participantsOpt, titleOpt, itemTypeOpt) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const isAdminSess = String(session.role || '').trim().toLowerCase() === 'admin';
    const d = String(date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Invalid date format.');
    const all = await loadAllCalendarNotes_({ month: d.slice(0, 7), agentEmail: isAdminSess ? '' : email });
    const existing = noteId
      ? all.find(n => String(n.id) === String(noteId) && (String(n.email || '').trim().toLowerCase() === email || isAdminSess))
      : null;

    if (remove) {
      if (existing && existing._sheet_row) {
        await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existing._sheet_row))}`, {
          method: 'DELETE'
        });
        invalidateMemo('calNotes:');
        invalidateMemo('calOverview:');
      }
      return { ok: true, removed: true };
    }

    const title = String(titleOpt || '').trim();
    const text = String(note || '').trim();
    if (!text && !title) throw new Error('Write a title or note before saving.');
    const now = Date.now();
    const id = existing ? String(existing.id) : ('CAL-' + now + '-' + Math.floor(Math.random() * 1000));

    let creatorName = existing ? String(existing.creatorName || '') : '';
    if (!creatorName) {
      const [admins, agents] = await Promise.all([
        getCachedAdminAccounts().catch(() => []),
        getCachedAgentsAccounts().catch(() => [])
      ]);
      const match = [...(admins || []), ...(agents || [])].find(a => String(a.email || '').trim().toLowerCase() === email);
      creatorName = (match && match.name) ? String(match.name).trim() : email;
    }

    let participantEmails = existing && Array.isArray(existing.participantEmails) ? existing.participantEmails.slice() : [];
    let participantNames = existing && Array.isArray(existing.participantNames) ? existing.participantNames.slice() : [];
    if (isAdminSess && Array.isArray(participantsOpt)) {
      const seen = new Set();
      participantEmails = [];
      participantNames = [];
      participantsOpt.forEach(p => {
        const em = String(typeof p === 'string' ? p : (p && p.email) || '').trim().toLowerCase();
        const nm = String(typeof p === 'string' ? em : ((p && p.name) || em)).trim();
        if (!em || seen.has(em)) return;
        seen.add(em);
        participantEmails.push(em);
        participantNames.push({ email: em, name: nm });
      });
    }

    const itemType = calNormalizeItemType_(
      itemTypeOpt !== undefined && itemTypeOpt !== null && itemTypeOpt !== '' ? itemTypeOpt : (existing && existing.itemType),
      time
    );

    const payload = {
      __type: 'agent-calendar-note',
      archivedAt: '__calendar__',
      id,
      itemType,
      email: existing ? String(existing.email || email).trim().toLowerCase() : email,
      creatorEmail: existing ? String(existing.creatorEmail || existing.email || email).trim().toLowerCase() : email,
      creatorName,
      creatorRole: existing ? String(existing.creatorRole || (isAdminSess ? 'Admin' : 'Agent')) : (isAdminSess ? 'Admin' : 'Agent'),
      participantEmails,
      participantNames,
      isShared: participantEmails.length > 0,
      date: d,
      title,
      text: text || title,
      time: String(time || '').trim(),
      createdAt: existing ? (Number(existing.createdAt) || now) : now,
      updatedAt: now,
      doneAt: existing ? (Number(existing.doneAt) || 0) : 0
    };

    if (existing && existing._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existing._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(payload), db_updated_at: new Date().toISOString() }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: now, submission: JSON.stringify(payload) }]
      });
    }
    invalidateMemo('calNotes:');
    invalidateMemo('calOverview:');
    if (isAdminSess && participantEmails.length > 0) {
      const notifyRecipients = participantEmails
        .filter(em => em && em !== email)
        .map(em => ({ email: em, role: 'Agent' }));
      if (notifyRecipients.length > 0) {
        const nType = itemType === 'task'
          ? 'calendar_task_assigned'
          : (itemType === 'reminder' ? 'calendar_reminder_assigned' : 'calendar_note_shared');
        const nTitle = itemType === 'task'
          ? 'New Task Assigned'
          : (itemType === 'reminder' ? 'New Reminder Assigned' : 'New Note Shared');
        const summaryLabel = title || text;
        const whenStr = `${d}${payload.time ? ' at ' + payload.time : ''}`;
        try {
          const notifResults = await notifyUsers(notifyRecipients, {
            type: nType,
            title: nTitle,
            message: `${creatorName} assigned you: ${summaryLabel} on ${whenStr}.`,
            entity_type: 'calendar',
            entity_id: payload.id,
            action_target: `calendar:${d}`,
            priority: itemType === 'reminder' ? 'high' : 'normal',
            dedupe_key: `calendar_assigned:${payload.id}`,
            actor_email: email,
            actor_name: creatorName
          });
          console.log('[CalendarNotification]', JSON.stringify({
            calendarItemId: payload.id,
            eventType: nType,
            participantCount: notifyRecipients.length,
            results: (notifResults || []).map(r => r && { ok: !!r.ok, deduped: !!r.deduped, fallbackUsed: !!r.fallbackUsed, error: r.error || '' })
          }));
        } catch (notifErr) {
          console.warn('[CalendarNotification] failed:', notifErr && notifErr.message);
        }
      }
    }
    return {
      ok: true,
      note: {
        id: payload.id,
        itemType: payload.itemType,
        title: payload.title,
        text: payload.text,
        time: payload.time,
        createdAt: payload.createdAt,
        updatedAt: payload.updatedAt,
        doneAt: payload.doneAt,
        creatorEmail: payload.creatorEmail,
        creatorName: payload.creatorName,
        creatorRole: payload.creatorRole,
        participantEmails: payload.participantEmails,
        participantNames: payload.participantNames,
        isShared: payload.isShared,
        canEdit: true
      }
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function markAgentCalendarNoteDone(token, noteId) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const isAdminSess = String(session.role || '').trim().toLowerCase() === 'admin';
    const all = await loadAllCalendarNotes_({ agentEmail: isAdminSess ? '' : email });
    const existing = all.find(n => String(n.id) === String(noteId) && (calNoteMatchesUser_(n, email) || isAdminSess));
    if (!existing || !existing._sheet_row) throw new Error('Calendar note not found.');
    const doneAt = existing.doneAt ? 0 : Date.now();
    const payload = Object.assign({}, existing, { doneAt, updatedAt: Date.now() });
    delete payload._sheet_row;
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existing._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: new Date().toISOString() }
    });
    invalidateMemo('calNotes:');
    invalidateMemo('calOverview:');
    if (isAdminSess && participantEmails.length > 0) {
      const notifyRecipients = participantEmails
        .filter(em => em && em !== email)
        .map(em => ({ email: em, role: 'Agent' }));
      if (notifyRecipients.length > 0) {
        const nType = itemType === 'task'
          ? 'calendar_task_assigned'
          : (itemType === 'reminder' ? 'calendar_reminder_assigned' : 'calendar_note_shared');
        const nTitle = itemType === 'task'
          ? 'New Task Assigned'
          : (itemType === 'reminder' ? 'New Reminder Assigned' : 'New Note Shared');
        const summaryLabel = title || text;
        const whenStr = `${d}${payload.time ? ' at ' + payload.time : ''}`;
        try {
          const notifResults = await notifyUsers(notifyRecipients, {
            type: nType,
            title: nTitle,
            message: `${creatorName} assigned you: ${summaryLabel} on ${whenStr}.`,
            entity_type: 'calendar',
            entity_id: payload.id,
            action_target: `calendar:${d}`,
            priority: itemType === 'reminder' ? 'high' : 'normal',
            dedupe_key: `calendar_assigned:${payload.id}`,
            actor_email: email,
            actor_name: creatorName
          });
          console.log('[CalendarNotification]', JSON.stringify({
            calendarItemId: payload.id,
            eventType: nType,
            participantCount: notifyRecipients.length,
            results: (notifResults || []).map(r => r && { ok: !!r.ok, deduped: !!r.deduped, fallbackUsed: !!r.fallbackUsed, error: r.error || '' })
          }));
        } catch (notifErr) {
          console.warn('[CalendarNotification] failed:', notifErr && notifErr.message);
        }
      }
    }
    return { ok: true, doneAt };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getAgentCalendarReminderNotifications(token) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const manilaNow = new Date(Date.now() + 8 * 3600 * 1000);
    const today = manilaNow.toISOString().slice(0, 10);
    const fromDate = new Date(Date.parse(today + 'T00:00:00Z') - 14 * 86400000).toISOString().slice(0, 10);
    const toDate = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
    const curMonth = today.slice(0, 7);
    const fromMonth = fromDate.slice(0, 7);
    const toMonth = toDate.slice(0, 7);
    const months = Array.from(new Set([fromMonth, curMonth, toMonth]));
    const monthLists = await Promise.all(months.map(m => loadAllCalendarNotes_({ month: m, agentEmail: email })));
    const byId = new Map();
    monthLists.flat().forEach(n => {
      if (!n || !n.id || !calNoteMatchesUser_(n, email)) return;
      if (Number(n.doneAt) > 0) return;
      const d = String(n.date || '').slice(0, 10);
      if (d && d >= fromDate && d <= toDate) {
        byId.set(String(n.id), n);
      }
    });
    const data = Array.from(byId.values()).sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || '')) ||
      String(a.time || '').localeCompare(String(b.time || ''))
    );
    return { ok: true, data, window: { from: fromDate, to: toDate } };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getAgentCalendarMonthSummary(token) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const all = await loadAllCalendarNotes_({ agentEmail: email });
    const months = {};
    all.forEach(n => {
      if (!calNoteMatchesUser_(n, email)) return;
      const m = String(n.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(m)) {
        if (!months[m]) months[m] = { notes: 0, activities: 0, items: [] };
        months[m].notes++;
        months[m].items.push({
          id: String(n.id || ''),
          date: String(n.date || ''),
          time: String(n.time || ''),
          text: String(n.text || ''),
          doneAt: Number(n.doneAt) || 0,
          isShared: Array.isArray(n.participantEmails) && n.participantEmails.length > 0
        });
      }
    });
    Object.keys(months).forEach(m => {
      months[m].items.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.time).localeCompare(String(b.time)));
    });
    return { ok: true, months };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function createLead(userEmail, data) {
  const id = String((data && data.id) || ('LEAD-' + Date.now()));
  const row = Object.assign({}, data || {}, {
    id,
    createdAt: (data && data.createdAt) || new Date().toISOString()
  });
  await sbFetch('GMerged_Leads', { method: 'POST', body: [toDbLeadRow(row)] });
  const aftersalesSync = await ensureAftersalesForClosedLead(row, userEmail).catch(e => ({ ok: false, error: e.message }));
  maybeAutoArchiveWhenNearQuota('lead-write').catch(() => {});
  return { ok: true, id, aftersalesSync };
}

const BP_STAGE_LABELS = {
  'requirements-submission': 'Requirements',
  'downpayment': 'Downpayment',
  'loan-application': 'Housing Loan Application',
  'housing-loan-application': 'Housing Loan Application',
  'loan-take-out': 'Loan Take Out',
  'house-inspection': 'House Inspection',
  'house-turnover': 'House Turnover'
};

const AFTERSALES_LIST_SELECT = 'select=id,leadId,buyerName,project,houseModel,agent,clientReferenceCode,portalStageId,portalStageLabel,overallStatus,currentStep,step1Status,step2Status,step3Status,step4Status,step5Status,step6Status,buyerPortalDeleted,_sheet_row';

async function getMyAftersalesCases(userEmail, userRole, refreshOrOpts) {
  const opts = (refreshOrOpts && typeof refreshOrOpts === 'object') ? refreshOrOpts : { refreshPortal: refreshOrOpts === true };
  const refreshPortal = opts.refreshPortal === true;
  const role = String(userRole || '').trim().toLowerCase();
  const emailLower = String(userEmail || '').trim().toLowerCase();
  if (role !== 'admin' && role !== 'agent') {
    return { ok: false, error: 'Not authorized.' };
  }
  if (refreshPortal) {
    invalidateMemo('bpTab:');
    invalidateMemo('aftersales:list:');
  }

  let agentIdentityObj = null;
  if (role === 'admin') {
    const admins = await getCachedAdminAccounts();
    const ok = admins.some(a =>
      String(a.email || '').trim().toLowerCase() === emailLower &&
      String(a.status || 'active').trim().toLowerCase() === 'active'
    );
    if (!ok) return { ok: false, error: 'Not authorized.' };
  } else {
    agentIdentityObj = await resolveCanonicalAgentIdentityForSession(emailLower);
    if (!agentIdentityObj.ok) {
      return { ok: false, error: agentIdentityObj.reason || 'Unable to resolve your Agent account. Please contact IT.', data: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 1 } };
    }
  }

  const listKey = `aftersales:list:${role === 'admin' ? 'admin' : (agentIdentityObj.canonicalNames || [agentIdentityObj.canonicalName]).join('|')}`;
  const allMerged = await memoRead(listKey, 15000, async () => {
    let buyersByRef = {};
    let milestonesByRef = {};
    let portalSyncOk = true;

    const agentQuery = role === 'admin' ? '' : `&${buildAgentOwnershipFilterClause(agentIdentityObj, 'agent')}`;
    const [allCases, bpData] = await Promise.all([
      sbSelectAll('Aftersales_Tracker', `${AFTERSALES_LIST_SELECT}${agentQuery}&order=_sheet_row.desc`),
      BUYER_PORTAL_SHEET_ID
        ? Promise.all([readBuyerPortalTab('Buyers'), readBuyerPortalTab('MilestoneStatus')])
            .then(([buyers, milestoneRows]) => ({ ok: true, buyers, milestoneRows }))
            .catch(() => ({ ok: false }))
        : Promise.resolve({ ok: true, buyers: [], milestoneRows: [] })
    ]);

    let cases = allCases;
    if (role !== 'admin') {
      cases = cases.filter(c => isLeadOwnedByIdentity(c.agent, agentIdentityObj));
    }
    cases = cases.filter(c => c.buyerPortalDeleted !== true && String(c.buyerPortalDeleted || '').toLowerCase() !== 'true');

    if (!bpData.ok) {
      portalSyncOk = false;
    } else {
      (bpData.buyers || []).forEach(b => {
        const ref = String(b.ClientReferenceCode || '').trim().toUpperCase();
        if (ref) buyersByRef[ref] = b;
      });
      (bpData.milestoneRows || []).forEach(m => {
        const ref = String(m.ClientReferenceCode || '').trim().toUpperCase();
        if (!ref) return;
        if (!milestonesByRef[ref]) milestonesByRef[ref] = [];
        milestonesByRef[ref].push({
          id: String(m.MilestoneId || '').trim(),
          status: String(m.Status || '').trim().toUpperCase(),
          title: String(m.Title || '').trim()
        });
      });
    }

    cases = cases.map(c => {
      const ref = String(c.clientReferenceCode || '').trim().toUpperCase();
      if (!ref) {
        c.portalStageId = '';
        c.portalStageLabel = 'Not linked';
        c.accountStatus = 'INACTIVE';
        return c;
      }

      if (!portalSyncOk) {
        c.portalStageId = c.portalStageId || '';
        c.portalStageLabel = c.portalStageLabel || 'Requirements';
        c.accountStatus = 'UNKNOWN';
        c.portalSyncFailed = true;
        return c;
      }

      const buyer = buyersByRef[ref];
      if (!buyer) {
        c.portalStageId = '';
        c.portalStageLabel = c.portalStageLabel || 'Requirements';
        c.accountStatus = 'INACTIVE';
        return c;
      }

      if (buyer.Project) c.project = buyer.Project;
      if (buyer.AgentInCharge) c.agent = buyer.AgentInCharge;
      c.accountStatus = String(buyer.AccountStatus || 'ACTIVE').toUpperCase();

      const ms = milestonesByRef[ref] || [];
      const currentMilestone = ms.find(m => m.status !== 'APPROVED' && m.status !== 'COMPLETED');
      if (!currentMilestone && ms.length > 0) {
        c.portalStageId = 'completed';
        c.portalStageLabel = 'Completed';
      } else if (currentMilestone) {
        c.portalStageId = currentMilestone.id || '';
        c.portalStageLabel = BP_STAGE_LABELS[currentMilestone.id] || currentMilestone.title || 'Requirements';
      } else {
        c.portalStageId = 'requirements-submission';
        c.portalStageLabel = 'Requirements';
      }
      return c;
    });

    return cases.filter(c => String(c.accountStatus || 'INACTIVE').toUpperCase() !== 'INACTIVE');
  });

  const search = String(opts.search || '').trim().toLowerCase();
  const projectFilter = String(opts.project || '').trim();
  const stageFilter = String(opts.stage || '').trim();
  const statusFilter = String(opts.status || '').trim();

  const filtered = allMerged.filter(c => {
    const matchesSearch = !search || [c.buyerName, c.project, c.houseModel, c.agent, c.portalStageLabel].join(' ').toLowerCase().includes(search);
    const matchesProject = !projectFilter || String(c.project || '') === projectFilter;
    const matchesStage = !stageFilter || String(c.portalStageId || '') === stageFilter;
    const matchesStatus = !statusFilter
      ? String(c.accountStatus || 'INACTIVE').toUpperCase() !== 'INACTIVE'
      : String(c.accountStatus || '').toUpperCase() === statusFilter.toUpperCase();
    return matchesSearch && matchesProject && matchesStage && matchesStatus;
  });

  const hasPage = opts.page !== undefined && opts.page !== null && opts.page !== '';
  const pageSize = Math.max(1, Math.min(50, Number(opts.pageSize) || 10));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = hasPage ? Math.min(Math.max(1, Number(opts.page) || 1), totalPages) : 1;
  const paged = hasPage ? filtered.slice((page - 1) * pageSize, page * pageSize) : filtered;

  return {
    ok: true,
    data: paged,
    pagination: { page, pageSize, total, totalPages }
  };
}

async function getEligibleLeadsForAftersales(token) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  let identity = null;
  if (!isAdmin) {
    identity = await resolveCanonicalAgentIdentityForSession(session);
    if (!identity.ok) {
      return { ok: false, error: identity.reason || 'Unable to resolve your Agent account. Please contact IT.', data: [] };
    }
  }

  const closedStageOr = 'or=(stage.ilike.closed%20sale,stage.ilike.closed%20sales,stage.ilike.closed%20won,stage.ilike.closed,stage.ilike.converted,stage.ilike.sold)';
  const agentFilter = isAdmin ? '' : `&${buildAgentOwnershipFilterClause(identity, 'agent')}`;
  const leadsQuery = `select=id,name,location,stage,agent,db_created_at&${closedStageOr}${agentFilter}&order=db_created_at.desc`;

  const [leads, cases] = await Promise.all([
    sbSelectAll('GMerged_Leads', leadsQuery),
    sbSelectAll('Aftersales_Tracker', 'select=leadId')
  ]);
  const existingLeadIds = new Set(cases.map(c => String(c.leadId || '').trim().toUpperCase()).filter(Boolean));
  const eligible = leads
    .map(normalizeLeadFromDb)
    .filter(l => isClosedStage(l.stage))
    .filter(l => !existingLeadIds.has(String(l.id || '').trim().toUpperCase()))
    .filter(l => isAdmin || isLeadOwnedByIdentity(l.agent, identity));

  return { ok: true, data: eligible };
}

async function startAftersalesCase(userEmail, leadId, clientRef) {
  if (!leadId) return { ok: false, error: 'Lead ID is required.' };
  const rows = await sbSelectAll('GMerged_Leads', `select=*&id=eq.${encodeURIComponent(String(leadId))}`);
  if (!rows[0]) return { ok: false, error: 'Lead not found.' };
  return ensureAftersalesForClosedLead(rows[0], userEmail, clientRef);
}

const BUYER_PORTAL_SHEET_ID = String(
  process.env.BUYER_PORTAL_SPREADSHEET_ID || '1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho'
).trim();

const BP_MILESTONE_DEFS = [
  { id: 'requirements-submission', index: 1, label: 'Requirements Submission' },
  { id: 'downpayment', index: 2, label: 'Downpayment Stage' },
  { id: 'loan-application', index: 3, label: 'Housing Loan Application' },
  { id: 'loan-take-out', index: 4, label: 'Loan Take Out' },
  { id: 'house-inspection', index: 5, label: 'House Inspection' },
  { id: 'house-turnover', index: 6, label: 'House Turn Over' }
];

const BP_DEFAULT_REQUIREMENTS = {
  'requirements-submission': [
    { id: 'valid-id', label: 'Valid Government ID', optional: false },
    { id: 'payslip-income', label: 'Payslip / Proof of Income', optional: false },
    { id: 'marriage-contract', label: 'Marriage Contract / CENOMAR', optional: true }
  ],
  'loan-application': [
    { id: 'loan-documents', label: 'Housing Loan Application Documents', optional: false }
  ],
  'loan-take-out': [
    { id: 'loan-takeout-doc', label: 'Loan Take Out / Bank Guarantee Document', optional: false }
  ],
  'house-inspection': [
    { id: 'inspection-photo', label: 'House Inspection Photo with Agent', optional: false }
  ],
  'house-turnover': [
    { id: 'turnover-photo', label: 'House Turnover Photo with Agent', optional: false }
  ]
};

function bpFormatReqLabel(id) {
  return String(id || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase()) || 'Document';
}

async function readBuyerPortalTab(tabName) {
  return memoRead(`bpTab:${tabName}`, 15000, async () => {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(BUYER_PORTAL_SHEET_ID)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(tabName)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Buyer Portal sheet read failed (${res.status})`);
    const text = await res.text();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) throw new Error('Unexpected Buyer Portal sheet response.');
    const json = JSON.parse(text.slice(start, end + 1));
    if (json.status !== 'ok' || !json.table) throw new Error('Buyer Portal sheet query failed.');

    const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim());
    const rows = (json.table.rows || []).map(r => {
      const obj = {};
      cols.forEach((col, i) => {
        if (!col) return;
        const cell = r.c && r.c[i];
        obj[col] = cell && cell.v !== undefined && cell.v !== null ? String(cell.v) : '';
      });
      return obj;
    });
    return rows;
  });
}

async function getBuyerPortalCaseDataForCRM(userEmail, userRole, clientRef) {
  const role = String(userRole || '').trim().toLowerCase();
  if (role !== 'admin' && role !== 'agent') {
    return { ok: false, error: 'Not authorized.' };
  }
  const ref = String(clientRef || '').trim().toUpperCase();
  if (!ref) {
    return { ok: false, error: 'This Aftersales case is not linked to a Buyer Portal account.' };
  }

  const caseData = await memoRead(`bpCase:${ref}`, 60000, async () => {
    // Prefer live Buyer Portal bridge response (exact match to BuyerPortal.crmGetBuyerCaseData)
    if (process.env.BUYER_PORTAL_BRIDGE_URL || process.env.BUYER_PORTAL_WEBAPP_URL) {
      const liveRes = await callBuyerPortalWebApp('getBuyerCaseData', {
        userEmail: String(userEmail || ''),
        userRole: role,
        clientRef: ref
      }).catch(() => null);
      if (liveRes && (liveRes.ok === true || liveRes.success === true) && liveRes.buyer) {
        const buyer = Object.assign({}, liveRes.buyer);
        delete buyer.Password;
        return {
          ok: true,
          data: {
            buyer,
            milestones: Array.isArray(liveRes.milestones) ? liveRes.milestones : []
          }
        };
      }
    }

    const [buyers, milestoneRows, fileRows, dpRows, dpMonthRows] = await Promise.all([
      readBuyerPortalTab('Buyers'),
      readBuyerPortalTab('MilestoneStatus'),
      readBuyerPortalTab('Files'),
      readBuyerPortalTab('Downpayment'),
      readBuyerPortalTab('DownpaymentMonths')
    ]);

    const rawBuyer = buyers.find(b => String(b.ClientReferenceCode || '').trim().toUpperCase() === ref);
    if (!rawBuyer) {
      return { ok: false, error: `Buyer Portal account not found for ${ref}.` };
    }

    const buyer = Object.assign({}, rawBuyer);
    delete buyer.Password;

    const statusById = {};
    milestoneRows
      .filter(m => String(m.ClientReferenceCode || '').trim().toUpperCase() === ref)
      .forEach(m => { statusById[String(m.MilestoneId || '').trim()] = m; });

    const filesForRef = fileRows.filter(f => String(f.ClientReferenceCode || '').trim().toUpperCase() === ref);
    const dpRec = dpRows.find(d => String(d.ClientReferenceCode || '').trim().toUpperCase() === ref);
    const dpTerm = Number((dpRec && dpRec.TermMonths) || 3) || 3;

    const dpMonthsForRef = dpMonthRows
      .filter(m => String(m.ClientReferenceCode || '').trim().toUpperCase() === ref)
      .map(m => {
        const idx = Number(m.MonthIndex || 0);
        const mFiles = filesForRef
          .filter(f => String(f.MilestoneId || '').trim() === 'downpayment' && Number(f.MonthIndex || 0) === idx)
          .map(f => ({
            fileId: f.FileId || f.DriveFileId || '',
            fileName: f.FileName || f.DocumentTitle || 'Receipt',
            fileUrl: f.FileUrl || '',
            uploadedAt: f.UploadedAt || ''
          }));
        return {
          monthIndex: idx,
          status: m.Status || 'PENDING',
          markedCompleteAt: m.MarkedCompleteAt || '',
          files: mFiles
        };
      })
      .sort((a, b) => a.monthIndex - b.monthIndex);

    const milestoneDefs = BP_MILESTONE_DEFS.map(d => Object.assign({}, d));
    const knownMilestoneIds = new Set(milestoneDefs.map(d => d.id));
    Object.keys(statusById).forEach(id => {
      if (id && !knownMilestoneIds.has(id)) {
        knownMilestoneIds.add(id);
        milestoneDefs.push({ id, index: milestoneDefs.length + 1, label: bpFormatReqLabel(id) });
      }
    });

    const milestones = milestoneDefs.map(def => {
      const st = statusById[def.id] || {};
      const mFiles = filesForRef.filter(f => String(f.MilestoneId || '').trim() === def.id);
      const reqMap = {};
      (BP_DEFAULT_REQUIREMENTS[def.id] || []).forEach(r => {
        reqMap[r.id] = { id: r.id, label: r.label, optional: Boolean(r.optional), files: [] };
      });
      mFiles.forEach(f => {
        const reqId = String(f.DocRequirementId || 'document').trim();
        if (!reqMap[reqId]) {
          reqMap[reqId] = { id: reqId, label: f.DocumentTitle || bpFormatReqLabel(reqId), optional: false, files: [] };
        }
        reqMap[reqId].files.push({
          fileId: f.FileId || f.DriveFileId || '',
          fileName: f.FileName || f.DocumentTitle || 'File',
          fileUrl: f.FileUrl || '',
          uploadedAt: f.UploadedAt || ''
        });
      });

      const item = {
        id: def.id,
        index: def.index,
        label: def.label,
        status: st.Status || (def.index === 1 ? 'AVAILABLE' : 'LOCKED'),
        submittedAt: st.SubmittedAt || '',
        approvedAt: st.ApprovedAt || '',
        requirements: Object.values(reqMap)
      };
      if (def.id === 'downpayment') {
        item.downpaymentTerm = dpTerm;
        item.downpaymentMonths = dpMonthsForRef;
      }
      return item;
    });

    return { ok: true, data: { buyer, milestones } };
  });

  if (!caseData || !caseData.ok) return caseData;
  if (role === 'agent') {
    const agentName = await getAgentNameByEmail(userEmail);
    const assigned = String((caseData.data && caseData.data.buyer && caseData.data.buyer.AgentInCharge) || '').trim().toLowerCase();
    if (agentName && assigned && assigned !== agentName) {
      return { ok: false, error: 'Not authorized to access this buyer.' };
    }
  }
  return caseData;
}

const BUYER_PORTAL_ACTIONS = new Set([
  'createBuyerAccount',
  'ensureBuyerMilestones',
  'getBuyerCaseData',
  'uploadFile',
  'removeFile',
  'replaceFile',
  'approveMilestone',
  'requestMilestoneRevision',
  'approveDownpaymentMonth',
  'requestDownpaymentMonthRevision',
  'updateDownpaymentTerm'
]);

async function callBuyerPortalWebApp(action, payload) {
  const isBuyerAction = BUYER_PORTAL_ACTIONS.has(String(action || '').trim());
  const webAppUrl = String(
    isBuyerAction
      ? (process.env.BUYER_PORTAL_BRIDGE_URL || process.env.BUYER_PORTAL_WEBAPP_URL || process.env.COPY_BRIDGE_WEBAPP_URL || process.env.BACKUP_BRIDGE_URL || '')
      : (process.env.COPY_BRIDGE_WEBAPP_URL || process.env.BACKUP_BRIDGE_URL || process.env.BUYER_PORTAL_BRIDGE_URL || process.env.BUYER_PORTAL_WEBAPP_URL || '')
  ).trim();
  if (!webAppUrl) {
    return { ok: false, error: 'Bridge Web App URL is not configured (set BUYER_PORTAL_BRIDGE_URL or COPY_BRIDGE_WEBAPP_URL in Vercel Env).' };
  }
  const bridgeSecret = String(
    isBuyerAction
      ? (process.env.BUYER_PORTAL_BRIDGE_SECRET || process.env.COPY_BRIDGE_SECRET || '')
      : (process.env.COPY_BRIDGE_SECRET || process.env.BUYER_PORTAL_BRIDGE_SECRET || '')
  ).trim();
  const bodyObj = Object.assign({ action }, payload || {});
  if (bridgeSecret) bodyObj.bridgeSecret = bridgeSecret;

  let res;
  try {
    res = await fetch(webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify(bodyObj)
    });
  } catch (netErr) {
    return { ok: false, retryable: true, error: `Bridge network error: ${String((netErr && netErr.message) || netErr).slice(0, 120)}` };
  }
  if (action !== 'getBuyerCaseData') { invalidateMemo('bpTab:'); invalidateMemo('bpCase:'); }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (e) {
    const titleMatch = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';
    const bodyText = text
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const snippet = (title && title.toLowerCase() !== 'error' ? `${title}: ${bodyText}` : bodyText || title || text).slice(0, 120);
    return {
      ok: false,
      retryable: res.status >= 500 || res.status === 429,
      error: `Bridge returned non-JSON (HTTP ${res.status})${snippet ? ': ' + snippet : '.'}`
    };
  }
}

function normalizeBuyerPortalResponse(res, fallbackError) {
  if (!res || (res.ok !== true && res.success !== true && res.alreadyExists !== true)) {
    return {
      ok: false,
      error: (res && (res.error || res.message)) || fallbackError || 'Buyer Portal request failed.'
    };
  }
  return Object.assign({}, res, { ok: true });
}

async function createBuyerPortalAccountForAftersales(userEmail, userRole, leadId, clientRef, password, unitBlockLot) {
  // Support legacy 5-arg signature (userEmail, leadId, clientRef, password, unitBlockLot) if ever called without userRole
  if (unitBlockLot === undefined && password !== undefined && !['admin', 'agent'].includes(String(userRole || '').trim().toLowerCase())) {
    unitBlockLot = password;
    password = clientRef;
    clientRef = leadId;
    leadId = userRole;
    userRole = '';
  }

  const ref = String(clientRef || '').trim().toUpperCase();
  const pwd = String(password || '');
  const unit = String(unitBlockLot || '').trim();
  if (!leadId) return { ok: false, error: 'Lead is required.' };
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (pwd.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
  if (!unit) return { ok: false, error: 'Unit / Block-Lot is required.' };

  const leads = await sbSelectAll('GMerged_Leads', `select=*&id=eq.${encodeURIComponent(String(leadId))}`);
  const lead = normalizeLeadFromDb(leads[0]);
  if (!lead) return { ok: false, error: 'Lead not found.' };

  const portalRes = await callBuyerPortalWebApp('createBuyerAccount', {
    userEmail: String(userEmail || ''),
    clientRef: ref,
    password: pwd,
    fullName: String(lead.name || ''),
    email: String(lead.email || ''),
    phone: String(lead.contact || ''),
    project: String(lead.location || ''),
    houseModel: String(lead.property || ''),
    unitBlockLot: unit,
    agentInCharge: String(lead.agent || ''),
    targetTurnover: ''
  });
  if (!portalRes || (portalRes.ok !== true && portalRes.success !== true && portalRes.alreadyExists !== true)) {
    return { ok: false, error: (portalRes && (portalRes.error || portalRes.message)) || 'Failed to create Buyer Portal account.' };
  }

  await callBuyerPortalWebApp('ensureBuyerMilestones', { clientRef: ref }).catch(() => {});

  const existingAs = await sbSelectAll('Aftersales_Tracker', `select=id&leadId=eq.${encodeURIComponent(String(leadId))}`);
  let caseId = existingAs[0] && existingAs[0].id;
  if (caseId) {
    await sbFetch(`Aftersales_Tracker?leadId=eq.${encodeURIComponent(String(leadId))}`, {
      method: 'PATCH',
      body: {
        clientReferenceCode: ref,
        portalStageLabel: 'Requirements',
        overallStatus: 'In Progress',
        db_updated_at: new Date().toISOString()
      }
    }).catch(() => {});
  } else {
    caseId = 'AS-' + Date.now();
    await sbFetch('Aftersales_Tracker', {
      method: 'POST',
      body: [{
        id: caseId,
        leadId: String(leadId),
        buyerName: String(lead.name || ''),
        project: String(lead.location || ''),
        houseModel: String(lead.property || ''),
        agent: String(lead.agent || ''),
        clientReferenceCode: ref,
        currentStep: 'Requirement Stage',
        overallStatus: 'In Progress',
        portalStageLabel: 'Requirements',
        createdAt: new Date().toISOString()
      }]
    }).catch(() => {});
  }

  return {
    ok: true,
    clientRef: ref,
    clientReferenceCode: ref,
    portalAccountCreated: true,
    aftersalesCaseId: caseId,
    data: portalRes
  };
}

async function approveBuyerPortalMilestoneForCRM(userEmail, clientRef, milestoneId) {
  const ref = String(clientRef || '').trim().toUpperCase();
  const mId = String(milestoneId || '').trim();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (!mId) return { ok: false, error: 'Milestone ID is required.' };
  const res = await callBuyerPortalWebApp('approveMilestone', { userEmail, clientRef: ref, milestoneId: mId });
  return normalizeBuyerPortalResponse(res, 'Unable to approve milestone.');
}

async function requestBuyerPortalMilestoneRevisionForCRM(userEmail, clientRef, milestoneId, reason) {
  const ref = String(clientRef || '').trim().toUpperCase();
  const mId = String(milestoneId || '').trim();
  const revReason = String(reason || '').trim();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (!mId) return { ok: false, error: 'Milestone ID is required.' };
  if (!revReason) return { ok: false, error: 'Revision reason is required.' };
  const res = await callBuyerPortalWebApp('requestMilestoneRevision', { userEmail, clientRef: ref, milestoneId: mId, reason: revReason });
  return normalizeBuyerPortalResponse(res, 'Unable to request revision.');
}

async function uploadBuyerPortalFileForCRM(userEmail, userRole, clientRef, milestoneId, docRequirementId, monthIndex, fileData, fileName, mimeType, documentTitle) {
  const ref = String(clientRef || '').trim().toUpperCase();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  const res = await callBuyerPortalWebApp('uploadFile', {
    userEmail,
    userRole,
    clientRef: ref,
    milestoneId: String(milestoneId || '').trim(),
    docRequirementId: String(docRequirementId || '').trim(),
    monthIndex,
    fileData,
    fileName,
    mimeType,
    documentTitle: String(documentTitle || '').trim()
  });
  return normalizeBuyerPortalResponse(res, 'Unable to upload file.');
}

async function removeBuyerPortalFileForCRM(userEmail, userRole, clientRef, fileId) {
  const ref = String(clientRef || '').trim().toUpperCase();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  const res = await callBuyerPortalWebApp('removeFile', {
    userEmail,
    userRole,
    clientRef: ref,
    fileId: String(fileId || '').trim()
  });
  return normalizeBuyerPortalResponse(res, 'Unable to remove file.');
}

async function replaceBuyerPortalFileForCRM(userEmail, userRole, clientRef, oldFileId, fileData, fileName, mimeType) {
  const ref = String(clientRef || '').trim().toUpperCase();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  const res = await callBuyerPortalWebApp('replaceFile', {
    userEmail,
    userRole,
    clientRef: ref,
    oldFileId: String(oldFileId || '').trim(),
    fileData,
    fileName,
    mimeType
  });
  return normalizeBuyerPortalResponse(res, 'Unable to replace file.');
}

async function getLeadReportData(token, opts = {}) {
  const session = verifySession(token);
  const admin = session.role === 'admin';
  const identity = admin ? null : await resolveCanonicalAgentIdentityForSession(session);
  if (!admin && (!identity || !identity.ok)) {
    return { ok: false, error: (identity && identity.reason) || 'Unable to resolve your Agent account.', data: [] };
  }

  const selectCols = 'select=id,name,agent,temperature,stage,source,location,createdAt,lastContact,createRequestId,contact,email,lead_status,db_created_at';
  const activeClause = 'and=(or(lead_status.is.null,lead_status.not.in.(inactive,archived,deleted,Inactive,Archived,Deleted)))';
  const parts = [selectCols, activeClause, 'order=db_created_at.asc,id.asc'];
  if (!admin) parts.push(buildAgentOwnershipFilterClause(identity, 'agent'));
  const dateFrom = String((opts && opts.dateFrom) || '').trim();
  const dateTo = String((opts && opts.dateTo) || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(dateFrom)) {
    parts.push(`db_created_at=gte.${encodeURIComponent(dateFrom.slice(0, 10) + 'T00:00:00.000Z')}`);
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(dateTo)) {
    parts.push(`db_created_at=lte.${encodeURIComponent(dateTo.slice(0, 10) + 'T23:59:59.999Z')}`);
  }

  const [sbRaw, agentAccounts] = await Promise.all([
    sbSelectAll('GMerged_Leads', parts.join('&')),
    admin ? sbSelectAll('Agent_Accounts', 'select=name') : Promise.resolve([])
  ]);

  let sbRows = (sbRaw || [])
    .map(normalizeLeadFromDb)
    .filter(r => !isInactiveLead(r) && (admin || isLeadOwnedByIdentity(r.agent, identity)));

  const cutoffIso = getHotRetentionCutoffIso_();
  const needsArchive = Boolean(opts && opts.includeArchive) ||
    (/^\d{4}-\d{2}-\d{2}/.test(dateFrom) && dateFrom.slice(0, 10) < cutoffIso.slice(0, 10));

  let filtered = sbRows.map(r => Object.assign({}, r, { dataSource: 'supabase' }));
  let reportSource = 'supabase';
  if (needsArchive) {
    const rawSheet = await readBackupTabCached(mirrorDestination(), 'GMerged_Leads').catch(() => []);
    const sheetRows = (Array.isArray(rawSheet) ? rawSheet : [])
      .map(normalizeLeadFromDb)
      .filter(r => {
        if (!admin && !isLeadOwnedByIdentity(r.agent, identity)) return false;
        const d = String(r.db_created_at || r.createdAt || '').slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}/.test(dateFrom) && d && d < dateFrom.slice(0, 10)) return false;
        if (/^\d{4}-\d{2}-\d{2}/.test(dateTo) && d && d > dateTo.slice(0, 10)) return false;
        return true;
      });
    filtered = dedupeHybridLeads_(sbRows, sheetRows);
    reportSource = sheetRows.length ? 'hybrid' : 'supabase';
  }

  const agents = admin
    ? agentAccounts.map(a => ({ name: String(a.name || '').trim() })).filter(a => !!a.name)
    : [];

  return {
    ok: true,
    admin,
    source: reportSource,
    agents,
    data: filtered.map(l => ({
      id: l.id,
      name: l.name,
      agent: l.agent,
      temperature: l.temperature,
      stage: l.stage,
      source: l.source,
      location: l.location,
      createdAt: l.createdAt,
      lastContact: l.lastContact,
      dataSource: l.dataSource || 'supabase'
    }))
  };
}

function ecAudienceLabel(mode, value) {
  if (mode === 'role') return 'Role: ' + (value || '');
  if (mode === 'landing') return 'Landing-page leads';
  if (mode === 'manual' || mode === 'buyers') {
    const count = String(value || '').split(/[\s,;]+/).filter(x => x.includes('@')).length;
    return count + ' buyer email' + (count === 1 ? '' : 's');
  }
  if (mode === 'specific') {
    const n = String(value || '').split(';').filter(x => x.trim()).length;
    return n + ' specific recipient' + (n === 1 ? '' : 's');
  }
  return 'Everyone (all CRM users)';
}

function ecMapCampaignRow(r, withBody) {
  const bodyHtml = String(r['Body HTML'] || '');
  const mode = String(r['Recipient Mode'] || 'all');
  let recVal = String(r['Recipient Value'] || '');
  if (mode === 'buyers' || mode === 'landing') {
    recVal = recVal.replace(/^(admin|agent);/, '');
  }
  const obj = {
    campaignId: String(r['Campaign ID'] || ''),
    createdAt: String(r['Created At'] || ''),
    createdBy: String(r['Created By'] || ''),
    subject: String(r['Subject'] || ''),
    recipientMode: mode,
    recipientValue: recVal,
    headline: String(r['Headline'] || ''),
    greeting: String(r['Greeting'] || ''),
    signoff: String(r['Signoff'] || ''),
    status: String(r['Status'] || 'Draft'),
    scheduledFor: String(r['Scheduled For'] || ''),
    scheduledForLabel: String(r['Scheduled For'] || ''),
    sentAt: String(r['Sent At'] || ''),
    recipientCount: Number(r['Recipient Count']) || 0,
    successCount: Number(r['Success Count']) || 0,
    failureCount: Number(r['Failure Count']) || 0,
    audienceLabel: ecAudienceLabel(mode, recVal),
    snippet: bodyHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)
  };
  if (withBody) obj.bodyHtml = bodyHtml;
  return obj;
}

const EMAIL_CAMPAIGN_LIST_SELECT = 'select=' + [
  'Campaign ID', 'Created At', 'Created By', 'Subject', 'Recipient Mode', 'Recipient Value',
  'Headline', 'Greeting', 'Signoff', 'Status', 'Scheduled For', 'Sent At',
  'Recipient Count', 'Success Count', 'Failure Count'
].map(encodeURIComponent).join(',');

async function ec_listCampaigns(userEmail) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  const campFilter = emailLower
    ? `&or=(${encodeURIComponent('Created By')}.ilike.${encodeURIComponent(emailLower)},${encodeURIComponent('Created By')}.is.null,${encodeURIComponent('Created By')}.eq.)`
    : '';
  const campaigns = await sbSelectAll('Email Campaigns', `${EMAIL_CAMPAIGN_LIST_SELECT}${campFilter}`);

  const list = campaigns
    .filter(c => {
      const id = String(c['Campaign ID'] || '').trim();
      const owner = String(c['Created By'] || '').trim().toLowerCase();
      return id && (!emailLower || !owner || owner === emailLower);
    })
    .map(c => ecMapCampaignRow(c, false))
    .sort((a, b) => String(b.campaignId).localeCompare(String(a.campaignId)));

  const campaignIds = list.map(o => o.campaignId).filter(Boolean);
  const stats = {};
  if (campaignIds.length) {
    const idList = campaignIds.slice(0, 200).map(id => `"${String(id).replace(/"/g, '\\"')}"`).join(',');
    const logSelect = `select=${encodeURIComponent('Campaign ID')},${encodeURIComponent('Status')},${encodeURIComponent('Open Count')}`;
    const logs = await sbSelectAll(
      'Email Send Log',
      `${logSelect}&${encodeURIComponent('Campaign ID')}=in.(${encodeURIComponent(idList)})`
    ).catch(() => []);
    logs.forEach(l => {
      const id = String(l['Campaign ID'] || '').trim();
      if (!id) return;
      const s = stats[id] || (stats[id] = { sent: 0, opened: 0 });
      if (String(l['Status'] || '') === 'Sent') {
        s.sent++;
        if (Number(l['Open Count']) > 0) s.opened++;
      }
    });
  }

  list.forEach(o => {
    const s = stats[o.campaignId] || { sent: 0, opened: 0 };
    o.openSent = s.sent;
    o.openedCount = s.opened;
  });

  return { ok: true, campaigns: list, testMode: false, trackingOn: false };
}

async function ec_getCampaign(userEmail, campaignId) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  const rows = await sbSelectAll('Email Campaigns', `select=*&Campaign ID=eq.${encodeURIComponent(String(campaignId || ''))}`);
  const row = rows[0];
  if (!row) return { ok: false, error: 'That email could not be found.' };
  const owner = String(row['Created By'] || '').trim().toLowerCase();
  if (emailLower && owner && owner !== emailLower) {
    return { ok: false, error: 'That email could not be found.' };
  }
  return { ok: true, campaign: ecMapCampaignRow(row, true) };
}

async function ecRequireActor(userEmail) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  if (!emailLower) throw new Error('Not authorized.');
  const [admins, agents] = await Promise.all([getCachedAdminAccounts(), getCachedAgentsAccounts()]);
  const isAdmin = admins.some(a => String(a.email || '').trim().toLowerCase() === emailLower && String(a.status || 'active').trim().toLowerCase() === 'active');
  if (isAdmin) return { email: emailLower, isAdmin: true };
  const isAgent = agents.some(a => String(a.email || '').trim().toLowerCase() === emailLower && String(a.status || 'active').trim().toLowerCase() === 'active');
  if (isAgent) return { email: emailLower, isAdmin: false };
  throw new Error('Not authorized.');
}

async function ecAllAccounts(keepBoth) {
  const [admins, agents] = await Promise.all([getCachedAdminAccounts(), getCachedAgentsAccounts()]);
  const out = [];
  const seen = new Set();
  [[admins, 'Admin'], [agents, 'Agent']].forEach(([rows, role]) => {
    rows.forEach(r => {
      const email = String(r.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) return;
      if (String(r.status || 'active').trim().toLowerCase() !== 'active') return;
      const key = keepBoth ? `${email}|${role.toLowerCase()}` : email;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ email, name: String(r.name || email).trim(), role });
    });
  });
  return out;
}

async function ecBuyerContacts(email, isAdmin) {
  const emailLower = String(email || '').trim().toLowerCase();
  const agentName = isAdmin ? '' : await getAgentNameByEmail(email);
  const leadFilter = isAdmin
    ? ''
    : (agentName ? `&agent=ilike.${encodeURIComponent(agentName)}` : '');
  const threadFilter = isAdmin
    ? ''
    : `&${encodeURIComponent('Agent Email')}=ilike.${encodeURIComponent(emailLower)}`;

  const [leadsRaw, threads] = await Promise.all([
    (!isAdmin && !agentName)
      ? Promise.resolve([])
      : sbSelectAll('GMerged_Leads', `select=id,name,email,agent,lead_status${leadFilter}`).catch(() => []),
    sbSelectAll('Client Email Threads', `select=Lead ID,Lead Name,Client Email,Agent Email${threadFilter}`).catch(() => [])
  ]);

  const contacts = new Map();
  const add = (address, name) => {
    const addr = String(address || '').trim().toLowerCase();
    if (!/^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/.test(addr)) return;
    const label = String(name || '').trim();
    if (!contacts.has(addr) || (label && contacts.get(addr).name === addr)) {
      contacts.set(addr, { email: addr, name: label || addr, role: 'Buyer / Client' });
    }
  };
  leadsRaw
    .filter(r => !isInactiveLead(r) && (isAdmin || String(r.agent || '').trim().toLowerCase() === agentName))
    .forEach(l => add(l.email, l.name));
  threads.forEach(row => {
    const leadId = String(row['Lead ID'] || '').trim();
    if (!leadId || leadId.startsWith('CMP-')) return;
    if (isAdmin || String(row['Agent Email'] || '').trim().toLowerCase() === emailLower) {
      add(row['Client Email'], row['Lead Name']);
    }
  });
  return Array.from(contacts.values()).sort((a, b) => a.name.localeCompare(b.name));
}

async function ecLandingContacts(email, isAdmin, selectedMap) {
  const agent = isAdmin ? '' : await getAgentNameByEmail(email);
  if (!isAdmin && !agent) return [];
  const agentFilter = isAdmin ? '' : `&agent=ilike.${encodeURIComponent('*' + agent + '*')}`;
  const rows = await sbSelectAll('Landing_Page_Leads', `select=id,name,email,agent,leadSourcePage${agentFilter}`).catch(() => []);
  const out = [];
  rows.forEach(r => {
    const owners = String(r.agent || '').split(',').map(s => s.trim().toLowerCase());
    if (!isAdmin && !owners.includes(agent)) return;
    const addr = String(r.email || '').trim().toLowerCase();
    if (!/^[^\s@;,<>]+@[^\s@;,<>]+\.[^\s@;,<>]+$/.test(addr)) return;
    const id = String(r.id || '');
    if (selectedMap && !selectedMap.has(id)) return;
    const tok = `${id}|${addr}`;
    out.push({ token: tok, name: String(r.name || '').trim(), email: addr, role: String(r.leadSourcePage || r['Lead Source Page'] || '').trim() });
  });
  return out;
}

function ecParseManual(val) {
  const valid = [];
  const seen = new Set();
  String(val || '').split(/[\s,;]+/).forEach(p => {
    const e = p.trim().toLowerCase();
    if (e && /^[^\s@;,<>]+@[^\s@;,<>]+\.[^\s@;,<>]+$/.test(e) && !seen.has(e)) {
      seen.add(e);
      valid.push(e);
    }
  });
  return { valid };
}

async function ecResolveRecipients(mode, value, email, buyerAdmin) {
  const m = String(mode || 'all');
  if (m === 'manual') {
    return ecParseManual(value).valid.map(e => ({ email: e, name: '', role: 'Buyer' }));
  }
  if (m === 'buyers') {
    const wanted = new Set(ecParseManual(value).valid);
    return (await ecBuyerContacts(email, buyerAdmin)).filter(u => wanted.has(u.email));
  }
  if (m === 'landing') {
    const selected = new Map();
    String(value || '').split(';').forEach(tok => {
      const t = tok.trim();
      if (t.includes('|')) selected.set(t.split('|')[0], t);
    });
    if (!selected.size) return [];
    const seen = new Set();
    return (await ecLandingContacts(email, buyerAdmin, selected)).filter(c => {
      if (seen.has(c.email)) return false;
      seen.add(c.email);
      return true;
    });
  }
  if (m === 'role') {
    const want = String(value || '').trim().toLowerCase();
    return (await ecAllAccounts(true)).filter(u => u.role.toLowerCase() === want);
  }
  if (m === 'specific') {
    const exact = new Set();
    const bare = new Set();
    const used = new Set();
    String(value || '').split(';').forEach(t => {
      const s = t.trim().toLowerCase();
      if (!s) return;
      if (s.includes('|')) exact.add(s); else bare.add(s);
    });
    return (await ecAllAccounts(true)).filter(u => {
      if (used.has(u.email)) return false;
      if (exact.has(`${u.email}|${u.role.toLowerCase()}`) || bare.has(u.email)) {
        used.add(u.email);
        return true;
      }
      return false;
    });
  }
  return ecAllAccounts(false);
}

function ecEscHtml(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function ecBuildEmailHtml(c, recipientName) {
  const greet = String(c.greeting || 'Hi {name},').replace(/\{name\}/gi, ecEscHtml(recipientName || 'there'));
  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#1e293b;max-width:600px;margin:0 auto;padding:20px;">` +
    (c.headline ? `<h2 style="margin:0 0 12px;color:#123a8c;">${ecEscHtml(c.headline)}</h2>` : '') +
    `<p style="margin:0 0 12px;">${greet}</p>` +
    `<div>${String(c.bodyHtml || '')}</div>` +
    (c.signoff ? `<p style="margin:18px 0 0;color:#475569;">${ecEscHtml(c.signoff).replace(/\n/g, '<br>')}</p>` : '') +
    `</div>`;
}

function ecHtmlToPlain(html) {
  return String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

async function ec_listRecipients(userEmail) {
  try {
    await ecRequireActor(userEmail);
    return { ok: true, users: await ecAllAccounts(true), testMode: false };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_listBuyerRecipients(email, token) {
  try {
    const s = verifySession(token);
    if (String(s.email).toLowerCase() !== String(email || '').trim().toLowerCase()) throw new Error('Not authorized.');
    return { ok: true, users: await ecBuyerContacts(s.email, s.role === 'admin') };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_listLandingRecipients(email, token) {
  try {
    const s = verifySession(token);
    if (String(s.email).toLowerCase() !== String(email || '').trim().toLowerCase()) throw new Error('Not authorized.');
    return { ok: true, users: await ecLandingContacts(s.email, s.role === 'admin') };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_previewRecipients(userEmail, mode, value, token) {
  try {
    const actor = await ecRequireActor(userEmail);
    let buyerAdmin = actor.isAdmin;
    if (token && ['buyers', 'landing'].includes(String(mode || ''))) {
      buyerAdmin = verifySession(token).role === 'admin';
    }
    const list = await ecResolveRecipients(mode, value, userEmail, buyerAdmin);
    return { ok: true, count: list.length, testMode: false };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function ecValidatePayload(p, needBody) {
  const input = p || {};
  if (!String(input.subject || '').trim()) return 'Subject is required.';
  if (needBody && !ecHtmlToPlain(input.bodyHtml)) return 'The message body is empty.';
  return '';
}

function ecBuildCampaignRecord(userEmail, p) {
  const input = p || {};
  const id = String(input.campaignId || '').trim() || ('EC-' + Date.now());
  return {
    'Campaign ID': id,
    'Created At': String(input.createdAt || new Date().toISOString()),
    'Created By': String(userEmail || '').trim().toLowerCase(),
    Subject: String(input.subject || '').trim(),
    'Recipient Mode': String(input.recipientMode || 'all'),
    'Recipient Value': String(input.recipientValue || ''),
    Headline: String(input.headline || '').trim(),
    Greeting: String(input.greeting || '').trim(),
    'Body HTML': String(input.bodyHtml || ''),
    Signoff: String(input.signoff || '').trim(),
    Status: String(input.status || 'Draft'),
    'Scheduled For': String(input.scheduledFor || ''),
    'Sent At': String(input.sentAt || ''),
    'Recipient Count': String(input.recipientCount || 0),
    'Success Count': String(input.successCount || 0),
    'Failure Count': String(input.failureCount || 0)
  };
}

async function ecUpsertCampaign(rec) {
  const id = rec['Campaign ID'];
  const existing = await sbSelectAll('Email Campaigns', `select=Campaign ID&Campaign ID=eq.${encodeURIComponent(id)}`);
  if (existing.length) {
    await sbFetch(`Email%20Campaigns?Campaign%20ID=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: Object.assign({}, rec, { db_updated_at: new Date().toISOString() })
    });
  } else {
    await sbFetch('Email Campaigns', {
      method: 'POST',
      body: [Object.assign({ _sheet_row: Date.now() }, rec)]
    });
  }
}

async function ec_saveDraft(userEmail, payload) {
  try {
    await ecRequireActor(userEmail);
    const bad = ecValidatePayload(payload, false);
    if (bad) return { ok: false, error: bad };
    const rec = ecBuildCampaignRecord(userEmail, Object.assign({}, payload, { status: 'Draft' }));
    await ecUpsertCampaign(rec);
    return { ok: true, campaignId: rec['Campaign ID'], status: 'Draft' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_sendTestEmail(userEmail, payload) {
  try {
    const actor = await ecRequireActor(userEmail);
    const bad = ecValidatePayload(payload, true);
    if (bad) return { ok: false, error: bad };
    const c = {
      subject: String(payload.subject || '').trim(),
      headline: String(payload.headline || '').trim(),
      greeting: String(payload.greeting || '').trim(),
      bodyHtml: String(payload.bodyHtml || ''),
      signoff: String(payload.signoff || '').trim()
    };
    const [admins, agents] = await Promise.all([getCachedAdminAccounts(), getCachedAgentsAccounts()]);
    const me = admins.concat(agents).find(a => String(a.email || '').trim().toLowerCase() === actor.email);
    const name = (me && me.name) || actor.email;
    const html = ecBuildEmailHtml(c, name);
    const plain = ecHtmlToPlain(html);
    const res = await callBuyerPortalWebApp('sendBridgeEmailBatch', {
      replyTo: actor.email,
      messages: [{ to: actor.email, subject: '[TEST] ' + c.subject, html, plain }]
    });
    if (!res || !res.ok) return { ok: false, error: (res && res.error) || 'Failed to send test email.' };
    return { ok: true, sentTo: actor.email };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_sendCampaign(userEmail, payload, token) {
  try {
    const actor = await ecRequireActor(userEmail);
    const bad = ecValidatePayload(payload, true);
    if (bad) return { ok: false, error: bad };
    let buyerAdmin = actor.isAdmin;
    if (token && ['buyers', 'landing'].includes(String(payload.recipientMode || ''))) {
      buyerAdmin = verifySession(token).role === 'admin';
    }
    const recipients = await ecResolveRecipients(payload.recipientMode, payload.recipientValue, userEmail, buyerAdmin);
    if (!recipients.length) return { ok: false, error: 'No valid recipients matched that audience. Nothing was sent.' };

    const rec = ecBuildCampaignRecord(userEmail, Object.assign({}, payload, {
      status: 'Sending',
      recipientCount: recipients.length
    }));
    await ecUpsertCampaign(rec);

    const c = {
      subject: rec.Subject,
      headline: rec.Headline,
      greeting: rec.Greeting,
      bodyHtml: rec['Body HTML'],
      signoff: rec.Signoff
    };
    const messages = recipients.map(r => {
      const html = ecBuildEmailHtml(c, r.name || r.email);
      return { to: r.email, displayName: r.name || '', subject: c.subject, html, plain: ecHtmlToPlain(html) };
    });

    const bridgeRes = await callBuyerPortalWebApp('sendBridgeEmailBatch', { replyTo: actor.email, messages });
    if (!bridgeRes || !bridgeRes.ok) {
      rec.Status = 'Failed';
      await ecUpsertCampaign(rec).catch(() => {});
      return { ok: false, error: (bridgeRes && bridgeRes.error) || 'Failed to send email campaign via bridge.' };
    }

    const results = Array.isArray(bridgeRes.results) ? bridgeRes.results : messages.map(m => ({ to: m.to, ok: true }));
    let sent = 0;
    let failed = 0;
    const nowIso = new Date().toISOString();
    const logRows = results.map((res, idx) => {
      if (res.ok) sent++; else failed++;
      return {
        _sheet_row: Date.now() + idx,
        Timestamp: nowIso,
        'Campaign ID': rec['Campaign ID'],
        Email: res.to || (messages[idx] && messages[idx].to) || '',
        'Display Name': (messages[idx] && messages[idx].displayName) || '',
        Status: res.ok ? 'Sent' : 'Failed',
        Error: res.error || '',
        'Tracking ID': '',
        'Opened At': '',
        'Open Count': '0',
        'Last Opened At': ''
      };
    });
    if (logRows.length) {
      await sbFetch('Email Send Log', { method: 'POST', body: logRows }).catch(() => {});
    }

    rec.Status = failed === 0 ? 'Sent' : (sent > 0 ? 'Partially Sent' : 'Failed');
    rec['Sent At'] = nowIso;
    rec['Success Count'] = String(sent);
    rec['Failure Count'] = String(failed);
    await ecUpsertCampaign(rec);

    return { ok: true, campaignId: rec['Campaign ID'], status: rec.Status, total: recipients.length, sent, failed };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_scheduleCampaign(userEmail, payload, scheduledForIso) {
  try {
    await ecRequireActor(userEmail);
    const bad = ecValidatePayload(payload, true);
    if (bad) return { ok: false, error: bad };
    const when = new Date(scheduledForIso);
    if (isNaN(when.getTime())) return { ok: false, error: 'Please choose a valid send date/time.' };
    if (when.getTime() <= Date.now() + 60000) return { ok: false, error: 'Please choose a time at least a minute in the future.' };
    const rec = ecBuildCampaignRecord(userEmail, Object.assign({}, payload, {
      status: 'Scheduled',
      scheduledFor: when.toISOString()
    }));
    await ecUpsertCampaign(rec);
    return { ok: true, campaignId: rec['Campaign ID'], scheduledFor: when.toISOString(), warning: '' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_cancelSchedule(userEmail, campaignId) {
  try {
    const actor = await ecRequireActor(userEmail);
    const id = String(campaignId || '').trim();
    const rows = await sbSelectAll('Email Campaigns', `select=*&Campaign ID=eq.${encodeURIComponent(id)}`);
    const row = rows[0];
    if (!row) return { ok: false, error: 'That email could not be found.' };
    if (String(row.Status || '') !== 'Scheduled') return { ok: false, error: 'Only a scheduled email can be canceled.' };
    if (String(row['Created By'] || '').trim().toLowerCase() !== actor.email) return { ok: false, error: 'That email could not be found.' };
    await sbFetch(`Email%20Campaigns?Campaign%20ID=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { Status: 'Draft', 'Scheduled For': '', db_updated_at: new Date().toISOString() }
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_deleteCampaigns(userEmail, ids) {
  try {
    const actor = await ecRequireActor(userEmail);
    if (!Array.isArray(ids) || !ids.length) return { ok: false, error: 'Nothing selected.' };
    const rows = await sbSelectAll('Email Campaigns', 'select=Campaign ID,Created By,Status');
    const deletable = rows
      .filter(r => ids.includes(String(r['Campaign ID'] || '').trim()) &&
        String(r['Created By'] || '').trim().toLowerCase() === actor.email &&
        ['Draft', 'Sent', 'Partially Sent', 'Failed'].includes(String(r.Status || '')))
      .map(r => String(r['Campaign ID']).trim());

    for (const id of deletable) {
      await sbFetch(`Email%20Open%20Log?Campaign%20ID=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      await sbFetch(`Email%20Send%20Log?Campaign%20ID=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
      await sbFetch(`Email%20Campaigns?Campaign%20ID=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    return { ok: true, deleted: deletable.length };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function ec_getCampaignLog(userEmail, campaignId) {
  try {
    const actor = await ecRequireActor(userEmail);
    const id = String(campaignId || '').trim();
    const campaigns = await sbSelectAll('Email Campaigns', `select=Campaign ID,Created By&Campaign ID=eq.${encodeURIComponent(id)}`);
    if (!campaigns[0] || String(campaigns[0]['Created By'] || '').trim().toLowerCase() !== actor.email) {
      return { ok: false, error: 'That email could not be found.' };
    }
    const logs = await sbSelectAll('Email Send Log', `select=*&Campaign ID=eq.${encodeURIComponent(id)}&order=_sheet_row.desc`);
    const mapped = logs.map(r => ({
      timestamp: String(r.Timestamp || ''),
      email: String(r.Email || ''),
      displayName: String(r['Display Name'] || ''),
      status: String(r.Status || ''),
      error: String(r.Error || ''),
      openedAt: String(r['Opened At'] || ''),
      openCount: Number(r['Open Count']) || 0,
      lastOpenedAt: String(r['Last Opened At'] || '')
    }));
    return { ok: true, log: mapped };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function loadFbPageAccessMap() {
  return memoRead('fbPageAccess:all', 60000, async () => {
    try {
      const rows = await sbSelectAll('FB_Page_Access', 'select=page_id,page_name,assigned_agents,updated_at,updated_by');
      const map = new Map();
      (rows || []).forEach(r => {
        const id = String((r && r.page_id) || '').trim();
        if (!id) return;
        let arr = r.assigned_agents;
        if (typeof arr === 'string') {
          try { arr = JSON.parse(arr); } catch (ignore) { arr = []; }
        }
        const emails = Array.isArray(arr)
          ? arr.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
          : [];
        map.set(id, {
          page_id: id,
          page_name: String(r.page_name || '').trim(),
          assigned_agents: Array.from(new Set(emails)),
          updated_at: String(r.updated_at || ''),
          updated_by: String(r.updated_by || '')
        });
      });
      return { ok: true, missingTable: false, map };
    } catch (err) {
      const msg = String((err && err.message) || err || '');
      if (/PGRST205|42P01|does not exist|Could not find the table/i.test(msg)) {
        return { ok: false, missingTable: true, map: new Map() };
      }
      return { ok: false, missingTable: false, map: new Map() };
    }
  });
}

function computeFbTokenFingerprint_(accessToken) {
  const tok = String(accessToken || '').trim();
  if (!tok) return '';
  return crypto.createHash('sha256').update(tok).digest('hex').slice(0, 16);
}

async function loadAllFacebookPages() {
  return memoRead('fbPages:all', 60000, async () => {
    const defaultVersion = String(process.env.FACEBOOK_API_VERSION || 'v26.0').trim() || 'v26.0';
    const byId = new Map();

    // 1. Optional env fallback
    try {
      const raw = String(process.env.FACEBOOK_PAGES_JSON || '').trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed.forEach(p => {
            const id = String((p && p.id) || '').trim();
            if (!/^\d+$/.test(id) || !p.name) return;
            byId.set(id, {
              id,
              name: String(p.name).trim(),
              version: String(p.version || defaultVersion).trim() || defaultVersion,
              accessToken: String(p.messengerToken || p.accessToken || '').trim(),
              agentEmails: Array.isArray(p.agentEmails)
                ? p.agentEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
                : [],
              verifiedAt: String(p.verifiedAt || ''),
              connectedAt: String(p.connectedAt || p.verifiedAt || '')
            });
          });
        }
      }
    } catch (ignore) {}

    // 2. UI-managed Pages persisted in existing Facebook_Post_Log table + dedicated FB_Page_Access table
    const [rows, accessState] = await Promise.all([
      sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.asc').catch(() => []),
      loadFbPageAccessMap()
    ]);
    rows.forEach(r => {
      try {
        const cfg = JSON.parse(r.submission || '{}');
        if (!cfg || cfg.__type !== 'facebook-page-config') return;
        const id = String(cfg.id || '').trim();
        if (!/^\d+$/.test(id) || !cfg.name) return;
        const tok = String(cfg.accessToken || '').trim();
        const fp = computeFbTokenFingerprint_(tok);
        const storedFp = String(cfg.tokenFingerprint || '').trim();
        const sameToken = !storedFp || (fp && storedFp === fp);
        const rawExp = sameToken ? String(cfg.expiresAt || '').trim() : '';
        const rawExpStatus = sameToken ? String(cfg.expiryStatus || '').trim() : '';
        const normExpStatus = rawExpStatus || (rawExp === 'Never' ? 'NO_SCHEDULED_EXPIRY' : (rawExp ? 'TIMESTAMP' : ''));
        const normExpiresAt = normExpStatus === 'TIMESTAMP' && rawExp && rawExp !== 'Never' ? rawExp : '';
        byId.set(id, {
          id,
          name: String(cfg.name).trim(),
          version: String(cfg.version || defaultVersion).trim() || defaultVersion,
          accessToken: tok,
          tokenFingerprint: fp,
          status: String(cfg.status || 'active').trim().toLowerCase() === 'inactive' ? 'inactive' : 'active',
          agentEmails: Array.isArray(cfg.agentEmails)
            ? cfg.agentEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
            : [],
          verifiedAt: String(cfg.verifiedAt || ''),
          connectedAt: String(cfg.connectedAt || cfg.verifiedAt || ''),
          classification: String(cfg.classification || ''),
          tokenStatus: String(cfg.tokenStatus || ''),
          tokenHealth: String(cfg.tokenHealth || ''),
          permissionsOk: cfg.permissionsOk !== undefined ? Boolean(cfg.permissionsOk) : Boolean(tok),
          webhookStatus: String(cfg.webhookStatus || ''),
          readiness: String(cfg.readiness || ''),
          readyForAutoCapture: Boolean(cfg.readyForAutoCapture),
          errorCode: Number(cfg.errorCode || 0),
          errorSubcode: Number(cfg.errorSubcode || 0),
          expiryStatus: normExpStatus,
          expiresAt: normExpiresAt,
          issuedAt: sameToken ? String(cfg.issuedAt || '') : '',
          dataAccessExpiresAt: sameToken ? String(cfg.dataAccessExpiresAt || '') : '',
          debugError: sameToken ? String(cfg.debugError || '') : '',
          scopes: Array.isArray(cfg.scopes) ? cfg.scopes.slice() : [],
          lastVerifiedAt: String(cfg.lastVerifiedAt || cfg.verifiedAt || ''),
          failureReason: String(cfg.failureReason || ''),
          _sheet_row: r._sheet_row
        });
      } catch (ignore) {}
    });

    // Enforce FB_Page_Access when an entry exists for a page (legacy fallback otherwise)
    if (accessState && accessState.map && accessState.map.size) {
      byId.forEach((p, id) => {
        const entry = accessState.map.get(id);
        if (entry) {
          p.agentEmails = entry.assigned_agents.slice();
        }
      });
    }

    return Array.from(byId.values());
  });
}

async function getBulkPageAccessMatrix(token) {
  try {
    const session = verifySession(token);
    if (session.role !== 'admin') throw new Error('Only admins can manage FB Page access.');
    const [pages, agents, accessState] = await Promise.all([
      loadAllFacebookPages(),
      getCachedAgentsAccounts(),
      loadFbPageAccessMap()
    ]);
    const activeAgents = (agents || [])
      .filter(a => String(a.email || '').trim())
      .map(a => ({
        name: String(a.name || '').trim(),
        email: String(a.email || '').trim().toLowerCase(),
        team: String(a.team || '').trim(),
        status: String(a.status || '').trim()
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      ok: true,
      tableReady: !(accessState && accessState.missingTable),
      pages: pages.map(p => ({
        id: p.id,
        name: p.name,
        status: p.status || 'active',
        agentEmails: Array.isArray(p.agentEmails) ? p.agentEmails : []
      })),
      agents: activeAgents
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function saveBulkPageAccessMatrix(token, assignments) {
  try {
    const session = verifySession(token);
    if (session.role !== 'admin') throw new Error('Only admins can manage FB Page access.');
    const allPages = await loadAllFacebookPages();
    const nameById = new Map(allPages.map(p => [String(p.id), p.name]));

    let list = [];
    if (Array.isArray(assignments)) {
      list = assignments;
    } else if (assignments && typeof assignments === 'object') {
      list = Object.keys(assignments).map(pageId => ({
        pageId,
        pageName: nameById.get(String(pageId)) || '',
        agentEmails: assignments[pageId]
      }));
    }

    const nowIso = new Date().toISOString();
    const updatedBy = String(session.email || '').trim().toLowerCase();
    const rows = [];
    list.forEach(item => {
      const pid = String((item && (item.pageId || item.page_id)) || '').trim();
      if (!pid) return;
      const rawEmails = Array.isArray(item.agentEmails || item.assigned_agents)
        ? (item.agentEmails || item.assigned_agents)
        : [];
      const uniqueEmails = Array.from(new Set(
        rawEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
      ));
      rows.push({
        page_id: pid,
        page_name: String((item && (item.pageName || item.page_name)) || nameById.get(pid) || '').trim(),
        assigned_agents: uniqueEmails,
        updated_at: nowIso,
        updated_by: updatedBy
      });
    });

    if (!rows.length) return { ok: true, count: 0, bridgeSynced: true };

    try {
      await sbFetch('FB_Page_Access?on_conflict=page_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: rows
      });
    } catch (sbErr) {
      const msg = String((sbErr && sbErr.message) || sbErr || '');
      if (/PGRST205|42P01|does not exist|Could not find the table/i.test(msg)) {
        throw new Error('Supabase table FB_Page_Access does not exist yet. Run supabase_schema_parity.sql in Supabase SQL Editor first.');
      }
      throw sbErr;
    }

    invalidateMemo('fbPageAccess:');
    invalidateMemo('fbPages:');

    const bridgeRes = await callBuyerPortalWebApp('upsertFbPageAccess', {
      backupSpreadsheetId: backupSheetId(),
      rows
    }).catch(err => ({ ok: false, error: String((err && err.message) || err) }));

    return {
      ok: true,
      count: rows.length,
      bridgeSynced: !!(bridgeRes && bridgeRes.ok),
      bridgeError: bridgeRes && !bridgeRes.ok ? (bridgeRes.error || 'Bridge sync failed') : ''
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function saveAgentPageAccess(token, agentEmail, selectedPageIds) {
  try {
    const session = verifySession(token);
    if (session.role !== 'admin') throw new Error('Only admins can manage FB Page access.');
    const email = String(agentEmail || '').trim().toLowerCase();
    if (!email) throw new Error('Agent email is required.');
    const selectedSet = new Set(
      (Array.isArray(selectedPageIds) ? selectedPageIds : [])
        .map(id => String(id || '').trim())
        .filter(Boolean)
    );
    const allPages = await loadAllFacebookPages();
    const assignments = allPages.map(p => {
      const current = new Set(
        (Array.isArray(p.agentEmails) ? p.agentEmails : [])
          .map(e => String(e || '').trim().toLowerCase())
          .filter(Boolean)
      );
      if (selectedSet.has(String(p.id))) current.add(email);
      else current.delete(email);
      return {
        pageId: p.id,
        pageName: p.name,
        agentEmails: Array.from(current)
      };
    });
    const res = await saveBulkPageAccessMatrix(token, assignments);
    if (!res || !res.ok) return res;
    return Object.assign({}, res, { agentEmail: email, selectedCount: selectedSet.size });
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getPostWorkspace(token) {
  const session = verifySession(token);
  const admin = session.role === 'admin';
  const postPromise = admin
    ? sbFetch('Facebook_Post_Log?select=submission,_sheet_row&submission=not.like.*%22__type%22*&order=_sheet_row.desc&limit=200').catch(() => [])
    : sbFetch(
        `Facebook_Post_Log?select=submission,_sheet_row&submission=not.like.*%22__type%22*&submission=ilike.*${encodeURIComponent(session.email)}*&order=_sheet_row.desc&limit=200`
      ).catch(() => []);
  const [postRows, admins, agents, allPages] = await Promise.all([
    postPromise,
    getCachedAdminAccounts(),
    getCachedAgentsAccounts(),
    loadAllFacebookPages()
  ]);

  const nameByEmail = {};
  const roleByEmail = {};
  agents.forEach(a => {
    const em = String(a.email || '').trim().toLowerCase();
    if (!em) return;
    nameByEmail[em] = String(a.name || '').trim();
    roleByEmail[em] = 'Agent';
  });
  admins.forEach(a => {
    const em = String(a.email || '').trim().toLowerCase();
    if (!em) return;
    nameByEmail[em] = String(a.name || '').trim();
    roleByEmail[em] = 'Admin';
  });

  const history = [];
  postRows.forEach(r => {
    try {
      let job = r.submission;
      if (job == null || (typeof job === 'string' && !job.trim())) return;
      for (let d = 0; d < 3 && typeof job === 'string'; d++) {
        job = JSON.parse(job);
      }
      if (!job || typeof job !== 'object' || Array.isArray(job) || job.archivedAt || job.__type) return;
      const hasJobData = Boolean(
        job.key ||
        job.email ||
        job.createdAt ||
        job.message ||
        (Array.isArray(job.results) && job.results.length > 0)
      );
      if (!hasJobData) return;

      const jobEmail = String(job.email || '').trim().toLowerCase();
      if (admin || jobEmail === session.email) {
        job.publisherName = job.publisherName || nameByEmail[jobEmail] || job.email || 'Unknown account';
        job.publisherRole = job.publisherRole || roleByEmail[jobEmail] || '';
        if (!Array.isArray(job.results)) job.results = [];
        history.push(job);
      }
    } catch (ignore) {}
  });

  const pages = allPages
    .filter(p => p && p.id && p.name && (admin || p.agentEmails.includes(session.email)))
    .map(p => {
      const out = { id: String(p.id), name: String(p.name) };
      if (admin) {
        out.agentEmails = p.agentEmails || [];
        out.version = p.version || '';
        out.verifiedAt = p.verifiedAt || '';
        out.connectedAt = p.connectedAt || p.verifiedAt || '';
      }
      return out;
    });

  const activeAgents = admin
    ? agents
        .filter(a => String(a.status || 'active').trim().toLowerCase() === 'active' && String(a.name || '').trim() && String(a.email || '').trim())
        .map(a => ({ name: String(a.name).trim(), email: String(a.email).trim().toLowerCase() }))
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];

  return {
    ok: true,
    admin,
    version: String(process.env.FACEBOOK_API_VERSION || (allPages[0] && allPages[0].version) || 'v26.0'),
    pages,
    agents: activeAgents,
    history
  };
}

async function getFacebookPagePicture(token, pageId) {
  try {
    const { page } = await inboxGetPageForUser(token, pageId);
    let url = '';
    let lastError = null;
    try {
      const body = await inboxGraph(page, `${page.id}/picture?redirect=false&type=normal`);
      url = String((body && body.data && body.data.url) || '');
    } catch (err) {
      lastError = err;
    }
    if (!url) {
      try {
        const body = await inboxGraph(page, `${page.id}?fields=picture.type(large)`);
        url = String((body && body.picture && body.picture.data && body.picture.data.url) || '');
      } catch (err) {
        lastError = err;
      }
    }
    if (!url && lastError) throw lastError;
    if (!/^https:\/\/[^\s]+$/i.test(url) || /[?&]access_token=/i.test(url)) {
      return { ok: true, picture: '', imageData: '' };
    }
    let imageData = '';
    if (/^https:\/\/[^/]*(?:\.fbcdn\.net|\.facebook\.com)\//i.test(url)) {
      try {
        const imgRes = await fetch(url);
        const mime = String(imgRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (imgRes.ok && /^image\/(png|jpeg|gif|webp)$/.test(mime)) {
          const buf = Buffer.from(await imgRes.arrayBuffer());
          if (buf.length > 0 && buf.length <= 524288) {
            imageData = `data:${mime};base64,${buf.toString('base64')}`;
          }
        }
      } catch (ignore) {}
    }
    return { ok: true, picture: url, imageData };
  } catch (e) {
    const msg = String((e && e.message) || '');
    const safe = /^(This Page is not assigned|Not authorized\.|Ask an admin)/.test(msg)
      ? msg
      : 'Facebook could not return the Page photo. Check the Page connection in Manage Pages.';
    return { ok: false, error: safe };
  }
}

async function getPostAssignmentAgents(token) {
  try {
    const user = await inboxVerifyUser(token);
    if (!user.admin) return { ok: false, error: 'Only an admin can view agent assignments.' };
    const agents = await sbSelectAll('Agent_Accounts', 'select=email,name,status');
    const seen = new Set();
    const list = agents
      .filter(a => String(a.status || 'active').trim().toLowerCase() === 'active')
      .map(a => ({ name: String(a.name || '').trim(), email: String(a.email || '').trim().toLowerCase() }))
      .filter(a => {
        if (!a.name || !a.email || seen.has(a.email)) return false;
        seen.add(a.email);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return { ok: true, agents: list };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getMetaAppCredentials_() {
  return {
    appId: String(process.env.META_APP_ID || process.env.FACEBOOK_APP_ID || '').trim(),
    appSecret: String(process.env.META_APP_SECRET || process.env.FACEBOOK_APP_SECRET || '').trim(),
    parentToken: String(process.env.META_SYSTEM_USER_TOKEN || process.env.META_PARENT_USER_TOKEN || '').trim()
  };
}

function classifyMetaTokenError_(code, subcode, message, debugInfo, expectedAppId) {
  const c = Number(code || (debugInfo && debugInfo.errorCode) || 0);
  const sc = Number(subcode || (debugInfo && debugInfo.errorSubcode) || 0);
  const msg = String(message || (debugInfo && debugInfo.errorMessage) || '');
  const lower = msg.toLowerCase();

  if (debugInfo && expectedAppId && debugInfo.appId && String(debugInfo.appId) !== String(expectedAppId)) {
    return {
      classification: 'WRONG APP',
      tokenStatus: 'Invalid',
      tokenHealth: 'Invalid',
      reason: `Token belongs to Meta App ${debugInfo.appId} instead of ${expectedAppId}`
    };
  }
  if (c === 10 || c === 200 || c === 230 || /missing.*permission|pages_messaging|pages_read_engagement/.test(lower)) {
    return {
      classification: 'PERMISSION MISSING',
      tokenStatus: 'Invalid',
      tokenHealth: 'Invalid',
      reason: `Missing required Page/Messenger permissions (Graph code ${c || 200})`
    };
  }
  if (c === 100 || c === 803 || /unsupported get request|does not exist|access removed|page access/.test(lower)) {
    return {
      classification: 'PAGE ACCESS REMOVED',
      tokenStatus: 'Reconnect Required',
      tokenHealth: 'Reconnect Required',
      reason: `Page access removed or inaccessible (Graph code ${c || 100})`
    };
  }
  if (c === 190) {
    if (sc === 463 || /expired/.test(lower)) {
      return {
        classification: 'EXPIRED',
        tokenStatus: 'Expired',
        tokenHealth: 'Expired',
        reason: `Expired — reconnect required (Graph 190${sc ? '/' + sc : ''})`
      };
    }
    if (sc === 467 || /revoked|invalidated/.test(lower)) {
      return {
        classification: 'REVOKED',
        tokenStatus: 'Invalid',
        tokenHealth: 'Invalid',
        reason: `Token revoked or invalid (Graph 190/${sc || 'revoked'})`
      };
    }
    if (sc === 458 || sc === 459 || sc === 460 || sc === 464 || sc === 490) {
      return {
        classification: 'USER SESSION INVALID',
        tokenStatus: 'Reconnect Required',
        tokenHealth: 'Reconnect Required',
        reason: `User session or app authorization invalidated — reconnect required (Graph 190/${sc})`
      };
    }
    return {
      classification: 'MANUAL RECONNECT REQUIRED',
      tokenStatus: 'Reconnect Required',
      tokenHealth: 'Reconnect Required',
      reason: `Token invalid — reconnect required (Graph 190${sc ? '/' + sc : ''})`
    };
  }
  if (debugInfo && debugInfo.debugSucceeded !== false && debugInfo.isValid === false) {
    return {
      classification: 'REVOKED',
      tokenStatus: 'Invalid',
      tokenHealth: 'Invalid',
      reason: debugInfo.errorMessage || 'Token debug reported invalid'
    };
  }
  return {
    classification: 'UNKNOWN',
    tokenStatus: 'Invalid',
    tokenHealth: 'Invalid',
    reason: c ? `Graph error ${c}${sc ? '/' + sc : ''}: ${msg.slice(0, 80)}` : (msg.slice(0, 100) || 'Token verification failed')
  };
}

async function debugMetaTokenServerSide_(accessToken, version, expectedAppId) {
  const creds = getMetaAppCredentials_();
  const appId = String(expectedAppId || creds.appId || '').trim();
  const appSecret = String(creds.appSecret || '').trim();
  if (!accessToken) {
    return {
      debugSucceeded: false,
      debugError: 'Missing Page access token',
      expiryStatus: 'UNABLE_TO_VERIFY',
      expiresAt: '',
      expiresAtMs: 0,
      issuedAt: '',
      dataAccessExpiresAt: '',
      scopes: [],
      granularScopes: []
    };
  }
  const appToken = (appId && appSecret) ? `${appId}|${appSecret}` : (creds.parentToken || accessToken);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(
      `https://graph.facebook.com/${version}/debug_token?input_token=${encodeURIComponent(accessToken)}&access_token=${encodeURIComponent(appToken)}`,
      { signal: ctrl.signal }
    );
    const body = await res.json().catch(() => ({}));
    const d = body && body.data;
    if (!res.ok || !d || typeof d !== 'object' || Array.isArray(d)) {
      const errMsg = String((body && body.error && body.error.message) || `HTTP ${res.status || 0}`).replace(/(access_token|token|secret)=[^\s&]+/gi, '[redacted]');
      const errCode = Number((body && body.error && body.error.code) || 0);
      return {
        debugSucceeded: false,
        debugError: errCode ? `Graph code ${errCode}: ${errMsg.slice(0, 100)}` : errMsg.slice(0, 100),
        expiryStatus: 'UNABLE_TO_VERIFY',
        expiresAt: '',
        expiresAtMs: 0,
        issuedAt: '',
        dataAccessExpiresAt: '',
        scopes: [],
        granularScopes: []
      };
    }
    const hasExpiresProp = Object.prototype.hasOwnProperty.call(d, 'expires_at') && d.expires_at !== null && d.expires_at !== undefined;
    const expSec = hasExpiresProp ? Number(d.expires_at) : NaN;
    const issuedSec = Number(d.issued_at || 0);
    const dataExpSec = Number(d.data_access_expires_at || 0);
    let expiryStatus = 'NOT_PROVIDED';
    let expiresAt = '';
    let expiresAtMs = 0;
    if (Number.isFinite(expSec) && expSec > 0) {
      expiryStatus = 'TIMESTAMP';
      expiresAt = new Date(expSec * 1000).toISOString();
      expiresAtMs = expSec * 1000;
    } else if (Number.isFinite(expSec) && expSec === 0) {
      expiryStatus = 'NO_SCHEDULED_EXPIRY';
    }
    return {
      debugSucceeded: true,
      debugError: '',
      isValid: Boolean(d.is_valid),
      type: String(d.type || ''),
      appId: String(d.app_id || ''),
      userId: String(d.user_id || ''),
      profileId: String(d.profile_id || ''),
      expiryStatus,
      expiresAt,
      expiresAtMs,
      issuedAt: issuedSec > 0 ? new Date(issuedSec * 1000).toISOString() : '',
      dataAccessExpiresAt: dataExpSec > 0 ? new Date(dataExpSec * 1000).toISOString() : '',
      scopes: Array.isArray(d.scopes) ? d.scopes.slice() : [],
      granularScopes: Array.isArray(d.granular_scopes) ? d.granular_scopes : [],
      errorCode: Number((d.error && d.error.code) || 0),
      errorSubcode: Number((d.error && d.error.subcode) || 0),
      errorMessage: String((d.error && d.error.message) || '').replace(/(access_token|token|secret)=[^\s&]+/gi, '[redacted]')
    };
  } catch (e) {
    return {
      debugSucceeded: false,
      debugError: String((e && e.message) || 'Token inspection timed out').slice(0, 100),
      expiryStatus: 'UNABLE_TO_VERIFY',
      expiresAt: '',
      expiresAtMs: 0,
      issuedAt: '',
      dataAccessExpiresAt: '',
      scopes: [],
      granularScopes: []
    };
  } finally {
    clearTimeout(timer);
  }
}

async function verifyFacebookPageReadiness_(page, opts = {}) {
  const id = String((page && page.id) || '').trim();
  const version = String((page && page.version) || process.env.FACEBOOK_API_VERSION || 'v26.0').trim() || 'v26.0';
  const accessToken = String((page && page.accessToken) || '').trim();
  const isActive = String((page && page.status) || 'active').trim().toLowerCase() !== 'inactive';
  const autoSubscribe = opts.autoSubscribe !== false;
  const creds = getMetaAppCredentials_();
  const nowIso = new Date().toISOString();

  if (!accessToken) {
    return {
      classification: 'MANUAL RECONNECT REQUIRED',
      tokenStatus: 'Reconnect Required',
      tokenHealth: 'Reconnect Required',
      permissionsOk: false,
      webhookStatus: 'Not Checked',
      readiness: isActive ? 'Reconnect Required' : 'Inactive',
      readyForAutoCapture: false,
      errorCode: 0,
      errorSubcode: 0,
      expiresAt: '',
      scopes: [],
      lastVerifiedAt: nowIso,
      failureReason: 'Missing Page access token — reconnect required'
    };
  }

  const graphCall = async (path, method = 'GET') => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${path}`, {
        method,
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: ctrl.signal
      });
      const body = await res.json().catch(() => ({}));
      return { ok: res.ok && !body.error, status: res.status, body };
    } catch (e) {
      return { ok: false, status: 0, body: { error: { message: e && e.message } } };
    } finally {
      clearTimeout(timer);
    }
  };

  const [pageCheck, debugInfo] = await Promise.all([
    graphCall(`${encodeURIComponent(id)}?fields=id,name`),
    debugMetaTokenServerSide_(accessToken, version, creds.appId)
  ]);

  if (debugInfo && debugInfo.debugSucceeded !== false && creds.appId && debugInfo.appId && String(debugInfo.appId) !== String(creds.appId)) {
    const classified = classifyMetaTokenError_(0, 0, '', debugInfo, creds.appId);
    return {
      classification: classified.classification,
      tokenStatus: classified.tokenStatus,
      tokenHealth: classified.tokenHealth,
      permissionsOk: false,
      webhookStatus: 'Not Checked',
      readiness: classified.tokenStatus,
      readyForAutoCapture: false,
      errorCode: debugInfo.errorCode || 0,
      errorSubcode: debugInfo.errorSubcode || 0,
      expiresAt: debugInfo.expiresAt || '',
      scopes: debugInfo.scopes || [],
      lastVerifiedAt: nowIso,
      failureReason: classified.reason
    };
  }

  if (!pageCheck.ok || String(pageCheck.body && pageCheck.body.id) !== id) {
    const errObj = (pageCheck.body && pageCheck.body.error) || {};
    const classified = classifyMetaTokenError_(
      errObj.code,
      errObj.error_subcode,
      errObj.message,
      debugInfo,
      creds.appId
    );
    return {
      classification: classified.classification,
      tokenStatus: classified.tokenStatus,
      tokenHealth: classified.tokenHealth,
      permissionsOk: classified.classification !== 'PERMISSION MISSING',
      webhookStatus: 'Not Checked',
      readiness: classified.tokenStatus,
      readyForAutoCapture: false,
      errorCode: Number(errObj.code || (debugInfo && debugInfo.errorCode) || 0),
      errorSubcode: Number(errObj.error_subcode || (debugInfo && debugInfo.errorSubcode) || 0),
      expiresAt: (debugInfo && debugInfo.expiresAt) || '',
      scopes: (debugInfo && debugInfo.scopes) || [],
      lastVerifiedAt: nowIso,
      failureReason: classified.reason
    };
  }

  if (debugInfo && debugInfo.debugSucceeded !== false && debugInfo.isValid === false) {
    const classified = classifyMetaTokenError_(debugInfo.errorCode, debugInfo.errorSubcode, debugInfo.errorMessage, debugInfo, creds.appId);
    return {
      classification: classified.classification,
      tokenStatus: classified.tokenStatus,
      tokenHealth: classified.tokenHealth,
      permissionsOk: false,
      webhookStatus: 'Not Checked',
      readiness: classified.tokenStatus,
      readyForAutoCapture: false,
      errorCode: debugInfo.errorCode || 0,
      errorSubcode: debugInfo.errorSubcode || 0,
      expiresAt: debugInfo.expiresAt || '',
      scopes: debugInfo.scopes || [],
      lastVerifiedAt: nowIso,
      failureReason: classified.reason
    };
  }

  let subCheck = await graphCall(`${encodeURIComponent(id)}/subscribed_apps`);
  let permissionsOk = true;
  let webhookStatus = 'Not Subscribed';
  let failureReason = '';
  let errorCode = 0;
  let errorSubcode = 0;

  const hasMessagesSub = (body) => Array.isArray(body && body.data) && body.data.some(app =>
    !Array.isArray(app.subscribed_fields) || app.subscribed_fields.length === 0 || app.subscribed_fields.includes('messages')
  );

  if (!subCheck.ok) {
    const subErr = (subCheck.body && subCheck.body.error) || {};
    errorCode = Number(subErr.code || 0);
    errorSubcode = Number(subErr.error_subcode || 0);
    if (errorCode === 10 || errorCode === 200 || errorCode === 230) {
      permissionsOk = false;
      failureReason = `Missing pages_manage_metadata / pages_messaging (Graph code ${errorCode})`;
    } else {
      failureReason = `Webhook check failed (Graph code ${errorCode || subCheck.status})`;
    }
  } else if (hasMessagesSub(subCheck.body)) {
    webhookStatus = 'Subscribed';
  } else if (autoSubscribe && isActive) {
    const postSub = await graphCall(`${encodeURIComponent(id)}/subscribed_apps?subscribed_fields=messages`, 'POST');
    if (postSub.ok && postSub.body && postSub.body.success) {
      webhookStatus = 'Subscribed';
    } else {
      const pErr = (postSub.body && postSub.body.error) || {};
      const pCode = Number(pErr.code || 0);
      if (pCode === 10 || pCode === 200) permissionsOk = false;
      failureReason = pCode
        ? `Subscribe failed (Graph code ${pCode}): ${String(pErr.message || '').slice(0, 80)}`
        : 'App not subscribed to Page';
    }
  } else {
    failureReason = 'App not subscribed to Page';
  }

  // Also verify Messenger conversation API access when token + webhook are OK
  if (permissionsOk && opts.checkConversations !== false && isActive) {
    const convCheck = await graphCall(`${encodeURIComponent(id)}/conversations?platform=messenger&limit=1&fields=id`);
    if (!convCheck.ok) {
      const cErr = (convCheck.body && convCheck.body.error) || {};
      errorCode = Number(cErr.code || errorCode || 0);
      errorSubcode = Number(cErr.error_subcode || errorSubcode || 0);
      if (errorCode === 10 || errorCode === 200 || errorCode === 230 || errorCode === 190) {
        permissionsOk = false;
        failureReason = `Messenger conversation access denied (Graph code ${errorCode}${errorSubcode ? '/' + errorSubcode : ''})`;
      }
    }
  }

  const expiringSoon = Boolean(debugInfo && debugInfo.expiresAtMs > 0 && (debugInfo.expiresAtMs - Date.now()) < (7 * 86400 * 1000));
  const tokenHealth = expiringSoon ? 'Expiring Soon' : 'Valid';
  const classification = permissionsOk ? 'VALID' : 'PERMISSION MISSING';
  const readyForAutoCapture = isActive && permissionsOk && webhookStatus === 'Subscribed';
  const readiness = !isActive ? 'Inactive'
    : !permissionsOk ? 'Permissions Missing'
    : webhookStatus !== 'Subscribed' ? 'Not Subscribed'
    : 'Ready for Auto-Capture';

  return {
    classification,
    tokenStatus: 'Valid',
    tokenHealth,
    permissionsOk,
    webhookStatus,
    readiness,
    readyForAutoCapture,
    errorCode,
    errorSubcode,
    expiryStatus: (debugInfo && debugInfo.expiryStatus) || 'UNABLE_TO_VERIFY',
    expiresAt: (debugInfo && debugInfo.expiresAt) || '',
    issuedAt: (debugInfo && debugInfo.issuedAt) || '',
    dataAccessExpiresAt: (debugInfo && debugInfo.dataAccessExpiresAt) || '',
    debugError: (debugInfo && debugInfo.debugError) || '',
    scopes: (debugInfo && debugInfo.scopes) || [],
    lastVerifiedAt: nowIso,
    failureReason: readyForAutoCapture ? '' : failureReason,
    resolvedName: String((pageCheck.body && pageCheck.body.name) || '')
  };
}

async function syncFbPageAccessRow_(pageId, pageName, updatedBy) {
  try {
    const accessState = await loadFbPageAccessMap();
    if (accessState && accessState.missingTable) return;
    const prev = accessState && accessState.map ? accessState.map.get(pageId) : null;
    const nowIso = new Date().toISOString();
    const row = {
      page_id: pageId,
      page_name: pageName,
      assigned_agents: prev ? prev.assigned_agents : [],
      updated_at: nowIso,
      updated_by: String(updatedBy || '').trim().toLowerCase()
    };
    await sbFetch('FB_Page_Access?on_conflict=page_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [row]
    });
    invalidateMemo('fbPageAccess:');
  } catch (ignore) {}
}

function verifyItRoleForFbPages_(token) {
  const session = verifySession(token);
  if (session.role !== 'it') return null;
  return { email: String(session.email || '').trim().toLowerCase(), role: 'it' };
}

function buildFbPageReadinessMeta_(readiness, fallbackPrev, currentFingerprint) {
  const r = readiness || {};
  const fp = String(currentFingerprint || (fallbackPrev && fallbackPrev.tokenFingerprint) || '').trim();
  const prevFp = String((fallbackPrev && fallbackPrev.tokenFingerprint) || '').trim();
  const sameToken = Boolean(fallbackPrev && (!prevFp || (fp && prevFp === fp)));
  const isValid = String(r.classification || '').toUpperCase() === 'VALID';
  const curExpStatus = String(r.expiryStatus || '').trim();
  const prevExpStatus = sameToken && fallbackPrev ? String(fallbackPrev.expiryStatus || '').trim() : '';
  const hasVerifiedPrevExp = isValid && sameToken && (prevExpStatus === 'TIMESTAMP' || prevExpStatus === 'NO_SCHEDULED_EXPIRY' || prevExpStatus === 'NOT_PROVIDED');
  const usePrevExp = hasVerifiedPrevExp && (!curExpStatus || curExpStatus === 'UNABLE_TO_VERIFY');
  const finalExpStatus = usePrevExp ? prevExpStatus : (curExpStatus || (r.expiresAt ? 'TIMESTAMP' : 'UNABLE_TO_VERIFY'));
  const finalExpiresAt = usePrevExp
    ? String(fallbackPrev.expiresAt || '')
    : (finalExpStatus === 'TIMESTAMP' ? String(r.expiresAt || '') : '');
  const finalIssuedAt = String(r.issuedAt || (sameToken && fallbackPrev && fallbackPrev.issuedAt) || '');
  const finalDataAccessExp = String(r.dataAccessExpiresAt || (sameToken && fallbackPrev && fallbackPrev.dataAccessExpiresAt) || '');
  return {
    tokenFingerprint: fp,
    classification: String(r.classification || ''),
    tokenStatus: String(r.tokenStatus || ''),
    tokenHealth: String(r.tokenHealth || r.tokenStatus || ''),
    permissionsOk: r.permissionsOk !== false,
    webhookStatus: String(r.webhookStatus || 'Not Checked'),
    readiness: String(r.readiness || ''),
    readyForAutoCapture: Boolean(r.readyForAutoCapture),
    errorCode: Number(r.errorCode || 0),
    errorSubcode: Number(r.errorSubcode || 0),
    expiryStatus: finalExpStatus,
    expiresAt: finalExpiresAt,
    issuedAt: finalIssuedAt,
    dataAccessExpiresAt: finalDataAccessExp,
    debugError: usePrevExp ? '' : String(r.debugError || ''),
    scopes: Array.isArray(r.scopes) ? r.scopes.slice() : [],
    lastVerifiedAt: String(r.lastVerifiedAt || new Date().toISOString()),
    failureReason: String(r.failureReason || '')
  };
}

async function persistFbPageReadinessMetadata_(pageRow, readiness) {
  if (!pageRow || !pageRow._sheet_row || !pageRow.id) return;
  const fp = computeFbTokenFingerprint_(pageRow.accessToken);
  const meta = buildFbPageReadinessMeta_(readiness, pageRow, fp);
  const nowIso = meta.lastVerifiedAt || new Date().toISOString();
  const cfgObj = {
    __type: 'facebook-page-config',
    archivedAt: '__config__',
    id: String(pageRow.id),
    name: String(pageRow.name || ''),
    accessToken: String(pageRow.accessToken || ''),
    version: String(pageRow.version || 'v26.0'),
    status: String(pageRow.status || 'active'),
    agentEmails: Array.isArray(pageRow.agentEmails) ? pageRow.agentEmails.slice() : [],
    verifiedAt: nowIso,
    connectedAt: String(pageRow.connectedAt || pageRow.verifiedAt || nowIso),
    ...meta
  };
  await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(pageRow._sheet_row))}`, {
    method: 'PATCH',
    body: { submission: JSON.stringify(cfgObj), db_updated_at: nowIso }
  });
  invalidateMemo('fbPages:');
}

async function connectFacebookPage(token, data) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const input = data || {};
    const id = String(input.id || '').trim();
    const inputName = String(input.name || '').trim();
    const status = String(input.status || 'active').trim().toLowerCase() === 'inactive' ? 'inactive' : 'active';
    let accessToken = String(input.accessToken || '').trim();
    const version = String(input.version || 'v26.0').trim() || 'v26.0';
    const editingId = String(input.editingId || '').trim();
    if (editingId && editingId !== id) {
      return { ok: false, error: 'Facebook Page ID cannot change during an edit. Connect another Page instead.' };
    }

    const allPages = await loadAllFacebookPages();
    const prev = allPages.find(p => p.id === id) || null;
    if (editingId && !prev) {
      return { ok: false, error: 'Facebook Page is no longer connected. Refresh Pages.' };
    }
    if (!accessToken && prev) accessToken = String(prev.accessToken || '').trim();
    if (!/^\d{1,30}$/.test(id) || !accessToken || accessToken.length > 7000 || !/^v\d{1,2}\.\d$/.test(version)) {
      return { ok: false, error: 'Enter a valid Page ID, Page access token, and Meta API version.' };
    }

    const res = await fetch(`https://graph.facebook.com/${version}/${id}?fields=id,name`, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    let body;
    try { body = await res.json(); } catch (e) {
      return { ok: false, error: 'Unable to connect Page. Facebook could not verify this Page. Check the API version and token.' };
    }
    if (!res.ok || !body || String(body.id) !== id || !(body.name || inputName)) {
      return { ok: false, error: 'Unable to connect Page. Facebook could not verify this Page. Check the Page ID, API version, and Page token.' };
    }

    const pageName = String(body.name || inputName).trim();
    const nowIso = new Date().toISOString();
    const rawNewToken = String(input.accessToken || '').trim();
    const newFp = computeFbTokenFingerprint_(accessToken);
    const tokenReplaced = Boolean(rawNewToken) && (!prev || prev.tokenFingerprint !== newFp);
    const readiness = await verifyFacebookPageReadiness_({ id, version, accessToken, status });
    const meta = buildFbPageReadinessMeta_(readiness, tokenReplaced ? null : prev, newFp);
    const cfgObj = {
      __type: 'facebook-page-config',
      archivedAt: '__config__',
      id,
      name: pageName,
      accessToken,
      version,
      status,
      agentEmails: prev && Array.isArray(prev.agentEmails) ? prev.agentEmails : [],
      verifiedAt: meta.lastVerifiedAt || nowIso,
      connectedAt: (prev && (prev.connectedAt || prev.verifiedAt)) || nowIso,
      ...meta
    };

    if (prev && prev._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(prev._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(cfgObj), db_updated_at: nowIso }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: Date.now(), submission: JSON.stringify(cfgObj) }]
      });
    }
    await syncFbPageAccessRow_(id, pageName, user.email);
    invalidateMemo('fbPages:');

    return {
      ok: true,
      action: prev ? 'updated' : 'added',
      page: {
        id,
        name: pageName,
        status,
        version,
        hasToken: true,
        classification: meta.classification,
        tokenStatus: meta.tokenStatus,
        tokenHealth: meta.tokenHealth,
        permissionsOk: meta.permissionsOk,
        webhookStatus: meta.webhookStatus,
        readiness: meta.readiness,
        readyForAutoCapture: meta.readyForAutoCapture,
        errorCode: meta.errorCode,
        errorSubcode: meta.errorSubcode,
        expiryStatus: meta.expiryStatus,
        expiresAt: meta.expiresAt,
        issuedAt: meta.issuedAt,
        dataAccessExpiresAt: meta.dataAccessExpiresAt,
        debugError: meta.debugError,
        scopes: meta.scopes,
        lastVerifiedAt: meta.lastVerifiedAt,
        failureReason: meta.failureReason
      }
    };
  } catch (e) {
    return { ok: false, error: 'Unable to connect Page. ' + String(e.message || e) };
  }
}

async function disconnectFacebookPage(token, id) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const pageId = String(id || '').trim();
    if (!/^\d{1,30}$/.test(pageId)) return { ok: false, error: 'Invalid Facebook Page ID.' };
    const allPages = await loadAllFacebookPages();
    const target = allPages.find(p => p.id === pageId && p._sheet_row);
    if (target) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(target._sheet_row))}`, {
        method: 'DELETE'
      });
    }
    invalidateMemo('fbPages:');
    return { ok: true, id: pageId };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function saveFacebookPageAssignments(token, id, emails) {
  try {
    const user = await inboxVerifyUser(token);
    if (!user.admin) return { ok: false, error: 'Only an admin can assign Pages.' };
    if (!Array.isArray(emails)) return { ok: false, error: 'Choose the agents for this Page.' };
    const agentsRes = await getPostAssignmentAgents(token);
    if (!agentsRes.ok) return agentsRes;
    const allowed = new Set((agentsRes.agents || []).map(a => a.email));
    const cleaned = Array.from(new Set(emails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)));
    if (cleaned.some(e => !allowed.has(e))) {
      return { ok: false, error: 'An agent is no longer active. Refresh Pages.' };
    }
    const pageId = String(id || '').trim();
    const allPages = await loadAllFacebookPages();
    const target = allPages.find(p => p.id === pageId);
    if (!target) return { ok: false, error: 'Page is no longer connected.' };

    const nowIso = new Date().toISOString();
    const cfgObj = {
      __type: 'facebook-page-config',
      archivedAt: '__config__',
      id: target.id,
      name: target.name,
      accessToken: target.accessToken,
      version: target.version,
      agentEmails: cleaned,
      verifiedAt: target.verifiedAt || nowIso,
      connectedAt: target.connectedAt || target.verifiedAt || nowIso
    };
    if (target._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(target._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(cfgObj), db_updated_at: nowIso }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: Date.now(), submission: JSON.stringify(cfgObj) }]
      });
    }
    invalidateMemo('fbPages:');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function bulkImportFacebookPages(token, rawJson, versionInput) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const version = String(versionInput || process.env.FACEBOOK_API_VERSION || 'v26.0').trim() || 'v26.0';
    if (!/^v\d{1,2}\.\d$/.test(version)) {
      return { ok: false, error: 'Enter a valid Meta Graph API version (e.g. v26.0).' };
    }
    let parsed;
    try {
      parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch (e) {
      return { ok: false, error: 'Invalid JSON. Paste the full output from Meta Graph API Explorer.' };
    }
    const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.data) ? parsed.data : null);
    if (!list) return { ok: false, error: 'JSON must be an array or { "data": [...] } from me/accounts.' };

    const existing = await loadAllFacebookPages();
    const byId = new Map(existing.map(p => [p.id, p]));
    const seenBatch = new Set();
    const nowIso = new Date().toISOString();
    let imported = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const toInsert = [];
    const results = [];

    for (let i = 0; i < list.length; i++) {
      const item = list[i] || {};
      const id = String(item.id || '').trim();
      const name = String(item.name || '').trim();
      const accessToken = String(item.access_token || item.accessToken || '').trim();
      const status = String(item.status || 'active').trim().toLowerCase() === 'inactive' ? 'inactive' : 'active';
      if (!/^\d{1,30}$/.test(id) || !name || !accessToken || seenBatch.has(id)) {
        skipped++;
        results.push({
          id: id || '(missing)',
          name: name || '(invalid row)',
          action: 'Skipped',
          tokenStatus: accessToken ? 'Unchecked' : 'Missing Token',
          webhookStatus: 'Not Checked',
          readiness: 'Skipped',
          readyForAutoCapture: false,
          error: seenBatch.has(id) ? 'Duplicate page_id in batch' : 'Missing valid id, name, or access_token'
        });
        continue;
      }
      seenBatch.add(id);
      const prev = byId.get(id);
      const readiness = await verifyFacebookPageReadiness_({ id, version, accessToken, status });
      const meta = buildFbPageReadinessMeta_(readiness, null);
      const cfgObj = {
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id,
        name,
        accessToken,
        version,
        status,
        agentEmails: prev && Array.isArray(prev.agentEmails) ? prev.agentEmails : [],
        verifiedAt: meta.lastVerifiedAt || nowIso,
        connectedAt: (prev && (prev.connectedAt || prev.verifiedAt)) || nowIso,
        ...meta
      };
      try {
        if (prev && prev._sheet_row) {
          await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(prev._sheet_row))}`, {
            method: 'PATCH',
            body: { submission: JSON.stringify(cfgObj), db_updated_at: nowIso }
          });
          updated++;
        } else {
          toInsert.push({ _sheet_row: Date.now() + i, submission: JSON.stringify(cfgObj) });
          imported++;
        }
        await syncFbPageAccessRow_(id, name, user.email);
        results.push({
          id,
          name,
          action: prev ? 'Updated' : 'Added',
          tokenStatus: readiness.tokenStatus,
          webhookStatus: readiness.webhookStatus,
          readiness: readiness.readiness,
          readyForAutoCapture: readiness.readyForAutoCapture,
          error: ''
        });
      } catch (rowErr) {
        failed++;
        results.push({
          id,
          name,
          action: 'Failed',
          tokenStatus: 'Error',
          webhookStatus: 'Error',
          readiness: 'Failed',
          readyForAutoCapture: false,
          error: String((rowErr && rowErr.message) || rowErr)
        });
      }
    }

    if (toInsert.length) {
      await sbFetch('Facebook_Post_Log', { method: 'POST', body: toInsert });
    }
    invalidateMemo('fbPages:');
    return { ok: true, imported, updated, skipped, failed, results };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getFacebookPagesDirectory(token, verifyLive) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const [pages, backfillLoaded, reconcileLoaded] = await Promise.all([
      loadAllFacebookPages(),
      loadMessengerBackfillState_().catch(() => ({ state: null })),
      loadMessengerReconcileState_().catch(() => ({ state: null }))
    ]);
    const perPageStats = (backfillLoaded && backfillLoaded.state && backfillLoaded.state.perPageStats) || {};
    const cpStats = (reconcileLoaded && reconcileLoaded.state && reconcileLoaded.state.checkpoints) || {};
    const out = [];
    const summary = {
      total: pages.length,
      valid: 0,
      expiringSoon: 0,
      expired: 0,
      revoked: 0,
      permissionMissing: 0,
      wrongApp: 0,
      reconnectRequired: 0,
      unknown: 0,
      readyForAutoCapture: 0
    };
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i];
      let readiness = {
        classification: p.classification || (p.accessToken ? 'VALID' : 'MANUAL RECONNECT REQUIRED'),
        tokenStatus: p.tokenStatus || (p.accessToken ? 'Valid' : 'Reconnect Required'),
        tokenHealth: p.tokenHealth || p.tokenStatus || (p.accessToken ? 'Valid' : 'Reconnect Required'),
        permissionsOk: p.accessToken ? (p.permissionsOk !== false) : false,
        webhookStatus: p.webhookStatus || 'Not Checked',
        readiness: p.readiness || (p.accessToken ? (p.status === 'inactive' ? 'Inactive' : 'Valid') : 'Reconnect Required'),
        readyForAutoCapture: p.accessToken ? Boolean(p.readyForAutoCapture) : false,
        errorCode: Number(p.errorCode || 0),
        errorSubcode: Number(p.errorSubcode || 0),
        expiryStatus: p.expiryStatus || (p.expiresAt ? 'TIMESTAMP' : ''),
        expiresAt: p.expiresAt || '',
        issuedAt: p.issuedAt || '',
        dataAccessExpiresAt: p.dataAccessExpiresAt || '',
        debugError: p.debugError || '',
        scopes: Array.isArray(p.scopes) ? p.scopes.slice() : [],
        lastVerifiedAt: p.lastVerifiedAt || p.verifiedAt || '',
        failureReason: p.failureReason || (p.accessToken ? '' : 'Missing Page access token — reconnect required')
      };
      if (verifyLive) {
        try {
          readiness = await verifyFacebookPageReadiness_(p);
          const meta = buildFbPageReadinessMeta_(readiness, p);
          readiness = { ...readiness, ...meta };
          await persistFbPageReadinessMetadata_(p, readiness).catch(() => {});
        } catch (pageErr) {
          readiness = {
            classification: 'UNKNOWN',
            tokenStatus: 'Invalid',
            tokenHealth: 'Invalid',
            permissionsOk: false,
            webhookStatus: 'Not Checked',
            readiness: 'Invalid',
            readyForAutoCapture: false,
            errorCode: 0,
            errorSubcode: 0,
            expiresAt: '',
            scopes: [],
            lastVerifiedAt: new Date().toISOString(),
            failureReason: String((pageErr && pageErr.message) || pageErr || 'Verification failed').slice(0, 140)
          };
        }
      }
      if (readiness.classification === 'VALID') summary.valid++;
      else if (readiness.classification === 'EXPIRED') summary.expired++;
      else if (readiness.classification === 'REVOKED') summary.revoked++;
      else if (readiness.classification === 'PERMISSION MISSING') summary.permissionMissing++;
      else if (readiness.classification === 'WRONG APP') summary.wrongApp++;
      else if (readiness.classification === 'PAGE ACCESS REMOVED' || readiness.classification === 'USER SESSION INVALID' || readiness.classification === 'MANUAL RECONNECT REQUIRED') summary.reconnectRequired++;
      else summary.unknown++;
      if (readiness.tokenHealth === 'Expiring Soon') summary.expiringSoon++;
      if (readiness.readyForAutoCapture) summary.readyForAutoCapture++;

      const pStats = perPageStats[p.id] || {};
      const pCp = cpStats[p.id] || {};
      out.push({
        id: p.id,
        name: p.name,
        version: p.version || 'v26.0',
        status: p.status || 'active',
        hasToken: !!p.accessToken,
        classification: readiness.classification,
        tokenStatus: readiness.tokenStatus,
        tokenHealth: readiness.tokenHealth || readiness.tokenStatus,
        permissionsOk: !!readiness.permissionsOk,
        webhookStatus: readiness.webhookStatus,
        readiness: readiness.readiness,
        readyForAutoCapture: !!readiness.readyForAutoCapture,
        errorCode: Number(readiness.errorCode || 0),
        errorSubcode: Number(readiness.errorSubcode || 0),
        expiryStatus: readiness.expiryStatus || '',
        expiresAt: readiness.expiresAt || '',
        issuedAt: readiness.issuedAt || '',
        dataAccessExpiresAt: readiness.dataAccessExpiresAt || '',
        debugError: readiness.debugError || '',
        scopes: Array.isArray(readiness.scopes) ? readiness.scopes : [],
        lastVerifiedAt: readiness.lastVerifiedAt || p.verifiedAt || '',
        failureReason: readiness.failureReason || '',
        assignedAgentsCount: Array.isArray(p.agentEmails) ? p.agentEmails.length : 0,
        assignedAgents: Array.isArray(p.agentEmails) ? p.agentEmails.slice() : [],
        lastCaptureAt: pStats.lastCaptureAt || '',
        lastIncrementalSyncAt: pCp.lastIncrementalSyncAt || pCp.lastMessengerSyncAt || pStats.lastCaptureAt || '',
        lastAutoReconcileAt: pCp.lastAutoReconcileAt || '',
        lastRunConversationsChecked: Number(pCp.lastRunConversationsChecked != null ? pCp.lastRunConversationsChecked : (pStats.conversationsScanned || 0)),
        lastRunNewLeads: Number(pCp.lastRunNewLeads != null ? pCp.lastRunNewLeads : (pStats.leadsCreated || 0)),
        lastRunUpdatedLeads: Number(pCp.lastRunUpdatedLeads != null ? pCp.lastRunUpdatedLeads : (pStats.contactsEnriched || 0)),
        lastRunPhonesFound: Number(pCp.lastRunPhonesFound != null ? pCp.lastRunPhonesFound : (pStats.phonesCaptured || 0)),
        lastRunEmailsFound: Number(pCp.lastRunEmailsFound != null ? pCp.lastRunEmailsFound : (pStats.emailsCaptured || 0)),
        lastRunErrors: Number(pCp.lastRunErrors != null ? pCp.lastRunErrors : (pStats.errors || 0)),
        checkpointStatus: pCp.checkpointStatus || (pCp.lastIncrementalStatus && pCp.lastIncrementalStatus !== 'SUCCESS' ? 'Needs retry' : 'Up to date'),
        rawCheckpointAt: pCp.lastMessengerSyncAt || pCp.lastSuccessfulMessengerSyncAt || '',
        conversationsScanned: Number(pStats.conversationsScanned || 0),
        leadsCreated: Number(pStats.leadsCreated || 0),
        contactsEnriched: Number(pStats.contactsEnriched || 0),
        phonesCaptured: Number(pStats.phonesCaptured || 0),
        emailsCaptured: Number(pStats.emailsCaptured || 0),
        errors: Number(pStats.errors || 0),
        verifiedAt: p.verifiedAt || '',
        connectedAt: p.connectedAt || ''
      });
    }
    const reconcileStatus = buildMessengerReconcileStatus_(
      reconcileLoaded && reconcileLoaded.state,
      backfillLoaded && backfillLoaded.state
    );
    return { ok: true, summary, pages: out, reconcileStatus };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function refreshAllFacebookPageTokens(token, opts = {}) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };

    const creds = getMetaAppCredentials_();
    const parentToken = String((opts && opts.parentToken) || creds.parentToken || '').trim();
    const version = String((opts && opts.version) || process.env.FACEBOOK_API_VERSION || 'v26.0').trim() || 'v26.0';
    if (!parentToken) {
      return {
        ok: false,
        missingConfiguration: true,
        missingItems: ['META_SYSTEM_USER_TOKEN (or META_PARENT_USER_TOKEN)', 'Optional: META_APP_ID & META_APP_SECRET for debug_token'],
        error: 'No parent Meta System User or long-lived User token is configured (META_SYSTEM_USER_TOKEN). Provide an authorized User token or configure it in Vercel.'
      };
    }

    // Paginate ALL /me/accounts pages until no next cursor remains
    const discoveredPages = [];
    let nextUrl = `https://graph.facebook.com/${version}/me/accounts?fields=id,name,access_token,tasks&limit=25`;
    let pageHops = 0;
    while (nextUrl && pageHops < 40) {
      pageHops++;
      const res = await fetch(nextUrl, {
        headers: { Authorization: `Bearer ${parentToken}` }
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body.error) {
        const err = (body && body.error) || {};
        return {
          ok: false,
          error: `Meta /me/accounts failed (Graph ${err.code || res.status || 'error'}${err.error_subcode ? '/' + err.error_subcode : ''}): ${String(err.message || 'Check parent token').slice(0, 120)}`
        };
      }
      const chunk = Array.isArray(body.data) ? body.data : [];
      chunk.forEach(item => {
        if (item && item.id) discoveredPages.push(item);
      });
      const nextLink = body.paging && body.paging.next ? String(body.paging.next) : '';
      const afterCur = body.paging && body.paging.cursors && body.paging.cursors.after ? String(body.paging.cursors.after) : '';
      if (nextLink) {
        nextUrl = nextLink;
      } else if (afterCur && chunk.length > 0) {
        nextUrl = `https://graph.facebook.com/${version}/me/accounts?fields=id,name,access_token,tasks&limit=25&after=${encodeURIComponent(afterCur)}`;
      } else {
        nextUrl = '';
      }
    }

    const existing = await loadAllFacebookPages();
    const existingById = new Map(existing.map(p => [String(p.id), p]));
    const matchedIds = new Set();
    const nowIso = new Date().toISOString();

    let pagesMatched = 0;
    let tokensRefreshed = 0;
    let alreadyValid = 0;
    let inaccessiblePages = 0;
    let manualReconnectRequired = 0;
    const newPagesAvailable = [];
    const results = [];

    for (const item of discoveredPages) {
      const pid = String(item.id || '').trim();
      const pname = String(item.name || '').trim();
      const candidateToken = String(item.access_token || '').trim();
      if (!/^\d{1,30}$/.test(pid)) continue;

      const existingPage = existingById.get(pid);
      if (!existingPage) {
        newPagesAvailable.push({ id: pid, name: pname || pid, status: 'New Page Available' });
        continue;
      }
      matchedIds.add(pid);
      pagesMatched++;

      if (!candidateToken) {
        inaccessiblePages++;
        manualReconnectRequired++;
        results.push({ id: pid, name: existingPage.name, status: 'Reconnect Required', reason: 'Meta did not return a Page access token' });
        continue;
      }

      // Validate candidate BEFORE storing
      const candidateReadiness = await verifyFacebookPageReadiness_({
        id: pid,
        name: pname || existingPage.name,
        version: existingPage.version || version,
        accessToken: candidateToken,
        status: existingPage.status || 'active'
      }, { autoSubscribe: true });

      if (candidateReadiness.tokenStatus !== 'Valid') {
        inaccessiblePages++;
        manualReconnectRequired++;
        results.push({ id: pid, name: existingPage.name, status: candidateReadiness.tokenStatus, reason: candidateReadiness.failureReason });
        continue;
      }

      if (existingPage.accessToken === candidateToken) {
        alreadyValid++;
        results.push({ id: pid, name: existingPage.name, status: 'Already Valid', webhookStatus: candidateReadiness.webhookStatus });
        continue;
      }

      const cfgObj = {
        __type: 'facebook-page-config',
        archivedAt: '__config__',
        id: pid,
        name: pname || existingPage.name,
        accessToken: candidateToken,
        version: existingPage.version || version,
        status: existingPage.status || 'active',
        agentEmails: Array.isArray(existingPage.agentEmails) ? existingPage.agentEmails : [],
        verifiedAt: nowIso,
        connectedAt: existingPage.connectedAt || existingPage.verifiedAt || nowIso
      };
      if (existingPage._sheet_row) {
        await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existingPage._sheet_row))}`, {
          method: 'PATCH',
          body: { submission: JSON.stringify(cfgObj), db_updated_at: nowIso }
        });
      } else {
        await sbFetch('Facebook_Post_Log', {
          method: 'POST',
          body: [{ _sheet_row: Date.now() + tokensRefreshed, submission: JSON.stringify(cfgObj) }]
        });
      }
      tokensRefreshed++;
      results.push({ id: pid, name: cfgObj.name, status: 'Refreshed', webhookStatus: candidateReadiness.webhookStatus, readiness: candidateReadiness.readiness });
    }

    for (const p of existing) {
      if (!matchedIds.has(String(p.id))) {
        inaccessiblePages++;
        manualReconnectRequired++;
        results.push({ id: p.id, name: p.name, status: 'Manual Reconnect Required', reason: 'Page not returned by parent credential /me/accounts' });
      }
    }

    invalidateMemo('fbPages:');
    return {
      ok: true,
      pagesDiscovered: discoveredPages.length,
      pagesMatched,
      tokensRefreshed,
      alreadyValid,
      newPagesDiscovered: newPagesAvailable.length,
      inaccessiblePages,
      manualReconnectRequired,
      newPagesAvailable,
      results
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).replace(/(access_token|token|secret)=[^\s&]+/gi, '[redacted]') };
  }
}

async function verifySingleFacebookPage(token, pageId) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const id = String(pageId || '').trim();
    const pages = await loadAllFacebookPages();
    const p = pages.find(x => x.id === id);
    if (!p) return { ok: false, error: 'Facebook Page not found.' };
    const readiness = await verifyFacebookPageReadiness_(p);
    const meta = buildFbPageReadinessMeta_(readiness, p);
    const merged = { ...readiness, ...meta };
    await persistFbPageReadinessMetadata_(p, merged).catch(() => {});
    return { ok: true, id, name: p.name, ...merged };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

function parsePostJsonCell(raw) {
  let val = raw;
  for (let d = 0; d < 3 && typeof val === 'string'; d++) {
    val = JSON.parse(val || '{}');
  }
  return (val && typeof val === 'object' && !Array.isArray(val)) ? val : null;
}

async function publishFacebookPost(token, data) {
  try {
    const user = await inboxVerifyUser(token);
    const input = data || {};
    const requestId = String(input.requestId || '');
    const message = String(input.message || '').trim();
    let link = String(input.link || '').trim();
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(requestId)) return { ok: false, error: 'Invalid submission. Refresh the Post page.' };
    if (message.length > 5000) return { ok: false, error: 'Write a message of up to 5,000 characters.' };
    if (link && (!/^https?:\/\/[^\s]+$/i.test(link) || link.length > 2000)) return { ok: false, error: 'Enter a valid website link.' };

    const photos = Array.isArray(input.photos) ? input.photos : [];
    const gif = String(input.gifUrl || '').trim();
    if (gif) { link = gif; }
    if (!message && !photos.length && !gif && !link) {
      return { ok: false, error: 'Add a message, photos or a link.' };
    }
    const ids = Array.isArray(input.pageIds) ? Array.from(new Set(input.pageIds.map(String))) : [];
    if (!ids.length || ids.length > 25) return { ok: false, error: 'Select between 1 and 25 connected Pages per post.' };

    const allPages = await loadAllFacebookPages();
    const allowed = allPages.filter(p => user.admin || p.agentEmails.includes(user.email));
    const selected = ids.map(id => allowed.find(p => p.id === id));
    if (selected.some(p => !p)) return { ok: false, error: 'A selected Page is no longer connected. Refresh Pages and try again.' };

    const existingRows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    const key = `${user.email}:${requestId}`;
    for (const r of existingRows) {
      try {
        const prev = parsePostJsonCell(r.submission);
        if (prev && prev.key === key) return { ok: true, results: prev.results || [], replay: true };
      } catch (ignore) {}
    }

    const [admins, agents] = await Promise.all([getCachedAdminAccounts(), getCachedAgentsAccounts()]);
    const acct = (user.admin ? admins : agents).find(a => String(a.email || '').trim().toLowerCase() === user.email);
    const publisherName = (acct && acct.name) || user.email;
    const scheduledSec = input.scheduledAt ? Math.floor(Date.parse(input.scheduledAt) / 1000) : 0;
    const nowIso = new Date().toISOString();
    const rowId = Date.now();
    const job = {
      key,
      email: user.email,
      publisherName,
      publisherRole: user.admin ? 'Admin' : 'Agent',
      createdAt: nowIso,
      message,
      link,
      photoCount: photos.length,
      videoCount: 0,
      scheduledAt: scheduledSec ? new Date(scheduledSec * 1000).toISOString() : '',
      results: selected.map(p => ({ id: p.id, name: p.name, status: 'pending' }))
    };

    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: rowId, submission: JSON.stringify(job) }]
    });

    for (let i = 0; i < selected.length; i++) {
      const p = selected[i];
      const result = job.results[i];
      result.status = 'uncertain';
      try {
        const payload = { message };
        if (link && !photos.length) payload.link = link;
        if (link && photos.length) payload.message = (payload.message ? payload.message + '\n\n' : '') + link;
        if (scheduledSec) {
          payload.published = 'false';
          payload.scheduled_publish_time = String(scheduledSec);
        }
        if (photos.length) {
          const attached = [];
          for (const ph of photos) {
            const b64 = String((ph && (ph.base64 || ph.data)) || '').replace(/^data:[^;]+;base64,/, '').trim();
            const buf = b64 ? Buffer.from(b64, 'base64') : Buffer.alloc(0);
            if (!buf.length) throw new Error('Photo upload failed: image data is empty.');
            const form = new FormData();
            form.append('published', 'false');
            form.append('source', new Blob([buf], { type: (ph && ph.mimeType) || 'image/jpeg' }), (ph && ph.name) || 'photo.jpg');
            const upRes = await fetch(`https://graph.facebook.com/${p.version}/${p.id}/photos`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${p.accessToken}` },
              body: form
            });
            const upBody = await upRes.json().catch(() => ({}));
            if (!upRes.ok || !upBody.id) throw new Error((upBody.error && upBody.error.message) || 'Photo upload failed.');
            attached.push({ media_fbid: String(upBody.id) });
          }
          payload.attached_media = attached;
        }

        const feedRes = await fetch(`https://graph.facebook.com/${p.version}/${p.id}/feed`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${p.accessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });
        const feedBody = await feedRes.json().catch(() => ({}));
        if (feedRes.ok && feedBody.id) {
          result.status = scheduledSec ? 'scheduled' : 'published';
          result.postId = String(feedBody.id);
          result.url = `https://www.facebook.com/${p.id}/posts/${String(feedBody.id).split('_').pop()}`;
        } else {
          result.status = 'failed';
          result.error = (feedBody.error && feedBody.error.message) || 'Facebook rejected this post.';
        }
      } catch (err) {
        result.status = 'failed';
        result.error = String((err && err.message) || err);
      }
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(rowId))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(job), db_updated_at: new Date().toISOString() }
      }).catch(() => {});
    }

    return { ok: true, results: job.results };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function deleteFacebookPost(token, pageId, postId) {
  try {
    const user = await inboxVerifyUser(token);
    const pid = String(pageId || '').trim();
    const post = String(postId || '').trim();
    const allPages = await loadAllFacebookPages();
    const page = allPages.find(p => p.id === pid && (user.admin || p.agentEmails.includes(user.email)));
    if (!page || !/^\d+(?:_\d+)?$/.test(post)) {
      return { ok: false, error: 'This post is not available to your account.' };
    }
    const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    let targetRow = null;
    let targetJob = null;
    let targetRes = null;
    for (const r of rows) {
      try {
        const job = parsePostJsonCell(r.submission);
        if (!job || (!user.admin && String(job.email || '').toLowerCase() !== user.email)) continue;
        const match = (job.results || []).find(x => String(x.id) === pid && String(x.postId) === post);
        if (match) { targetRow = r._sheet_row; targetJob = job; targetRes = match; break; }
      } catch (ignore) {}
    }
    if (!targetRes) return { ok: false, error: 'Only your recorded published posts can be deleted.' };
    if (targetRes.status === 'deleted') return { ok: true, status: 'deleted', result: targetRes, replay: true };

    const res = await fetch(`https://graph.facebook.com/${page.version}/${encodeURIComponent(post)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${page.accessToken}` }
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok && (body === true || (body && body.success === true))) {
      targetRes.status = 'deleted';
      targetRes.deletionStatus = 'deleted';
      targetRes.deletedAt = new Date().toISOString();
      delete targetRes.deletionError;
    } else {
      targetRes.deletionStatus = 'failed';
      targetRes.deletionError = (body && body.error && body.error.message) || 'Facebook rejected deletion.';
    }
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(targetRow))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(targetJob), db_updated_at: new Date().toISOString() }
    });
    return { ok: true, status: targetRes.deletionStatus, result: targetRes };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function archiveFacebookPostHistory(token, key) {
  try {
    const user = await inboxVerifyUser(token);
    if (!user.admin) return { ok: false, error: 'Only an admin can remove CRM history entries.' };
    const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    for (const r of rows) {
      try {
        const job = parsePostJsonCell(r.submission);
        if (job && job.key === key) {
          job.archivedAt = new Date().toISOString();
          await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(r._sheet_row))}`, {
            method: 'PATCH',
            body: { submission: JSON.stringify(job), db_updated_at: job.archivedAt }
          });
          return { ok: true };
        }
      } catch (ignore) {}
    }
    return { ok: false, error: 'History entry not found.' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function sbNorm(text) {
  return String(text || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function sbNeedsLiveData(message) {
  const m = String(message || '').toLowerCase();
  if (/how\s+(do|to|can)\s+i|where\s+(do|can)\s+i|saan\s+(makikita|mahahanap)|paano\s+(mag|gawin)/i.test(m) &&
      !/how\s+many|ilan|count|total|my\s+leads|my\s+sales|projected|pipeline|balance|commission/i.test(m)) {
    return false;
  }
  return /how\s+many|ilan|count|total|list|show\s+me|what\s+is\s+my|my\s+(leads|sales|aftersales|calendar|notes|tasks|emails|campaigns|transfers|cases|pipeline|commission|budget)|hot|warm|cold|projected|sales|pipeline|unassigned|aftersales|calendar|schedule|appointment|transfer|campaign|email/i.test(m);
}

async function sbResolveUserContext(userEmailOrPayload) {
  let email = '';
  let role = 'Agent';
  let displayName = '';

  if (userEmailOrPayload && typeof userEmailOrPayload === 'object') {
    email = String(userEmailOrPayload.email || '').trim().toLowerCase();
    role = String(userEmailOrPayload.role || '').trim() || 'Agent';
    displayName = String(userEmailOrPayload.name || '').trim();
  } else {
    email = String(userEmailOrPayload || '').trim().toLowerCase();
  }

  const [admins, agents] = await Promise.all([
    sbSelectAll('Admin_Accounts', 'select=email,name,status'),
    sbSelectAll('Agent_Accounts', 'select=email,name,status')
  ]);

  const adminRow = admins.find(a => String(a.email || '').trim().toLowerCase() === email);
  const agentRow = agents.find(a => String(a.email || '').trim().toLowerCase() === email);

  if (adminRow && (!userEmailOrPayload || typeof userEmailOrPayload !== 'object' || !userEmailOrPayload.role)) {
    role = 'Admin';
  } else if (agentRow && (!userEmailOrPayload || typeof userEmailOrPayload !== 'object' || !userEmailOrPayload.role)) {
    role = 'Agent';
  }
  role = role.toLowerCase() === 'admin' ? 'Admin' : 'Agent';

  if (!displayName) {
    displayName = String((role === 'Admin' ? adminRow && adminRow.name : agentRow && agentRow.name) || (agentRow && agentRow.name) || (adminRow && adminRow.name) || (email ? email.split('@')[0] : 'there')).trim();
  }

  return { email, role, displayName, isAdmin: role === 'Admin' };
}

async function sbBuildLiveSnapshot(user, message) {
  const m = String(message || '').toLowerCase();
  const lines = [`User: ${user.displayName} | Role: ${user.role} | Email: ${user.email}`];

  const needAftersales = /aftersales|buyer|milestone|turnover|inspection|dp/i.test(m);
  const needCalendar = /calendar|schedule|appointment|note|reminder|today|bukas/i.test(m);
  const needTransfers = /transfer|reassign/i.test(m);
  const needLeads = !needAftersales && !needCalendar && !needTransfers || /lead|hot|warm|cold|sales|budget|commission|pipeline|unassigned|ilan|how many|total/i.test(m);

  const tasks = [];
  if (needLeads) {
    const activeClause = 'and=(or(lead_status.is.null,lead_status.not.in.(inactive,archived,deleted,Inactive,Archived,Deleted)))';
    if (user.isAdmin) {
      tasks.push(Promise.all([
        sbFetch(`GMerged_Leads?select=id&${activeClause}&limit=1`, { headers: { Prefer: 'count=exact' }, withMeta: true }),
        sbFetch(`GMerged_Leads?select=id&${activeClause}&or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)&limit=1`, { headers: { Prefer: 'count=exact' }, withMeta: true }),
        sbFetch(`GMerged_Leads?select=id,name,agent,temperature,stage,budget&${activeClause}&order=db_created_at.desc,id.desc&limit=250`)
      ]).then(([totMeta, unMeta, sampleRows]) => {
        const tm = String((totMeta && totMeta.contentRange) || '').match(/\/(\d+)$/);
        const um = String((unMeta && unMeta.contentRange) || '').match(/\/(\d+)$/);
        const sysTotal = tm ? Number(tm[1]) : 0;
        const unassigned = um ? Number(um[1]) : 0;
        let sysHot = 0, sysWarm = 0, sysCold = 0, sysBudget = 0;
        const sysStages = {};
        (Array.isArray(sampleRows) ? sampleRows : []).forEach(r => {
          const t = String(r.temperature || 'Cold').trim().toLowerCase();
          const st = String(r.stage || 'Inquiry').trim() || 'Inquiry';
          const b = parseFloat(String(r.budget || '').replace(/[^0-9.]/g, '')) || 0;
          if (t === 'hot') sysHot++; else if (t === 'warm') sysWarm++; else sysCold++;
          sysStages[st] = (sysStages[st] || 0) + 1;
          sysBudget += b;
        });
        lines.push(`Unassigned Leads (claimable): ${unassigned}`);
        lines.push(`Company-Wide Leads (Admin only): total=${sysTotal} (recent 250 sample: Hot=${sysHot}, Warm=${sysWarm}, Cold=${sysCold}, budget_sum=₱${Math.round(sysBudget).toLocaleString()})`);
        lines.push(`Recent Sample Stages: ${JSON.stringify(sysStages)}`);
      }));
    } else {
      const identity = await resolveCanonicalAgentIdentityForSession(user.email).catch(() => null);
      const agentFilter = (identity && identity.ok)
        ? buildAgentOwnershipFilterClause(identity, 'agent')
        : `agent=ilike.${encodeURIComponent(`*${user.displayName}*`)}`;
      tasks.push(Promise.all([
        sbFetch(`GMerged_Leads?select=id&${activeClause}&or=(agent.is.null,agent.eq.,agent.ilike.*unassigned*)&limit=1`, { headers: { Prefer: 'count=exact' }, withMeta: true }),
        sbFetch(`GMerged_Leads?select=id,name,agent,temperature,stage,budget&${activeClause}&${agentFilter}&order=db_created_at.desc,id.desc&limit=300`)
      ]).then(([unMeta, ownRows]) => {
        const um = String((unMeta && unMeta.contentRange) || '').match(/\/(\d+)$/);
        const unassigned = um ? Number(um[1]) : 0;
        let pTotal = 0, pHot = 0, pWarm = 0, pCold = 0, pBudget = 0;
        const pStages = {}, sample = [];
        (Array.isArray(ownRows) ? ownRows : []).forEach(r => {
          pTotal++;
          const t = String(r.temperature || 'Cold').trim().toLowerCase();
          const st = String(r.stage || 'Inquiry').trim() || 'Inquiry';
          const b = parseFloat(String(r.budget || '').replace(/[^0-9.]/g, '')) || 0;
          if (t === 'hot') pHot++; else if (t === 'warm') pWarm++; else pCold++;
          pStages[st] = (pStages[st] || 0) + 1;
          pBudget += b;
          if (sample.length < 5) sample.push(`${r.name || r.id} (${r.temperature || 'Cold'}, ${st})`);
        });
        lines.push(`Personal Assigned Leads: total=${pTotal}, Hot=${pHot}, Warm=${pWarm}, Cold=${pCold}, budget_sum=₱${Math.round(pBudget).toLocaleString()}, est_commission_3pct=₱${Math.round(pBudget * 0.03).toLocaleString()}`);
        lines.push(`Personal Stages: ${JSON.stringify(pStages)}`);
        if (sample.length) lines.push(`Personal Sample Leads: ${sample.join('; ')}`);
        lines.push(`Unassigned Leads (claimable): ${unassigned}`);
      }));
    }
  }

  if (needAftersales) {
    tasks.push(sbSelectAll('Aftersales_Tracker', 'select=id,buyerName,project,agent,currentStep,overallStatus').then(rows => {
      const nameLower = user.displayName.toLowerCase();
      const mine = user.isAdmin ? rows : rows.filter(r => String(r.agent || '').trim().toLowerCase() === nameLower);
      lines.push(`Aftersales Cases (${user.isAdmin ? 'All' : 'Mine'}): count=${mine.length}, recent=${mine.slice(0, 5).map(r => `${r.buyerName} (${r.project}, ${r.overallStatus || r.currentStep})`).join('; ')}`);
    }));
  }

  if (needCalendar) {
    tasks.push(sbSelectAll('Agent_Calendar_Notes', `select=agentEmail,date,note,noteTime,doneAt&agentEmail=eq.${encodeURIComponent(user.email)}`).then(rows => {
      const active = rows.filter(r => !r.doneAt).slice(0, 8);
      lines.push(`Calendar Notes for ${user.email}: total=${rows.length}, pending=${active.map(r => `${r.date} ${r.noteTime || ''}: ${String(r.note || '').slice(0, 60)}`).join(' | ')}`);
    }));
  }

  if (needTransfers) {
    tasks.push(sbSelectAll('Lead_Transfer_Requests', 'select=leadName,fromAgent,toAgent,status,requesterEmail,destinationEmail').then(rows => {
      const mine = user.isAdmin
        ? rows
        : rows.filter(r => String(r.requesterEmail || '').toLowerCase() === user.email || String(r.destinationEmail || '').toLowerCase() === user.email);
      const pending = mine.filter(r => String(r.status || '').toLowerCase() === 'pending');
      lines.push(`Transfer Requests: total=${mine.length}, pending=${pending.length}`);
    }));
  }

  await Promise.all(tasks);
  return lines.join('\n');
}

async function sbCallGroq(messages, model) {
  const apiKey = String(process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: model || process.env.SUPPORT_BOT_MODEL || 'qwen/qwen3.8-27b',
      messages,
      temperature: 0.25,
      max_tokens: 450
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq ${res.status}: ${errText.slice(0, 200)}`);
  }
  const json = await res.json();
  const content = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
  if (!content) throw new Error('Empty Groq response');
  return String(content).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

async function askSupportBot(userEmailOrPayload, userMessage, history) {
  const question = String(userMessage || '').trim();
  if (!question) return { ok: false, error: 'Please enter a question.' };

  const user = await sbResolveUserContext(userEmailOrPayload);
  const knowledge = await sbSelectAll('Sparky Knowledge', 'select=Category,Question,Response,Role');
  const qNorm = sbNorm(question);

  // 1. ZERO-TOKEN EXACT MATCH from Sparky Knowledge in Supabase
  const exact = knowledge.find(k => {
    const kRole = String(k.Role || 'All').trim().toLowerCase();
    const roleOk = kRole === 'all' || kRole === user.role.toLowerCase();
    const resp = String(k.Response || '').trim();
    return roleOk && resp && !resp.startsWith('[DYNAMIC') && sbNorm(k.Question) === qNorm;
  });
  if (exact) {
    return { ok: true, reply: String(exact.Response).trim(), source: 'knowledge-exact' };
  }

  // 2. ROLE-SCOPED LIVE DATA SNAPSHOT (only when metrics/data are asked)
  const needsLive = sbNeedsLiveData(question);
  const snapshot = needsLive
    ? await sbBuildLiveSnapshot(user, question)
    : `User: ${user.displayName} | Role: ${user.role} (Navigation/how-to question — live table scan skipped for speed)`;

  const systemPrompt = [
    'You are Sparky, the concise, helpful AI assistant for Inner SPARC CRM.',
    `Logged-in user: ${user.displayName} (${user.role}, ${user.email}).`,
    'CRITICAL RULES:',
    '- Answer ONLY using the logged-in user context below. If Role is Agent, ONLY report their Personal Assigned Leads/cases, never company-wide totals unless explicitly marked Unassigned.',
    '- Keep replies short, friendly (English or Taglish matching the user), and accurate to the numbers provided.',
    '',
    'LIVE USER CONTEXT:',
    snapshot
  ].join('\n');

  const trimmedHistory = Array.isArray(history)
    ? history.slice(-6).filter(h => h && h.role && h.content).map(h => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: String(h.content).slice(0, 600)
      }))
    : [];

  const messages = [{ role: 'system', content: systemPrompt }].concat(trimmedHistory, [{ role: 'user', content: question }]);

  // 3. FAST GROQ CALL WITH BACKUP MODEL FALLBACK
  const primaryModel = String(process.env.SUPPORT_BOT_MODEL || 'qwen/qwen3.8-27b');
  const modelsToTry = [primaryModel, 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b'];
  for (const model of modelsToTry) {
    try {
      const reply = await sbCallGroq(messages, model);
      return { ok: true, reply };
    } catch (err) {
      console.warn('Sparky model failed:', model, err.message);
    }
  }

  // 4. FUZZY KNOWLEDGE FALLBACK IF GROQ IS UNAVAILABLE
  const qWords = question.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2);
  let best = null, bestScore = 0;
  knowledge.forEach(k => {
    const kRole = String(k.Role || 'All').trim().toLowerCase();
    if (kRole !== 'all' && kRole !== user.role.toLowerCase()) return;
    const resp = String(k.Response || '').trim();
    if (!resp || resp.startsWith('[DYNAMIC')) return;
    const kWords = new Set(String(k.Question || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2));
    const hits = qWords.filter(w => kWords.has(w)).length;
    const score = hits / Math.max(qWords.length, kWords.size, 1);
    if (score > bestScore) { bestScore = score; best = resp; }
  });
  if (best && bestScore >= 0.3) return { ok: true, reply: best };

  return { ok: false, error: 'Sparky could not reach the AI service right now. Please try again in a moment.' };
}

const DB_ARCHIVABLE_TABLES = [
  { name: 'GMerged_Leads', pk: 'id', dateCols: ['createdAt', 'created_time', 'db_created_at'] },
  { name: 'Lead_Activities', pk: '_sheet_row', dateCols: ['createdAt', 'db_created_at'] },
  { name: 'Lead_Assignment_History', pk: '_sheet_row', dateCols: ['timestamp', 'db_created_at'] },
  { name: 'Lead_Transfer_Requests', pk: '_sheet_row', dateCols: ['requestedAt', 'db_created_at'] },
  { name: 'Agent_Calendar_Notes', pk: '_sheet_row', dateCols: ['date', 'createdAt', 'db_created_at'] },
  { name: 'Email Send Log', pk: '_sheet_row', dateCols: ['Timestamp', 'db_created_at'] },
  { name: 'Email Open Log', pk: '_sheet_row', dateCols: ['Timestamp', 'db_created_at'] },
  { name: 'Client Email Messages', pk: '_sheet_row', dateCols: ['Timestamp', 'db_created_at'] },
  { name: 'Buyer Follow-up Log', pk: '_sheet_row', dateCols: ['Attempted At', 'db_created_at'] },
  { name: 'Support Reports', pk: '_sheet_row', dateCols: ['Timestamp', 'db_created_at'] },
  { name: 'Facebook_Post_Log', pk: '_sheet_row', dateCols: ['db_created_at'] },
  { name: 'Facebook_Reply_Log', pk: '_sheet_row', dateCols: ['db_created_at'] }
];

async function requireActiveAdmin(email) {
  const emailLower = String(email || '').trim().toLowerCase();
  const admins = await getCachedAdminAccounts();
  const ok = admins.some(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active' &&
    String(a.role || '').trim().toUpperCase() !== 'IT'
  );
  if (!ok) throw new Error('Admin access required.');
}

async function requireActiveIt(email) {
  const emailLower = String(email || '').trim().toLowerCase();
  const admins = await getCachedAdminAccounts();
  const ok = admins.some(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active' &&
    String(a.role || '').trim().toUpperCase() === 'IT'
  );
  if (!ok) throw new Error('IT access required.');
}

async function requireActiveAdminOrIt(email) {
  const emailLower = String(email || '').trim().toLowerCase();
  const admins = await getCachedAdminAccounts();
  const ok = admins.some(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active'
  );
  if (!ok) throw new Error('Admin or IT access required.');
}

function dbResolveCutoffDate(retentionMode, customValue) {
  const cutoff = new Date();
  if (retentionMode === '3m') cutoff.setMonth(cutoff.getMonth() - 3);
  else if (retentionMode === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
  else if (retentionMode === '12m') cutoff.setMonth(cutoff.getMonth() - 12);
  else if (retentionMode === 'custom_months') {
    const m = Math.max(1, Math.min(120, Number(customValue || 3)));
    cutoff.setMonth(cutoff.getMonth() - m);
  } else if (retentionMode === 'year_start') {
    return new Date(cutoff.getFullYear(), 0, 1); // everything before Jan 1 of the current year
  } else if (retentionMode === 'custom_date') {
    const d = new Date(String(customValue || ''));
    if (isNaN(d.getTime())) throw new Error('Enter a valid custom cutoff date.');
    return d;
  } else {
    cutoff.setMonth(cutoff.getMonth() - 6);
  }
  return cutoff;
}

function dbPickDate(row, dateCols) {
  for (const col of dateCols) {
    if (!row[col]) continue;
    const d = new Date(row[col]);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

const AUTO_ARCHIVE_THRESHOLD_MB = 425; // 85% of 500 MB quota
const AUTO_ARCHIVE_COOLDOWN_MS = 6 * 3600 * 1000; // 6 hours between auto-runs
const AUTO_ARCHIVE_CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 min stats check throttle
let AUTO_ARCHIVE_IN_FLIGHT = null;
let AUTO_ARCHIVE_LAST_CHECK_AT = 0;

async function getAutoArchiveConfig() {
  const defaults = {
    enabled: true,
    thresholdPct: 85,
    thresholdMb: AUTO_ARCHIVE_THRESHOLD_MB,
    lastRunAt: '',
    lastReason: '',
    rowsMoved: 0,
    freedMb: 0
  };
  try {
    const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    for (const r of rows) {
      const cfg = parsePostJsonCell(r.submission);
      if (cfg && cfg.__type === 'auto-archive-config') {
        return Object.assign({}, defaults, cfg, { _sheet_row: r._sheet_row });
      }
    }
  } catch (ignore) {}
  return defaults;
}

async function saveAutoArchiveConfig(patch) {
  const current = await getAutoArchiveConfig();
  const next = Object.assign({}, current, patch || {}, {
    __type: 'auto-archive-config',
    archivedAt: '__config__',
    updatedAt: new Date().toISOString()
  });
  const rowId = next._sheet_row;
  delete next._sheet_row;
  if (rowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(rowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(next), db_updated_at: next.updatedAt }
    });
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(next) }]
    });
  }
  return next;
}

async function maybeAutoArchiveWhenNearQuota(reason = 'auto') {
  if (AUTO_ARCHIVE_IN_FLIGHT) return AUTO_ARCHIVE_IN_FLIGHT;
  const now = Date.now();
  if (reason !== 'quota-error' && (now - AUTO_ARCHIVE_LAST_CHECK_AT) < AUTO_ARCHIVE_CHECK_INTERVAL_MS) {
    return { ok: true, skipped: 'throttled' };
  }
  AUTO_ARCHIVE_LAST_CHECK_AT = now;

  AUTO_ARCHIVE_IN_FLIGHT = (async () => {
    try {
      const cfg = await getAutoArchiveConfig();
      if (cfg.enabled === false) return { ok: true, skipped: 'disabled' };
      const lastRunMs = cfg.lastRunAt ? Date.parse(cfg.lastRunAt) : 0;
      if (lastRunMs && (Date.now() - lastRunMs) < AUTO_ARCHIVE_COOLDOWN_MS) {
        return { ok: true, skipped: 'cooldown' };
      }

      const stats = await sbFetch('rpc/get_supabase_storage_stats', { method: 'POST', body: {} });
      const usedMb = Number((stats && stats.db_size_mb) || 0);
      if (reason !== 'quota-error' && usedMb < AUTO_ARCHIVE_THRESHOLD_MB) {
        return { ok: true, skipped: 'below-threshold', usedMb };
      }

      const admins = await getCachedAdminAccounts();
      const activeAdmin = admins.find(a => String(a.status || 'active').trim().toLowerCase() === 'active' && a.email);
      if (!activeAdmin) return { ok: false, error: 'No active admin account found for auto-archive.' };

      const sheetId = String(
        process.env.BACKUP_SPREADSHEET_ID ||
        process.env.AY_SOURCE_SPREADSHEET_ID ||
        '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'
      ).trim();

      let movedTotal = 0;
      let freedTotal = 0;
      const run6m = await callBuyerPortalWebApp('transferToSpreadsheetDatabase', {
        adminEmail: String(activeAdmin.email).trim(),
        retentionMode: '6m',
        customValue: 6,
        backupSpreadsheetId: sheetId
      });
      if (run6m && run6m.ok) {
        movedTotal += Number(run6m.rowsMoved || 0);
        freedTotal += Number(run6m.freedMb || 0);
      }

      const afterMb = Number((run6m && run6m.stats && run6m.stats.db_size_mb) || usedMb);
      if (afterMb >= AUTO_ARCHIVE_THRESHOLD_MB) {
        const run3m = await callBuyerPortalWebApp('transferToSpreadsheetDatabase', {
          adminEmail: String(activeAdmin.email).trim(),
          retentionMode: '3m',
          customValue: 3,
          backupSpreadsheetId: sheetId
        });
        if (run3m && run3m.ok) {
          movedTotal += Number(run3m.rowsMoved || 0);
          freedTotal += Number(run3m.freedMb || 0);
        }
      }

      // Bridge deletes bypass sbFetch, so drop cached table reads and the backup search cache.
      invalidateMemo('sb:');
      invalidateMemo('backupTab:');
      await saveAutoArchiveConfig({
        lastRunAt: new Date().toISOString(),
        lastReason: String(reason || 'auto'),
        rowsMoved: movedTotal,
        freedMb: Number(freedTotal.toFixed(2))
      });
      return { ok: true, triggered: true, rowsMoved: movedTotal, freedMb: Number(freedTotal.toFixed(2)) };
    } finally {
      AUTO_ARCHIVE_IN_FLIGHT = null;
    }
  })();

  return AUTO_ARCHIVE_IN_FLIGHT;
}

async function canManageDatabaseStorage(sessionOrEmail) {
  let emailLower = '';
  if (sessionOrEmail && typeof sessionOrEmail === 'object') {
    emailLower = String(sessionOrEmail.email || '').trim().toLowerCase();
  } else {
    const raw = String(sessionOrEmail || '').trim();
    if (raw.includes('.') && !raw.includes('@')) {
      const s = verifySession(raw);
      emailLower = String((s && s.email) || '').trim().toLowerCase();
    } else {
      emailLower = raw.toLowerCase();
    }
  }
  if (!emailLower) throw new Error('Database & Storage access is restricted to IT and Admin accounts.');
  const admins = await getCachedAdminAccounts();
  const matched = admins.find(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active'
  );
  if (!matched) throw new Error('Database & Storage access is restricted to IT and Admin accounts.');
  const roleNorm = String(matched.role || '').trim().toUpperCase();
  if (roleNorm !== 'IT' && roleNorm !== 'ADMIN') {
    throw new Error('Database & Storage access is restricted to IT and Admin accounts.');
  }
  return { ok: true, email: emailLower, role: roleNorm === 'IT' ? 'it' : 'admin' };
}

async function logDatabaseStorageAudit_(action, actor, result) {
  try {
    const nowIso = new Date().toISOString();
    const payload = {
      __type: 'db-storage-audit',
      archivedAt: '__config__',
      action: String(action || ''),
      actor: String((actor && actor.email) || ''),
      role: String((actor && actor.role) || ''),
      timestamp: nowIso,
      result: String(result || 'ok').slice(0, 200)
    };
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{
        _sheet_row: Date.now(),
        submission: JSON.stringify(payload)
      }]
    });
  } catch {}
}

function classifyEgressThreshold_(pct, spendCapEnabled) {
  if (pct >= 100) {
    return {
      status: 'Over Quota',
      warning: spendCapEnabled
        ? '100%+ reached — Spend Cap ON: service restriction possible after grace period'
        : '100%+ reached — Overage billing enabled'
    };
  }
  if (pct >= 95) return { status: 'Critical', warning: '95–99% egress used — immediate attention recommended' };
  if (pct >= 85) return { status: 'High', warning: '85–94% egress used — approaching included quota' };
  if (pct >= 70) return { status: 'Watch', warning: '70–84% egress used — monitor usage' };
  return { status: 'Healthy', warning: '' };
}

async function fetchSupabaseUsageAndEgress_(projectRef) {
  const pat = String(process.env.SUPABASE_ACCESS_TOKEN || process.env.SUPABASE_MANAGEMENT_TOKEN || '').trim();
  if (!pat) {
    return { available: false, reason: 'Supabase usage monitoring is not configured.' };
  }
  if (!projectRef) {
    return { available: false, reason: 'Supabase project reference could not be determined.' };
  }
  const mgmtFetch = async (path) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(`https://api.supabase.com${path}`, {
        headers: { Authorization: `Bearer ${pat}`, Accept: 'application/json' },
        signal: ctrl.signal
      });
      const body = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, body };
    } catch (e) {
      return { ok: false, status: 0, body: { message: e && e.message } };
    } finally {
      clearTimeout(timer);
    }
  };

  const proj = await mgmtFetch(`/v1/projects/${encodeURIComponent(projectRef)}`);
  if (!proj.ok || !proj.body || !proj.body.organization_id) {
    return {
      available: false,
      reason: `Management API project lookup failed (HTTP ${proj.status || 0}).`
    };
  }
  const orgId = String(proj.body.organization_id);
  const [usageRes, subRes] = await Promise.all([
    mgmtFetch(`/v1/organizations/${encodeURIComponent(orgId)}/usage`),
    mgmtFetch(`/v1/organizations/${encodeURIComponent(orgId)}/billing/subscription`).catch(() => ({ ok: false }))
  ]);
  if (!usageRes.ok || !usageRes.body) {
    return {
      available: false,
      reason: `Management API usage endpoint unavailable (HTTP ${usageRes.status || 0}).`
    };
  }
  const usages = Array.isArray(usageRes.body.usages) ? usageRes.body.usages : [];
  const egressMetric = usages.find(u => u && /egress/i.test(String(u.metric || '')));
  if (!egressMetric) {
    return { available: false, reason: 'Official egress metric not present in Supabase organization usage payload.' };
  }
  const usedBytes = Number(egressMetric.usage || 0);
  const quotaBytes = Number(egressMetric.capped_at || egressMetric.included_usage || 0);
  const usedGb = Number((usedBytes / (1024 ** 3)).toFixed(3));
  const quotaGb = quotaBytes > 0 ? Number((quotaBytes / (1024 ** 3)).toFixed(2)) : 0;
  const remainingGb = quotaGb > 0 ? Number(Math.max(0, quotaGb - usedGb).toFixed(3)) : null;
  const percentUsed = quotaGb > 0 ? Number(((usedGb / quotaGb) * 100).toFixed(1)) : 0;

  const sub = (subRes && subRes.ok && subRes.body) ? subRes.body : {};
  const cycleStart = String(sub.current_period_start || usageRes.body.period_start || '');
  const cycleEnd = String(sub.current_period_end || usageRes.body.period_end || '');
  const daysUntilReset = cycleEnd ? Math.max(0, Math.ceil((new Date(cycleEnd).getTime() - Date.now()) / 86400000)) : null;
  const planName = String((sub.plan && (sub.plan.name || sub.plan.id)) || (egressMetric.plan || '') || 'Unknown');
  const spendCapEnabled = sub.spend_cap_enabled !== undefined ? Boolean(sub.spend_cap_enabled) : !/pro|team|enterprise/i.test(planName);
  const threshold = classifyEgressThreshold_(percentUsed, spendCapEnabled);

  return {
    available: true,
    usedGb,
    quotaGb,
    remainingGb,
    percentUsed,
    billingCycleStart: cycleStart,
    resetDate: cycleEnd,
    daysUntilReset,
    plan: planName,
    spendCapEnabled,
    restrictionBehavior: spendCapEnabled ? 'Restriction possible after grace period' : 'Overage billing enabled',
    thresholdStatus: threshold.status,
    thresholdWarning: threshold.warning
  };
}

async function setAutoArchiveSettings(adminEmail, enabled) {
  const actor = await canManageDatabaseStorage(adminEmail);
  const next = await saveAutoArchiveConfig({ enabled: Boolean(enabled) });
  await logDatabaseStorageAudit_(Boolean(enabled) ? 'enable_auto_archive' : 'pause_auto_archive', actor, `enabled=${Boolean(enabled)}`);
  return { ok: true, autoArchive: next };
}

async function setBackupFallbackMode(tokenOrEmail, enabled) {
  const actor = await canManageDatabaseStorage(tokenOrEmail);
  const nowIso = new Date().toISOString();
  const prev = await getBackupFallbackConfig_();
  const next = {
    __type: 'crm-backup-fallback-config',
    archivedAt: '__config__',
    emergencyMode: Boolean(enabled),
    updatedAt: nowIso,
    updatedBy: actor.email
  };
  if (prev && prev._sheet_row) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(prev._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(next), db_updated_at: nowIso }
    });
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(next) }]
    });
  }
  await logDatabaseStorageAudit_(Boolean(enabled) ? 'enable_backup_fallback_mode' : 'disable_backup_fallback_mode', actor, `emergencyMode=${Boolean(enabled)}`);
  return { ok: true, emergencyMode: Boolean(enabled), updatedAt: nowIso };
}

function nextDailyUtcRunIso_(fromMs = Date.now()) {
  const d = new Date(fromMs);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0);
  return new Date(next).toISOString();
}

async function getDatabaseStorageOverview(adminEmail) {
  await canManageDatabaseStorage(adminEmail);
  const match = SUPABASE_URL.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co$/);
  const projectRef = match ? match[1] : 'supabase';
  const [stats, autoArchive, mirrorReport, egress, fallbackCfg] = await Promise.all([
    sbFetch('rpc/get_supabase_storage_stats', { method: 'POST', body: {} }),
    getAutoArchiveConfig(),
    mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: mirrorDestination() })
      .then(r => mirror.monitor(r.state)).catch(() => ({ unavailable: true })),
    fetchSupabaseUsageAndEgress_(projectRef),
    getBackupFallbackConfig_()
  ]);
  maybeAutoArchiveWhenNearQuota('storage-overview').catch(() => {});
  const sheetId = String(
    process.env.BACKUP_SPREADSHEET_ID ||
    process.env.AY_SOURCE_SPREADSHEET_ID ||
    '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'
  ).trim();

  const sched = (mirrorReport && (mirrorReport.automatic || mirrorReport.scheduled)) || {};
  const manual = (mirrorReport && mirrorReport.manual) || {};
  const lastAutoRun = sched.at || sched.verifiedAt || sched.lastRunAt || (mirrorReport && mirrorReport.verified && mirrorReport.verified.timestamp) || '';
  const lastManualRun = manual.at || manual.verifiedAt || manual.lastRunAt || '';
  const nextExpectedRun = nextDailyUtcRunIso_(Date.now());
  const autoCounts = sched.counts || (mirrorReport && mirrorReport.lastCounts) || { inserted: 0, updated: 0, unchanged: 0, rejected: 0 };
  let autoStatus = 'Healthy';
  if (mirrorReport && mirrorReport.unavailable) autoStatus = 'Error';
  else if (mirrorReport && mirrorReport.hasActiveRun && sched.status && ['STARTED', 'RUNNING'].includes(String(sched.status).toUpperCase())) autoStatus = 'Running';
  else if (!lastAutoRun) autoStatus = 'Delayed';
  else if ((Date.now() - new Date(lastAutoRun).getTime()) > 26 * 3600 * 1000) autoStatus = 'Delayed';

  const latestMirrorAt = [lastAutoRun, lastManualRun, mirrorReport && mirrorReport.verified && mirrorReport.verified.timestamp]
    .filter(Boolean).sort().pop() || '';
  const freshnessMinutes = latestMirrorAt ? Math.max(0, Math.round((Date.now() - new Date(latestMirrorAt).getTime()) / 60000)) : null;
  const freshnessLabel = freshnessMinutes === null
    ? 'Not yet synced'
    : (freshnessMinutes < 60 ? `${freshnessMinutes} minute${freshnessMinutes === 1 ? '' : 's'} ago` : `${Math.round(freshnessMinutes / 60)} hour(s) ago`);

  return {
    ok: true,
    projectRef,
    quotaMb: 500,
    stats,
    autoArchive,
    egress,
    automaticBackupSync: {
      enabled: true,
      status: autoStatus,
      schedule: '0 0 * * *',
      scheduleLabel: 'Daily at 00:00 UTC',
      endpoint: '/api/cron-sync',
      lastAutoRun,
      nextExpectedRun,
      lastResult: {
        inserted: Number(autoCounts.inserted || 0),
        updated: Number(autoCounts.updated || 0),
        unchanged: Number(autoCounts.unchanged || 0),
        rejected: Number(autoCounts.rejected || 0)
      },
      lastManualRun
    },
    fallbackReadiness: {
      ready: freshnessMinutes !== null && freshnessMinutes <= 1440,
      status: (freshnessMinutes !== null && freshnessMinutes <= 1440) ? 'Ready' : 'Stale',
      lastMirroredAt: latestMirrorAt,
      freshnessMinutes,
      freshnessLabel,
      emergencyMode: Boolean(fallbackCfg && fallbackCfg.emergencyMode)
    },
    backupSheet: {
      id: sheetId,
      name: 'Backup Google Spreadsheet (Archive)',
      url: sheetId ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit` : '#'
    },
    auditLog: []
  };
}

async function previewDatabaseArchive(adminEmail, retentionMode, customValue) {
  await canManageDatabaseStorage(adminEmail);
  const cutoff = dbResolveCutoffDate(retentionMode, customValue);
  const cutoffMs = cutoff.getTime();
  const stats = await sbFetch('rpc/get_supabase_storage_stats', { method: 'POST', body: {} });
  const tableMap = {};
  ((stats && stats.tables) || []).forEach(t => { tableMap[t.table_name] = t; });

  const tables = await Promise.all(DB_ARCHIVABLE_TABLES.map(async spec => {
    const cols = Array.from(new Set([spec.pk, ...spec.dateCols]));
    const rows = await sbSelectAll(spec.name, `select=${cols.map(encodeURIComponent).join(',')}`);
    let eligible = 0;
    let minMs = Infinity;
    let maxMs = -Infinity;
    rows.forEach(r => {
      const d = dbPickDate(r, spec.dateCols);
      if (d && d.getTime() < cutoffMs) {
        eligible++;
        const ms = d.getTime();
        if (ms < minMs) minMs = ms;
        if (ms > maxMs) maxMs = ms;
      }
    });
    const st = tableMap[spec.name] || { row_count: rows.length, size_mb: 0 };
    const denom = Math.max(rows.length, Number(st.row_count) || 0, 1);
    const estMb = Number(((eligible / denom) * (Number(st.size_mb) || 0)).toFixed(3));
    return {
      tableName: spec.name,
      totalRows: rows.length,
      eligibleRows: eligible,
      estimatedFreedMb: estMb,
      oldestDate: isFinite(minMs) ? new Date(minMs).toISOString().slice(0, 10) : '',
      newestDate: isFinite(maxMs) ? new Date(maxMs).toISOString().slice(0, 10) : ''
    };
  }));

  let totalEligible = 0;
  let estimatedFreedMb = 0;
  tables.forEach(t => {
    totalEligible += t.eligibleRows;
    estimatedFreedMb += t.estimatedFreedMb;
  });

  return {
    ok: true,
    previewOnly: true,
    cutoffIso: cutoff.toISOString(),
    totalEligible,
    estimatedFreedMb: Number(estimatedFreedMb.toFixed(2)),
    tables
  };
}

async function readBackupTabCached(sheetId, tabName) {
  return memoRead(`backupTab:${sheetId}:${tabName}`, 60000, async () => {
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(tabName)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Backup sheet read failed (${res.status})`);
    const text = await res.text();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) throw new Error('Unexpected backup sheet response.');
    const json = JSON.parse(text.slice(start, end + 1));
    if (json.status !== 'ok' || !json.table) throw new Error('Backup sheet query failed.');
    const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim());
    return (json.table.rows || []).map(r => {
      const obj = {};
      cols.forEach((col, i) => {
        if (!col) return;
        const cell = r.c && r.c[i];
        obj[col] = cell && cell.v !== undefined && cell.v !== null ? String(cell.v) : '';
      });
      return obj;
    });
  });
}

async function searchArchivedRecords(token, scope, query) {
  const session = verifySession(token);
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return { ok: true, data: [] };

  const isAdmin = session.role === 'admin';
  const identity = isAdmin ? null : await resolveCanonicalAgentIdentityForSession(session);
  if (!isAdmin && (!identity || !identity.ok)) return { ok: true, data: [] };
  const agentName = isAdmin ? '' : identity.canonicalName;

  const sheetId = String(
    process.env.BACKUP_SPREADSHEET_ID ||
    process.env.AY_SOURCE_SPREADSHEET_ID ||
    '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'
  ).trim();
  const tabName = scope === 'aftersales' ? 'Aftersales_Tracker' : 'GMerged_Leads';

  try {
    const rows = await readBackupTabCached(sheetId, tabName);
    const matches = [];
    for (let i = rows.length - 1; i >= 0 && matches.length < 80; i--) {
      const r = scope === 'aftersales' ? rows[i] : normalizeLeadFromDb(rows[i]);
      if (!isAdmin && !isLeadOwnedByIdentity(r.agent, identity)) continue;
      const hay = scope === 'aftersales'
        ? [r.id, r.buyerName, r.project, r.houseModel, r.agent, r.clientReferenceCode].join(' ').toLowerCase()
        : [r.id, r.name, r.contact, r.email, r.agent, r.location, r.property].join(' ').toLowerCase();
      if (hay.includes(q)) {
        const item = Object.assign({}, r, { _archived: true });
        if (scope === 'aftersales' && !item.portalStageLabel) item.portalStageLabel = 'Archived';
        if (scope === 'aftersales' && !item.accountStatus) item.accountStatus = 'ACTIVE';
        matches.push(item);
      }
    }
    return { ok: true, data: matches };
  } catch (gvizErr) {
    return callBuyerPortalWebApp('searchBackupSpreadsheet', {
      userEmail: session.email,
      isAdmin,
      agentName,
      scope,
      query: q,
      backupSpreadsheetId: sheetId
    }).catch(() => ({ ok: true, data: [] }));
  }
}

async function transferToSpreadsheetDatabase(adminEmail, retentionMode, customValue) {
  const actor = await canManageDatabaseStorage(adminEmail);
  const sheetId = String(
    process.env.BACKUP_SPREADSHEET_ID ||
    process.env.AY_SOURCE_SPREADSHEET_ID ||
    '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc'
  ).trim();
  const res = await callBuyerPortalWebApp('transferToSpreadsheetDatabase', {
    adminEmail: String(adminEmail || ''),
    retentionMode,
    customValue,
    backupSpreadsheetId: sheetId
  });
  await logDatabaseStorageAudit_('transfer_to_spreadsheet', actor, res && res.ok ? `moved=${res.rowsMoved || 0}` : `error=${(res && res.error) || 'failed'}`);
  // The bridge deletes directly in Supabase, so drop cached table reads and the backup search cache.
  invalidateMemo('sb:');
  invalidateMemo('backupTab:');
  return res;
}

// ---------- Aftersales steps + Downpayment (parity with Main Lead Center Code.js) ----------
async function resolveAftersalesActor(userEmail, userRole) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  let role = String(userRole || '').trim().toLowerCase();
  if (!emailLower) return { ok: false, error: 'User email is required.' };
  const admins = await sbSelectAll('Admin_Accounts', 'select=email,status');
  const isAdmin = admins.some(a => String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active');
  if (isAdmin && (role === 'admin' || !role)) return { ok: true, role: 'admin', agentName: '' };
  const agents = await sbSelectAll('Agent_Accounts', 'select=email,name,status');
  const agent = agents.find(a => String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active');
  if (agent && (role === 'agent' || !role)) {
    return { ok: true, role: 'agent', agentName: String(agent.name || '').trim().toLowerCase() };
  }
  return { ok: false, error: 'Admin or Agent access required.' };
}

async function canAccessAftersalesClientRef(actor, clientRef) {
  if (actor.role === 'admin') return true;
  const ref = String(clientRef || '').trim().toUpperCase();
  const rows = await sbSelectAll('Aftersales_Tracker', `select=agent,clientReferenceCode&clientReferenceCode=eq.${encodeURIComponent(ref)}`);
  return rows.some(r => String(r.agent || '').trim().toLowerCase() === actor.agentName);
}

async function getAftersalesCaseById(userEmail, userRole, caseId) {
  const actor = await resolveAftersalesActor(userEmail, userRole);
  if (!actor.ok) return actor;
  const id = String(caseId || '').trim();
  if (!id) return { ok: false, error: 'Case ID is required.' };
  const list = await getMyAftersalesCases(userEmail, actor.role);
  if (!list.ok) return list;
  const found = (list.data || []).find(c => String(c.id) === id);
  if (!found) return { ok: false, error: 'Aftersales case not found.' };
  return { ok: true, data: found };
}

async function updateAftersalesStep(userEmail, caseId, stepNumber, status, notes) {
  const actor = await resolveAftersalesActor(userEmail, '');
  if (!actor.ok) return { ok: false, error: 'Not authorized.' };
  const step = Number(stepNumber);
  if (!Number.isInteger(step) || step < 1 || step > 6) return { ok: false, error: 'Invalid step number. Must be from 1 to 6.' };
  const st = String(status || '').trim();
  if (!['Not Started', 'In Progress', 'Completed'].includes(st)) return { ok: false, error: 'Invalid status.' };

  const rows = await sbSelectAll('Aftersales_Tracker', `select=*&id=eq.${encodeURIComponent(String(caseId || ''))}`);
  const c = rows[0];
  if (!c) return { ok: false, error: 'Aftersales case not found.' };
  if (actor.role === 'agent' && String(c.agent || '').trim().toLowerCase() !== actor.agentName) {
    return { ok: false, error: 'You can only update your own Aftersales cases.' };
  }

  const today = new Date().toISOString().split('T')[0];
  const patch = {
    [`step${step}Status`]: st,
    [`step${step}Date`]: st === 'Completed' ? today : (c[`step${step}Date`] || ''),
    [`step${step}Notes`]: String(notes || '').trim(),
    db_updated_at: new Date().toISOString()
  };
  const merged = Object.assign({}, c, patch);
  let allDone = true;
  let current = 6;
  for (let i = 1; i <= 6; i++) {
    if (String(merged[`step${i}Status`] || '') !== 'Completed') { allDone = false; if (i < current) current = i; }
  }
  patch.currentStep = allDone ? 6 : current;
  patch.overallStatus = allDone ? 'Completed' : 'In Progress';
  await sbFetch(`Aftersales_Tracker?id=eq.${encodeURIComponent(String(caseId))}`, { method: 'PATCH', body: patch });
  return { ok: true, data: Object.assign({}, merged, patch) };
}

async function approveDownpaymentMonthForCRM(userEmail, userRole, clientRef, monthIndex) {
  const actor = await resolveAftersalesActor(userEmail, userRole);
  if (!actor.ok) return actor;
  const ref = String(clientRef || '').trim().toUpperCase();
  const idx = Number(monthIndex);
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (!Number.isInteger(idx) || idx < 1) return { ok: false, error: 'Invalid downpayment month.' };
  if (!(await canAccessAftersalesClientRef(actor, ref))) return { ok: false, error: 'You do not have access to this Buyer Portal account.' };
  const res = await callBuyerPortalWebApp('approveDownpaymentMonth', { userEmail, userRole: actor.role, clientRef: ref, monthIndex: idx });
  return normalizeBuyerPortalResponse(res, 'Buyer Portal could not approve this downpayment month.');
}

async function requestDownpaymentMonthRevisionForCRM(userEmail, userRole, clientRef, monthIndex, reason) {
  const actor = await resolveAftersalesActor(userEmail, userRole);
  if (!actor.ok) return actor;
  const ref = String(clientRef || '').trim().toUpperCase();
  const idx = Number(monthIndex);
  const why = String(reason || '').trim();
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (!Number.isInteger(idx) || idx < 1) return { ok: false, error: 'Invalid downpayment month.' };
  if (!why) return { ok: false, error: 'Revision reason is required.' };
  if (!(await canAccessAftersalesClientRef(actor, ref))) return { ok: false, error: 'You do not have access to this Buyer Portal account.' };
  const res = await callBuyerPortalWebApp('requestDownpaymentMonthRevision', { userEmail, userRole: actor.role, clientRef: ref, monthIndex: idx, reason: why });
  return normalizeBuyerPortalResponse(res, 'Buyer Portal could not request a downpayment revision.');
}

async function updateDownpaymentTermForCRM(userEmail, userRole, clientRef, newTerm) {
  const actor = await resolveAftersalesActor(userEmail, userRole);
  if (!actor.ok) return actor;
  const ref = String(clientRef || '').trim().toUpperCase();
  const term = Number(newTerm);
  if (!ref) return { ok: false, error: 'Client Reference Code is required.' };
  if (!Number.isInteger(term) || term < 1 || term > 36) return { ok: false, error: 'Invalid downpayment term.' };
  if (!(await canAccessAftersalesClientRef(actor, ref))) return { ok: false, error: 'Not authorized to access this buyer.' };
  const res = await callBuyerPortalWebApp('updateDownpaymentTerm', { userEmail, userRole: actor.role, clientRef: ref, newTerm: term });
  return normalizeBuyerPortalResponse(res, 'Unable to update Downpayment Term.');
}

// ---------- Messenger Inbox (parity with Main Lead Center MessengerServer.js) ----------
const INBOX_SEND_ATTEMPTS = new Set();

function inboxSafeGraphDetail(message, secret) {
  let detail = String(message || '');
  if (secret) detail = detail.split(String(secret)).join('[redacted]');
  return detail
    .replace(/https?:\/\/[^\s<>"']+/gi, '[URL removed]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/((?:access_token|appsecret_proof|client_secret|authorization)["']?\s*[:=]\s*["']?)[^\s,"'&}]+/gi, '$1[redacted]')
    .replace(/[A-Za-z0-9_\-]{80,}/g, '[redacted]')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .slice(0, 600);
}

async function inboxGetConfiguredPages() {
  return loadAllFacebookPages();
}

async function inboxVerifyUser(token) {
  const session = verifySession(token);
  const admin = session.role === 'admin';
  const emailLower = String(session.email || '').trim().toLowerCase();
  if (admin) {
    const admins = await sbSelectAll('Admin_Accounts', 'select=email,status');
    const ok = admins.some(a =>
      String(a.email || '').trim().toLowerCase() === emailLower &&
      String(a.status || 'active').trim().toLowerCase() === 'active'
    );
    if (!ok) throw new Error('Not authorized.');
  } else {
    const agents = await sbSelectAll('Agent_Accounts', 'select=email,status');
    const ok = agents.some(a =>
      String(a.email || '').trim().toLowerCase() === emailLower &&
      String(a.status || 'active').trim().toLowerCase() === 'active'
    );
    if (!ok) throw new Error('Not authorized.');
  }
  return { email: emailLower, admin };
}

async function inboxGetPageForUser(token, pageId) {
  const user = await inboxVerifyUser(token);
  const id = String(pageId || '').trim();
  const pages = await inboxGetConfiguredPages();
  const page = pages.find(p => p.id === id && (user.admin || p.agentEmails.includes(user.email)));
  if (!page) throw new Error('This Page is not assigned to your account.');
  if (!page.accessToken) throw new Error('Ask an admin to configure the Messenger Page access token.');
  return { user, page };
}

const MESSENGER_THROTTLE_CODES = new Set([4, 17, 32, 613, 80001, 80002, 80003, 80004, 80006]);
const MESSENGER_OVERLAP_MS = 24 * 3600 * 1000;
const MESSENGER_FALLBACK_WINDOW_MS = 30 * 86400 * 1000;
const MESSENGER_RECONCILE_INTERVAL_MS = 60 * 60 * 1000;
const MESSENGER_PAGE_REVISIONS = new Map();

function sleepMs_(ms) {
  return new Promise(resolve => setTimeout(resolve, Math.max(0, Number(ms) || 0)));
}

function parseMetaRateLimitHeader_(res) {
  try {
    const raw = (res && res.headers && (res.headers.get('x-business-use-case-usage') || res.headers.get('x-app-usage'))) || '';
    if (!raw) return { nearLimit: false, maxPct: 0 };
    const parsed = JSON.parse(raw);
    let maxPct = 0;
    const scanObj = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(scanObj); return; }
      for (const [k, v] of Object.entries(o)) {
        if (typeof v === 'number' && /call_count|total_cputime|total_time/i.test(k)) {
          if (v > maxPct) maxPct = v;
        } else if (v && typeof v === 'object') {
          scanObj(v);
        }
      }
    };
    scanObj(parsed);
    return { nearLimit: maxPct >= 85, maxPct };
  } catch {
    return { nearLimit: false, maxPct: 0 };
  }
}

async function inboxGraph(page, path, payload, opts = {}) {
  const defaultDelays = process.env.MESSENGER_RETRY_BASE_MS != null
    ? [Number(process.env.MESSENGER_RETRY_BASE_MS), Number(process.env.MESSENGER_RETRY_BASE_MS) * 2, Number(process.env.MESSENGER_RETRY_BASE_MS) * 4]
    : [1000, 2000, 4000];
  const retryDelays = Array.isArray(opts.retryDelaysMs) ? opts.retryDelaysMs : defaultDelays;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    const options = {
      method: payload ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${page.accessToken}` }
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    const res = await fetch(`https://graph.facebook.com/${page.version}/${path}`, options);
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch (e) {
      throw new Error('Unreadable Messenger response. Refresh before retrying.');
    }
    const rateInfo = parseMetaRateLimitHeader_(res);
    if (!res.ok || body.error) {
      const code = body && body.error ? Number(body.error.code) : 0;
      const isThrottle = MESSENGER_THROTTLE_CODES.has(code) || res.status === 429 || res.status === 503;
      if (isThrottle && attempt < retryDelays.length) {
        await sleepMs_(retryDelays[attempt]);
        continue;
      }
      const err = new Error(`Messenger rejected this request${code ? ` (code ${code})` : ''}. Check token, messaging permissions and App Review access.`);
      err.code = code;
      err.isThrottle = isThrottle;
      err.messengerRejected = true;
      err.graphDetail = inboxSafeGraphDetail(body && body.error && body.error.message, page.accessToken);
      throw err;
    }
    if (rateInfo.nearLimit && body && typeof body === 'object') {
      body._rateLimitNear = true;
      body._rateLimitPct = rateInfo.maxPct;
    }
    return body;
  }
}

async function inboxCustomer(page, conversationId) {
  const conv = String(conversationId || '').trim();
  if (!/^[a-zA-Z0-9_:\-]{1,256}$/.test(conv)) throw new Error('Invalid conversation.');
  const body = await inboxGraph(page, `${encodeURIComponent(conv)}?fields=id,participants`);
  const people = (body.participants && body.participants.data) || [];
  if (!people.some(p => String(p.id) === page.id)) {
    throw new Error('Conversation does not belong to this Page.');
  }
  const customers = people.filter(p => String(p.id) !== page.id);
  if (customers.length !== 1) throw new Error('Only individual conversations are supported.');
  return customers[0];
}

function isBlankLeadContactValue(val) {
  const s = String(val == null ? '' : val).trim();
  return !s || s === '—' || s === '-' || s.toLowerCase() === 'n/a';
}

function isCompanyOrInternalEmail_(em, page) {
  const lower = String(em || '').trim().toLowerCase();
  if (!lower || !lower.includes('@')) return true;
  if (/@innersparc\./i.test(lower) || /@facebook\.com$/i.test(lower) || /noreply@/i.test(lower)) return true;
  if (page && page.email && String(page.email).trim().toLowerCase() === lower) return true;
  return false;
}

function normalizeExtractedPhone(raw, contextIds) {
  const text = String(raw || '').trim();
  if (!text || /,/.test(text)) return '';
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(text) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}$/.test(text)) return '';
  const digits = text.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  if (/^(\d)\1+$/.test(digits)) return '';
  if (Array.isArray(contextIds) && contextIds.some(id => id && digits === String(id).replace(/\D/g, ''))) return '';
  if (!/[+\s\-().]/.test(text) && /00000$/.test(digits) && !/^09\d{9}$/.test(digits)) return '';

  if (/^639\d{9}$/.test(digits)) return '0' + digits.slice(2);
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^9\d{9}$/.test(digits)) return '0' + digits;

  if (text.startsWith('+')) return '+' + digits;
  if (digits.length >= 10 || /[\s\-().]/.test(text)) return digits;
  return '';
}

function extractContactFromMessages(messages, pageId, meta) {
  const pid = String(pageId || '');
  const list = Array.isArray(messages) ? messages.slice() : [];
  list.sort((a, b) => (Date.parse((a && a.created_time) || 0) || 0) - (Date.parse((b && b.created_time) || 0) || 0));

  const mMeta = meta && typeof meta === 'object' ? meta : {};
  let latestPhone = '';
  let latestEmail = '';
  let contactSource = '';
  let senderName = String(mMeta.customerName || '').trim();
  const pageName = String(mMeta.pageName || '').trim();
  const contextIds = [pid, mMeta.customerId, mMeta.conversationId].filter(Boolean);
  const emailRe = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const phoneRe = /(?:\+?63\s*9[\d\s\-().]{8,14}\d|09[\d\s\-().]{8,13}\d|\+?\d[\d\s\-().]{6,18}\d)/g;

  // 1. Structured Meta-provided participant fields first
  const structEmail = String(mMeta.structuredEmail || mMeta.email || '').trim();
  if (structEmail && !isCompanyOrInternalEmail_(structEmail, mMeta)) {
    latestEmail = structEmail.toLowerCase();
    contactSource = 'messenger_structured';
  }
  const structPhone = normalizeExtractedPhone(mMeta.structuredPhone || mMeta.phone || '', contextIds);
  if (structPhone) {
    latestPhone = structPhone;
    contactSource = 'messenger_structured';
  }

  // 2. Customer-authored messages (quick_reply / attachments / text)
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    if (!m || !m.from || String(m.from.id || '') === pid) continue;
    if (!senderName && m.from.name && String(m.from.name).trim() !== 'Facebook customer') {
      senderName = String(m.from.name).trim();
    }
    const qrPayload = m.quick_reply && m.quick_reply.payload ? String(m.quick_reply.payload) : '';
    const textParts = [String(m.message || ''), qrPayload].filter(Boolean);
    const text = textParts.join(' ');
    if (!text) continue;

    if (!latestEmail || contactSource !== 'messenger_structured') {
      const emails = text.match(emailRe);
      if (emails) {
        for (let j = 0; j < emails.length; j++) {
          const em = emails[j].trim().toLowerCase();
          if (em.length <= 254 && !/^[=+\-@]/.test(em) && !isCompanyOrInternalEmail_(em, mMeta)) {
            latestEmail = em;
            if (!contactSource) contactSource = qrPayload ? 'messenger_structured' : 'messenger_message';
          }
        }
      }
    }

    if (!latestPhone || contactSource !== 'messenger_structured') {
      const phones = text.match(phoneRe);
      if (phones) {
        for (let j = 0; j < phones.length; j++) {
          const ph = normalizeExtractedPhone(phones[j], contextIds);
          if (ph) {
            latestPhone = ph;
            if (!contactSource) contactSource = qrPayload ? 'messenger_structured' : 'messenger_message';
          }
        }
      }
    }
  }
  if (!contactSource && senderName) contactSource = 'messenger_conversation';
  return { contact: latestPhone, email: latestEmail, name: senderName, pageSource: pageName, contactSource };
}

function extractContactInfoFromMessages_(messages, pageId) {
  return extractContactFromMessages(messages, pageId);
}

async function syncLeadContactFromMessages_(lead, messages, pageId) {
  if (!lead || !lead.id) return lead;
  const needContact = isBlankLeadContactValue(lead.contact);
  const needEmail = isBlankLeadContactValue(lead.email);
  if (!needContact && !needEmail) return lead;

  const extracted = extractContactInfoFromMessages_(messages, pageId);
  const patch = {};
  if (needContact && extracted.contact) patch.contact = extracted.contact;
  if (needEmail && extracted.email) patch.email = extracted.email;
  if (!Object.keys(patch).length) return lead;

  patch.db_updated_at = new Date().toISOString();
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(lead.id)}`, {
    method: 'PATCH',
    body: patch
  }).catch(() => {});
  return Object.assign({}, lead, patch);
}

function buildNormalizedPhoneVariants_(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return [];
  const digits = raw.replace(/\D/g, '');
  const variants = new Set([raw]);
  if (/^09\d{9}$/.test(digits)) {
    variants.add(digits);
    variants.add('+63' + digits.slice(1));
    variants.add('63' + digits.slice(1));
  } else if (/^639\d{9}$/.test(digits)) {
    variants.add('0' + digits.slice(2));
    variants.add('+' + digits);
    variants.add(digits);
  }
  return Array.from(variants);
}

function classifyMessengerError_(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const code = Number((err && err.code) || 0);
  if (code === 190 || /oauthexception|invalid.*token|expired.*token|session has expired|missing page accesstoken/.test(msg)) {
    return 'invalid/expired Page token';
  }
  if (code === 10 || code === 200 || code === 230 || /missing.*permission|pages_messaging|pages_read_engagement/.test(msg)) {
    return 'permission missing';
  }
  if (code === 4 || code === 17 || code === 32 || code === 613 || /rate limit|too many calls|http 429/.test(msg)) {
    return 'Graph API/rate limit';
  }
  if (code === 100 || /conversation|unsupported get request|http 404|inaccessible/.test(msg)) {
    return 'conversation inaccessible';
  }
  if (/\/messages|message fetch/.test(msg)) {
    return 'message fetch error';
  }
  if (/malformed|unexpected token|json/.test(msg)) {
    return 'malformed message';
  }
  if (/duplicate|conflict|23505|unique/.test(msg)) {
    return 'duplicate/identity issue';
  }
  if (/supabase|gmerged_leads|postgrest|http 400|http 500/.test(msg)) {
    return 'Supabase insert/upsert failure';
  }
  return 'other';
}

function sanitizeMessengerErrorMsg_(err) {
  return String((err && err.message) || err || 'Unknown error')
    .replace(/(access_token|token|secret|apikey|authorization)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .slice(0, 300);
}

async function resolveMessengerPageAgentName_(page) {
  const emails = Array.isArray(page && page.agentEmails)
    ? page.agentEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
    : [];
  if (emails.length !== 1) return '';
  const identity = await resolveCanonicalAgentIdentityForSession(emails[0]).catch(() => null);
  return (identity && identity.ok && identity.canonicalDisplayName) ? identity.canonicalDisplayName : '';
}

async function inboxFindOrEnsureLead(page, customer, conversationId, extractedContact) {
  const key = `messenger-${page.id}-${String(customer.id)}`;
  const reqId = `messenger-import:${key}`;
  const leadId = `PM-${page.id}-${String(customer.id)}`;
  const extra = extractedContact && typeof extractedContact === 'object' ? extractedContact : {};

  // 1. Existing Messenger participant / PSID mapping
  let rows = await sbSelectAll('GMerged_Leads', `${LEAD_DEDUPE_SELECT}&createRequestId=eq.${encodeURIComponent(reqId)}`);
  if (!rows.length) {
    rows = await sbSelectAll('GMerged_Leads', `${LEAD_DEDUPE_SELECT}&id=eq.${encodeURIComponent(leadId)}`);
  }
  let duplicatePrevented = false;
  // 2. Normalized exact phone
  if (!rows.length && extra.contact) {
    const phoneVariants = buildNormalizedPhoneVariants_(extra.contact);
    for (const pv of phoneVariants) {
      rows = await sbSelectAll('GMerged_Leads', `${LEAD_DEDUPE_SELECT}&contact=eq.${encodeURIComponent(pv)}&limit=1`).catch(() => []);
      if (rows.length) {
        duplicatePrevented = true;
        break;
      }
    }
  }
  // 3. Normalized exact email
  if (!rows.length && extra.email) {
    rows = await sbSelectAll('GMerged_Leads', `${LEAD_DEDUPE_SELECT}&email=ilike.${encodeURIComponent(String(extra.email).trim().toLowerCase())}&limit=1`).catch(() => []);
    if (rows.length) duplicatePrevented = true;
  }
  // 4. Existing source/conversation identity
  if (!rows.length && conversationId) {
    rows = await sbSelectAll('GMerged_Leads', `${LEAD_DEDUPE_SELECT}&notes=ilike.${encodeURIComponent(`%Conversation: ${String(conversationId)}%`)}&limit=1`).catch(() => []);
    if (rows.length) duplicatePrevented = true;
  }

  if (rows.length) {
    const lead = normalizeLeadFromDb(rows[0]);
    const patch = {};
    const fieldsCaptured = { name: false, email: false, phone: false };
    const candidateName = String(extra.name || customer.name || '').trim();
    if ((!lead.name || lead.name === 'Facebook customer') && candidateName && candidateName !== 'Facebook customer') {
      patch.name = candidateName.replace(/^[=+@-]/, v => "'" + v);
      fieldsCaptured.name = true;
    }
    if (isBlankLeadContactValue(lead.contact) && extra.contact) {
      patch.contact = extra.contact;
      fieldsCaptured.phone = true;
    }
    if (isBlankLeadContactValue(lead.email) && extra.email) {
      patch.email = extra.email;
      fieldsCaptured.email = true;
    }
    if (Object.keys(patch).length) {
      patch.db_updated_at = new Date().toISOString();
      await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(lead.id)}`, {
        method: 'PATCH',
        body: patch
      });
      Object.assign(lead, patch);
    }
    lead._captureMeta = { action: Object.keys(patch).length ? 'updated' : 'unchanged', duplicatePrevented, fieldsCaptured };
    return lead;
  }

  const nowIso = new Date().toISOString();
  const today = nowIso.split('T')[0];
  const initName = String(extra.name || customer.name || 'Facebook customer').trim();
  const assignedAgent = await resolveMessengerPageAgentName_(page);
  const newLead = {
    id: leadId,
    name: initName.replace(/^[=+@-]/, v => "'" + v),
    agent: assignedAgent,
    originalAgent: assignedAgent,
    contact: extra.contact || '',
    email: extra.email || '',
    source: 'Facebook Messenger',
    leadSourcePage: String(page.name || '').replace(/^[=+@-]/, v => "'" + v),
    stage: 'Inquiry Stage',
    temperature: 'Cold',
    createRequestId: reqId,
    createdAt: today,
    lastContact: today,
    stageEnteredAt: nowIso,
    db_created_at: nowIso,
    db_updated_at: nowIso,
    sourceSheet: 'Page_Message_Leads',
    notes: `Messenger Page ID: ${page.id}\nMessenger customer ID: ${customer.id}\nConversation: ${String(conversationId || '')}` +
      (extra.contactSource ? `\nContact Source: ${extra.contactSource}` : '')
  };
  await sbFetch('GMerged_Leads', { method: 'POST', body: [toDbLeadRow(newLead)] });
  maybeAutoArchiveWhenNearQuota('lead-write').catch(() => {});
  newLead._captureMeta = {
    action: 'created',
    duplicatePrevented: false,
    fieldsCaptured: {
      name: initName !== 'Facebook customer',
      email: !!newLead.email,
      phone: !!newLead.contact
    }
  };
  return newLead;
}

async function inboxCanReadLead(user, lead) {
  if (user.admin) return true;
  const owner = String(lead.agent || '').trim().toLowerCase();
  if (!owner || owner === 'unassigned') return true;
  const identity = await resolveCanonicalAgentIdentityForSession(user.email);
  return !!(identity && identity.ok && isLeadOwnedByIdentity(lead.agent, identity));
}

async function inboxCanEditLead(user, lead) {
  if (user.admin) return true;
  const owner = String(lead.agent || '').trim().toLowerCase();
  if (!owner || owner === 'unassigned') return false;
  const identity = await resolveCanonicalAgentIdentityForSession(user.email);
  return !!(identity && identity.ok && isLeadOwnedByIdentity(lead.agent, identity));
}

async function inboxAuthorizedRecord(token, page, conversationId, user) {
  const customer = await inboxCustomer(page, conversationId);
  const lead = await inboxFindOrEnsureLead(page, customer, conversationId);
  if (!(await inboxCanReadLead(user, lead))) {
    throw new Error('This conversation is assigned to another agent.');
  }
  return { customer, lead };
}

const DEFAULT_MESSENGER_TAGS = [
  { name: 'Inquiry', color: '#2563eb' },
  { name: 'Follow Up', color: '#d97706' },
  { name: 'Urgent', color: '#dc2626' },
  { name: 'Site Tripping', color: '#059669' },
  { name: 'Reserved', color: '#7c3aed' }
];

function parseLeadTagsFromNotes(notes) {
  const m = String(notes || '').match(/(?:^|\n)Messenger Tags:\s*(\[[^\n]*\])(?:\r?\n|$)/);
  if (!m) return [];
  try {
    const arr = JSON.parse(m[1]);
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    return arr.map(t => String(t || '').trim()).filter(t => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
  } catch (ignore) {
    return [];
  }
}

function writeLeadTagsToNotes(notes, tags) {
  const clean = [];
  const seen = new Set();
  (Array.isArray(tags) ? tags : []).forEach(t => {
    const s = String(t || '').trim().slice(0, 32);
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      clean.push(s);
    }
  });
  const lines = String(notes || '').split(/\r?\n/).filter(l => !/^Messenger Tags:\s*/.test(l));
  if (clean.length) lines.push(`Messenger Tags: ${JSON.stringify(clean)}`);
  return lines.join('\n').trim();
}

async function loadMessengerTagDefinitions_() {
  try {
    const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    for (let i = 0; i < rows.length; i++) {
      const cfg = parsePostJsonCell(rows[i].submission);
      if (cfg && cfg.__type === 'messenger-tag-definitions' && Array.isArray(cfg.tags)) {
        return { tags: cfg.tags, _sheet_row: rows[i]._sheet_row };
      }
    }
  } catch (ignore) {}
  return { tags: DEFAULT_MESSENGER_TAGS.slice(), _sheet_row: null };
}

async function getMessengerTags(token) {
  try {
    await inboxVerifyUser(token);
    const { tags } = await loadMessengerTagDefinitions_();
    return { ok: true, tags };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function saveMessengerTagDefinition(token, actionOrTag, maybeTag) {
  try {
    await inboxVerifyUser(token);
    const isRemove = actionOrTag === 'remove' || (actionOrTag && actionOrTag.remove === true);
    const input = typeof actionOrTag === 'string' ? (maybeTag || {}) : (actionOrTag || {});
    const name = String(input.name || maybeTag || '').trim().slice(0, 32);
    if (!name) throw new Error('Tag name is required.');
    const rawColor = String(input.color || '#2563eb').trim();
    const color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#2563eb';

    const current = await loadMessengerTagDefinitions_();
    let tags = (current.tags || []).slice();
    const key = name.toLowerCase();
    const idx = tags.findIndex(t => String((t && t.name) || '').trim().toLowerCase() === key);

    if (isRemove) {
      tags = tags.filter((_, i) => i !== idx);
    } else if (idx >= 0) {
      tags[idx] = { name, color };
    } else {
      if (tags.length >= 30) throw new Error('Maximum of 30 custom tags reached.');
      tags.push({ name, color });
    }

    const payload = {
      __type: 'messenger-tag-definitions',
      archivedAt: '__config__',
      tags,
      updatedAt: new Date().toISOString()
    };
    if (current._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(current._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(payload), db_updated_at: payload.updatedAt }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: Date.now(), submission: JSON.stringify(payload) }]
      });
    }
    return { ok: true, tags };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function setConversationTags(token, id, conversation, tags) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const nextNotes = writeLeadTagsToNotes(record.lead.notes, tags);
    const cleanTags = parseLeadTagsFromNotes(nextNotes);
    await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(record.lead.id)}`, {
      method: 'PATCH',
      body: { notes: nextNotes, db_updated_at: new Date().toISOString() }
    });
    const updatedLead = Object.assign({}, record.lead, { notes: nextNotes });
    return { ok: true, tags: cleanTags, lead: await inboxLeadPayload(user, updatedLead) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function inboxLeadPayload(user, lead) {
  return {
    id: lead.id,
    agent: lead.agent || '',
    automatic: true,
    canEdit: await inboxCanEditLead(user, lead),
    tags: parseLeadTagsFromNotes(lead.notes),
    data: lead
  };
}

async function getMessengerWorkspace(token) {
  try {
    const user = await inboxVerifyUser(token);
    const pages = (await inboxGetConfiguredPages())
      .filter(p => user.admin || p.agentEmails.includes(user.email))
      .map(p => ({ id: p.id, name: p.name }));
    return { ok: true, admin: user.admin, pages };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function loadMessengerReconcileState_() {
  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"messenger-reconcile-state"')}*&order=_sheet_row.desc&limit=5`
  ).catch(() => []);
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'messenger-reconcile-state') {
        if (!p.checkpoints) p.checkpoints = {};
        if (!p.revisions) p.revisions = {};
        if (!Array.isArray(p.recentRuns)) p.recentRuns = [];
        return { row: r._sheet_row, state: p };
      }
    } catch {}
  }
  return {
    row: null,
    state: {
      __type: 'messenger-reconcile-state',
      archivedAt: '__config__',
      checkpoints: {},
      revisions: {},
      activeRun: null,
      lastAutoRun: null,
      lastManualRun: null,
      lastDeepRun: null,
      recentRuns: []
    }
  };
}

function classifyMessengerErrorCategory_(errMsg, errCode) {
  const msg = String(errMsg || '').toLowerCase();
  const code = Number(errCode || 0);
  if ([4, 17, 32, 613, 80001, 80002, 80003, 80004, 80005, 80006, 429].includes(code) || /rate limit|throttl/i.test(msg)) {
    return 'Rate limited';
  }
  if (code === 190 || /expired|revoked|session/i.test(msg)) {
    return 'Access expired';
  }
  if ([10, 200, 230].includes(code) || /permission|missing/i.test(msg)) {
    return 'Permission issue';
  }
  return 'Temporary Meta error';
}

function normalizeMessengerTriggerType_(rawTrigger, mode) {
  const t = String(rawTrigger || '').toUpperCase();
  if (t === 'AUTO_CRON') return 'AUTO_CRON';
  if (t === 'MANUAL_DEEP' || String(mode || '').toLowerCase() === 'deep') return 'MANUAL_DEEP';
  return 'MANUAL_INCREMENTAL';
}

function buildMessengerRunSummary_(st, finishedAtIso) {
  const s = st || {};
  const finishedAt = finishedAtIso || s.completedAt || new Date().toISOString();
  const startMs = s.startedAt ? Date.parse(s.startedAt) : NaN;
  const endMs = Date.parse(finishedAt);
  const durationMs = (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) ? (endMs - startMs) : 0;
  const mode = String(s.mode || '').toLowerCase() === 'deep' ? 'deep' : 'incremental';
  const triggerType = normalizeMessengerTriggerType_(s.triggerType, mode);
  const errors = Number(s.errors || 0);
  const pagesChecked = Number(s.pagesProcessed || 0);
  const status = s.status === 'ERROR' || (errors > 0 && pagesChecked === 0)
    ? 'ERROR'
    : (errors > 0 ? 'PARTIAL' : 'SUCCESS');
  return {
    runId: String(s.runId || `RECON-${Date.now()}`),
    triggerType,
    mode,
    startedAt: s.startedAt || finishedAt,
    finishedAt,
    durationMs,
    status,
    checkpointOverlapHours: 24,
    pagesChecked,
    pagesSkipped: Number(s.skippedPages || 0),
    conversationsChecked: Number(s.conversationsScanned || 0),
    messagesChecked: Number(s.messagesScanned || 0),
    newLeads: Number(s.leadsCreated || 0),
    existingLeadsUpdated: Number(s.leadsUpdated || 0),
    leadsCreated: Number(s.leadsCreated || 0),
    leadsUpdated: Number(s.leadsUpdated || 0),
    phonesFound: Number(s.phonesCaptured || 0),
    emailsFound: Number(s.emailsCaptured || 0),
    duplicatesAvoided: Number(s.duplicatesPrevented || 0),
    errors,
    failedPages: Array.isArray(s.failedPages) ? s.failedPages.slice(0, 50) : [],
    rateLimitedStop: Boolean(s.rateLimitedStop)
  };
}

function recordCompletedMessengerRun_(reconcileState, runSummary) {
  if (!reconcileState || !runSummary) return;
  reconcileState.activeRun = null;
  if (runSummary.triggerType === 'AUTO_CRON') {
    reconcileState.lastAutoRun = runSummary;
  } else if (runSummary.triggerType === 'MANUAL_DEEP') {
    reconcileState.lastDeepRun = runSummary;
  } else {
    reconcileState.lastManualRun = runSummary;
  }
  const existing = Array.isArray(reconcileState.recentRuns) ? reconcileState.recentRuns : [];
  reconcileState.recentRuns = [runSummary].concat(existing.filter(r => r && r.runId !== runSummary.runId)).slice(0, 10);
}

function buildMessengerReconcileStatus_(reconcileState, backfillState) {
  const rs = reconcileState || {};
  const bf = backfillState || null;
  const nowMs = Date.now();
  const STALE_RUNNING_MS = 15 * 60 * 1000;
  const DELAYED_THRESHOLD_MS = 90 * 60 * 1000;

  let activeRun = rs.activeRun && !rs.activeRun.done ? rs.activeRun : null;
  if (!activeRun && bf && !bf.done && String(bf.triggerType || '').toUpperCase() === 'AUTO_CRON') {
    activeRun = {
      runId: bf.runId || '',
      triggerType: 'AUTO_CRON',
      mode: bf.mode || 'incremental',
      startedAt: bf.startedAt || '',
      lastProgressAt: bf.lastProgressAt || bf.startedAt || '',
      currentIndex: Number(bf.currentIndex || 0),
      eligiblePages: Number(bf.eligiblePages || 0),
      pagesProcessed: Number(bf.pagesProcessed || 0),
      currentPageId: bf.currentPageId || '',
      currentPageName: bf.currentPageName || '',
      done: false
    };
  }
  if (activeRun) {
    const lpMs = Date.parse(activeRun.lastProgressAt || activeRun.startedAt || '');
    if (!Number.isFinite(lpMs) || (nowMs - lpMs) > STALE_RUNNING_MS) {
      activeRun = null;
    }
  }

  const lastAutoRun = rs.lastAutoRun || null;
  const lastAutoRefIso = lastAutoRun ? (lastAutoRun.finishedAt || lastAutoRun.startedAt || '') : '';
  const lastAutoRefMs = lastAutoRefIso ? Date.parse(lastAutoRefIso) : NaN;

  let health = 'Not Configured';
  if (activeRun && activeRun.triggerType === 'AUTO_CRON') {
    health = 'Running';
  } else if (!lastAutoRun) {
    health = 'Not Configured';
  } else if (String(lastAutoRun.status || '').toUpperCase() === 'ERROR') {
    health = 'Error';
  } else if (!Number.isFinite(lastAutoRefMs) || (nowMs - lastAutoRefMs) > DELAYED_THRESHOLD_MS) {
    health = 'Delayed';
  } else {
    health = 'Active';
  }

  const nextBaseMs = Number.isFinite(lastAutoRefMs) ? lastAutoRefMs : nowMs;
  const nextExpectedMs = Math.floor(nextBaseMs / 3600000) * 3600000 + 3600000;

  return {
    enabled: true,
    health,
    scheduler: 'Supabase Cron',
    schedule: '0 * * * *',
    scheduleLabel: 'Every 60 minutes',
    modeLabel: 'Incremental',
    checkpointOverlapHours: 24,
    endpoint: '/api/cron-messenger-reconcile',
    activeRun,
    lastAutoRun,
    lastManualRun: rs.lastManualRun || null,
    lastDeepRun: rs.lastDeepRun || null,
    recentRuns: Array.isArray(rs.recentRuns) ? rs.recentRuns.slice(0, 10) : [],
    nextExpectedRun: new Date(nextExpectedMs).toISOString()
  };
}

async function getMessengerReconcileStatus(token) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    const [reconcileLoaded, backfillLoaded] = await Promise.all([
      loadMessengerReconcileState_().catch(() => ({ state: null })),
      loadMessengerBackfillState_().catch(() => ({ state: null }))
    ]);
    return {
      ok: true,
      reconcileStatus: buildMessengerReconcileStatus_(
        reconcileLoaded && reconcileLoaded.state,
        backfillLoaded && backfillLoaded.state
      )
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function saveMessengerReconcileState_(rowId, stateObj) {
  const payload = Object.assign({ __type: 'messenger-reconcile-state', archivedAt: '__config__' }, stateObj);
  const nowIso = new Date().toISOString();
  if (rowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(rowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: nowIso }
    });
    invalidateMemo('fbReconcile:');
    return rowId;
  }
  const newId = Date.now() * 100 + Math.floor(Math.random() * 100);
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: newId, submission: JSON.stringify(payload) }]
  });
  invalidateMemo('fbReconcile:');
  return newId;
}

async function bumpMessengerPageRevision_(pageId) {
  const pid = String(pageId || '').trim();
  if (!pid) return '';
  const nowIso = new Date().toISOString();
  MESSENGER_PAGE_REVISIONS.set(pid, nowIso);
  try {
    const loaded = await loadMessengerReconcileState_();
    const st = loaded.state || { checkpoints: {}, revisions: {} };
    if (!st.revisions) st.revisions = {};
    st.revisions[pid] = nowIso;
    await saveMessengerReconcileState_(loaded.row, st);
  } catch {}
  return nowIso;
}

async function getMessengerRevision(token, id) {
  try {
    const { page } = await inboxGetPageForUser(token, id);
    const pid = String((page && page.id) || id || '').trim();
    let rev = MESSENGER_PAGE_REVISIONS.get(pid) || '';
    if (!rev) {
      const loaded = await memoRead('fbReconcile:rev', 10000, () => loadMessengerReconcileState_()).catch(() => null);
      rev = (loaded && loaded.state && loaded.state.revisions && loaded.state.revisions[pid]) || '0';
      if (rev && rev !== '0') MESSENGER_PAGE_REVISIONS.set(pid, rev);
    }
    return { ok: true, pageId: pid, revision: String(rev), updatedAt: rev === '0' ? '' : String(rev) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

const MESSENGER_AUTOCAPTURE_LAST = new Map();
const MESSENGER_AUTOCAPTURE_INFLIGHT = new Map();
const MESSENGER_AUTOCAPTURE_COOLDOWN_MS = 2 * 60 * 1000;

async function autoCapturePageConversations_(page, preloadedConversations, existingLeadRowsOpt, force, opts = {}) {
  if (!page || !page.id || !page.accessToken) return { pageId: String((page && page.id) || ''), checked: 0, captured: 0, hasMoreForPage: false, nextCursor: '', error: 'Missing Page accessToken' };
  const pid = String(page.id);
  const now = Date.now();
  if (!force && (now - (MESSENGER_AUTOCAPTURE_LAST.get(pid) || 0)) < MESSENGER_AUTOCAPTURE_COOLDOWN_MS) {
    return { pageId: pid, checked: 0, captured: 0, skippedCooldown: true, hasMoreForPage: false, nextCursor: '' };
  }
  if (!opts.afterCursor && MESSENGER_AUTOCAPTURE_INFLIGHT.has(pid)) {
    return MESSENGER_AUTOCAPTURE_INFLIGHT.get(pid);
  }

  const run = (async () => {
    MESSENGER_AUTOCAPTURE_LAST.set(pid, Date.now());
    let checked = 0;
    let captured = 0;
    let hasMoreForPage = false;
    let nextConvCursor = '';
    const maxConvPages = Number(opts.maxConvPages) > 0 ? Number(opts.maxConvPages) : 10;
    const deadlineMs = Number(opts.deadlineMs) > 0 ? Number(opts.deadlineMs) : 0;
    const isIncremental = opts.incremental === true;
    const cutoffMs = Number(opts.cutoffMs) > 0 ? Number(opts.cutoffMs) : 0;
    let maxUpdatedMs = 0;
    let rateLimitNear = false;
    try {
      let conversations = Array.isArray(preloadedConversations) ? preloadedConversations : null;
      if (!conversations) {
        conversations = [];
        const fields = 'id,participants{id,name,email},updated_time,messages.limit(30){from,created_time,message,quick_reply,attachments}';
        let afterCursor = String(opts.afterCursor || '').trim();
        for (let pageHop = 0; pageHop < maxConvPages; pageHop++) {
          const cursorParam = afterCursor ? `&after=${encodeURIComponent(afterCursor)}` : '';
          const body = await inboxGraph(page, `${pid}/conversations?platform=messenger&limit=25&fields=${encodeURIComponent(fields)}${cursorParam}`);
          if (body && body._rateLimitNear) rateLimitNear = true;
          const chunk = (body && body.data) || [];
          let reachedCutoff = false;
          for (const c of chunk) {
            const utMs = c && c.updated_time ? Date.parse(c.updated_time) : NaN;
            if (Number.isFinite(utMs) && utMs > maxUpdatedMs) maxUpdatedMs = utMs;
            if (isIncremental && cutoffMs > 0 && Number.isFinite(utMs) && utMs < cutoffMs) {
              reachedCutoff = true;
              continue;
            }
            conversations.push(c);
          }
          if (reachedCutoff || rateLimitNear) {
            hasMoreForPage = false;
            nextConvCursor = '';
            break;
          }
          const nextCursor = body && body.paging && body.paging.cursors && body.paging.cursors.after;
          if (!nextCursor || !body.paging.next || chunk.length === 0) break;
          if (pageHop + 1 >= maxConvPages || (deadlineMs && Date.now() >= deadlineMs)) {
            hasMoreForPage = true;
            nextConvCursor = String(nextCursor);
            break;
          }
          afterCursor = nextCursor;
        }
      }
      if (!conversations.length) {
        return { pageId: pid, checked: 0, messagesScanned: 0, captured: 0, leadsCreated: 0, leadsUpdated: 0, namesCaptured: 0, emailsCaptured: 0, phonesCaptured: 0, duplicatesPrevented: 0, hasMoreForPage: false, nextCursor: '' };
      }

      const prefix = `messenger-import:messenger-${pid}-`;
      const leadRows = Array.isArray(existingLeadRowsOpt)
        ? existingLeadRowsOpt
        : await sbSelectAll('GMerged_Leads', `select=id,createRequestId,contact,email,name&createRequestId=like.${encodeURIComponent(prefix + '%')}`).catch(() => []);
      const byReqId = new Map();
      leadRows.forEach(r => { if (r && r.createRequestId) byReqId.set(String(r.createRequestId), r); });

      let messagesScanned = 0;
      let leadsCreated = 0;
      let leadsUpdated = 0;
      let namesCaptured = 0;
      let emailsCaptured = 0;
      let phonesCaptured = 0;
      let duplicatesPrevented = 0;
      let convErrors = 0;
      const errorBreakdown = {};
      const capturedRecords = [];

      for (let i = 0; i < conversations.length; i++) {
        const c = conversations[i];
        const people = (c && c.participants && c.participants.data) || [];
        if (!people.some(p => String(p.id) === pid)) continue;
        const others = people.filter(p => String(p.id) !== pid);
        if (others.length !== 1) continue;
        const customer = others[0];
        checked++;

        try {
          const reqId = `${prefix}${String(customer.id)}`;
          const existing = byReqId.get(reqId);
          if (existing && !isBlankLeadContactValue(existing.contact) && !isBlankLeadContactValue(existing.email)) {
            duplicatesPrevented++;
            continue; // Already has both contact & email; skip extra Graph/DB writes
          }

          const msgs = ((c.messages && c.messages.data) || []).slice();
          let msgPaging = c.messages && c.messages.paging;
          for (let mHop = 0; mHop < 4 && msgPaging && msgPaging.next && msgPaging.cursors && msgPaging.cursors.after; mHop++) {
            if (deadlineMs && Date.now() >= deadlineMs) break;
            const preview = extractContactFromMessages(msgs, pid, {
              customerName: customer.name,
              customerId: customer.id,
              conversationId: c.id,
              pageName: page.name,
              structuredEmail: customer.email
            });
            if (preview.contact && preview.email) break;
            const mBody = await inboxGraph(page, `${c.id}/messages?limit=30&fields=${encodeURIComponent('from,created_time,message,quick_reply,attachments')}&after=${encodeURIComponent(msgPaging.cursors.after)}`);
            const mChunk = (mBody && mBody.data) || [];
            if (!mChunk.length) break;
            msgs.push(...mChunk);
            msgPaging = mBody && mBody.paging;
          }
          messagesScanned += msgs.length;

          const extracted = extractContactFromMessages(msgs, pid, {
            customerName: customer.name,
            customerId: customer.id,
            conversationId: c.id,
            pageName: page.name,
            structuredEmail: customer.email
          });
          if (!extracted.contact && !extracted.email) continue;

          const savedLead = await inboxFindOrEnsureLead(page, customer, c.id, extracted);
          const meta = (savedLead && savedLead._captureMeta) || {};
          if (meta.action === 'created') { leadsCreated++; captured++; }
          else if (meta.action === 'updated') { leadsUpdated++; captured++; }
          if (meta.duplicatePrevented) duplicatesPrevented++;
          if (meta.fieldsCaptured) {
            if (meta.fieldsCaptured.name) namesCaptured++;
            if (meta.fieldsCaptured.email) emailsCaptured++;
            if (meta.fieldsCaptured.phone) phonesCaptured++;
          }
          if (meta.action === 'created' || meta.action === 'updated') {
            capturedRecords.push({
              pageId: pid,
              pageName: page.name || pid,
              conversationId: String(c.id || ''),
              psid: String(customer.id || ''),
              name: savedLead.name || '',
              email: savedLead.email || '',
              phone: savedLead.contact || '',
              action: meta.action,
              leadId: savedLead.id || ''
            });
          }
        } catch (convErr) {
          convErrors++;
          const cat = classifyMessengerError_(convErr);
          errorBreakdown[cat] = (errorBreakdown[cat] || 0) + 1;
        }
      }
      if (captured > 0) invalidateMemo('leads:');
      return {
        pageId: pid,
        checked,
        messagesScanned,
        captured,
        leadsCreated,
        leadsUpdated,
        namesCaptured,
        emailsCaptured,
        phonesCaptured,
        duplicatesPrevented,
        convErrors,
        errorBreakdown,
        capturedRecords,
        maxUpdatedAt: maxUpdatedMs > 0 ? new Date(maxUpdatedMs).toISOString() : '',
        rateLimitNear,
        hasMoreForPage,
        nextCursor: nextConvCursor
      };
    } catch (err) {
      const cat = classifyMessengerError_(err);
      const errCode = Number((err && err.code) || 0);
      const statusType = (err && err.isThrottle) || MESSENGER_THROTTLE_CODES.has(errCode)
        ? 'THROTTLED'
        : (errCode === 190 ? 'TOKEN_EXPIRED'
        : ((errCode === 10 || errCode === 200 || errCode === 230) ? 'PERMISSION_ERROR' : 'OTHER_ERROR'));
      return {
        pageId: pid,
        checked,
        messagesScanned: 0,
        captured,
        leadsCreated: 0,
        leadsUpdated: 0,
        namesCaptured: 0,
        emailsCaptured: 0,
        phonesCaptured: 0,
        duplicatesPrevented: 0,
        convErrors: 1,
        errorBreakdown: { [cat]: 1 },
        capturedRecords: [],
        hasMoreForPage: false,
        nextCursor: '',
        error: sanitizeMessengerErrorMsg_(err),
        errorCategory: cat,
        statusType
      };
    }
  })();

  MESSENGER_AUTOCAPTURE_INFLIGHT.set(pid, run);
  try {
    return await run;
  } finally {
    MESSENGER_AUTOCAPTURE_INFLIGHT.delete(pid);
  }
}

async function autoCaptureMessengerContactsBatch(options) {
  try {
    const opts = options && typeof options === 'object' ? options : {};
    const pages = await inboxGetConfiguredPages();
    const withToken = pages.filter(p => p && p.accessToken && String(p.status || 'active').toLowerCase() !== 'inactive');
    if (!withToken.length) {
      const msg = 'No active Facebook Pages with an accessToken found.';
      await logSystemExecution('SYS_MSG_AUTOCAPTURE', 'ERROR', msg, { pagesTotal: pages.length }).catch(() => {});
      return { ok: false, error: msg, pagesChecked: 0, leadsCaptured: 0, results: [] };
    }
    const maxPages = opts.maxPages ? Math.max(1, Number(opts.maxPages)) : withToken.length;
    const slice = withToken.slice(0, maxPages);
    let pagesChecked = 0;
    let leadsCaptured = 0;
    const errors = [];
    const results = [];
    const CONCURRENCY = 5;
    for (let i = 0; i < slice.length; i += CONCURRENCY) {
      const batch = slice.slice(i, i + CONCURRENCY);
      const batchOut = await Promise.all(batch.map(async (pg) => {
        const r = await autoCapturePageConversations_(pg, null, null, !!opts.force);
        return { pg, r };
      }));
      batchOut.forEach(({ pg, r }) => {
        if (!r.skippedCooldown) pagesChecked++;
        leadsCaptured += Number(r.captured) || 0;
        if (r.error) errors.push(`${pg.name || pg.id}: ${r.error}`);
        results.push({
          id: pg.id,
          name: pg.name || pg.id,
          status: r.error ? 'Failed' : 'Processed',
          checked: Number(r.checked) || 0,
          captured: Number(r.captured) || 0,
          reason: r.error || ''
        });
      });
    }
    const status = errors.length && leadsCaptured === 0 ? 'ERROR' : 'SUCCESS';
    const summaryMsg = `Scanned ${pagesChecked} Page(s), captured ${leadsCaptured} contact(s)` + (errors.length ? ` | Errors: ${errors.slice(0, 2).join('; ')}` : '');
    await logSystemExecution(
      'SYS_MSG_AUTOCAPTURE',
      status,
      summaryMsg,
      { pagesChecked, leadsCaptured, errorCount: errors.length }
    ).catch(() => {});
    return { ok: status === 'SUCCESS', totalPages: pages.length, pagesChecked, leadsCaptured, errors, results };
  } catch (e) {
    await logSystemExecution('SYS_MSG_AUTOCAPTURE', 'ERROR', e.message, {}).catch(() => {});
    return { ok: false, error: e.message };
  }
}

async function loadMessengerBackfillState_() {
  const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc').catch(() => []);
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'messenger-backfill-state') return { row: r._sheet_row, state: p };
    } catch (ignore) {}
  }
  return { row: null, state: null };
}

async function saveMessengerBackfillState_(rowId, stateObj) {
  const payload = Object.assign({ __type: 'messenger-backfill-state', archivedAt: '__config__' }, stateObj);
  const nowIso = new Date().toISOString();
  if (rowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(rowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: nowIso }
    });
    return rowId;
  }
  const newId = Date.now() * 100 + Math.floor(Math.random() * 100);
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: newId, submission: JSON.stringify(payload) }]
  });
  return newId;
}

async function getMessengerBackfillStatus(token) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  const loaded = await loadMessengerBackfillState_();
  return { ok: true, state: loaded.state || null };
}

async function runMessengerBackfillStep(token, opts = {}) {
  const isCron = opts.internalCron === true;
  const user = isCron ? { email: 'supabase-cron', role: 'it' } : verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  const stepStartedAt = Date.now();
  const STEP_BUDGET_MS = Number(opts.stepBudgetMs) > 0 ? Number(opts.stepBudgetMs) : 22000;
  const MAX_CHUNKS = Number(opts.maxChunks) > 0 ? Number(opts.maxChunks) : 50;
  const allPages = await loadAllFacebookPages();
  const byId = new Map(allPages.map(p => [p.id, p]));
  const [loaded, reconcileLoaded] = await Promise.all([
    loadMessengerBackfillState_(),
    loadMessengerReconcileState_()
  ]);
  let st = loaded.state;
  const requestedMode = String(opts.mode || '').toLowerCase() === 'deep' ? 'deep' : 'incremental';

  if (!st || st.done || opts.restart === true) {
    const results = [];
    const validPageIds = [];
    let skippedPages = 0;
    const activePages = [];
    for (const p of allPages) {
      if (String(p.status || 'active').toLowerCase() === 'inactive') {
        skippedPages++;
        results.push({ id: p.id, name: p.name, status: 'Skipped (Inactive)', checked: 0, messagesScanned: 0, captured: 0, leadsCreated: 0, leadsUpdated: 0, reason: 'Page is inactive' });
      } else {
        activePages.push(p);
      }
    }
    for (let i = 0; i < activePages.length; i += 6) {
      const slice = activePages.slice(i, i + 6);
      const checks = await Promise.all(slice.map(p => verifyFacebookPageReadiness_(p, { autoSubscribe: false }).then(rd => ({ p, rd }))));
      for (const { p, rd } of checks) {
        if (rd.tokenStatus !== 'Valid' && rd.tokenStatus !== 'Expiring Soon' && rd.tokenStatus !== 'Connected') {
          skippedPages++;
          results.push({ id: p.id, name: p.name, status: 'Skipped (' + rd.tokenStatus + ')', checked: 0, messagesScanned: 0, captured: 0, leadsCreated: 0, leadsUpdated: 0, reason: rd.failureReason || rd.tokenStatus });
        } else {
          validPageIds.push(p.id);
        }
      }
    }
    const triggerType = normalizeMessengerTriggerType_(opts.triggerType, requestedMode);
    st = {
      runId: crypto.randomUUID(),
      mode: requestedMode,
      triggerType,
      done: validPageIds.length === 0,
      status: validPageIds.length === 0 ? 'SUCCESS' : 'STARTED',
      startedAt: new Date().toISOString(),
      lastProgressAt: new Date().toISOString(),
      totalPages: allPages.length,
      eligiblePages: validPageIds.length,
      validPageIds,
      currentIndex: 0,
      currentPageId: validPageIds.length ? validPageIds[0] : '',
      currentPageName: validPageIds.length ? ((byId.get(validPageIds[0]) || {}).name || validPageIds[0]) : '',
      currentPageCursor: '',
      pagesProcessed: 0,
      skippedPages,
      conversationsScanned: 0,
      messagesScanned: 0,
      leadsCreated: 0,
      leadsUpdated: 0,
      namesCaptured: 0,
      emailsCaptured: 0,
      phonesCaptured: 0,
      duplicatesPrevented: 0,
      errors: 0,
      failedPages: [],
      perPageStats: (st && st.perPageStats) || {},
      results
    };
    loaded.row = await saveMessengerBackfillState_(loaded.row, st);
    if (st.done) {
      recordCompletedMessengerRun_(reconcileLoaded.state, buildMessengerRunSummary_(st, st.lastProgressAt));
      reconcileLoaded.row = await saveMessengerReconcileState_(reconcileLoaded.row, reconcileLoaded.state).catch(() => reconcileLoaded.row);
      return { ok: true, hasMore: false, state: st };
    }
    reconcileLoaded.state.activeRun = {
      runId: st.runId,
      triggerType: st.triggerType,
      mode: st.mode,
      startedAt: st.startedAt,
      lastProgressAt: st.lastProgressAt,
      currentIndex: 0,
      eligiblePages: st.eligiblePages,
      pagesProcessed: 0,
      currentPageId: st.currentPageId,
      currentPageName: st.currentPageName,
      done: false
    };
    reconcileLoaded.row = await saveMessengerReconcileState_(reconcileLoaded.row, reconcileLoaded.state).catch(() => reconcileLoaded.row);
  }

  // Bounded chunked execution: checkpoint after every chunk and stop before Vercel timeout
  let chunksThisStep = 0;
  while (!st.done && st.currentIndex < st.validPageIds.length && chunksThisStep < MAX_CHUNKS && (Date.now() - stepStartedAt) < STEP_BUDGET_MS) {
    chunksThisStep++;
    const pid = st.validPageIds[st.currentIndex];
    const pg = byId.get(pid);
    if (!pg) {
      st.currentPageCursor = '';
      st.currentIndex++;
      if (st.currentIndex >= st.validPageIds.length) {
        st.done = true;
        st.status = 'SUCCESS';
        st.completedAt = new Date().toISOString();
        st.currentPageName = '';
        st.currentPageId = '';
      }
      loaded.row = await saveMessengerBackfillState_(loaded.row, st);
      continue;
    }

    const isFirstChunkOfPage = !st.currentPageCursor;
    const runMode = st.mode === 'deep' ? 'deep' : 'incremental';
    const cpMap = (reconcileLoaded.state && reconcileLoaded.state.checkpoints) || {};
    const prevCp = cpMap[pid] || null;
    const prevCaptureAt = (prevCp && (prevCp.lastMessengerSyncAt || prevCp.lastSuccessfulMessengerSyncAt)) ||
      (st.perPageStats && st.perPageStats[pid] && st.perPageStats[pid].lastCaptureAt) || '';
    const baseMs = prevCaptureAt ? Date.parse(prevCaptureAt) : NaN;
    const cutoffMs = runMode === 'incremental'
      ? (Number.isFinite(baseMs) ? (baseMs - MESSENGER_OVERLAP_MS) : (Date.now() - MESSENGER_FALLBACK_WINDOW_MS))
      : 0;
    const checkpointFallback = runMode === 'incremental' && !Number.isFinite(baseMs) ? '30d' : '';

    st.currentPageId = pid;
    st.currentPageName = pg.name || pid;
    const r = await autoCapturePageConversations_(pg, null, null, true, {
      afterCursor: st.currentPageCursor || '',
      maxConvPages: 1,
      deadlineMs: stepStartedAt + STEP_BUDGET_MS,
      incremental: runMode === 'incremental',
      cutoffMs
    });

    const addChecked = Number(r.checked) || 0;
    const addMsgs = Number(r.messagesScanned) || 0;
    const addCaptured = Number(r.captured) || 0;
    const addCreated = Number(r.leadsCreated) || 0;
    const addUpdated = Number(r.leadsUpdated) || 0;
    const addPhones = Number(r.phonesCaptured) || 0;
    const addEmails = Number(r.emailsCaptured) || 0;
    const addErrors = (r.error ? 1 : 0) + (Number(r.convErrors) || 0);

    st.conversationsScanned += addChecked;
    st.messagesScanned += addMsgs;
    st.leadsCreated += addCreated;
    st.leadsUpdated += addUpdated;
    st.namesCaptured += Number(r.namesCaptured) || 0;
    st.emailsCaptured += addEmails;
    st.phonesCaptured += addPhones;
    st.duplicatesPrevented += Number(r.duplicatesPrevented) || 0;
    st.errors += addErrors;
    if (!Array.isArray(st.failedPages)) st.failedPages = [];
    if (r.error) {
      const errNowIso = new Date().toISOString();
      st.failedPages.push({
        pageId: pid,
        pageName: pg.name || pid,
        category: classifyMessengerErrorCategory_(r.error, r.errorCode),
        timestamp: errNowIso
      });
    }
    st.errorBreakdown = st.errorBreakdown || {};
    if (r.errorBreakdown && typeof r.errorBreakdown === 'object') {
      Object.keys(r.errorBreakdown).forEach(k => {
        st.errorBreakdown[k] = (st.errorBreakdown[k] || 0) + Number(r.errorBreakdown[k] || 0);
      });
    }
    if (Array.isArray(r.capturedRecords) && r.capturedRecords.length) {
      st.capturedRecords = (st.capturedRecords || []).concat(r.capturedRecords).slice(-100);
    }

    const nowIso = new Date().toISOString();
    st.lastProgressAt = nowIso;

    const prevPageStat = (!isFirstChunkOfPage && st.perPageStats[pid]) ? st.perPageStats[pid] : null;
    st.perPageStats[pid] = {
      lastCaptureAt: nowIso,
      conversationsScanned: (prevPageStat ? Number(prevPageStat.conversationsScanned || 0) : 0) + addChecked,
      leadsCreated: (prevPageStat ? Number(prevPageStat.leadsCreated || 0) : 0) + addCreated,
      contactsEnriched: (prevPageStat ? Number(prevPageStat.contactsEnriched || 0) : 0) + addUpdated,
      phonesCaptured: (prevPageStat ? Number(prevPageStat.phonesCaptured || 0) : 0) + addPhones,
      emailsCaptured: (prevPageStat ? Number(prevPageStat.emailsCaptured || 0) : 0) + addEmails,
      errors: (prevPageStat ? Number(prevPageStat.errors || 0) : 0) + addErrors
    };

    let resEntry = st.results.find(x => x && String(x.id) === String(pid));
    if (!resEntry) {
      resEntry = {
        id: pid,
        name: pg.name || pid,
        status: 'Running',
        checked: 0,
        messagesScanned: 0,
        captured: 0,
        leadsCreated: 0,
        leadsUpdated: 0,
        phonesCaptured: 0,
        emailsCaptured: 0,
        errors: 0,
        reason: ''
      };
      st.results.push(resEntry);
    }
    resEntry.checked += addChecked;
    resEntry.messagesScanned += addMsgs;
    resEntry.captured += addCaptured;
    resEntry.leadsCreated += addCreated;
    resEntry.leadsUpdated += addUpdated;
    resEntry.phonesCaptured = (Number(resEntry.phonesCaptured) || 0) + addPhones;
    resEntry.emailsCaptured = (Number(resEntry.emailsCaptured) || 0) + addEmails;
    resEntry.errors = (Number(resEntry.errors) || 0) + addErrors;
    if (r.error) resEntry.reason = r.error;

    if (r.hasMoreForPage && r.nextCursor && !r.error) {
      st.currentPageCursor = r.nextCursor;
      resEntry.status = 'In Progress';
    } else {
      st.currentPageCursor = '';
      resEntry.status = r.error ? (r.statusType || 'Failed') : 'Completed';
      if (addCreated > 0 || addUpdated > 0) {
        await bumpMessengerPageRevision_(pid);
      }
      if (!reconcileLoaded.state.checkpoints) reconcileLoaded.state.checkpoints = {};
      const existingCp = reconcileLoaded.state.checkpoints[pid] || { pageId: pid };
      const isAutoTrigger = String(st.triggerType || '').toUpperCase() === 'AUTO_CRON';
      if (!r.error) {
        reconcileLoaded.state.checkpoints[pid] = {
          pageId: pid,
          lastMessengerSyncAt: nowIso,
          lastSuccessfulMessengerSyncAt: nowIso,
          lastIncrementalSyncAt: runMode === 'incremental' ? nowIso : (existingCp.lastIncrementalSyncAt || ''),
          lastAutoReconcileAt: isAutoTrigger ? nowIso : (existingCp.lastAutoReconcileAt || ''),
          lastRunConversationsChecked: resEntry.checked,
          lastRunNewLeads: resEntry.leadsCreated,
          lastRunUpdatedLeads: resEntry.leadsUpdated,
          lastRunPhonesFound: resEntry.phonesCaptured,
          lastRunEmailsFound: resEntry.emailsCaptured,
          lastRunErrors: resEntry.errors,
          checkpointStatus: 'Up to date',
          lastMessengerConversationUpdatedAt: r.maxUpdatedAt || existingCp.lastMessengerConversationUpdatedAt || '',
          lastIncrementalRunAt: nowIso,
          lastIncrementalStatus: 'SUCCESS',
          lastFailureReason: '',
          checkpointFallback: checkpointFallback || existingCp.checkpointFallback || ''
        };
      } else {
        // Checkpoint safety: NEVER advance lastMessengerSyncAt / lastSuccessfulMessengerSyncAt on failure
        reconcileLoaded.state.checkpoints[pid] = Object.assign({}, existingCp, {
          pageId: pid,
          lastIncrementalRunAt: nowIso,
          lastRunConversationsChecked: resEntry.checked,
          lastRunNewLeads: resEntry.leadsCreated,
          lastRunUpdatedLeads: resEntry.leadsUpdated,
          lastRunPhonesFound: resEntry.phonesCaptured,
          lastRunEmailsFound: resEntry.emailsCaptured,
          lastRunErrors: resEntry.errors,
          checkpointStatus: 'Needs retry',
          lastIncrementalStatus: r.statusType || 'OTHER_ERROR',
          lastFailureReason: String(r.error || '').slice(0, 200)
        });
      }

      st.pagesProcessed++;
      st.currentIndex++;
      if (st.currentIndex >= st.validPageIds.length) {
        st.done = true;
        st.status = 'SUCCESS';
        st.completedAt = nowIso;
        st.currentPageName = '';
        st.currentPageId = '';
        recordCompletedMessengerRun_(reconcileLoaded.state, buildMessengerRunSummary_(st, nowIso));
      } else {
        const nextPid = st.validPageIds[st.currentIndex];
        const nextPg = byId.get(nextPid);
        st.currentPageId = nextPid;
        st.currentPageName = (nextPg && nextPg.name) || nextPid || '';
        reconcileLoaded.state.activeRun = {
          runId: st.runId,
          triggerType: normalizeMessengerTriggerType_(st.triggerType, st.mode),
          mode: st.mode,
          startedAt: st.startedAt,
          lastProgressAt: nowIso,
          currentIndex: st.currentIndex,
          eligiblePages: st.eligiblePages,
          pagesProcessed: st.pagesProcessed,
          currentPageId: st.currentPageId,
          currentPageName: st.currentPageName,
          done: false
        };
      }
      reconcileLoaded.row = await saveMessengerReconcileState_(reconcileLoaded.row, reconcileLoaded.state);
    }

    // Checkpoint immediately after every bounded chunk
    loaded.row = await saveMessengerBackfillState_(loaded.row, st);
    if (r.rateLimitNear || r.statusType === 'THROTTLED') {
      st.rateLimitedStop = true;
      break;
    }
  }

  invalidateMemo('leads:');
  return { ok: true, hasMore: !st.done, state: st };
}

async function runScheduledMessengerReconcile(opts = {}) {
  const startedAt = new Date().toISOString();
  let stepRes = await runMessengerBackfillStep(null, {
    internalCron: true,
    mode: 'incremental',
    triggerType: 'AUTO_CRON',
    restart: true,
    stepBudgetMs: opts.stepBudgetMs || 22000,
    maxChunks: opts.maxChunks || 50
  });
  while (stepRes.ok && stepRes.state && !stepRes.state.done && !stepRes.state.rateLimitedStop) {
    stepRes = await runMessengerBackfillStep(null, {
      internalCron: true,
      mode: 'incremental',
      triggerType: 'AUTO_CRON',
      restart: false,
      stepBudgetMs: opts.stepBudgetMs || 22000,
      maxChunks: opts.maxChunks || 50
    });
  }
  const s = (stepRes && stepRes.state) || {};
  const finishedAt = new Date().toISOString();
  const summaryRun = buildMessengerRunSummary_(Object.assign({}, s, {
    startedAt: s.startedAt || startedAt,
    triggerType: 'AUTO_CRON',
    mode: 'incremental'
  }), finishedAt);
  try {
    const recLoaded = await loadMessengerReconcileState_();
    recordCompletedMessengerRun_(recLoaded.state, summaryRun);
    await saveMessengerReconcileState_(recLoaded.row, recLoaded.state);
  } catch {}
  return { ok: Boolean(stepRes && stepRes.ok), ...summaryRun };
}

async function runMessengerBackfill(token) {
  let stepRes = await runMessengerBackfillStep(token, { restart: true });
  while (stepRes.ok && stepRes.state && !stepRes.state.done) {
    stepRes = await runMessengerBackfillStep(token, { restart: false });
  }
  if (!stepRes.ok) return stepRes;
  const s = stepRes.state || {};
  return {
    ok: true,
    totalPages: s.totalPages || 0,
    pagesChecked: s.pagesProcessed || 0,
    skippedPages: s.skippedPages || 0,
    leadsCaptured: (s.leadsCreated || 0) + (s.leadsUpdated || 0),
    state: s,
    results: s.results || []
  };
}

const WEBHOOK_SEEN_MIDS = new Map();
async function loadWebhookSeenMids_() {
  const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc').catch(() => []);
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'messenger-webhook-dedupe') {
        const mids = Array.isArray(p.mids) ? p.mids : [];
        return { row: r._sheet_row, mids };
      }
    } catch (ignore) {}
  }
  return { row: null, mids: [] };
}

async function saveWebhookSeenMids_(rowId, mids) {
  const bounded = mids.slice(-250);
  const payload = { __type: 'messenger-webhook-dedupe', archivedAt: '__config__', mids: bounded };
  const nowIso = new Date().toISOString();
  if (rowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(rowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: nowIso }
    }).catch(() => {});
    return rowId;
  }
  const newId = Date.now() * 100 + Math.floor(Math.random() * 100);
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: newId, submission: JSON.stringify(payload) }]
  }).catch(() => {});
  return newId;
}

async function handleMessengerWebhookPayload_(body) {
  if (!body || body.object !== 'page' || !Array.isArray(body.entry)) {
    return { ok: false, error: 'Unsupported webhook payload' };
  }
  const pages = await loadAllFacebookPages();
  const byId = new Map(pages.map(p => [p.id, p]));
  const dedupeStore = await loadWebhookSeenMids_();
  const seenSet = new Set(dedupeStore.mids);
  let dedupeDirty = false;
  let processedEvents = 0;
  let leadsAffected = 0;
  let errors = 0;

  const bumpedPageIds = new Set();

  for (const entry of body.entry) {
    const pageId = String((entry && entry.id) || '').trim();
    const page = byId.get(pageId);
    if (!page || String(page.status || 'active').toLowerCase() === 'inactive') continue;
    const events = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const ev of events) {
      try {
        const senderId = String((ev && ev.sender && ev.sender.id) || '').trim();
        if (!senderId || senderId === pageId) continue;
        const msg = ev.message || {};
        if (msg.is_echo) continue;
        const mid = String(msg.mid || '');
        if (mid && (WEBHOOK_SEEN_MIDS.has(mid) || seenSet.has(mid))) continue;

        let profileName = '';
        let profileEmail = '';
        if (page.accessToken) {
          const prof = await inboxGraph(page, `${encodeURIComponent(senderId)}?fields=name,first_name,last_name,email`).catch(() => null);
          if (prof && !prof.error) {
            profileName = String(prof.name || [prof.first_name, prof.last_name].filter(Boolean).join(' ') || '').trim();
            profileEmail = String(prof.email || '').trim();
          }
        }

        const fakeMsg = {
          id: mid,
          from: { id: senderId, name: profileName, email: profileEmail },
          created_time: ev.timestamp ? new Date(Number(ev.timestamp)).toISOString() : new Date().toISOString(),
          message: String(msg.text || ''),
          quick_reply: msg.quick_reply || null,
          attachments: msg.attachments || null
        };
        const extracted = extractContactFromMessages([fakeMsg], pageId, {
          customerId: senderId,
          customerName: profileName,
          structuredEmail: profileEmail,
          pageName: page.name
        });
        const savedLead = await inboxFindOrEnsureLead(page, { id: senderId, name: extracted.name || profileName || 'Facebook customer', email: profileEmail }, '', extracted);

        if (mid) {
          WEBHOOK_SEEN_MIDS.set(mid, Date.now());
          if (WEBHOOK_SEEN_MIDS.size > 1000) {
            const firstKey = WEBHOOK_SEEN_MIDS.keys().next().value;
            WEBHOOK_SEEN_MIDS.delete(firstKey);
          }
          seenSet.add(mid);
          dedupeStore.mids.push(mid);
          dedupeDirty = true;
        }
        processedEvents++;
        bumpedPageIds.add(pageId);
        if (savedLead && savedLead._captureMeta && (savedLead._captureMeta.action === 'created' || savedLead._captureMeta.action === 'updated')) leadsAffected++;
      } catch (evErr) {
        errors++;
        console.warn('[MessengerWebhook] Event error', {
          pageId,
          error: String((evErr && evErr.message) || evErr)
        });
      }
    }
  }
  if (dedupeDirty) {
    await saveWebhookSeenMids_(dedupeStore.row, dedupeStore.mids);
  }
  if (processedEvents > 0) {
    invalidateMemo('leads:');
    for (const bPid of bumpedPageIds) {
      await bumpMessengerPageRevision_(bPid);
    }
  }
  return { ok: true, processedEvents, leadsAffected, errors };
}

async function getMessengerConversations(token, id, cursor) {
  try {
    const { page } = await inboxGetPageForUser(token, id);
    const cur = String(cursor || '');
    if (cur.length > 2048) throw new Error('Invalid cursor.');
    const cursorParam = cur ? `&after=${encodeURIComponent(cur)}` : '';
    const fields = 'id,participants,updated_time,snippet,messages.limit(50){from,created_time,message}';
    const body = await inboxGraph(page, `${page.id}/conversations?platform=messenger&limit=25&fields=${encodeURIComponent(fields)}${cursorParam}`);
    const prefix = `messenger-import:messenger-${page.id}-`;
    const leadRows = await sbSelectAll(
      'GMerged_Leads',
      `select=id,createRequestId,contact,email,notes&createRequestId=like.${encodeURIComponent(prefix + '%')}`
    ).catch(() => []);
    const tagsByCustomerId = {};
    leadRows.forEach(r => {
      const req = String(r.createRequestId || '');
      if (req.startsWith(prefix)) {
        tagsByCustomerId[req.slice(prefix.length)] = parseLeadTagsFromNotes(r.notes);
      }
    });
    const rawConversations = body.data || [];
    // Non-blocking background contact auto-capture on already-fetched messages (zero extra Graph calls)
    if (!cur && rawConversations.length) {
      PENDING_BG_TASKS.push(autoCapturePageConversations_(page, rawConversations, leadRows, false).catch(() => {}));
    }
    const now = Date.now();
    const items = rawConversations
      .filter(c => {
        const people = (c.participants && c.participants.data) || [];
        return people.some(p => String(p.id) === page.id) && people.filter(p => String(p.id) !== page.id).length === 1;
      })
      .map(c => {
        const people = c.participants.data;
        const customer = people.filter(p => String(p.id) !== page.id)[0];
        const lastCustomerAt = ((c.messages && c.messages.data) || []).reduce((t, m) => {
          const n = Date.parse(m.created_time);
          return m.from && String(m.from.id) === String(customer.id) && n <= now && n > t ? n : t;
        }, 0);
        const out = Object.assign({}, c, {
          lastCustomerAt,
          tags: tagsByCustomerId[String(customer.id)] || []
        });
        delete out.messages;
        return out;
      });
    const nextCursor = (body.paging && body.paging.next && body.paging.cursors && body.paging.cursors.after) || '';
    return { ok: true, items, cursor: nextCursor };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getMessengerHistoryCheckpoint_(pageId) {
  const pid = String(pageId || '');
  try {
    const rows = await sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc');
    for (let i = 0; i < rows.length; i++) {
      const cfg = parsePostJsonCell(rows[i].submission);
      if (cfg && cfg.__type === 'messenger-history-checkpoint' && String(cfg.pageId || '') === pid) {
        return Object.assign({ cursor: '', processed: 0, saved: 0, done: false }, cfg, { _sheet_row: rows[i]._sheet_row });
      }
    }
  } catch (ignore) {}
  return { cursor: '', processed: 0, saved: 0, done: false };
}

async function saveMessengerHistoryCheckpoint_(pageId, state) {
  const payload = {
    __type: 'messenger-history-checkpoint',
    pageId: String(pageId || ''),
    cursor: String(state.cursor || ''),
    processed: Number(state.processed) || 0,
    saved: Number(state.saved) || 0,
    done: !!state.done,
    archivedAt: '__checkpoint__',
    updatedAt: new Date().toISOString()
  };
  if (state._sheet_row) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(state._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: payload.updatedAt }
    });
    return Object.assign({}, payload, { _sheet_row: state._sheet_row });
  }
  const rowId = Date.now();
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: rowId, submission: JSON.stringify(payload) }]
  });
  return Object.assign({}, payload, { _sheet_row: rowId });
}

async function importMessengerPageLeads(token, id, restart) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    if (!user.admin) throw new Error('Only admins can import all Page leads.');

    let state = await getMessengerHistoryCheckpoint_(page.id);
    if (restart === true) {
      state = Object.assign({}, state, { cursor: '', processed: 0, saved: 0, done: false });
    }
    if (state.done) {
      return { ok: true, pageId: page.id, processed: state.processed, saved: state.saved, done: true };
    }

    const cur = String(state.cursor || '');
    const cursorParam = cur ? `&after=${encodeURIComponent(cur)}` : '';
    const fields = 'id,participants,messages.limit(50){from,message,created_time}';
    const body = await inboxGraph(page, `${page.id}/conversations?platform=messenger&limit=25&fields=${encodeURIComponent(fields)}${cursorParam}`);

    const entries = [];
    (body.data || []).forEach(thread => {
      const people = (thread.participants && thread.participants.data) || [];
      if (!people.some(p => String(p.id) === String(page.id))) return;
      const customers = people.filter(p => String(p.id) !== String(page.id));
      if (customers.length !== 1) return;
      const msgs = (thread.messages && thread.messages.data) || [];
      const extracted = extractContactInfoFromMessages_(msgs, page.id);
      entries.push({
        customer: { id: String(customers[0].id), name: customers[0].name || 'Facebook customer' },
        conversationId: String(thread.id || ''),
        extracted
      });
    });

    const next = (body.paging && body.paging.next && body.paging.cursors && body.paging.cursors.after) || '';
    if (next && next === cur) {
      throw new Error('Facebook returned the same history cursor. Retry or start a new scan.');
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      await inboxFindOrEnsureLead(page, entry.customer, entry.conversationId, entry.extracted);
    }

    const prefix = `messenger-import:messenger-${page.id}-%`;
    const savedRows = await sbSelectAll('GMerged_Leads', `select=id&createRequestId=like.${encodeURIComponent(prefix)}`).catch(() => []);
    const saved = savedRows.length;
    const processed = (Number(state.processed) || 0) + entries.length;
    const done = !next;

    await saveMessengerHistoryCheckpoint_(page.id, {
      _sheet_row: state._sheet_row,
      cursor: next,
      processed,
      saved,
      done
    });

    return { ok: true, pageId: page.id, processed, saved, done };
  } catch (e) {
    const msg = String((e && e.message) || e || 'Import failed.');
    return {
      ok: false,
      error: msg,
      retryable: /lock|still running|temporar|rate limit|too many|try again|timeout|fetch/i.test(msg)
    };
  }
}

async function getMessengerMessages(token, id, conversation, cursor) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const cur = String(cursor || '');
    if (cur.length > 2048) throw new Error('Invalid cursor.');
    const cursorParam = cur ? `&after=${encodeURIComponent(cur)}` : '';
    const baseFields = 'id,message,from,created_time,attachments{mime_type,name,size,image_data,video_data,file_url,generic_template},sticker';
    const variants = [`${baseFields},shares{link},reply_to`, `${baseFields},shares{link}`, baseFields];
    let body;
    for (let i = 0; i < variants.length; i++) {
      try {
        body = await inboxGraph(page, `${encodeURIComponent(conversation)}/messages?limit=50&fields=${encodeURIComponent(variants[i])}${cursorParam}`);
        break;
      } catch (err) {
        if (i === variants.length - 1 || !err.messengerRejected || !/code 100\)/.test(err.message)) throw err;
      }
    }
    const items = body.data || [];
    const updatedLead = await syncLeadContactFromMessages_(record.lead, items, page.id);
    const nextCursor = (body.paging && body.paging.next && body.paging.cursors && body.paging.cursors.after) || '';
    return {
      ok: true,
      lead: await inboxLeadPayload(user, updatedLead),
      items,
      cursor: nextCursor
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getMessengerLeadOptions(token, id, conversation) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    return Object.assign({ ok: true }, await inboxLeadPayload(user, record.lead));
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getMessengerCustomerProfile(token, id, conversation) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const customer = record.customer;
    const profile = {
      name: customer.name || 'Facebook customer',
      picture: '',
      imageData: '',
      pictureStatus: 'unavailable',
      pictureReason: '',
      url: String(record.lead.inbox_url || '')
    };
    try {
      let body;
      try {
        body = await inboxGraph(page, `${encodeURIComponent(customer.id)}?fields=name,profile_pic`);
      } catch (e) {
        body = await inboxGraph(page, `${encodeURIComponent(customer.id)}?fields=profile_pic`);
      }
      if (body.name) profile.name = String(body.name);
      const picture = String(body.profile_pic || '');
      if (/^https:\/\/[^/?#]+(?:\/|$)/i.test(picture) && !/[?&]access_token=/i.test(picture)) {
        profile.picture = picture;
        profile.pictureStatus = 'available';
      } else {
        profile.pictureReason = 'Meta returned no profile photo for this Page/customer connection.';
      }
    } catch (err) {
      const code = String(err.message || '').match(/code (\d+)\)/);
      profile.pictureReason = code ? `Profile photo request was rejected by Meta (code ${code[1]}).` : 'Profile photo request failed. Refresh to retry.';
    }
    return { ok: true, profile };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function saveMessengerCustomerProfileUrl(token, id, conversation, url) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const rawUrl = String(url || '').trim();
    const match = rawUrl.match(/^https:\/\/(?:www\.|m\.)?facebook\.com\/(profile\.php\?id=\d+|[a-zA-Z0-9.]+)\/?$/i);
    if (!match || /^(search|login|settings|messages|pages|groups|watch|marketplace|share|reel|reels|help)$/i.test(match[1])) {
      throw new Error('Paste a Facebook profile URL, such as https://www.facebook.com/username or https://www.facebook.com/profile.php?id=123. Remove tracking parameters.');
    }
    const canonical = `https://www.facebook.com/${match[1]}`;
    await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(record.lead.id)}`, {
      method: 'PATCH',
      body: { inbox_url: canonical, db_updated_at: new Date().toISOString() }
    });
    return { ok: true, url: canonical };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function claimMessengerLead(token, id, conversation) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    if (user.admin) throw new Error('Admins can assign leads using Force Transfer.');
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const owner = String(record.lead.agent || '').trim();
    if (owner && owner.toLowerCase() !== 'unassigned') {
      throw new Error('This lead is already assigned.');
    }
    const displayName = await getAgentDisplayNameByEmail(user.email);
    if (!displayName) throw new Error('Your agent account has no name.');
    await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(record.lead.id)}`, {
      method: 'PATCH',
      body: {
        agent: displayName,
        originalAgent: record.lead.originalAgent || displayName,
        db_updated_at: new Date().toISOString()
      }
    });
    await addLeadActivity(user.email, record.lead.id, 'Note', `Messenger lead claimed by ${displayName}`).catch(() => {});
    return { ok: true, toAgent: displayName };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function updateMessengerLeadContact(token, id, conversation, contact, email, stage) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const lead = record.lead;
    if (!(await inboxCanEditLead(user, lead))) {
      throw new Error('Only the assigned agent or an admin can edit this lead. Reply to the customer to claim it first.');
    }
    const nextContact = contact == null ? '' : String(contact).trim();
    const nextEmail = email == null ? '' : String(email).trim();
    const nextStage = stage == null ? '' : String(stage).trim();
    if (nextContact.length > 40 || nextEmail.length > 254 || /[\x00-\x1f\x7f]/.test(nextContact + nextEmail) || /\{\{|\}\}/.test(nextContact + nextEmail)) {
      throw new Error('Invalid contact value.');
    }
    const digits = nextContact.replace(/\D/g, '');
    if (nextContact && (!/^\+?[0-9 ()\-.]+$/.test(nextContact) || digits.length < 7 || digits.length > 15)) {
      throw new Error('Enter a valid phone number (7–15 digits).');
    }
    if (nextEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail) || /^[=+\-@]/.test(nextEmail))) {
      throw new Error('Enter a valid email address.');
    }
    const STAGES = ['Inquiry Stage', 'Qualifying Stage', 'Presentation Stage', 'Site Tour', 'Closed Sales', 'Lost Sales'];
    if (nextStage && !STAGES.includes(nextStage)) throw new Error('Invalid stage.');

    const patch = {};
    if (nextContact !== String(lead.contact || '').trim()) patch.contact = nextContact;
    if (nextEmail !== String(lead.email || '').trim()) patch.email = nextEmail;
    if (nextStage && nextStage !== String(lead.stage || '').trim()) {
      patch.stage = nextStage;
      patch.stageEnteredAt = new Date().toISOString();
    }
    if (!Object.keys(patch).length) {
      return {
        ok: true,
        unchanged: true,
        lead: { contact: lead.contact || '', email: lead.email || '', stage: lead.stage || '', stageEnteredAt: lead.stageEnteredAt || '' }
      };
    }
    await updateLead(user.email, lead.id, patch);
    return {
      ok: true,
      lead: {
        contact: patch.contact !== undefined ? patch.contact : (lead.contact || ''),
        email: patch.email !== undefined ? patch.email : (lead.email || ''),
        stage: patch.stage !== undefined ? patch.stage : (lead.stage || ''),
        stageEnteredAt: patch.stageEnteredAt || lead.stageEnteredAt || ''
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function saveMessengerContactToLeads(token, id, conversation, manualContact, manualEmail) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    let lead = record.lead;

    let messages = [];
    try {
      const body = await inboxGraph(page, `${encodeURIComponent(conversation)}/messages?limit=50&fields=id,message,from,created_time`);
      messages = (body && body.data) || [];
    } catch (ignore) {}

    const extracted = extractContactFromMessages(messages, page.id, {
      customerName: record.customer && record.customer.name,
      pageName: page && page.name
    });

    const nextContact = String(manualContact || '').trim() || extracted.contact || '';
    const nextEmail = String(manualEmail || '').trim() || extracted.email || '';
    if (!nextContact && !nextEmail) {
      return {
        ok: false,
        error: 'No Philippine mobile number or email found in messages yet. Type it in Contact No. or Email and tap Save Contact to Leads.',
        extracted
      };
    }

    const patch = {};
    if (nextContact && (isBlankLeadContactValue(lead.contact) || String(manualContact || '').trim())) {
      patch.contact = nextContact;
    }
    if (nextEmail && (isBlankLeadContactValue(lead.email) || String(manualEmail || '').trim())) {
      patch.email = nextEmail;
    }
    if ((!lead.name || lead.name === 'Facebook customer') && extracted.name && extracted.name !== 'Facebook customer') {
      patch.name = extracted.name.replace(/^[=+@-]/, v => "'" + v);
    }
    if (!lead.leadSourcePage && page.name) {
      patch.leadSourcePage = String(page.name).replace(/^[=+@-]/, v => "'" + v);
    }

    let assignedTo = String(lead.agent || '').trim();
    if (!user.admin && (!assignedTo || assignedTo.toLowerCase() === 'unassigned')) {
      const displayName = await getAgentDisplayNameByEmail(user.email);
      if (displayName) {
        patch.agent = displayName;
        patch.originalAgent = lead.originalAgent || displayName;
        assignedTo = displayName;
      }
    }

    if (Object.keys(patch).length > 0) {
      patch.db_updated_at = new Date().toISOString();
      await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(lead.id)}`, {
        method: 'PATCH',
        body: patch
      });
      lead = Object.assign({}, lead, patch);
      invalidateMemo('leads:');
      await addLeadActivity(
        user.email,
        lead.id,
        'Note',
        `Messenger contact captured (${[patch.contact, patch.email].filter(Boolean).join(' / ') || 'updated'})`,
        assignedTo || lead.agent || ''
      ).catch(() => {});
    }

    return {
      ok: true,
      lead: await inboxLeadPayload(user, lead),
      extracted: { contact: nextContact, email: nextEmail, name: lead.name, pageSource: lead.leadSourcePage || page.name || '' }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function inboxUploadAttachment(page, file) {
  if (!file || typeof file.base64 !== 'string' || !file.base64.length || file.base64.length > 13981016 || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64)) {
    throw new Error('Choose a file up to 10 MB.');
  }
  const bytes = Buffer.from(file.base64, 'base64');
  if (!bytes.length || bytes.length > 10485760) throw new Error('Choose a file up to 10 MB.');
  let mime = String(file.mime || 'application/octet-stream').toLowerCase();
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime)) mime = 'application/octet-stream';
  const type = /^image\/(jpeg|png|gif|webp)$/.test(mime) ? 'image'
    : /^video\/(mp4|quicktime|webm)$/.test(mime) ? 'video'
    : /^audio\/(mpeg|mp4|wav|ogg|webm|x-wav)$/.test(mime) ? 'audio' : 'file';
  const name = String(file.name || 'attachment').replace(/[\x00-\x1f\x7f/\\]/g, '_').slice(0, 150) || 'attachment';

  const form = new FormData();
  form.append('message', JSON.stringify({ attachment: { type, payload: { is_reusable: true } } }));
  form.append('filedata', new Blob([bytes], { type: mime }), name);
  const res = await fetch(`https://graph.facebook.com/${page.version}/${page.id}/message_attachments`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${page.accessToken}` },
    body: form
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch (e) { throw new Error('Unreadable upload response. Refresh before retrying.'); }
  if (!res.ok || body.error || !body.attachment_id) {
    const code = body && body.error ? Number(body.error.code) : 0;
    throw new Error(`Messenger could not upload this file${code ? ` (code ${code})` : ''}. Try another file or use Meta Business Suite.`);
  }
  return { attachment: { type, payload: { attachment_id: String(body.attachment_id) } } };
}

async function sendMessengerReply(token, id, conversation, text, requestId, attachment) {
  try {
    const { user, page } = await inboxGetPageForUser(token, id);
    if (!attachment && (typeof text !== 'string' || !text.trim() || text.length > 2000)) {
      throw new Error('Enter 1–2,000 characters.');
    }
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(String(requestId || ''))) throw new Error('Invalid request ID.');
    const key = `${user.email}:${requestId}`;
    if (INBOX_SEND_ATTEMPTS.has(key)) throw new Error('Reply already attempted. Refresh before sending again.');

    const record = await inboxAuthorizedRecord(token, page, conversation, user);
    const recent = await inboxGraph(page, `${encodeURIComponent(conversation)}/messages?limit=100&fields=from,created_time`);
    const now = Date.now();
    const lastCustomerMessage = (recent.data || []).reduce((max, m) => {
      const t = Date.parse(m.created_time);
      return m.from && String(m.from.id) === String(record.customer.id) && isFinite(t) && t <= now && t > max ? t : max;
    }, 0);
    if (!lastCustomerMessage || now - lastCustomerMessage >= 7 * 86400000) {
      throw new Error('No customer message within the last seven days was found in the latest 100 messages. Ask the customer to message the Page again.');
    }

    const shouldAutoClaim = !user.admin && (!record.lead.agent || String(record.lead.agent).trim().toLowerCase() === 'unassigned');
    let claimDisplayName = '';
    if (shouldAutoClaim) {
      claimDisplayName = await getAgentDisplayNameByEmail(user.email);
      if (!claimDisplayName) throw new Error('Your agent account has no name.');
    }

    INBOX_SEND_ATTEMPTS.add(key);
    const humanAgent = now - lastCustomerMessage >= 86400000;
    const message = attachment ? await inboxUploadAttachment(page, attachment) : { text: text.trim() };
    const payload = {
      recipient: { id: record.customer.id },
      messaging_type: humanAgent ? 'MESSAGE_TAG' : 'RESPONSE',
      message
    };
    if (humanAgent) payload.tag = 'HUMAN_AGENT';

    await inboxGraph(page, `${page.id}/messages`, payload);
    await bumpMessengerPageRevision_(page.id);

    if (shouldAutoClaim && claimDisplayName) {
      await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(record.lead.id)}`, {
        method: 'PATCH',
        body: {
          agent: claimDisplayName,
          originalAgent: record.lead.originalAgent || claimDisplayName,
          db_updated_at: new Date().toISOString()
        }
      });
      record.lead.agent = claimDisplayName;
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function sendMessengerAttachment(token, id, conversation, file, requestId) {
  return sendMessengerReply(token, id, conversation, '', requestId, file);
}

async function sendMessengerBundle(token, id, conversation, text, files, requestId) {
  let textSent = false;
  let sentFiles = 0;
  try {
    if (typeof text !== 'string' || text.length > 2000 || !Array.isArray(files) || files.length > 10 || (!text.trim() && !files.length)) {
      throw new Error('Enter text or choose up to 10 files.');
    }
    if (!/^[a-zA-Z0-9-]{16,60}$/.test(String(requestId || ''))) throw new Error('Invalid request ID.');
    if (text.trim()) {
      const r = await sendMessengerReply(token, id, conversation, text, `${requestId}-text`);
      if (!r.ok) return { ok: false, error: r.error, textSent: false, sentFiles: 0 };
      textSent = true;
    }
    for (let i = 0; i < files.length; i++) {
      const r = await sendMessengerAttachment(token, id, conversation, files[i], `${requestId}-file-${i}`);
      if (!r.ok) return { ok: false, error: r.error, textSent, sentFiles };
      sentFiles++;
    }
    return { ok: true, textSent, sentFiles };
  } catch (e) {
    return { ok: false, error: e.message, textSent, sentFiles };
  }
}

async function getMessengerSharedVideo(token, id, conversation, url) {
  try {
    await inboxGetPageForUser(token, id);
    return { ok: true, url: '' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------- Agents Directory & Admin Accounts (parity with Main Lead Center Code.js) ----------
const ALL_AGENTS_SHEET_ID = '1iW7QBTdePbT05Id-Dk7scd5vDKe0pO29x7702E7Vtjk';
const ALL_AGENTS_SHEET_URL = `https://docs.google.com/spreadsheets/d/${ALL_AGENTS_SHEET_ID}/edit?gid=0#gid=0`;

async function getAllAgents(forceRefreshOrOpts) {
  const opts = (forceRefreshOrOpts && typeof forceRefreshOrOpts === 'object')
    ? forceRefreshOrOpts
    : { forceRefresh: forceRefreshOrOpts === true };
  try {
    if (opts.forceRefresh === true) invalidateMemo('allAgents:');
    const base = await memoRead('allAgents:sheet', 120000, async () => {
      try {
        const url = `https://docs.google.com/spreadsheets/d/${ALL_AGENTS_SHEET_ID}/gviz/tq?tqx=out:json&headers=1&gid=0`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`All Agents sheet read failed (${res.status})`);
        const text = await res.text();
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start < 0 || end < 0) throw new Error('Unexpected All Agents sheet response.');
        const json = JSON.parse(text.slice(start, end + 1));
        if (json.status !== 'ok' || !json.table) throw new Error('All Agents sheet query failed.');

        const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim());
        const findCol = patterns => cols.findIndex(c => patterns.some(p => p.test(c.toLowerCase())));
        const iProfile = findCol([/^(profile|photo|avatar|picture|image)/]);
        const iName = findCol([/^name$/, /full\s*name/, /agent\s*name/]);
        const iRole = findCol([/^role$/, /position/]);
        const iTeam = findCol([/^team$/, /group/]);
        const iFb = findCol([/facebook/, /fb\s*(link|url)/, /profile\s*link/]);
        const iAppStatus = findCol([/application\s*status/, /app\s*status/]);
        const iAgentStatus = findCol([/agent\s*status/, /^status$/]);
        const iEmail = findCol([/^email/, /e-mail/]);
        const iPhone = findCol([/phone/, /contact/, /mobile/]);
        const iClass = findCol([/^class$/, /category/, /class\s*\/\s*category/]);

        const cellStr = (r, idx) => {
          if (idx < 0) return '';
          const cell = r.c && r.c[idx];
          if (!cell || cell.v === undefined || cell.v === null) return '';
          return String(cell.f || cell.v).trim();
        };

        const agents = (json.table.rows || []).map(r => ({
          profile: cellStr(r, iProfile),
          name: cellStr(r, iName),
          role: cellStr(r, iRole),
          team: cellStr(r, iTeam),
          facebookLink: cellStr(r, iFb),
          applicationStatus: cellStr(r, iAppStatus),
          status: cellStr(r, iAgentStatus),
          email: cellStr(r, iEmail).toLowerCase(),
          contact: cellStr(r, iPhone),
          category: cellStr(r, iClass)
        })).filter(a => a.name || a.email);

        return { ok: true, tabName: 'All Agents', spreadsheetUrl: ALL_AGENTS_SHEET_URL, data: agents, agents };
      } catch (gvizErr) {
        const rows = await sbSelectAll('Agents', 'select=name,email,contact,status,team,role&_sheet_row.asc'.replace('&_sheet_row.asc', '&order=_sheet_row.asc'));
        return { ok: true, tabName: 'All Agents', spreadsheetUrl: ALL_AGENTS_SHEET_URL, data: rows, agents: rows };
      }
    });

    if (!base || !base.ok) return base;
    const all = base.agents || [];
    const statuses = Array.from(new Set(all.map(a => String(a.status || '').trim()).filter(Boolean))).sort();
    const search = String(opts.search || '').trim().toLowerCase();
    const statusFilter = String(opts.status || '').trim();
    const filtered = all.filter(a =>
      (!statusFilter || String(a.status || '').trim() === statusFilter) &&
      (!search || [a.name, a.team, a.email].join(' ').toLowerCase().includes(search))
    );

    const hasPage = opts.page !== undefined && opts.page !== null && opts.page !== '';
    const pageSize = Math.max(1, Math.min(50, Number(opts.pageSize) || 10));
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = hasPage ? Math.min(Math.max(1, Number(opts.page) || 1), totalPages) : 1;
    const paged = hasPage ? filtered.slice((page - 1) * pageSize, page * pageSize) : filtered;

    return {
      ok: true,
      tabName: 'All Agents',
      spreadsheetUrl: ALL_AGENTS_SHEET_URL,
      data: paged,
      agents: paged,
      statuses,
      pagination: { page, pageSize, total, totalPages }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function adminAddAgent(adminEmail, data) {
  try {
    await requireActiveAdmin(adminEmail);
    if (!data || !data.name) return { ok: false, error: 'Agent name is required.' };
    const name = String(data.name).trim();
    const role = String(data.role || 'Sales Agent').trim();
    const team = String(data.team || 'Blazing SPARCS - Inhouse').trim();
    const email = String(data.email || '').trim().toLowerCase();
    const contact = String(data.contact || '').trim();
    const status = String(data.status || 'Active - New').trim();
    const birthDate = data.birthDate ? String(data.birthDate).trim() : '';
    const dateJoined = data.dateJoined ? String(data.dateJoined).trim() : new Date().toISOString().split('T')[0];

    const existing = await sbSelectAll('Agents', 'select=name');
    if (existing.some(r => String(r.name || '').trim().toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `An agent with name "${name}" already exists.` };
    }

    const row = { _sheet_row: Date.now(), name, role, team, email, contact, birthDate, dateJoined, status };
    await sbFetch('Agents', { method: 'POST', body: [row] });
    invalidateMemo('lookups:');
    return { ok: true, data: { name, role, team, email, contact, birthDate, dateJoined, status } };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getAllUsers(adminEmail) {
  try {
    await requireActiveAdmin(adminEmail);
    const [admins, agents] = await Promise.all([
      sbSelectAll('Admin_Accounts', 'select=id,name,email,username,phone,status,createdAt,_sheet_row&order=_sheet_row.asc'),
      sbSelectAll('Agent_Accounts', 'select=id,name,email,username,phone,status,createdAt,_sheet_row&order=_sheet_row.asc')
    ]);
    const combined = admins.map(a => Object.assign({}, a, { role: 'Admin' }))
      .concat(agents.map(a => Object.assign({}, a, { role: 'Agent' })));
    combined.reverse();
    return { ok: true, data: combined };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function adminAddUser(adminEmail, data) {
  try {
    await requireActiveAdmin(adminEmail);
    if (!data || !data.name || !data.pin) return { ok: false, error: 'Name and PIN are required.' };

    const role = String(data.role || 'Agent').trim().toLowerCase() === 'admin' ? 'Admin' : 'Agent';
    const targetTable = role === 'Admin' ? 'Admin_Accounts' : 'Agent_Accounts';
    const [admins, agents] = await Promise.all([
      sbSelectAll('Admin_Accounts', 'select=email,name'),
      sbSelectAll('Agent_Accounts', 'select=email,name')
    ]);
    const all = admins.concat(agents);
    const emailLower = String(data.email || '').trim().toLowerCase();
    const nameLower = String(data.name || '').trim().toLowerCase();

    if (emailLower && all.some(u => String(u.email || '').trim().toLowerCase() === emailLower)) {
      return { ok: false, error: 'A user with that email already exists.' };
    }
    if (all.some(u => String(u.name || '').trim().toLowerCase() === nameLower)) {
      return { ok: false, error: 'A user with that name already exists.' };
    }

    const prefix = role === 'Admin' ? 'AD' : 'AG';
    const id = prefix + Date.now();
    const row = {
      _sheet_row: Date.now(),
      id,
      name: String(data.name || '').trim(),
      email: String(data.email || '').trim(),
      username: String(data.username || '').trim(),
      phone: String(data.phone || '').trim(),
      pin: String(data.pin),
      role,
      status: String(data.status || 'active'),
      createdAt: new Date().toISOString().split('T')[0]
    };
    await sbFetch(targetTable, { method: 'POST', body: [row] });
    invalidateMemo('acct:');
    invalidateMemo('lookups:');
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function adminUpdateUser(adminEmail, id, data) {
  try {
    await requireActiveAdmin(adminEmail);
    const [admins, agents] = await Promise.all([
      sbSelectAll('Admin_Accounts', 'select=*'),
      sbSelectAll('Agent_Accounts', 'select=*')
    ]);
    let found = admins.find(u => String(u.id) === String(id));
    let currentRole = found ? 'Admin' : null;
    if (!found) {
      found = agents.find(u => String(u.id) === String(id));
      currentRole = found ? 'Agent' : null;
    }
    if (!found) return { ok: false, error: 'User not found.' };

    const activeAdminCount = admins.filter(a => String(a.status || 'active').trim().toLowerCase() === 'active').length;
    const currentEmail = String(found.email || '').trim().toLowerCase();
    const isSelf = currentEmail === String(adminEmail || '').trim().toLowerCase();
    const input = data || {};
    const newRole = input.role ? (String(input.role).trim().toLowerCase() === 'admin' ? 'Admin' : 'Agent') : currentRole;
    const newStatus = (input.status !== undefined && input.status !== '') ? String(input.status) : String(found.status || 'active');

    if (isSelf && ((currentRole === 'Admin' && newRole !== 'Admin') || (currentRole === 'Admin' && newStatus.toLowerCase() !== 'active')) && activeAdminCount <= 1) {
      return { ok: false, error: 'You are the only active admin — cannot remove your own admin access.' };
    }

    const updated = {
      name: (input.name !== undefined && input.name !== '') ? String(input.name).trim() : found.name,
      email: (input.email !== undefined && input.email !== '') ? String(input.email).trim() : found.email,
      username: input.username !== undefined ? String(input.username).trim() : (found.username || ''),
      phone: (input.phone !== undefined && input.phone !== '') ? String(input.phone).trim() : found.phone,
      status: newStatus,
      role: newRole,
      db_updated_at: new Date().toISOString()
    };
    if (input.pin) updated.pin = String(input.pin);

    const currentTable = currentRole === 'Admin' ? 'Admin_Accounts' : 'Agent_Accounts';
    if (newRole === currentRole) {
      await sbFetch(`${currentTable}?id=eq.${encodeURIComponent(String(id))}`, { method: 'PATCH', body: updated });
    } else {
      const destTable = newRole === 'Admin' ? 'Admin_Accounts' : 'Agent_Accounts';
      const moved = Object.assign({
        _sheet_row: Date.now(),
        id: found.id,
        pin: updated.pin || found.pin,
        createdAt: found.createdAt || new Date().toISOString().split('T')[0]
      }, updated);
      await sbFetch(destTable, { method: 'POST', body: [moved] });
      await sbFetch(`${currentTable}?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
    }

    invalidateMemo('acct:');
    invalidateMemo('lookups:');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function adminDeleteUser(adminEmail, id) {
  try {
    await requireActiveAdmin(adminEmail);
    const [admins, agents] = await Promise.all([
      sbSelectAll('Admin_Accounts', 'select=id,email,status'),
      sbSelectAll('Agent_Accounts', 'select=id,email,status')
    ]);
    let found = admins.find(u => String(u.id) === String(id));
    let role = found ? 'Admin' : null;
    if (!found) {
      found = agents.find(u => String(u.id) === String(id));
      role = found ? 'Agent' : null;
    }
    if (!found) return { ok: false, error: 'User not found.' };

    const activeAdminCount = admins.filter(a => String(a.status || 'active').trim().toLowerCase() === 'active').length;
    const isSelf = String(found.email || '').trim().toLowerCase() === String(adminEmail || '').trim().toLowerCase();
    if (role === 'Admin' && activeAdminCount <= 1) {
      return { ok: false, error: 'Cannot delete the only active admin account.' };
    }
    if (isSelf) return { ok: false, error: 'You cannot delete your own account while logged in.' };

    const table = role === 'Admin' ? 'Admin_Accounts' : 'Agent_Accounts';
    await sbFetch(`${table}?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
    invalidateMemo('acct:');
    invalidateMemo('lookups:');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ---------- Technical Reports & Report a Problem (parity with Main Lead Center Code.js) ----------
const SUPPORT_REPORT_OTHERS = 'Others (Please specify)';
const SUPPORT_REPORT_CATALOG = [
  { name: 'Dashboard', issues: {
    'Dashboard numbers not loading': 'Medium',
    'Dashboard numbers incorrect': 'Medium',
    'Slow loading': 'Low',
    'Layout or display issue': 'Low' } },
  { name: 'Leads', issues: {
    'Cannot save lead': 'High',
    'Cannot transfer or claim lead': 'High',
    'Status not updating': 'Medium',
    'Search or filter error': 'Medium',
    'Slow loading': 'Low',
    'Layout or display issue': 'Low' } },
  { name: 'Aftersales', issues: {
    'Milestone error': 'High',
    'Document upload failed': 'High',
    'Downpayment approval error': 'High',
    'Status not updating': 'Medium',
    'Layout or display issue': 'Low' } },
  { name: 'Calendar', issues: {
    'Note or reminder not saving': 'Medium',
    'Reminder not showing': 'Medium',
    'Layout or display issue': 'Low' } },
  { name: 'Post', issues: {
    'Post failed to publish': 'High',
    'Schedule not working': 'Medium',
    'Image or photo upload issue': 'Medium',
    'Layout or display issue': 'Low' } },
  { name: 'Messenger Inbox', issues: {
    'Reply not sending': 'High',
    'Messages not loading': 'Medium',
    'Layout or display issue': 'Low' } },
  { name: 'Emails', issues: {
    'Email not sending': 'High',
    'Client replies not showing': 'Medium',
    'Export issue': 'Medium',
    'Layout or display issue': 'Low' } },
  { name: 'Reports', issues: {
    'Numbers incorrect': 'Medium',
    'Export issue': 'Medium',
    'Slow loading': 'Low' } },
  { name: 'Login / Account Access', issues: {
    'Cannot sign in': 'High',
    'Account locked': 'High',
    'PIN reset not working': 'High',
    'Session expires too often': 'Medium' } },
  { name: 'Other System Issue', issues: {
    'Feature not working': 'Medium',
    'Slow loading': 'Low',
    'Layout or display issue': 'Low' } }
];

function getSupportReportCatalog() {
  return { ok: true, others: SUPPORT_REPORT_OTHERS, categories: SUPPORT_REPORT_CATALOG };
}

function sanitizeSupportText(val, maxLen) {
  let s = String(val == null ? '' : val).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
  return s;
}

async function resolveSupportReportsTable() {
  try {
    await sbFetch('Support%20Reports?select=Report%20ID&limit=1');
    return 'Support Reports';
  } catch (e) {
    return 'Support_Reports';
  }
}

async function submitProblemReport(data) {
  try {
    const input = data || {};
    const name = sanitizeSupportText(input.name, 120);
    const phone = String(input.phone || '').replace(/\s+/g, '');
    const email = String(input.email || '').trim().toLowerCase();
    const category = String(input.category || '').trim();
    const issueChoice = String(input.issue || '').trim();
    const specify = sanitizeSupportText(input.specify, 200);
    const description = sanitizeSupportText(input.description, 2000);
    const browserInfo = sanitizeSupportText(input.browserInfo, 600);
    let accountEmail = String(input.accountEmail || '').trim().toLowerCase();

    if (accountEmail) {
      const [admins, agents] = await Promise.all([getCachedAdminAccounts(), getCachedAgentsAccounts()]);
      const valid = admins.concat(agents).some(a =>
        String(a.email || '').trim().toLowerCase() === accountEmail &&
        String(a.status || 'active').trim().toLowerCase() === 'active'
      );
      if (!valid) accountEmail = '';
    }

    const cat = SUPPORT_REPORT_CATALOG.find(c => c.name === category);
    const isOthers = issueChoice === SUPPORT_REPORT_OTHERS;
    if (!name || name.length < 2) return { ok: false, error: 'Please enter your full name.' };
    if (!/^09\d{9}$/.test(phone)) return { ok: false, error: 'Contact number must be 11 digits starting with 09.' };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    if (!cat) return { ok: false, error: 'Please select a valid workspace.' };
    if (!isOthers && !Object.prototype.hasOwnProperty.call(cat.issues, issueChoice)) {
      return { ok: false, error: 'Please select a valid issue.' };
    }
    if (isOthers && !specify) return { ok: false, error: 'Please specify your issue.' };
    if (description.length < 10) return { ok: false, error: 'Please describe the problem (at least 10 characters).' };

    const issue = isOthers ? `Others: ${specify}` : issueChoice;
    const priority = isOthers ? 'Medium' : (cat.issues[issueChoice] || 'Medium');
    const id = 'R' + Date.now();
    const table = await resolveSupportReportsTable();

    await sbFetch(table, {
      method: 'POST',
      body: [{
        _sheet_row: Date.now(),
        'Report ID': id,
        Timestamp: new Date().toISOString(),
        'Agent / User': name,
        'Phone Number': phone,
        Email: sanitizeSupportText(email, 254),
        'Category / Module': category,
        'Specific Issue': sanitizeSupportText(issue, 220),
        Priority: priority,
        Description: description,
        'Browser & System': browserInfo,
        Status: 'New',
        'Admin Notes': '',
        'Reporter Account': accountEmail
      }]
    });
    await notifyRole('IT', {
      type: 'technical_report_created',
      title: 'New Technical Report',
      message: `${name} reported: ${sanitizeSupportText(issue, 160)}.`,
      entity_type: 'technical_report',
      entity_id: id,
      action_target: 'tech-reports',
      priority: 'high',
      dedupe_key: `tech_created:${id}`,
      actor_email: accountEmail,
      actor_name: name
    }).catch(() => {});
    return { ok: true, id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getSupportReports(adminEmail) {
  try {
    await requireActiveIt(adminEmail);
    const table = await resolveSupportReportsTable();
    const rows = await sbSelectAll(table, 'select=*&order=_sheet_row.desc');
    const mapped = rows.map(r => ({
      id: String(r['Report ID'] || r.id || ''),
      timestamp: String(r.Timestamp || r.timestamp || r.createdAt || ''),
      reporter: String(r['Agent / User'] || r.username || r.reporter || ''),
      phone: String(r['Phone Number'] || r.phone || '').replace(/^'/, ''),
      email: String(r.Email || r.email || ''),
      category: String(r['Category / Module'] || r.category || ''),
      issue: String(r['Specific Issue'] || r.issueType || r.issue || ''),
      priority: String(r.Priority || r.priority || 'Medium'),
      description: String(r.Description || r.description || ''),
      browserInfo: String(r['Browser & System'] || r.browserInfo || ''),
      status: String(r.Status || r.status || 'New'),
      adminNotes: String(r['Admin Notes'] || r.adminNotes || '')
    })).filter(r => r.id);
    return { ok: true, data: mapped };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function updateSupportReportStatus(adminEmail, id, status, adminNotes) {
  try {
    await requireActiveIt(adminEmail);
    const st = String(status || '').trim();
    if (!['New', 'In Progress', 'Resolved'].includes(st)) {
      return { ok: false, error: 'Invalid status.' };
    }
    const notes = sanitizeSupportText(adminNotes, 2000);
    const reportId = String(id || '').trim();
    if ((st === 'In Progress' || st === 'Resolved') && !notes.trim()) {
      return { ok: false, error: 'Admin notes are required when setting the status to In Progress or Resolved.' };
    }
    if (!reportId) return { ok: false, error: 'Report ID is required.' };

    const table = await resolveSupportReportsTable();
    const existingRows = await sbFetch(
      `${encodeURIComponent(table)}?select=Status,Email,%22Reporter%20Account%22,%22Specific%20Issue%22&Report%20ID=eq.${encodeURIComponent(reportId)}&limit=1`
    ).catch(() => []);
    const prevRow = Array.isArray(existingRows) ? existingRows[0] : null;
    const prevStatus = prevRow ? String(prevRow.Status || '').trim() : '';

    await sbFetch(`${encodeURIComponent(table)}?Report%20ID=eq.${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: {
        Status: st,
        'Admin Notes': notes,
        db_updated_at: new Date().toISOString()
      }
    });

    let notified = false;
    if (prevRow && prevStatus !== st && (st === 'In Progress' || st === 'Resolved')) {
      const reporterEmail = String(prevRow['Reporter Account'] || prevRow.Email || '').trim().toLowerCase();
      const issueLabel = String(prevRow['Specific Issue'] || reportId).trim();
      if (reporterEmail && reporterEmail.includes('@')) {
        const isResolved = st === 'Resolved';
        await notifyUser(reporterEmail, {
          recipient_role: 'Agent',
          type: isResolved ? 'technical_report_resolved' : 'technical_report_in_progress',
          title: isResolved ? 'Technical Issue Resolved' : 'Technical Report In Progress',
          message: isResolved
            ? `Your reported issue (${issueLabel}) has been marked as resolved.`
            : `Your reported issue (${issueLabel}) is now being reviewed by IT.`,
          entity_type: 'technical_report',
          entity_id: reportId,
          action_target: 'tech-reports',
          priority: 'normal',
          dedupe_key: `tech_status:${reportId}:${st.toLowerCase().replace(/\s+/g, '_')}`,
          actor_email: String(adminEmail || '').trim().toLowerCase(),
          actor_name: 'IT Support'
        }).catch(() => {});
        notified = true;
      }
    }
    return { ok: true, notified };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function readMirrorSheetTab(sheetName, ttlMs, bypassCache) {
  if (bypassCache) invalidateMemo(`mirrorTab:${sheetName}`);
  return memoRead(`mirrorTab:${sheetName}`, ttlMs || 30000, async () => {
    const sheetId = mirrorDestination() || backupSheetId();
    const cacheBust = bypassCache ? `&_t=${Date.now()}` : '';
    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}${cacheBust}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Mirror sheet ${sheetName} read failed (${res.status})`);
    const text = await res.text();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0) throw new Error(`Unexpected response from Mirror sheet ${sheetName}.`);
    const json = JSON.parse(text.slice(start, end + 1));
    if (json.status !== 'ok' || !json.table) throw new Error(`Mirror sheet ${sheetName} query failed.`);

    const cols = (json.table.cols || []).map(c => String(c.label || c.id || '').trim());
    const rows = (json.table.rows || []).map(r => {
      const obj = {};
      cols.forEach((colName, idx) => {
        if (!colName) return;
        const c = r.c && r.c[idx];
        obj[colName] = (!c || c.v === undefined || c.v === null)
          ? ''
          : String(c.f !== undefined && c.f !== null ? c.f : c.v).trim();
      });
      return obj;
    });
    return rows;
  });
}

function getManilaDateBounds_(period) {
  const p = String(period || 'all').trim().toLowerCase();
  if (p === 'all') return 0;
  const manilaOffsetMs = 8 * 3600 * 1000;
  const nowManila = new Date(Date.now() + manilaOffsetMs);
  const y = nowManila.getUTCFullYear();
  const m = nowManila.getUTCMonth();
  const d = nowManila.getUTCDate();
  if (p === 'today') {
    return Date.UTC(y, m, d) - manilaOffsetMs;
  }
  if (p === 'week') {
    const dow = nowManila.getUTCDay(); // 0=Sun..6=Sat
    return Date.UTC(y, m, d - dow) - manilaOffsetMs;
  }
  if (p === 'month') {
    return Date.UTC(y, m, 1) - manilaOffsetMs;
  }
  return 0;
}

async function getItSystemAndRaffleReport(paramsOrToken, periodOpt, forceRefreshOpt) {
  try {
    const isObj = paramsOrToken && typeof paramsOrToken === 'object';
    const token = isObj ? paramsOrToken.token : paramsOrToken;
    const period = isObj ? (paramsOrToken.period || 'all') : (periodOpt || 'all');
    const forceRefresh = isObj ? !!paramsOrToken.forceRefresh : !!forceRefreshOpt;

    const s = verifySession(token);
    if (s.role !== 'it' && s.role !== 'admin') {
      return { ok: false, error: 'Restricted to IT and Admin accounts.' };
    }
    if (forceRefresh) invalidateMemo('mirrorTab:');

    // Raffle and capture data still come from the activity sheet. Mirror status is fetched independently.
    const [rawActivities, rawAgents, mirrorReport] = await Promise.all([
      readMirrorSheetTab('Lead_Activities', 30000, forceRefresh).catch(() => null),
      readMirrorSheetTab('Agent_Accounts', 60000, forceRefresh).catch(() => []),
      mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: mirrorDestination() })
        .then(r => mirror.monitor(r.state)).catch(() => ({ unavailable: true }))
    ]);

    const emailToAgentName = new Map();
    const nameLowerToAgent = new Map();
    (rawAgents || []).forEach(a => {
      const em = String(a.email || '').trim().toLowerCase();
      const nm = String(a.name || '').trim();
      if (em && nm) emailToAgentName.set(em, { name: nm, email: em });
      if (nm) nameLowerToAgent.set(nm.toLowerCase(), { name: nm, email: em });
    });

    const jobLogs = [];
    const latestJob = { SYS_MSG_AUTOCAPTURE: null };

    const cutoffMs = getManilaDateBounds_(period);
    const activityFeed = [];
    const raffleByKey = new Map();

    // Sort newest first by createdAt / _sheet_row
    const sorted = (rawActivities || []).slice().sort((a, b) => {
      const ta = Date.parse(a.createdAt || '') || Number(a._sheet_row || 0) || 0;
      const tb = Date.parse(b.createdAt || '') || Number(b._sheet_row || 0) || 0;
      return tb - ta;
    });

    sorted.forEach(r => {
      const leadId = String(r.leadId || '').trim();
      const type = String(r.type || '').trim();
      const desc = String(r.description || '').trim();
      const createdAt = String(r.createdAt || '').trim();
      const author = String(r.author || '').trim();
      const agentCol = String(r.agent || '').trim();
      const ts = Date.parse(createdAt) || 0;

      if (leadId === 'SYS_CRON_SYNC') return; // Legacy activity rows include provisional successes.
      if (leadId === 'SYS_MSG_AUTOCAPTURE' || type.toLowerCase() === 'system' || author.toUpperCase() === 'SYSTEM' || agentCol.toUpperCase() === 'SYSTEM') {
        let parsed = null;
        try { parsed = JSON.parse(desc); } catch (ignore) {}
        const jobEntry = {
          jobId: leadId || 'SYS_JOB',
          status: (parsed && parsed.status) || 'INFO',
          message: (parsed && parsed.message) || desc,
          counts: (parsed && parsed.counts) || {},
          timestamp: (parsed && parsed.timestamp) || createdAt
        };
        if (jobLogs.length < 40) jobLogs.push(jobEntry);
        if (leadId === 'SYS_MSG_AUTOCAPTURE' && !latestJob[leadId]) {
          latestJob[leadId] = jobEntry;
        }
        return;
      }

      if (leadId === 'PIN_RESET') return;
      if (cutoffMs > 0 && ts > 0 && ts < cutoffMs) return;

      const rawActor = agentCol || author;
      if (!rawActor) return;
      const lowerActor = rawActor.toLowerCase();
      const matched = emailToAgentName.get(lowerActor) || nameLowerToAgent.get(lowerActor);
      const displayName = matched ? matched.name : rawActor;
      const displayEmail = matched ? matched.email : (author.includes('@') ? author.toLowerCase() : '');
      const key = (displayEmail || displayName).toLowerCase();

      if (activityFeed.length < 150) {
        activityFeed.push({
          id: String(r.id || ''),
          leadId,
          type: type || 'Note',
          description: desc,
          agentName: displayName,
          agentEmail: displayEmail,
          createdAt
        });
      }

      if (!raffleByKey.has(key)) {
        raffleByKey.set(key, {
          name: displayName,
          email: displayEmail,
          tickets: 0,
          breakdown: { created: 0, updated: 0, messenger: 0, notes: 0 }
        });
      }
      const rec = raffleByKey.get(key);
      rec.tickets += 1;
      const dl = desc.toLowerCase();
      if (dl.includes('lead created')) rec.breakdown.created += 1;
      else if (type.toLowerCase() === 'update' || dl.includes('updated')) rec.breakdown.updated += 1;
      else if (dl.includes('messenger')) rec.breakdown.messenger += 1;
      else rec.breakdown.notes += 1;
    });

    for (const run of [mirrorReport.automatic, mirrorReport.manual].filter(Boolean)) {
      const jobId = run.origin === 'automatic' ? 'SYS_CRON_SYNC' : 'MANUAL_MIRROR_' + String(run.mode || 'RUN').toUpperCase();
      jobLogs.push({ jobId, timestamp: run.timestamp,
        status: run.status, message: run.error || run.mode || run.status });
    }
    jobLogs.sort((a,b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

    const allAgentsRaffle = Array.from(raffleByKey.values())
      .sort((a, b) => b.tickets - a.tickets || a.name.localeCompare(b.name))
      .map((a, idx) => Object.assign({ rank: idx + 1 }, a));

    const activityPageSize = Math.max(1, Math.min(50, Number(isObj ? paramsOrToken.activityPageSize : 10) || 10));
    const activityTotal = activityFeed.length;
    const activityTotalPages = Math.max(1, Math.ceil(activityTotal / activityPageSize));
    const activityPage = Math.min(Math.max(1, Number(isObj ? paramsOrToken.activityPage : 1) || 1), activityTotalPages);
    const pagedActivityFeed = activityFeed.slice((activityPage - 1) * activityPageSize, activityPage * activityPageSize);

    return {
      ok: true,
      source: 'Mirror run state and activity spreadsheet',
      mirrorSheetUrl: mirrorDestination() ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(mirrorDestination())}/edit` : null,
      mirrorDestinationId: mirrorDestination() || null,
      mirrorTablesConfig: {
        enabled: mirror.TABLES.map(t => ({ name: t.name, pk: t.pk, group: t.group, sheetGid: t.sheetGid || '' })),
        blocked: Object.entries(mirror.DISABLED).map(([name, reason]) => ({ name, reason })),
        excluded: Object.entries(mirror.EXCLUDED || {}).map(([name, reason]) => ({ name, reason }))
      },
      period,
      lastSyncedAt: mirrorReport.lastSyncedAt || null,
      mirrorReport,
      activityUnavailable: rawActivities === null,
      jobs: latestJob,
      jobLogs,
      top15: allAgentsRaffle.slice(0, 15),
      allAgentsRaffle,
      totalRaffleTickets: allAgentsRaffle.reduce((sum, a) => sum + a.tickets, 0),
      activityFeed: pagedActivityFeed,
      activityPagination: {
        page: activityPage,
        pageSize: activityPageSize,
        total: activityTotal,
        totalPages: activityTotalPages
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function getMirrorSyncStatus(token) {
  try {
    const s = verifySession(token);
    if (s.role !== 'it' && s.role !== 'admin') {
      return { ok: false, error: 'Restricted to IT and Admin accounts.' };
    }
    const mirrorReport = await mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: mirrorDestination() })
      .then(r => mirror.monitor(r.state)).catch(() => ({ unavailable: true }));
    return {
      ok: true,
      destination: mirrorDestination() || null,
      enabledTables: mirror.TABLES.map(t => ({ name: t.name, pk: t.pk })),
      mirrorReport
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

let MIRROR_CANCEL_MEM_ = null;

async function setMirrorCancelFlag(runId) {
  const payload = { runId: String(runId || ''), requestedAt: new Date().toISOString() };
  MIRROR_CANCEL_MEM_ = payload;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      await sbFetchInner('Facebook_Post_Log?page_id=eq.MIRROR_CANCEL_FLAG', { method: 'DELETE' }).catch(() => {});
      await sbFetchInner('Facebook_Post_Log', {
        method: 'POST',
        body: {
          page_id: 'MIRROR_CANCEL_FLAG',
          submission: JSON.stringify(payload),
          created_at: payload.requestedAt
        }
      });
    } catch {}
  }
}

async function isMirrorCancelRequested(runId) {
  const checkMatch = (flag) => {
    if (!flag) return false;
    if (flag.requestedAt && (Date.now() - Date.parse(flag.requestedAt) > 300000)) return false;
    return !flag.runId || !runId || flag.runId === String(runId);
  };
  if (checkMatch(MIRROR_CANCEL_MEM_)) return true;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const rows = await sbFetchInner('Facebook_Post_Log?page_id=eq.MIRROR_CANCEL_FLAG&select=submission&order=created_at.desc&limit=1');
      if (Array.isArray(rows) && rows.length && rows[0].submission) {
        const parsed = JSON.parse(rows[0].submission);
        if (checkMatch(parsed)) {
          MIRROR_CANCEL_MEM_ = parsed;
          return true;
        }
      }
    } catch {}
  }
  return false;
}

async function clearMirrorCancelFlag() {
  MIRROR_CANCEL_MEM_ = null;
  if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    await sbFetchInner('Facebook_Post_Log?page_id=eq.MIRROR_CANCEL_FLAG', { method: 'DELETE' }).catch(() => {});
  }
}

async function cancelBackupMirror(token) {
  try {
    const s = verifySession(token);
    if (s.role !== 'it') {
      return { ok: false, error: 'Restricted to IT accounts.' };
    }
    return await mirror.cancelRun({
      dest: mirrorDestination(),
      requestCancel: setMirrorCancelFlag,
      clearCancelled: clearMirrorCancelFlag
    });
  } catch (e) {
    return { ok: false, error: String(e.message || 'Unable to cancel database sync.').replace(/secret|token|key/gi, '[redacted]') };
  }
}

async function runItManualSync(token) {
  const s = verifySession(token);
  if (s.role !== 'it' && s.role !== 'admin') {
    return { ok: false, error: 'Database & Storage access is restricted to IT and Admin accounts.' };
  }
  const actor = { email: s.email, role: s.role };
  const res = await mirror.runWindow({
    origin: 'manual',
    mode: 'delta',
    dest: mirrorDestination(),
    read: readMirrorSource,
    isCancelled: (run) => isMirrorCancelRequested(run && run.runId),
    clearCancelled: () => clearMirrorCancelFlag()
  });
  invalidateMemo('mirrorTab:');
  await logDatabaseStorageAudit_('run_manual_mirror_sync', actor, res && res.ok ? `done=${Boolean(res.done)}` : `error=${(res && res.error) || 'failed'}`);
  return res;
}

async function verifyMirrorTables(token) {
  try {
    const s = verifySession(token);
    if (s.role !== 'it' && s.role !== 'admin') {
      return { ok: false, error: 'Restricted to IT and Admin accounts.' };
    }
    const mirrorReport = await mirror.bridge('mirrorControl', { op: 'status', backupSpreadsheetId: mirrorDestination() })
      .then(r => mirror.monitor(r.state)).catch(() => ({ unavailable: true }));

    const tableReports = mirrorReport.tableReports || {};
    const tableCheckpoints = mirrorReport.tableCheckpoints || {};
    const rowsOut = [];

    for (const spec of mirror.TABLES) {
      const name = spec.name;
      const pk = spec.pk;
      const cp = tableCheckpoints[name] || (name === 'GMerged_Leads' && mirrorReport.verified ? { upper: mirrorReport.verified.upper, timestamp: mirrorReport.verified.timestamp } : null);
      const rep = tableReports[name] || {};
      try {
        const countMeta = await sbFetchInner(`${encodeURIComponent(name)}?select=${encodeURIComponent(pk)}&limit=1`, {
          headers: { Prefer: 'count=exact' },
          withMeta: true
        });
        const m = String(countMeta.contentRange || '').match(/\/(\d+)$/);
        const sourceCount = m ? Number(m[1]) : 0;

        const sheetRows = await readMirrorSheetTab(spec.sheetTab || name, 10000, true);
        const sheetCount = sheetRows.length;
        const sheetMap = new Map();
        let emptySheetKeys = 0;
        let duplicateSheetKeys = 0;
        for (const r of sheetRows) {
          const k = String(r[pk] || '').trim();
          if (!k) { emptySheetKeys++; continue; }
          if (sheetMap.has(k)) duplicateSheetKeys++;
          else sheetMap.set(k, r);
        }

        let missingInSheetCount = 0;
        let extraInSheetCount = 0;
        let mismatchCount = 0;
        const mismatchDetails = [];
        if (sourceCount <= 1000) {
          const cols = Array.isArray(spec.columns) ? Array.from(new Set([pk, ...spec.columns])) : [pk];
          const sbRows = await sbSelectAll(name, `select=${encodeURIComponent(cols.join(','))}`);
          const sbKeys = new Set();
          for (const sr of sbRows) {
            const k = String(sr[pk] || '').trim();
            if (!k) continue;
            sbKeys.add(k);
            const hr = sheetMap.get(k);
            if (!hr) { missingInSheetCount++; continue; }
            if (Array.isArray(spec.columns)) {
              const compareCols = spec.columns.filter(c => c !== pk && c !== 'createdAt');
              const diffFields = [];
              for (const col of compareCols) {
                const sv = String(sr[col] ?? '').trim();
                const hv = String(hr[col] ?? '').trim();
                if (sv === hv) continue;
                if (/^\d{4}-\d{2}-\d{2}/.test(sv)) {
                  // gviz/tq returns null for plain-text YYYY-MM-DD cells in Date-typed Sheets columns (verified by Apps Script readback)
                  if (!hv && (col === 'birthDate' || col === 'dateJoined')) continue;
                  if (hv) {
                    const st = Date.parse(sv);
                    const ht = Date.parse(hv);
                    if (Number.isFinite(st) && Number.isFinite(ht)) {
                      const sdManila = new Date(st + 8 * 3600 * 1000).toISOString().slice(0, 10);
                      const sdUtc = new Date(st).toISOString().slice(0, 10);
                      const hdManila = new Date(ht + 8 * 3600 * 1000).toISOString().slice(0, 10);
                      const hdUtc = new Date(ht).toISOString().slice(0, 10);
                      if (sdManila === hdManila || sdManila === hdUtc || sdUtc === hdUtc || Math.abs(st - ht) <= 16 * 3600 * 1000) continue;
                    }
                  }
                }
                diffFields.push(col);
              }
              if (diffFields.length) {
                mismatchCount++;
                if (mismatchDetails.length < 5) {
                  mismatchDetails.push({ pk: k, fields: diffFields });
                }
              }
            }
          }
          for (const k of sheetMap.keys()) {
            if (!sbKeys.has(k)) extraInSheetCount++;
          }
        } else {
          // Large table (e.g. GMerged_Leads): verify count parity & key uniqueness without full row diff
          if (sheetMap.size < sourceCount) missingInSheetCount = sourceCount - sheetMap.size;
        }

        const hasIssue = duplicateSheetKeys > 0 || emptySheetKeys > 0 || missingInSheetCount > 0 || mismatchCount > 0 || rep.status === 'FAILED' || rep.status === 'PARTIAL';
        const status = hasIssue ? 'Mismatch' : (cp ? 'Synced' : 'Needs Verification');
        rowsOut.push({
          table: name,
          enabled: true,
          group: spec.group,
          pk,
          sourceCount,
          sheetCount,
          uniqueSheetKeys: sheetMap.size,
          duplicateSheetKeys,
          emptySheetKeys,
          missingInSheetCount,
          extraInSheetCount,
          mismatchCount,
          mismatchDetails,
          lastSyncedAt: (cp && (cp.timestamp || cp.upper)) || '',
          counts: rep.counts || (cp && cp.counts) || null,
          status,
          error: rep.error || ''
        });
      } catch (err) {
        rowsOut.push({
          table: name,
          enabled: true,
          group: spec.group,
          pk,
          sourceCount: null,
          sheetCount: null,
          uniqueSheetKeys: null,
          duplicateSheetKeys: 0,
          emptySheetKeys: 0,
          missingInSheetCount: 0,
          extraInSheetCount: 0,
          mismatchCount: 0,
          lastSyncedAt: (cp && (cp.timestamp || cp.upper)) || '',
          counts: rep.counts || null,
          status: 'Error',
          error: String((err && err.message) || err)
        });
      }
    }

    for (const [name, reason] of Object.entries(mirror.DISABLED)) {
      rowsOut.push({
        table: name,
        enabled: false,
        group: 'blocked',
        pk: '',
        sourceCount: null,
        sheetCount: null,
        uniqueSheetKeys: null,
        duplicateSheetKeys: 0,
        emptySheetKeys: 0,
        missingInSheetCount: 0,
        extraInSheetCount: 0,
        mismatchCount: 0,
        lastSyncedAt: '',
        counts: null,
        status: 'Blocked',
        error: reason
      });
    }

    const enabledRows = rowsOut.filter(r => r.enabled);
    const anySyncing = mirrorReport.automatic && (mirrorReport.automatic.status === 'STARTED' || mirrorReport.automatic.status === 'BUSY');
    const anyEnabledProblem = enabledRows.some(r => r.status === 'Mismatch' || r.status === 'Error');
    const allEnabledSynced = enabledRows.length > 0 && enabledRows.every(r => r.status === 'Synced');
    const overallHealth = anySyncing ? 'SYNCING' : anyEnabledProblem ? 'ATTENTION_REQUIRED' : (allEnabledSynced ? 'HEALTHY' : 'NEVER_VERIFIED');

    return {
      ok: true,
      verifiedAt: new Date().toISOString(),
      destination: mirrorDestination() || null,
      overallHealth,
      tables: rowsOut,
      excluded: Object.entries(mirror.EXCLUDED || {}).map(([name, reason]) => ({ name, reason }))
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

async function runItManualAutoCapture(token) {
  const s = verifySession(token);
  if (s.role !== 'it') {
    return { ok: false, error: 'Restricted to IT accounts.' };
  }
  const res = await autoCaptureMessengerContactsBatch({ force: true });
  await flushBackupMirror().catch(() => {});
  invalidateMemo('mirrorTab:');
  return res;
}

/* ================= SELF-SERVICE PROFILE & PHOTOS ================= */
const CRM_PROFILE_PIN_ATTEMPTS = new Map();
const CRM_PHOTO_MAX_BYTES_ = { avatar: 300 * 1024, cover: 900 * 1024 };

async function crmProfileAccount_(token) {
  const session = verifySession(token);
  const emailLower = String(session.email || '').trim().toLowerCase();
  const sessRole = String(session.role || '').trim().toLowerCase();
  if (!emailLower) throw new Error('SESSION_EXPIRED: Your session is invalid or missing.');

  const cacheKey = `profile:${sessRole}:${emailLower}`;
  return memoRead(cacheKey, 15000, async () => {
    const primaryTable = (sessRole === 'admin' || sessRole === 'it') ? 'Admin_Accounts' : 'Agent_Accounts';
    const fallbackTable = primaryTable === 'Admin_Accounts' ? 'Agent_Accounts' : 'Admin_Accounts';
    const selectCols = 'select=id,name,email,username,phone,pin,role,status';

    const lookupInTable = async (table) => {
      // Point lookup by email first (avoids scanning full table)
      let rows = await sbSelectAll(table, `${selectCols}&email=eq.${encodeURIComponent(emailLower)}`).catch(() => []);
      let match = rows[0] || null;
      if (!match) {
        // Case-insensitive point lookup fallback in case email casing differs
        rows = await sbSelectAll(table, `${selectCols}&email=ilike.${encodeURIComponent(emailLower)}`).catch(() => []);
        match = rows[0] || null;
      }
      if (!match) {
        // Fallback to Copy/Bridge Spreadsheet if not yet synced
        const sheetRows = await readCopyBridgeAccounts(table);
        match = sheetRows.find(r => matchAccountIdentifier(r, emailLower)) || null;
        if (match) return { source: 'sheet', table, match };
      }
      return match ? { source: 'supabase', table, match } : null;
    };

    let found = await lookupInTable(primaryTable);
    if (!found) found = await lookupInTable(fallbackTable);
    if (!found || !found.match) throw new Error('Your account was not found.');

    const { source, table, match } = found;
    const status = String(match.status || 'active').trim().toLowerCase();
    if (status !== 'active') throw new Error('This account is inactive. Contact an admin.');

    const rawRole = String(match.role || '').trim().toUpperCase();
    const resolvedRole = (table === 'Admin_Accounts' && (rawRole === 'IT' || sessRole === 'it'))
      ? 'IT'
      : (table === 'Admin_Accounts' ? 'Admin' : 'Agent');

    return {
      source,
      table,
      role: resolvedRole,
      id: String(match.id || ''),
      name: String(match.name || '').trim(),
      email: String(match.email || '').trim().toLowerCase(),
      username: String(match.username || '').trim(),
      phone: String(match.phone || '').trim(),
      pin: normalizePinStr(match.pin)
    };
  });
}

function crmProfilePublic_(account) {
  return {
    role: account.role,
    id: account.id,
    name: account.name,
    email: account.email,
    username: account.username,
    phone: account.phone
  };
}

function crmProfileVerifyPin_(account, pin) {
  const key = `crm-profile-pin:${account.role}:${account.id || account.email}`;
  const entry = CRM_PROFILE_PIN_ATTEMPTS.get(key);
  const now = Date.now();
  const attempts = (entry && entry.exp > now) ? entry.count : 0;
  if (attempts >= 5) {
    throw new Error('Too many incorrect PIN attempts. Try again in 5 minutes.');
  }
  const submitted = normalizePinStr(pin);
  if (!submitted || !account.pin || submitted !== account.pin) {
    CRM_PROFILE_PIN_ATTEMPTS.set(key, { count: attempts + 1, exp: now + 5 * 60 * 1000 });
    throw new Error('Your current PIN is incorrect.');
  }
  CRM_PROFILE_PIN_ATTEMPTS.delete(key);
}

async function crmProfileCheckUnique_(account, value) {
  const target = String(value || '').trim().toLowerCase();
  if (!target) return;
  for (const table of ['Admin_Accounts', 'Agent_Accounts']) {
    const rows = await sbSelectAll(
      table,
      `select=id,email,username&or=(email.ilike.${encodeURIComponent(target)},username.ilike.${encodeURIComponent(target)})`
    ).catch(() => []);
    for (const r of rows) {
      const isOwn = table === account.table && String(r.id || '') === String(account.id || '') && String(account.id || '') !== '';
      const isOwnEmail = table === account.table && String(r.email || '').trim().toLowerCase() === account.email;
      if (isOwn || isOwnEmail) continue;
      if (
        String(r.email || '').trim().toLowerCase() === target ||
        String(r.username || '').trim().toLowerCase() === target
      ) {
        throw new Error('That email or username is also used by another account. Choose a unique value, or ask your admin to resolve shared email records.');
      }
    }
  }
}

async function crmGetMyProfile(token) {
  try {
    const account = await crmProfileAccount_(token);
    return { ok: true, data: crmProfilePublic_(account) };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Profile information could not be loaded.' };
  }
}

async function crmSaveMyProfile(token, data) {
  try {
    const account = await crmProfileAccount_(token);
    const payload = data || {};
    crmProfileVerifyPin_(account, payload.currentPin);

    const username = String(payload.username || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();

    if (username && !/^[A-Za-z0-9._-]{3,40}$/.test(username)) {
      throw new Error('Username must be 3-40 letters, numbers, dots, underscores, or hyphens.');
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]*@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(email) || email.length > 254) {
      throw new Error('Enter a valid email address.');
    }

    await crmProfileCheckUnique_(account, username);
    await crmProfileCheckUnique_(account, email);

    const oldEmail = account.email;
    const emailChanged = oldEmail !== email;
    const filter = account.id
      ? `id=eq.${encodeURIComponent(account.id)}`
      : `email=eq.${encodeURIComponent(oldEmail)}`;

    if (account.source === 'sheet') {
      const id = account.id || ((account.role === 'Agent' ? 'AG' : 'AD') + Date.now());
      await sbFetch(account.table, {
        method: 'POST',
        body: [{
          _sheet_row: Date.now(),
          id,
          name: account.name,
          email,
          username,
          phone: account.phone,
          pin: account.pin,
          role: account.role,
          status: 'active',
          createdAt: new Date().toISOString().split('T')[0]
        }]
      });
      account.id = id;
    } else {
      await sbFetch(`${account.table}?${filter}`, {
        method: 'PATCH',
        body: { username, email }
      });
    }

    if (emailChanged && oldEmail) {
      await sbFetch(`Agent_Calendar_Notes?agentEmail=ilike.${encodeURIComponent(oldEmail)}`, {
        method: 'PATCH',
        body: { agentEmail: email }
      }).catch(() => {});
    }

    invalidateMemo('acct:');
    invalidateMemo('sheetAcct:');
    invalidateMemo('profile:');

    account.username = username;
    account.email = email;
    return { ok: true, data: crmProfilePublic_(account), signInAgain: emailChanged };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to save your changes.' };
  }
}

async function crmChangeMyPin(token, currentPin, newPin) {
  try {
    const account = await crmProfileAccount_(token);
    crmProfileVerifyPin_(account, currentPin);

    const nextPin = String(newPin || '');
    if (!/^\d{4}$/.test(nextPin)) {
      throw new Error('Your new PIN must contain exactly 4 digits.');
    }
    if (nextPin === String(currentPin || '')) {
      throw new Error('Use a different new PIN.');
    }

    const filter = account.id
      ? `id=eq.${encodeURIComponent(account.id)}`
      : `email=eq.${encodeURIComponent(account.email)}`;

    if (account.source === 'sheet') {
      const id = account.id || ((account.role === 'Agent' ? 'AG' : 'AD') + Date.now());
      await sbFetch(account.table, {
        method: 'POST',
        body: [{
          _sheet_row: Date.now(),
          id,
          name: account.name,
          email: account.email,
          username: account.username,
          phone: account.phone,
          pin: nextPin,
          role: account.role,
          status: 'active',
          createdAt: new Date().toISOString().split('T')[0]
        }]
      });
    } else {
      await sbFetch(`${account.table}?${filter}`, {
        method: 'PATCH',
        body: { pin: nextPin }
      });
    }

    invalidateMemo('acct:');
    invalidateMemo('sheetAcct:');
    invalidateMemo('profile:');
    return { ok: true };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to update your PIN.' };
  }
}

function crmPhotoKey_(account) {
  return `profile-photo:${account.role}:${account.id || account.email}`;
}

async function crmReadPhotoRecord_(key) {
  const marker = `__profile_photo__:${key}`;
  try {
    const rows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=_sheet_row,submission&archivedAt=eq.${encodeURIComponent(marker)}&limit=1`
    );
    const row = rows[0];
    if (!row) return { _sheet_row: null, meta: {} };
    const meta = JSON.parse(String(row.submission || '{}'));
    return { _sheet_row: row._sheet_row, meta: meta && typeof meta === 'object' ? meta : {} };
  } catch (e) {
    return { _sheet_row: null, meta: {} };
  }
}

async function crmWritePhotoRecord_(key, existingRowId, meta) {
  const marker = `__profile_photo__:${key}`;
  const nowIso = new Date().toISOString();
  const payload = Object.assign({ __type: 'crm-profile-photo', key, updatedAt: nowIso }, meta || {});
  if (existingRowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existingRowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(payload), db_updated_at: nowIso }
    });
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{
        _sheet_row: Date.now() + Math.floor(Math.random() * 1000),
        archivedAt: marker,
        submission: JSON.stringify(payload),
        db_created_at: nowIso,
        db_updated_at: nowIso
      }]
    });
  }
}

async function crmGetMyPhotos(token) {
  try {
    const account = await crmProfileAccount_(token);
    const key = crmPhotoKey_(account);
    const rec = await crmReadPhotoRecord_(key);
    let avatar = String(rec.meta.avatar || '');
    const cover = String(rec.meta.cover || '');

    // Read-only fallback to external All Agents sheet ("Agent Image") if no custom avatar is saved
    if (!avatar && !rec.meta.avatarRemoved) {
      try {
        const roster = await getCanonicalAgentRoster_();
        const match = (roster.roster || []).find(a =>
          (account.email && String(a.email || '').trim().toLowerCase() === account.email) ||
          (account.name && normalizePersonName_(a.name) === normalizePersonName_(account.name))
        );
        if (match && match.image) avatar = String(match.image).trim();
      } catch (ignore) {}
    }

    return { ok: true, avatar, cover };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not load your profile photos.' };
  }
}

async function crmSaveMyPhoto(token, kind, dataUrl) {
  try {
    if (kind !== 'avatar' && kind !== 'cover') throw new Error('Invalid photo type.');
    const rawUrl = String(dataUrl || '');
    const m = rawUrl.match(/^data:image\/jpeg;base64,([A-Za-z0-9+\/]+={0,2})$/);
    if (!m) throw new Error('Choose a JPG, PNG or WebP image.');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      throw new Error('Invalid image content. Choose another photo.');
    }
    if (buf.length > CRM_PHOTO_MAX_BYTES_[kind]) {
      throw new Error('That photo is too large after optimization. Choose a smaller image.');
    }

    const account = await crmProfileAccount_(token);
    const key = crmPhotoKey_(account);
    const rec = await crmReadPhotoRecord_(key);
    const nextMeta = Object.assign({}, rec.meta, { [kind]: rawUrl });
    if (kind === 'avatar') delete nextMeta.avatarRemoved;
    await crmWritePhotoRecord_(key, rec._sheet_row, nextMeta);

    return { ok: true, photo: rawUrl };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to save your photo.' };
  }
}

async function crmRemoveMyPhoto(token, kind) {
  try {
    if (kind !== 'avatar' && kind !== 'cover') throw new Error('Invalid photo type.');
    const account = await crmProfileAccount_(token);
    const key = crmPhotoKey_(account);
    const rec = await crmReadPhotoRecord_(key);
    const nextMeta = Object.assign({}, rec.meta);
    delete nextMeta[kind];
    if (kind === 'avatar') nextMeta.avatarRemoved = true;
    await crmWritePhotoRecord_(key, rec._sheet_row, nextMeta);

    return { ok: true };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to remove the photo.' };
  }
}

/* ================= PHASE 1 NOTIFICATION CENTER ================= */
const NOTIF_LIST_SELECT = 'select=id,recipient_email,recipient_role,type,title,message,entity_type,entity_id,action_target,priority,dedupe_key,created_at,read_at,seen_at,actor_email,actor_name';

function notifIsMissingTableErr_(err) {
  const msg = String((err && err.message) || err || '');
  return /404|403|42501|PGRST205|42P01|permission denied|does not exist|Could not find the table/i.test(msg);
}

async function notifHasTable_() {
  return memoRead('notif:hasTable', 60000, async () => {
    try {
      await sbFetch('Notifications?select=id&limit=1');
      return true;
    } catch (e) {
      if (notifIsMissingTableErr_(e)) return false;
      return true;
    }
  });
}

/* ================= PHASE 2 PWA WEB PUSH ================= */
function b64UrlToBuf_(str) {
  return Buffer.from(String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function bufToB64Url_(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function getVapidConfig_() {
  const publicKey = String(process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  const subject = String(process.env.WEB_PUSH_VAPID_SUBJECT || 'mailto:support@innersparc.com').trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject };
}

function buildVapidAuthHeader_(endpoint, vapid) {
  const pubBuf = b64UrlToBuf_(vapid.publicKey);
  if (pubBuf.length !== 65 || pubBuf[0] !== 4) {
    throw new Error('Invalid WEB_PUSH_VAPID_PUBLIC_KEY format.');
  }
  const privKey = crypto.createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: bufToB64Url_(pubBuf.subarray(1, 33)),
      y: bufToB64Url_(pubBuf.subarray(33, 65)),
      d: bufToB64Url_(b64UrlToBuf_(vapid.privateKey))
    },
    format: 'jwk'
  });
  const audience = new URL(endpoint).origin;
  const headerB64 = bufToB64Url_(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claimsB64 = bufToB64Url_(Buffer.from(JSON.stringify({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: vapid.subject
  })));
  const signingInput = `${headerB64}.${claimsB64}`;
  const sig = crypto.sign('sha256', Buffer.from(signingInput), { key: privKey, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${signingInput}.${bufToB64Url_(sig)}, k=${vapid.publicKey}`;
}

function encryptWebPushPayload_(payloadJson, p256dhB64, authB64) {
  const uaPublic = b64UrlToBuf_(p256dhB64);
  const authSecret = b64UrlToBuf_(authB64);
  if (uaPublic.length !== 65 || authSecret.length < 16) {
    throw new Error('Invalid push subscription keys.');
  }
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const sharedSecret = ecdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);

  const infoPrefix = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const prk = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, authSecret, infoPrefix, 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', prk, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', prk, salt, Buffer.from('Content-Encoding: nonce\0'), 12));

  const padded = Buffer.concat([Buffer.from(payloadJson, 'utf8'), Buffer.from([2])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21 + asPublic.length);
  salt.copy(header, 0);
  header.writeUInt32BE(4096, 16);
  header[20] = asPublic.length;
  asPublic.copy(header, 21);
  return Buffer.concat([header, encrypted]);
}

function buildConcisePushPayload_(row) {
  const t = String(row.type || '').toLowerCase();
  let body = String(row.message || '').trim();
  if (t === 'lead_assigned') {
    body = row.actor_name ? `A lead has been assigned to you by ${row.actor_name}.` : 'A lead has been assigned to you.';
  } else if (body.length > 140) {
    body = body.slice(0, 137) + '...';
  }
  let actionTarget = String(row.action_target || '').trim();
  if (!actionTarget && row.entity_type && row.entity_id) {
    actionTarget = `${row.entity_type}:${row.entity_id}`;
  } else if (row.entity_type === 'lead' && row.entity_id) {
    actionTarget = `lead:${row.entity_id}`;
  } else if (row.entity_type === 'technical_report' && row.entity_id) {
    actionTarget = `technical-report:${row.entity_id}`;
  }
  return JSON.stringify({
    notificationId: row.id,
    title: String(row.title || 'Inner SPARC CRM'),
    body,
    type: row.type,
    entityType: row.entity_type,
    entityId: row.entity_id,
    actionTarget,
    priority: row.priority || 'normal'
  });
}

async function sendWebPushToSub_(sub, payloadJson, vapid) {
  const body = encryptWebPushPayload_(payloadJson, sub.p256dh, sub.auth);
  const authHeader = buildVapidAuthHeader_(sub.endpoint, vapid);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'high'
      },
      body,
      signal: ctrl.signal
    });
    return { status: res.status, ok: res.ok };
  } finally {
    clearTimeout(timer);
  }
}

async function dispatchPushNotificationHook_(row) {
  try {
    const vapid = getVapidConfig_();
    if (!vapid || !row || !row.recipient_email) return { skipped: true };
    const email = String(row.recipient_email).trim().toLowerCase();
    const subs = await sbFetch(
      `Push_Subscriptions?select=id,endpoint,p256dh,auth,platform,device_label&user_email=eq.${encodeURIComponent(email)}&revoked_at=is.null&limit=20`
    ).catch(err => {
      if (!notifIsMissingTableErr_(err)) console.warn('[WebPush] subscription lookup failed:', err && err.message);
      return [];
    });
    if (!Array.isArray(subs) || !subs.length) {
      console.log('[WebPush]', JSON.stringify({ notificationId: row.id, recipient: email, activeSubCount: 0, sent: 0 }));
      return { sent: 0 };
    }

    const payloadJson = buildConcisePushPayload_(row);
    const dispatchStartedAt = new Date().toISOString();
    let sent = 0;
    const deliveryLogs = [];
    await Promise.allSettled(subs.map(async (sub) => {
      const devSummary = sub.device_label || sub.platform || 'unknown';
      const platform = sub.platform || '';
      const attemptAt = new Date().toISOString();
      try {
        const res = await sendWebPushToSub_(sub, payloadJson, vapid);
        const invalidSubscription = res.status === 404 || res.status === 410;
        let revoked = false;
        if (invalidSubscription) {
          revoked = true;
          await sbFetch(`Push_Subscriptions?id=eq.${encodeURIComponent(sub.id)}`, {
            method: 'PATCH',
            body: { revoked_at: attemptAt, updated_at: attemptAt }
          }).catch(() => {});
        } else if (res.ok) {
          sent++;
          await sbFetch(`Push_Subscriptions?id=eq.${encodeURIComponent(sub.id)}`, {
            method: 'PATCH',
            body: { last_used_at: attemptAt, updated_at: attemptAt }
          }).catch(() => {});
        }
        deliveryLogs.push({ device: devSummary, platform, status: res.status, ok: res.ok, invalidSubscription, revoked });
      } catch (e) {
        deliveryLogs.push({ device: devSummary, platform, status: 0, ok: false, invalidSubscription: false, revoked: false, error: e && e.message });
      }
    }));
    const dispatchCompletedAt = new Date().toISOString();
    console.log('[WebPush]', JSON.stringify({
      notificationId: row.id,
      recipient: email,
      activeSubCount: subs.length,
      sent,
      dispatchStartedAt,
      dispatchCompletedAt,
      deliveries: deliveryLogs
    }));
    return { sent, total: subs.length, dispatchStartedAt, dispatchCompletedAt, deliveries: deliveryLogs };
  } catch (e) {
    console.warn('[WebPush] dispatch failed:', e && e.message);
    return { sent: 0 };
  }
}

async function getPushPublicKey() {
  const pub = String(process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '').trim();
  const priv = String(process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  return { ok: true, configured: Boolean(pub && priv), publicKey: pub };
}

async function registerPushSubscription(token, subscription, meta = {}) {
  try {
    const session = verifySession(token);
    const userEmail = String(session.email || '').trim().toLowerCase();
    const sub = subscription || {};
    const endpoint = String(sub.endpoint || '').trim();
    const p256dh = String((sub.keys && sub.keys.p256dh) || '').trim();
    const auth = String((sub.keys && sub.keys.auth) || '').trim();
    if (!/^https:\/\/.+/.test(endpoint) || !p256dh || !auth) {
      return { ok: false, error: 'Invalid push subscription.' };
    }
    const nowIso = new Date().toISOString();
    const existing = await sbFetch(
      `Push_Subscriptions?select=id&endpoint=eq.${encodeURIComponent(endpoint)}&limit=1`
    ).catch(() => []);
    const rowId = (Array.isArray(existing) && existing[0] && existing[0].id)
      ? existing[0].id
      : ('PSUB-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'));

    const record = {
      id: rowId,
      user_email: userEmail,
      endpoint,
      p256dh,
      auth,
      user_agent: String((meta && meta.userAgent) || '').slice(0, 300),
      device_label: String((meta && meta.deviceLabel) || '').slice(0, 120),
      permission_state: String((meta && meta.permissionState) || 'granted').slice(0, 40),
      platform: String((meta && meta.platform) || '').slice(0, 80),
      updated_at: nowIso,
      revoked_at: null
    };

    if (Array.isArray(existing) && existing[0]) {
      await sbFetch(`Push_Subscriptions?id=eq.${encodeURIComponent(rowId)}`, {
        method: 'PATCH',
        body: record
      });
    } else {
      await sbFetch('Push_Subscriptions', {
        method: 'POST',
        body: [Object.assign({}, record, { created_at: nowIso })]
      });
    }
    return { ok: true, id: rowId };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not register push subscription.' };
  }
}

async function removePushSubscription(token, endpoint) {
  try {
    const session = verifySession(token);
    const userEmail = String(session.email || '').trim().toLowerCase();
    const ep = String(endpoint || '').trim();
    if (!ep) return { ok: false, error: 'Endpoint is required.' };
    const nowIso = new Date().toISOString();
    await sbFetch(
      `Push_Subscriptions?endpoint=eq.${encodeURIComponent(ep)}&user_email=eq.${encodeURIComponent(userEmail)}`,
      { method: 'PATCH', body: { revoked_at: nowIso, updated_at: nowIso } }
    );
    return { ok: true };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not remove push subscription.' };
  }
}

async function getPushSubscriptionStatus(token, endpoint) {
  try {
    const session = verifySession(token);
    const userEmail = String(session.email || '').trim().toLowerCase();
    const ep = String(endpoint || '').trim();
    const activeRows = await sbFetch(
      `Push_Subscriptions?select=id,endpoint&user_email=eq.${encodeURIComponent(userEmail)}&revoked_at=is.null&limit=20`
    ).catch(() => []);
    const list = Array.isArray(activeRows) ? activeRows : [];
    const thisDevice = ep ? list.some(r => r.endpoint === ep) : false;
    return { ok: true, subscribed: thisDevice, activeDevices: list.length };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not check push status.' };
  }
}

async function notifReadFallbackRows_(emailLower) {
  const query = `select=_sheet_row,submission&submission=like.*%22__type%22%3A%22crm-notification%22*&submission=ilike.*${encodeURIComponent(`"${emailLower}"`)}*&order=_sheet_row.desc&limit=100`;
  const rows = await sbSelectAll('Facebook_Post_Log', query).catch(() => []);
  return rows.map(r => {
    const parsed = parsePostJsonCell(r.submission);
    return parsed && parsed.__type === 'crm-notification' && String(parsed.recipient_email || '').toLowerCase() === emailLower
      ? Object.assign({}, parsed, { _sheet_row: r._sheet_row })
      : null;
  }).filter(Boolean);
}

async function createNotification(input) {
  const p = input || {};
  const recipientEmail = String(p.recipient_email || p.recipientEmail || '').trim().toLowerCase();
  if (!recipientEmail) return { ok: false, skipped: true };
  const dedupeKey = String(p.dedupe_key || p.dedupeKey || '').trim();
  const nowIso = new Date().toISOString();
  const row = {
    id: String(p.id || ('NTF-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex'))),
    recipient_email: recipientEmail,
    recipient_role: String(p.recipient_role || p.recipientRole || 'Agent').trim() || 'Agent',
    type: String(p.type || 'general').trim(),
    title: String(p.title || 'Notification').trim().slice(0, 180),
    message: String(p.message || '').trim().slice(0, 600),
    entity_type: String(p.entity_type || p.entityType || '').trim(),
    entity_id: String(p.entity_id || p.entityId || '').trim(),
    action_target: String(p.action_target || p.actionTarget || '').trim(),
    priority: String(p.priority || 'normal').trim() || 'normal',
    dedupe_key: dedupeKey || null,
    created_at: nowIso,
    read_at: null,
    seen_at: null,
    actor_email: String(p.actor_email || p.actorEmail || '').trim().toLowerCase(),
    actor_name: String(p.actor_name || p.actorName || '').trim()
  };

  try {
    const useTable = await notifHasTable_();
    if (useTable) {
      if (dedupeKey) {
        const dup = await sbFetch(`Notifications?select=id&dedupe_key=eq.${encodeURIComponent(dedupeKey)}&limit=1`).catch(() => []);
        if (Array.isArray(dup) && dup.length > 0) return { ok: true, deduped: true, fallbackUsed: false, id: dup[0].id };
      }
      await sbFetch('Notifications', {
        method: 'POST',
        headers: dedupeKey ? { Prefer: 'resolution=ignore-duplicates' } : {},
        body: [Object.assign({}, row, { metadata: p.metadata && typeof p.metadata === 'object' ? p.metadata : {} })]
      });
      await dispatchPushNotificationHook_(row).catch(() => {});
      return { ok: true, fallbackUsed: false, id: row.id };
    }
  } catch (e) {
    if (!notifIsMissingTableErr_(e)) {
      console.warn('[Notifications] insert failed:', e && e.message);
      return { ok: false, fallbackUsed: false, error: e && e.message };
    }
    console.warn('[Notifications] primary table unavailable, using fallback:', e && e.message);
    invalidateMemo('notif:hasTable');
  }

  // Fallback storage in Facebook_Post_Log if Notifications SQL table is unavailable or lacks GRANT
  const existing = await notifReadFallbackRows_(recipientEmail);
  if (dedupeKey && existing.some(r => r.dedupe_key === dedupeKey)) {
    return { ok: true, deduped: true, fallbackUsed: true };
  }
  const fbPayload = Object.assign({ __type: 'crm-notification' }, row);
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{
      _sheet_row: Date.now() + Math.floor(Math.random() * 1000),
      submission: JSON.stringify(fbPayload),
      db_created_at: nowIso,
      db_updated_at: nowIso
    }]
  });
  dispatchPushNotificationHook_(row).catch(() => {});
  return { ok: true, fallbackUsed: true, id: row.id };
}

async function notifyUser(recipientEmail, payload) {
  return createNotification(Object.assign({}, payload, { recipient_email: recipientEmail }));
}

async function notifyUsers(recipients, payload) {
  const seen = new Set();
  const tasks = [];
  (recipients || []).forEach(r => {
    const em = String(typeof r === 'string' ? r : (r && r.email) || '').trim().toLowerCase();
    const role = typeof r === 'object' && r && r.role ? r.role : (payload && payload.recipient_role) || 'Agent';
    if (!em || seen.has(em)) return;
    seen.add(em);
    const dk = payload && payload.dedupe_key ? `${payload.dedupe_key}:${em}` : '';
    tasks.push(createNotification(Object.assign({}, payload, {
      recipient_email: em,
      recipient_role: role,
      dedupe_key: dk
    })).catch(() => null));
  });
  return Promise.all(tasks);
}

async function notifyRole(roleName, payload) {
  const targetRole = String(roleName || '').trim().toUpperCase();
  const admins = await getCachedAdminAccounts().catch(() => []);
  const recipients = (admins || [])
    .filter(a => String(a.status || 'active').trim().toLowerCase() === 'active')
    .filter(a => {
      const r = String(a.role || 'Admin').trim().toUpperCase();
      return targetRole === 'IT' ? r === 'IT' : r !== 'IT';
    })
    .map(a => ({ email: String(a.email || '').trim().toLowerCase(), role: targetRole === 'IT' ? 'IT' : 'Admin' }))
    .filter(a => a.email);
  return notifyUsers(recipients, payload);
}

async function getNotificationsForSession(token, opts = {}) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const limit = Math.max(1, Math.min(20, Number(opts.limit) || 20));
    const offset = Math.max(0, Number(opts.offset) || 0);

    const useTable = await notifHasTable_();
    if (useTable) {
      const [rows, unreadRows] = await Promise.all([
        sbFetch(`Notifications?${NOTIF_LIST_SELECT}&recipient_email=eq.${encodeURIComponent(email)}&order=created_at.desc&limit=${limit}&offset=${offset}`),
        sbFetch(`Notifications?select=id&recipient_email=eq.${encodeURIComponent(email)}&read_at=is.null&limit=100`)
      ]);
      const list = Array.isArray(rows) ? rows : [];
      const unreadCount = Array.isArray(unreadRows) ? unreadRows.length : 0;
      return { ok: true, notifications: list, unreadCount };
    }

    const all = await notifReadFallbackRows_(email);
    all.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const unreadCount = all.filter(n => !n.read_at).length;
    return { ok: true, notifications: all.slice(offset, offset + limit), unreadCount };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not load notifications.' };
  }
}

async function getUnreadNotificationCount(token) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const useTable = await notifHasTable_();
    if (useTable) {
      const unreadRows = await sbFetch(`Notifications?select=id&recipient_email=eq.${encodeURIComponent(email)}&read_at=is.null&limit=100`);
      return { ok: true, unreadCount: Array.isArray(unreadRows) ? unreadRows.length : 0 };
    }
    const all = await notifReadFallbackRows_(email);
    return { ok: true, unreadCount: all.filter(n => !n.read_at).length };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Could not load unread count.' };
  }
}

async function markNotificationRead(token, notificationId) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const id = String(notificationId || '').trim();
    if (!id) return { ok: false, error: 'Notification ID is required.' };
    const nowIso = new Date().toISOString();

    const useTable = await notifHasTable_();
    if (useTable) {
      await sbFetch(`Notifications?id=eq.${encodeURIComponent(id)}&recipient_email=eq.${encodeURIComponent(email)}`, {
        method: 'PATCH',
        body: { read_at: nowIso, seen_at: nowIso }
      });
      return { ok: true, read_at: nowIso };
    }
    const all = await notifReadFallbackRows_(email);
    const target = all.find(n => n.id === id);
    if (target && target._sheet_row) {
      const next = Object.assign({}, target, { read_at: nowIso, seen_at: nowIso });
      delete next._sheet_row;
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(target._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(next), db_updated_at: nowIso }
      });
    }
    return { ok: true, read_at: nowIso };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to mark notification as read.' };
  }
}

async function markAllNotificationsRead(token) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const nowIso = new Date().toISOString();

    const useTable = await notifHasTable_();
    if (useTable) {
      await sbFetch(`Notifications?recipient_email=eq.${encodeURIComponent(email)}&read_at=is.null`, {
        method: 'PATCH',
        body: { read_at: nowIso, seen_at: nowIso }
      });
      return { ok: true, read_at: nowIso };
    }
    const all = await notifReadFallbackRows_(email);
    await Promise.all(all.filter(n => !n.read_at && n._sheet_row).map(n => {
      const next = Object.assign({}, n, { read_at: nowIso, seen_at: nowIso });
      delete next._sheet_row;
      return sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(n._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(next), db_updated_at: nowIso }
      });
    }));
    return { ok: true, read_at: nowIso };
  } catch (e) {
    if (String(e && e.message || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: (e && e.message) || 'Unable to mark notifications as read.' };
  }
}

const LP_SYNC_LOCK_TTL_MS = 3 * 60 * 1000;
const LP_SYNC_SCHEDULE_INTERVAL_MS = 5 * 60 * 1000;

async function acquireLpSyncLock_(triggerType, actorEmail) {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const lockId = `lpsync-${nowMs}-${Math.floor(Math.random() * 10000)}`;
  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"landing-page-sync-lock"')}*&order=_sheet_row.desc&limit=5`
  ).catch(() => []);
  let existingRow = null;
  let existingLock = null;
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-sync-lock') {
        existingRow = r;
        existingLock = p;
        break;
      }
    } catch {}
  }
  if (existingLock && existingLock.active && existingLock.expiresAt) {
    const expMs = new Date(existingLock.expiresAt).getTime();
    if (Number.isFinite(expMs) && expMs > nowMs) {
      return { acquired: false, activeLock: existingLock };
    }
  }
  const nextLock = {
    __type: 'landing-page-sync-lock',
    archivedAt: '__config__',
    active: true,
    lockId,
    triggerType: String(triggerType || 'MANUAL'),
    actorEmail: String(actorEmail || ''),
    startedAt: nowIso,
    expiresAt: new Date(nowMs + LP_SYNC_LOCK_TTL_MS).toISOString()
  };
  if (existingRow && existingRow._sheet_row) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existingRow._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(nextLock), db_updated_at: nowIso }
    });
    return { acquired: true, lockId, sheetRow: existingRow._sheet_row };
  }
  const sheetRow = Date.now();
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: sheetRow, submission: JSON.stringify(nextLock) }]
  });
  return { acquired: true, lockId, sheetRow };
}

async function releaseLpSyncLock_(lockHandle) {
  if (!lockHandle || !lockHandle.sheetRow) return;
  const nowIso = new Date().toISOString();
  await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(lockHandle.sheetRow))}`, {
    method: 'PATCH',
    body: {
      submission: JSON.stringify({
        __type: 'landing-page-sync-lock',
        archivedAt: '__config__',
        active: false,
        lockId: lockHandle.lockId,
        releasedAt: nowIso
      }),
      db_updated_at: nowIso
    }
  }).catch(() => {});
}

async function recordLpSyncRunHistory_(runRecord) {
  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"landing-page-sync-history"')}*&order=_sheet_row.desc&limit=5`
  ).catch(() => []);
  let existingRow = null;
  let prev = { __type: 'landing-page-sync-history', archivedAt: '__config__', lastAutoRun: null, lastManualRun: null, runs: [] };
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-sync-history') {
        existingRow = r;
        prev = p;
        break;
      }
    } catch {}
  }
  const runs = [runRecord].concat(Array.isArray(prev.runs) ? prev.runs : []).slice(0, 20);
  const next = {
    __type: 'landing-page-sync-history',
    archivedAt: '__config__',
    lastAutoRun: runRecord.triggerType === 'AUTO_CRON' ? runRecord : (prev.lastAutoRun || null),
    lastManualRun: runRecord.triggerType === 'MANUAL' ? runRecord : (prev.lastManualRun || null),
    runs
  };
  const nowIso = runRecord.finishedAt || new Date().toISOString();
  if (existingRow && existingRow._sheet_row) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existingRow._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(next), db_updated_at: nowIso }
    }).catch(() => {});
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(next) }]
    }).catch(() => {});
  }
}

async function runLandingPageSyncCore_({ triggerType = 'MANUAL', actorEmail = '', opts = {} } = {}) {
  const options = opts || {};
  const onlyKey = String(options.sourceKey || '').trim();
  const startedAt = new Date().toISOString();
  const runId = `LPRUN-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const lockHandle = await acquireLpSyncLock_(triggerType, actorEmail);
  if (!lockHandle.acquired) {
    return {
      ok: false,
      busy: true,
      triggerType,
      error: 'Landing Page sync is already running.'
    };
  }

  try {
    const fbRows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"landing-page-custom-source"')}*&order=_sheet_row.desc`
    ).catch(() => []);
    const customSources = [];
    for (const r of fbRows) {
      try {
        const p = JSON.parse(r.submission || '{}');
        if (p && p.__type === 'landing-page-custom-source' && p.key) customSources.push(p);
      } catch {}
    }
    const merged = landingPages.mergeLandingSourceRegistry(landingPages.LANDING_PAGE_SOURCE_REGISTRY, customSources);
    const targetSrc = onlyKey ? merged.find(s => s.key === onlyKey) : null;

    if (targetSrc && targetSrc.family === 'RECRUITMENT') {
      const recSources = merged.filter(s => s.family === 'RECRUITMENT');
      const recRep = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch }, { registry: recSources, sourceKey: onlyKey });
      const finishedAt = new Date().toISOString();
      const failedSources = (recRep.perSource || []).filter(x => x && (x.status === 'ERROR' || x.errors > 0)).map(x => ({
        key: x.key || '', label: x.label || x.key || '', reason: x.reason || x.error || 'Sync failed'
      }));
      await recordLpSyncRunHistory_({
        runId, startedAt, finishedAt, triggerType,
        sourcesChecked: Number(recRep.sourcesEvaluated || 0),
        rowsDiscovered: Number(recRep.inserted || 0),
        staged: 0,
        promoted: Number(recRep.inserted || 0),
        enriched: 0,
        skipped: 0,
        errors: Number(recRep.errors || 0),
        failedSources
      });
      return {
        ok: true,
        runId,
        triggerType,
        startedAt,
        finishedAt,
        checkedAt: recRep.checkedAt,
        sourcesEvaluated: recRep.sourcesEvaluated,
        sourcesSynced: recRep.sourcesSynced,
        stagedRows: 0,
        inserted: recRep.inserted,
        enriched: 0,
        errors: recRep.errors,
        failedSources,
        perSource: recRep.perSource,
        routedTo: 'Recruitment_Leads'
      };
    }

    const report = await landingPages.syncLandingPageSources({ sbSelectAll, sbFetch }, options);
    if (report && (report.inserted > 0 || report.enriched > 0)) invalidateMemo('leads:');

    if (!onlyKey) {
      const recSources = merged.filter(s => s.family === 'RECRUITMENT' && s.enabled);
      if (recSources.length) {
        const recRep = await recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch }, { registry: recSources });
        report.sourcesSynced += Number(recRep.sourcesSynced || 0);
        report.errors += Number(recRep.errors || 0);
        if (Array.isArray(recRep.perSource)) {
          report.perSource = (report.perSource || []).concat(recRep.perSource.map(x => Object.assign({ family: 'RECRUITMENT', routedTo: 'Recruitment_Leads' }, x)));
        }
      }
    }

    const finishedAt = new Date().toISOString();
    const perSource = Array.isArray(report && report.perSource) ? report.perSource : [];
    const rowsDiscovered = perSource.reduce((acc, x) => acc + Number((x && x.processed) || 0), 0);
    const skipped = perSource.reduce((acc, x) => acc + Number((x && x.skipped) || 0), 0);
    const failedSources = perSource
      .filter(x => x && (x.status === 'ERROR' || Number(x.errors || 0) > 0))
      .map(x => ({ key: x.key || '', label: x.label || x.key || '', reason: x.reason || x.error || 'Sync failed' }));

    await recordLpSyncRunHistory_({
      runId,
      startedAt,
      finishedAt,
      triggerType,
      sourcesChecked: Number((report && report.sourcesEvaluated) || 0),
      rowsDiscovered,
      staged: Number((report && report.stagedRows) || 0),
      promoted: Number((report && report.inserted) || 0),
      enriched: Number((report && report.enriched) || 0),
      skipped,
      errors: Number((report && report.errors) || 0),
      failedSources
    });

    return Object.assign({}, report, {
      runId,
      triggerType,
      startedAt,
      finishedAt,
      rowsDiscovered,
      skipped,
      failedSources
    });
  } finally {
    await releaseLpSyncLock_(lockHandle);
  }
}

async function runScheduledLandingPageSync(opts = {}) {
  return await runLandingPageSyncCore_({ triggerType: 'AUTO_CRON', actorEmail: 'vercel-cron', opts });
}

async function runLandingPageSync(token, opts = {}) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  return await runLandingPageSyncCore_({ triggerType: 'MANUAL', actorEmail: user.email, opts });
}

async function getLandingPageSyncStatus(token) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  const [rows, rawAgents, rawAgentAccounts, persistedLinks, pairings] = await Promise.all([
    sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc').catch(() => []),
    sbSelectAll('Agents', 'select=name,email,team,role,status&order=name.asc').catch(() => []),
    sbSelectAll('Agent_Accounts', 'select=id,name,username,email,phone,role,team,status&order=name.asc').catch(() => []),
    getCachedPersistedAgentLinks().catch(() => []),
    getCachedAgentPairings().catch(() => [])
  ]);
  const accountIdByEmail = new Map();
  (Array.isArray(rawAgentAccounts) ? rawAgentAccounts : []).forEach(a => {
    const em = String((a && a.email) || '').trim().toLowerCase();
    if (em && a && a.id) accountIdByEmail.set(em, String(a.id).trim());
  });
  const masterAgents = (Array.isArray(rawAgents) ? rawAgents : [])
    .filter(a => a && String(a.email || '').trim())
    .map(a => {
      const em = String(a.email || '').trim().toLowerCase();
      return {
        name: String(a.name || em).trim(),
        email: em,
        team: String(a.team || '').trim(),
        role: String(a.role || 'Agent').trim(),
        status: String(a.status || 'Active').trim(),
        active: landingPages.isActiveMasterAgentStatus(a.status),
        eligibleRole: landingPages.isEligibleLeadOwnerRole(a.role),
        agentAccountId: accountIdByEmail.get(em) || ''
      };
    });
  const agentAccounts = (Array.isArray(rawAgentAccounts) ? rawAgentAccounts : [])
    .filter(a => a && (String(a.id || '').trim() || String(a.email || '').trim() || String(a.name || '').trim()))
    .map(a => {
      const accId = String(a.id || '').trim();
      const accEmail = String(a.email || '').trim().toLowerCase();
      const accUsername = String(a.username || '').trim();
      const accRole = String(a.role || 'Agent').trim();
      const accStatus = String(a.status || 'Active').trim();
      const resolved = agentIdentity.resolveAccountToCanonicalAgent(a, rawAgents, persistedLinks, pairings);
      const ca = (resolved && resolved.ok) ? (resolved.canonicalAgent || resolved.canonical) : null;
      const isShared = !!(ca && (ca.sharedAccount || ca.isShared || (Array.isArray(ca.memberNames) && ca.memberNames.length > 1)));
      const displayName = isShared
        ? String((resolved && resolved.sharedDisplayName) || (ca && ca.displayName) || a.name || accEmail).trim()
        : String(a.name || (ca && (ca.displayName || ca.name)) || accEmail || accUsername).trim();
      const canonicalAgentEmail = ca
        ? String(ca.primaryEmail || ca.email || accEmail).trim().toLowerCase()
        : accEmail;
      const canonicalAgentName = ca
        ? String(ca.primaryName || ca.name || displayName).trim()
        : displayName;
      return {
        id: accId,
        agentAccountId: accId,
        name: displayName,
        email: accEmail,
        username: accUsername,
        team: String(a.team || (ca && ca.team) || '').trim(),
        role: accRole,
        status: accStatus,
        active: landingPages.isActiveMasterAgentStatus(accStatus),
        eligibleRole: landingPages.isEligibleLeadOwnerRole(accRole),
        isShared,
        canonicalAgentEmail,
        canonicalAgentName
      };
    });
  let state = { updatedAt: '', sources: {} };
  let syncHistory = { lastAutoRun: null, lastManualRun: null, runs: [] };
  let syncLock = null;
  const customSources = [];
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-sync-state' && !state.updatedAt) {
        state = p;
      } else if (p && p.__type === 'landing-page-sync-history' && !syncHistory.runs.length && !syncHistory.lastAutoRun && !syncHistory.lastManualRun) {
        syncHistory = p;
      } else if (p && p.__type === 'landing-page-sync-lock' && !syncLock) {
        syncLock = p;
      } else if (p && p.__type === 'landing-page-custom-source' && p.key) {
        customSources.push(p);
      }
    } catch {}
  }
  const srcStates = state.sources || {};
  const combinedRegistry = landingPages.mergeLandingSourceRegistry(landingPages.LANDING_PAGE_SOURCE_REGISTRY, customSources);
  const registry = combinedRegistry.map(s => {
    const st = srcStates[s.key] || {};
    return {
      key: s.key,
      family: s.family,
      sourceType: s.sourceType,
      ownershipType: landingPages.normalizeOwnershipType(s.ownershipType),
      agentLabel: s.agentLabel,
      canonicalAgentEmail: s.canonicalAgentEmail || '',
      agentAccountId: s.agentAccountId || '',
      label: s.label,
      tabName: s.tabName || '',
      spreadsheetId: s.spreadsheetId || '',
      gid: s.gid === null || s.gid === undefined ? '' : s.gid,
      headerMap: s.headerMap || null,
      enabled: !!s.enabled,
      excluded: !!s.excluded,
      status: s.status || (s.enabled ? 'ENABLED' : 'DISABLED'),
      reason: s.reason || '',
      addedByName: s.addedByName || '',
      addedByEmail: s.addedByEmail || s.createdBy || '',
      addedByUserId: s.addedByUserId || '',
      addedAt: s.addedAt || s.createdAt || '',
      updatedByName: s.updatedByName || '',
      updatedByEmail: s.updatedByEmail || s.updatedBy || '',
      updatedByUserId: s.updatedByUserId || '',
      updatedAt: s.updatedAt || '',
      lastSuccessAt: st.lastSuccessAt || '',
      lastAttemptAt: st.lastAttemptAt || '',
      lastError: st.error || '',
      processed: Number(st.processed || 0),
      inserted: Number(st.inserted || 0),
      enriched: Number(st.enriched || 0),
      skipped: Number(st.skipped || 0),
      errors: Number(st.errors || 0)
    };
  });
  const totalErrors = registry.reduce((acc, r) => acc + Number(r.errors || 0), 0);
  const summary = {
    configured: registry.length,
    buyerCandidates: registry.filter(s => landingPages.BUYER_FAMILIES.has(s.family)).length,
    recruitmentExcluded: registry.filter(s => s.family === 'RECRUITMENT').length,
    enabled: registry.filter(s => s.enabled).length,
    blockedOrNeedsMapping: registry.filter(s => !s.enabled && !s.excluded).length,
    errors: totalErrors
  };
  const nowMs = Date.now();
  const isLpRunning = Boolean(syncLock && syncLock.active && syncLock.expiresAt && new Date(syncLock.expiresAt).getTime() > nowMs);
  const lastAuto = syncHistory.lastAutoRun || null;
  const lastManual = syncHistory.lastManualRun || null;
  const baseAutoMs = lastAuto && (lastAuto.finishedAt || lastAuto.startedAt)
    ? new Date(lastAuto.finishedAt || lastAuto.startedAt).getTime()
    : nowMs;
  const nextExpectedRun = new Date((Number.isFinite(baseAutoMs) ? baseAutoMs : nowMs) + LP_SYNC_SCHEDULE_INTERVAL_MS).toISOString();
  const autoSync = {
    enabled: true,
    scheduler: 'Supabase Cron',
    schedule: '*/5 * * * *',
    scheduleLabel: 'Every 5 minutes',
    endpoint: '/api/cron-landing-pages',
    running: isLpRunning,
    lastAutoRun: lastAuto,
    nextExpectedRun,
    lastManualRun: lastManual,
    recentRuns: Array.isArray(syncHistory.runs) ? syncHistory.runs.slice(0, 10) : []
  };
  return { ok: true, summary, lastSync: state.updatedAt || '', autoSync, sources: srcStates, registry, masterAgents, agentAccounts };
}

async function inspectLandingPageSource(token, data = {}) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  try {
    return await landingPages.inspectLandingPageSourceReadOnly(
      data && (data.spreadsheetUrlOrId || data.spreadsheetId),
      data && data.gid
    );
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function previewLandingPageSource(token, data = {}) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  try {
    const [masterAgents, agentAccounts] = await Promise.all([
      sbSelectAll('Agents', 'select=name,email,team,role,status'),
      sbSelectAll('Agent_Accounts', 'select=id,email').catch(() => [])
    ]);
    return await landingPages.previewLandingPageSourceReadOnly(data || {}, masterAgents, fetch, agentAccounts);
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function saveLandingPageSource(token, data = {}) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };

  const existingKey = String((data && data.key) || '').trim();
  const mode = String((data && data.mode) || 'save').trim();
  const ownershipType = landingPages.normalizeOwnershipType(data && data.ownershipType);
  const label = String((data && data.label) || '').trim();
  const family = String((data && data.family) || 'LEADS_LANDING_PAGE').trim().toUpperCase();
  const tabName = String((data && data.tabName) || '').trim();
  const parsedRef = landingPages.parseGoogleSpreadsheetRef(data && (data.spreadsheetUrlOrId || data.spreadsheetId), data && data.gid);
  const hm = (data && data.headerMap && typeof data.headerMap === 'object') ? data.headerMap : {};
  const nameHeader = String(hm.name || '').trim();
  const emailHeader = String(hm.email || '').trim();

  const [rawAgents, rawAgentAccounts, persistedLinks, pairings] = await Promise.all([
    sbSelectAll('Agents', 'select=name,email,team,role,status').catch(() => []),
    sbSelectAll('Agent_Accounts', 'select=id,name,username,email,phone,role,status').catch(() => []),
    getCachedPersistedAgentLinks().catch(() => []),
    getCachedAgentPairings().catch(() => [])
  ]);
  let selectionPayload = Object.assign({}, data || {}, { ownershipType });
  if (ownershipType === 'AGENT' && selectionPayload.agentAccountId) {
    const accMatch = (Array.isArray(rawAgentAccounts) ? rawAgentAccounts : []).find(
      a => a && String(a.id || '').trim() === String(selectionPayload.agentAccountId || '').trim()
    );
    if (accMatch) {
      const resolvedAcc = agentIdentity.resolveAccountToCanonicalAgent(accMatch, rawAgents, persistedLinks, pairings);
      if (resolvedAcc && resolvedAcc.ok) {
        const ca = resolvedAcc.canonicalAgent || resolvedAcc.canonical;
        const resolvedEmail = ca ? String(ca.primaryEmail || ca.email || '').trim().toLowerCase() : '';
        if (resolvedEmail) selectionPayload.canonicalAgentEmail = resolvedEmail;
      }
    }
  }
  const canonicalAgent = landingPages.resolveCanonicalAgentSelection(
    selectionPayload,
    rawAgents,
    rawAgentAccounts
  );
  if (!canonicalAgent.ok) {
    return { ok: false, error: canonicalAgent.error || 'Please select a valid CRM Agent.' };
  }
  if (ownershipType === 'AGENT' && !canonicalAgent.id && selectionPayload.agentAccountId) {
    canonicalAgent.id = String(selectionPayload.agentAccountId).trim();
  }
  const agentLabel = canonicalAgent.unassigned ? '' : canonicalAgent.name;
  if (!label) return { ok: false, error: 'Landing Page Name is required.' };

  const isRecruitment = family === 'RECRUITMENT';
  if (!isRecruitment && !landingPages.BUYER_FAMILIES.has(family)) {
    return { ok: false, error: 'Invalid Source Family.' };
  }

  const hasRequiredMapping = !!(parsedRef.spreadsheetId && parsedRef.gid !== null && nameHeader && emailHeader);
  if (mode === 'save_and_enable') {
    if (ownershipType === 'AGENT' && (!canonicalAgent.active || (!isRecruitment && !canonicalAgent.eligibleRole))) {
      return { ok: false, error: 'Selected CRM Agent is inactive or not an eligible Agent. Please select an active Agent before enabling.' };
    }
    if (!hasRequiredMapping) {
      return { ok: false, error: 'Complete Spreadsheet URL/ID, numeric gid, Name column, and Email column before enabling.' };
    }
  }

  let enabled = false;
  const excluded = false;
  let status = 'NEEDS_MAPPING';
  let reason = '';
  if (!hasRequiredMapping) {
    enabled = false;
    status = 'NEEDS_MAPPING';
    reason = 'Incomplete source URL, gid, or Name/Email mapping';
  } else if (mode === 'save_and_enable' || data.enabled === true) {
    enabled = true;
    status = 'VERIFIED_ENABLED';
  } else {
    enabled = false;
    status = 'DISABLED';
  }

  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28) || 'source';
  const key = existingKey || `custom-${slug}-${parsedRef.gid !== null ? parsedRef.gid : '0'}-${Date.now().toString(36)}`;
  const session = verifySession(token);
  const actorName = (await resolveActorDisplayName(user.email, '')) || user.email;
  const actorUserId = String((session && (session.userId || session.id || session.sub)) || '').trim();

  const existingRows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"landing-page-custom-source"')}*&order=_sheet_row.desc`
  ).catch(() => []);
  let prevParsed = null;
  const matchRow = existingRows.find(r => {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-custom-source' && p.key === key) {
        prevParsed = p;
        return true;
      }
      return false;
    } catch { return false; }
  });

  const nowIso = new Date().toISOString();
  const audit = landingPages.buildLandingSourceAuditFields(prevParsed, {
    name: actorName,
    email: user.email,
    userId: actorUserId
  }, nowIso);

  const source = {
    __type: 'landing-page-custom-source',
    archivedAt: '__config__',
    key,
    family,
    sourceType: isRecruitment ? 'RECRUITMENT' : 'BUYER_LEAD',
    ownershipType,
    agentLabel,
    canonicalAgentEmail: canonicalAgent.email,
    agentAccountId: canonicalAgent.id,
    spreadsheetId: parsedRef.spreadsheetId || '',
    gid: parsedRef.gid,
    tabName: tabName || (parsedRef.gid !== null ? `gid_${parsedRef.gid}` : ''),
    label,
    headerMap: {
      name: nameHeader,
      email: emailHeader,
      contact: String(hm.contact || '').trim()
    },
    enabled,
    excluded,
    status,
    reason,
    addedByName: audit.addedByName,
    addedByEmail: audit.addedByEmail,
    addedByUserId: audit.addedByUserId,
    addedAt: audit.addedAt,
    updatedByName: audit.updatedByName,
    updatedByEmail: audit.updatedByEmail,
    updatedByUserId: audit.updatedByUserId,
    updatedAt: audit.updatedAt,
    createdBy: audit.addedByEmail,
    createdAt: audit.addedAt,
    updatedBy: audit.updatedByEmail
  };

  if (matchRow && matchRow._sheet_row) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(matchRow._sheet_row))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(source), db_updated_at: source.updatedAt }
    });
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(source) }]
    });
  }
  return { ok: true, source };
}

async function getRecruitmentRecordsForSession(token, opts = {}) {
  const session = verifySession(token);
  const isPrivileged = session.role === 'admin' || session.role === 'it';
  let identity = null;
  if (!isPrivileged) {
    identity = await resolveCanonicalAgentIdentityForSession(session);
    if (!identity.ok) {
      return { ok: false, error: identity.reason || 'Unable to resolve your Agent account. Please contact IT.', data: [] };
    }
  }

  let rows = [];
  try {
    const agentFilter = !isPrivileged
      ? `&${buildAgentOwnershipFilterClause(identity, 'assignedAgent')}`
      : (opts && opts.agent ? `&assignedAgent=ilike.${encodeURIComponent(String(opts.agent).trim())}` : '');
    rows = await sbSelectAll('Recruitment_Leads', `select=*${agentFilter}&order=importedAt.desc,id.desc`);
  } catch (e) {
    const fbRows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"recruitment-lead"')}*&order=_sheet_row.desc`
    ).catch(() => []);
    rows = fbRows.map(r => {
      try { return JSON.parse(r.submission || '{}'); } catch { return null; }
    }).filter(Boolean);
  }

  if (!isPrivileged) {
    rows = rows.filter(r => isLeadOwnedByIdentity(r.assignedAgent, identity));
  } else if (opts && opts.agent) {
    const targetAg = String(opts.agent).trim().toLowerCase();
    rows = rows.filter(r => String(r.assignedAgent || '').trim().toLowerCase() === targetAg);
  }

  const q = String((opts && opts.search) || '').trim().toLowerCase();
  const statusF = String((opts && opts.status) || '').trim().toLowerCase();
  const sourceF = String((opts && opts.source) || '').trim().toLowerCase();
  const filtered = rows.filter(r => {
    if (statusF && String(r.status || '').trim().toLowerCase() !== statusF) return false;
    if (sourceF && String(r.recruitmentSource || '').trim().toLowerCase() !== sourceF) return false;
    if (q) {
      const hay = `${r.name || ''} ${r.email || ''} ${r.phone || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return {
    ok: true,
    isPrivileged,
    data: filtered,
    agents: isPrivileged
      ? Array.from(new Set(rows.map(r => String(r.assignedAgent || '').trim()).filter(Boolean))).sort()
      : [identity.canonicalDisplayName || identity.canonicalName],
    sources: Array.from(new Set(rows.map(r => String(r.recruitmentSource || '').trim()).filter(Boolean))).sort(),
    statuses: Array.from(new Set(rows.map(r => String(r.status || '').trim()).filter(Boolean))).sort()
  };
}

async function syncRecruitmentSourcesForSession(token) {
  const session = verifySession(token);
  const isPrivileged = session.role === 'admin' || session.role === 'it';
  let agentName = '';
  if (!isPrivileged) {
    const identity = await resolveCanonicalAgentIdentityForSession(session);
    if (!identity.ok) {
      return { ok: false, error: identity.reason || 'Unable to resolve your Agent account. Please contact IT.' };
    }
    agentName = identity.canonicalName;
  }
  const fbRows = await sbSelectAll(
    'Facebook_Post_Log',
    `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"landing-page-custom-source"')}*&order=_sheet_row.desc`
  ).catch(() => []);
  const customSources = [];
  for (const r of fbRows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-custom-source' && p.key) customSources.push(p);
    } catch {}
  }
  const merged = landingPages.mergeLandingSourceRegistry(landingPages.LANDING_PAGE_SOURCE_REGISTRY, customSources);
  const recSources = merged.filter(s => s.family === 'RECRUITMENT');
  const opts = { registry: recSources };
  if (agentName) opts.agentName = agentName;
  return recruitment.syncRecruitmentSources({ sbSelectAll, sbFetch }, opts);
}

async function addLandingPageSource(token, data = {}) {
  return saveLandingPageSource(token, Object.assign({}, data || {}, { mode: 'save_and_enable', key: '' }));
}

const FB_PAGE_REQUEST_STATUSES = new Set(['Pending', 'In Review', 'Access Granted', 'Connected', 'Rejected']);

async function submitFacebookPageAccessRequest(token, data = {}) {
  try {
    const session = verifySession(token);
    const email = String(session.email || '').trim().toLowerCase();
    const pageName = String((data && data.pageName) || '').trim().slice(0, 160);
    const currentManager = String((data && data.currentManager) || '').trim().slice(0, 160);
    if (!pageName) return { ok: false, error: 'Facebook Page Name is required.' };
    if (!currentManager) return { ok: false, error: 'Please enter who currently has access to the Page.' };

    const agentName = (await resolveActorDisplayName(email, '')) || email;
    const nowIso = new Date().toISOString();
    const payload = {
      __type: 'fb-page-access-request',
      archivedAt: '__config__',
      id: 'FBAR-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      agentEmail: email,
      agentName,
      pageName,
      currentManager,
      status: 'Pending',
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(payload) }]
    });
    return { ok: true, request: payload };
  } catch (e) {
    if (String((e && e.message) || '').startsWith('SESSION_EXPIRED:')) throw e;
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function getFacebookPageAccessRequests(token) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    'select=submission,_sheet_row&submission=like.*%22__type%22%3A%22fb-page-access-request%22*&order=_sheet_row.desc'
  ).catch(() => []);
  const requests = [];
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'fb-page-access-request' && p.id) {
        requests.push({
          id: String(p.id),
          agentEmail: String(p.agentEmail || ''),
          agentName: String(p.agentName || p.agentEmail || ''),
          pageName: String(p.pageName || ''),
          currentManager: String(p.currentManager || ''),
          status: String(p.status || 'Pending'),
          createdAt: String(p.createdAt || ''),
          updatedAt: String(p.updatedAt || ''),
          _sheet_row: r._sheet_row
        });
      }
    } catch {}
  }
  return { ok: true, requests };
}

async function updateFacebookPageAccessRequestStatus(token, requestId, nextStatus) {
  const user = verifyItRoleForFbPages_(token);
  if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
  const id = String(requestId || '').trim();
  const status = String(nextStatus || '').trim();
  if (!id) return { ok: false, error: 'Request ID is required.' };
  if (!FB_PAGE_REQUEST_STATUSES.has(status)) return { ok: false, error: 'Invalid request status.' };

  const rows = await sbSelectAll(
    'Facebook_Post_Log',
    'select=submission,_sheet_row&submission=like.*%22__type%22%3A%22fb-page-access-request%22*&order=_sheet_row.desc'
  ).catch(() => []);
  for (const r of rows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'fb-page-access-request' && String(p.id) === id) {
        p.status = status;
        p.updatedAt = new Date().toISOString();
        await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(r._sheet_row))}`, {
          method: 'PATCH',
          body: { submission: JSON.stringify(p), db_updated_at: p.updatedAt }
        });
        return { ok: true, request: p };
      }
    } catch {}
  }
  return { ok: false, error: 'Page access request not found.' };
}

async function testDirectGoogleSheetsConnection(token, opts = {}) {
  try {
    const user = verifyItRoleForFbPages_(token);
    if (!user) return { ok: false, error: 'Restricted to IT accounts.' };
    return await googleSheets.testDirectSheetsConnection({
      tabName: opts && opts.tabName ? String(opts.tabName) : 'GMerged_Leads',
      range: opts && opts.range ? String(opts.range) : undefined
    });
  } catch (e) {
    return {
      ok: false,
      connected: false,
      errorCategory: 'API_ERROR',
      error: googleSheets.sanitizeGoogleError(e)
    };
  }
}

const HANDLERS = {
  getAgentLeadsPageForSession,
  getAdminLeadsPageForSession,
  searchLeadsHybridForSession,
  submitFacebookPageAccessRequest,
  getFacebookPageAccessRequests,
  updateFacebookPageAccessRequestStatus,
  getAgentCalendarReminderNotifications,
  getLeadDetailsForSession,
  runLandingPageSync,
  getLandingPageSyncStatus,
  getSupportReportCatalog,
  submitProblemReport,
  getSupportReports,
  updateSupportReportStatus,
  getAllAgents,
  adminAddAgent,
  getAllUsers,
  adminAddUser,
  adminUpdateUser,
  adminDeleteUser,
  getMessengerWorkspace,
  getMessengerRevision,
  getMessengerConversations,
  importMessengerPageLeads,
  getMessengerTags,
  saveMessengerTagDefinition,
  setConversationTags,
  getMessengerMessages,
  getMessengerLeadOptions,
  getMessengerCustomerProfile,
  saveMessengerCustomerProfileUrl,
  claimMessengerLead,
  updateMessengerLeadContact,
  saveMessengerContactToLeads,
  autoCaptureMessengerContactsBatch,
  sendMessengerReply,
  sendMessengerAttachment,
  sendMessengerBundle,
  getMessengerSharedVideo,
  getAftersalesCaseById,
  updateAftersalesStep,
  approveDownpaymentMonthForCRM,
  requestDownpaymentMonthRevisionForCRM,
  updateDownpaymentTermForCRM,
  loginWithPin,
  requestPinResetCode,
  confirmPinReset,
  submitPinResetRequest,
  getAgents,
  getLookups,
  getFastDashboardForSession,
  getLeadsPageDataForSession,
  getAdminLeadsSummaryForSession,
  getAdminAgentLeadsForSession,
  getLeadsForSession: async (token) => {
    const s = verifySession(token);
    return { ok: true, data: await getLeadsForRole(s.email, s.role === 'admin') };
  },
  getUnassignedLeadsForSession: async (token) => {
    const s = verifySession(token);
    return { ok: true, data: await getUnassignedLeadsForRole(s.email, s.role === 'admin') };
  },
  getUnassignedPageForSession,
  getLeadActivities,
  addLeadActivity,
  addLeadForSession,
  updateLead,
  updateLeadForSession,
  deleteLead,
  deleteLeadForSession,
  claimLeadForSession,
  getTransferAgentAccounts,
  forceTransferLead,
  manualTransferLead,
  sendForceTransferReminderEmail,
  getAnalyticsReport,
  getAgentCalendarNotes,
  getAgentCalendarActivities,
  getAdminCalendarOverview,
  getCalendarParticipantOptions,
  saveAgentCalendarNote,
  markAgentCalendarNoteDone,
  getAgentCalendarMonthSummary,
  createLead,
  getMyAftersalesCases,
  getEligibleLeadsForAftersales,
  startAftersalesCase,
  getBuyerPortalCaseDataForCRM,
  createBuyerPortalAccountForAftersales,
  approveBuyerPortalMilestoneForCRM,
  requestBuyerPortalMilestoneRevisionForCRM,
  uploadBuyerPortalFileForCRM,
  removeBuyerPortalFileForCRM,
  replaceBuyerPortalFileForCRM,
  getLeadReportData,
  ec_listCampaigns,
  ec_getCampaign,
  ec_listRecipients,
  ec_listBuyerRecipients,
  ec_listLandingRecipients,
  ec_previewRecipients,
  ec_saveDraft,
  ec_sendTestEmail,
  ec_sendCampaign,
  ec_scheduleCampaign,
  ec_cancelSchedule,
  ec_deleteCampaigns,
  ec_getCampaignLog,
  getPostWorkspace,
  getFacebookPagePicture,
  getPostAssignmentAgents,
  connectFacebookPage,
  disconnectFacebookPage,
  saveFacebookPageAssignments,
  bulkImportFacebookPages,
  getFacebookPagesDirectory,
  verifySingleFacebookPage,
  runMessengerBackfill,
  runMessengerBackfillStep,
  getMessengerBackfillStatus,
  getMessengerReconcileStatus,
  publishFacebookPost,
  deleteFacebookPost,
  archiveFacebookPostHistory,
  askSupportBot,
  testDirectGoogleSheetsConnection,
  getDatabaseStorageOverview,
  setAutoArchiveSettings,
  setBackupFallbackMode,
  previewDatabaseArchive,
  transferToSpreadsheetDatabase,
  syncToBackupSpreadsheet,
  searchArchivedRecords,
  getBulkPageAccessMatrix,
  saveBulkPageAccessMatrix,
  saveAgentPageAccess,
  getItSystemAndRaffleReport,
  getMirrorSyncStatus,
  runItManualSync,
  verifyMirrorTables,
  runItManualAutoCapture,
  crmGetMyProfile,
  crmSaveMyProfile,
  crmChangeMyPin,
  crmGetMyPhotos,
  crmSaveMyPhoto,
  crmRemoveMyPhoto,
  getNotificationsForSession,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
  getPushPublicKey,
  registerPushSubscription,
  removePushSubscription,
  getPushSubscriptionStatus,
  addLandingPageSource,
  inspectLandingPageSource,
  previewLandingPageSource,
  saveLandingPageSource,
  getRecruitmentRecordsForSession,
  syncRecruitmentSourcesForSession,
  cancelBackupMirror,
  refreshAllFacebookPageTokens,
  getSharedCrmAccountPairings,
  saveSharedCrmAccountPairing,
  deleteSharedCrmAccountPairing
};

function verifyAdminRoleForPairing_(token) {
  const session = verifySession(token);
  if (session.role !== 'admin') return null;
  return { email: String(session.email || '').trim().toLowerCase(), role: 'admin' };
}

async function getSharedCrmAccountPairings(token) {
  try {
    const user = verifyAdminRoleForPairing_(token);
    if (!user) return { ok: false, error: 'Restricted to Admin accounts.' };
    const [accounts, masterAgents, pairings, auditRows] = await Promise.all([
      getCachedAgentsAccounts(),
      getCachedMasterAgents(),
      getCachedAgentPairings(),
      sbSelectAll(
        'Facebook_Post_Log',
        `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"agent-account-pairing-audit"')}*&order=_sheet_row.desc&limit=40`
      ).catch(() => [])
    ]);

    const pairingMap = new Map();
    for (const p of pairings) {
      if (p && p.accountId) pairingMap.set(String(p.accountId).trim().toUpperCase(), p);
    }
    // Seed default U006 view if not yet persisted
    for (const def of agentIdentity.SHARED_ACCOUNT_MAPPINGS) {
      const k = String(def.accountId || '').trim().toUpperCase();
      if (k && !pairingMap.has(k)) {
        pairingMap.set(k, {
          accountId: def.accountId,
          username: def.username,
          accountEmail: def.accountEmail,
          memberEmails: def.memberEmails || [def.canonicalEmail],
          primaryEmail: def.primaryEmail || def.canonicalEmail,
          displayName: def.sharedDisplayName,
          active: true,
          isDefault: true
        });
      }
    }

    const safeAccounts = (accounts || []).map(a => ({
      id: String(a.id || '').trim(),
      name: String(a.name || '').trim(),
      username: String(a.username || '').trim(),
      email: String(a.email || '').trim().toLowerCase(),
      status: String(a.status || '').trim()
    })).filter(a => a.id || a.email);

    const safeAgents = (masterAgents || []).map(a => ({
      name: String(a.name || '').trim(),
      email: String(a.email || '').trim().toLowerCase(),
      team: String(a.team || '').trim(),
      status: String(a.status || '').trim()
    })).filter(a => a.name && a.email).sort((a, b) => a.name.localeCompare(b.name));

    const auditLogs = auditRows.map(r => {
      try { return JSON.parse(r.submission || '{}'); } catch { return null; }
    }).filter(Boolean);

    return {
      ok: true,
      pairings: Array.from(pairingMap.values()),
      accounts: safeAccounts,
      agents: safeAgents,
      auditLogs
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function writePairingAuditLog_(entry) {
  const payload = Object.assign({
    __type: 'agent-account-pairing-audit',
    archivedAt: '__config__',
    timestamp: new Date().toISOString()
  }, entry);
  await sbFetch('Facebook_Post_Log', {
    method: 'POST',
    body: [{ _sheet_row: Date.now(), submission: JSON.stringify(payload) }]
  });
}

async function saveSharedCrmAccountPairing(token, data) {
  try {
    const user = verifyAdminRoleForPairing_(token);
    if (!user) return { ok: false, error: 'Restricted to Admin accounts.' };
    const input = data && typeof data === 'object' ? data : {};
    const accountId = String(input.accountId || '').trim();
    if (!accountId) return { ok: false, error: 'Select a CRM Account.' };

    const [accounts, masterAgents, pairings] = await Promise.all([
      getCachedAgentsAccounts(),
      getCachedMasterAgents(),
      getCachedAgentPairings()
    ]);
    const acc = (accounts || []).find(a => String(a.id || '').trim().toUpperCase() === accountId.toUpperCase());
    if (!acc) return { ok: false, error: 'Selected CRM Account not found.' };

    const memberEmails = Array.from(new Set((Array.isArray(input.memberEmails) ? input.memberEmails : [])
      .map(e => String(e || '').trim().toLowerCase()).filter(Boolean)));
    if (!memberEmails.length) return { ok: false, error: 'Select at least one canonical Agent member.' };

    const resolvedMembers = [];
    for (const em of memberEmails) {
      const found = (masterAgents || []).find(a => String(a.email || '').trim().toLowerCase() === em);
      if (!found) return { ok: false, error: `Canonical Agent not found for email: ${em}` };
      resolvedMembers.push(found);
    }

    const primaryEmailRaw = String(input.primaryEmail || '').trim().toLowerCase();
    const primaryMember = resolvedMembers.find(m => String(m.email || '').trim().toLowerCase() === primaryEmailRaw) || resolvedMembers[0];
    const displayName = String(input.displayName || '').trim() || resolvedMembers.map(m => m.name).join(' / ');
    const active = input.active !== false;
    const nowIso = new Date().toISOString();

    const existing = pairings.find(p => String(p.accountId || '').trim().toUpperCase() === accountId.toUpperCase());
    const newPairing = {
      __type: 'agent-account-pairing',
      archivedAt: '__config__',
      accountId: String(acc.id || '').trim(),
      username: String(acc.username || '').trim(),
      accountEmail: String(acc.email || '').trim().toLowerCase(),
      memberEmails: resolvedMembers.map(m => String(m.email || '').trim().toLowerCase()),
      memberNames: resolvedMembers.map(m => String(m.name || '').trim()),
      primaryEmail: String(primaryMember.email || '').trim().toLowerCase(),
      primaryName: String(primaryMember.name || '').trim(),
      displayName,
      active,
      addedBy: user.email,
      createdAt: (existing && existing.createdAt) || nowIso,
      updatedAt: nowIso
    };

    if (existing && existing._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existing._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(newPairing), db_updated_at: nowIso }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: Date.now(), submission: JSON.stringify(newPairing) }]
      });
    }

    await writePairingAuditLog_({
      action: existing ? 'update_pairing' : 'create_pairing',
      accountId: newPairing.accountId,
      agentMembers: newPairing.memberEmails,
      previousConfig: existing ? { memberEmails: existing.memberEmails, primaryEmail: existing.primaryEmail, displayName: existing.displayName, active: existing.active } : null,
      newConfig: { memberEmails: newPairing.memberEmails, primaryEmail: newPairing.primaryEmail, displayName: newPairing.displayName, active: newPairing.active },
      changedBy: user.email
    });

    invalidateMemo('master:agentPairings');
    return { ok: true, pairing: newPairing };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

async function deleteSharedCrmAccountPairing(token, accountId, opts = {}) {
  try {
    const user = verifyAdminRoleForPairing_(token);
    if (!user) return { ok: false, error: 'Restricted to Admin accounts.' };
    const id = String(accountId || '').trim();
    if (!id) return { ok: false, error: 'accountId is required.' };
    const pairings = await getCachedAgentPairings();
    const existing = pairings.find(p => String(p.accountId || '').trim().toUpperCase() === id.toUpperCase());
    const nowIso = new Date().toISOString();
    const disabledPayload = {
      __type: 'agent-account-pairing',
      archivedAt: '__config__',
      accountId: (existing && existing.accountId) || id,
      username: (existing && existing.username) || '',
      accountEmail: (existing && existing.accountEmail) || '',
      memberEmails: (existing && existing.memberEmails) || [],
      memberNames: (existing && existing.memberNames) || [],
      primaryEmail: (existing && existing.primaryEmail) || '',
      primaryName: (existing && existing.primaryName) || '',
      displayName: (existing && existing.displayName) || '',
      active: false,
      addedBy: (existing && existing.addedBy) || user.email,
      createdAt: (existing && existing.createdAt) || nowIso,
      updatedAt: nowIso
    };
    if (existing && existing._sheet_row) {
      await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(existing._sheet_row))}`, {
        method: 'PATCH',
        body: { submission: JSON.stringify(disabledPayload), db_updated_at: nowIso }
      });
    } else {
      await sbFetch('Facebook_Post_Log', {
        method: 'POST',
        body: [{ _sheet_row: Date.now(), submission: JSON.stringify(disabledPayload) }]
      });
    }
    await writePairingAuditLog_({
      action: (opts && opts.action) || 'disable_pairing',
      accountId: id,
      agentMembers: disabledPayload.memberEmails,
      previousConfig: existing ? { memberEmails: existing.memberEmails, primaryEmail: existing.primaryEmail, displayName: existing.displayName, active: existing.active } : null,
      newConfig: { memberEmails: disabledPayload.memberEmails, primaryEmail: disabledPayload.primaryEmail, displayName: disabledPayload.displayName, active: false },
      changedBy: user.email
    });
    invalidateMemo('master:agentPairings');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ __rpcError: 'Method not allowed' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const method = String(body.method || '');
    const args = Array.isArray(body.args) ? body.args : [];
    const fn = HANDLERS[method];
    if (!fn) {
      res.status(200).json({
        result: { ok: false, error: `Method "${method}" is not yet migrated to Vercel.` }
      });
      return;
    }
    const result = await fn(...args);
    res.status(200).json({ result });
    // Mirror writes to the Backup Spreadsheet & background tasks AFTER the response is sent (never blocks the UI).
    const pendingMirror = flushBackupMirror();
    const bgTasks = PENDING_BG_TASKS.splice(0, PENDING_BG_TASKS.length);
    if (pendingMirror) bgTasks.push(pendingMirror);
    if (bgTasks.length) {
      const allBg = Promise.allSettled(bgTasks);
      const ctx = globalThis[Symbol.for('@vercel/request-context')];
      const waitUntil = ctx && typeof ctx.get === 'function' && ctx.get() && ctx.get().waitUntil;
      if (typeof waitUntil === 'function') waitUntil(allBg);
      else allBg.catch(() => {});
    }
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    if (msg.startsWith('SESSION_EXPIRED:')) {
      res.status(200).json({ result: { ok: false, code: 'SESSION_EXPIRED', error: msg } });
      return;
    }
    res.status(200).json({ __rpcError: msg });
  }
};
module.exports.runIncrementalCopySync = runIncrementalCopySync;
module.exports.runScheduledLandingPageSync = runScheduledLandingPageSync;
module.exports.runScheduledMessengerReconcile = runScheduledMessengerReconcile;
module.exports.autoCaptureMessengerContactsBatch = autoCaptureMessengerContactsBatch;
module.exports.handleMessengerWebhookPayload_ = handleMessengerWebhookPayload_;
