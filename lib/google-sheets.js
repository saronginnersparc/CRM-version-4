'use strict';

/**
 * lib/google-sheets.js
 * Phase 1: Server-side, READ-ONLY Direct Google Sheets API v4 client.
 *
 * Security & Scope:
 * - Uses least-privilege scope: https://www.googleapis.com/auth/spreadsheets.readonly
 * - Reads credentials strictly from server environment variables.
 * - Never exposes or logs private keys or full credential objects.
 * - Write/update/append/delete operations are intentionally NOT implemented in Phase 1.
 */

const { JWT } = require('google-auth-library');

const SHEETS_READONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const DEFAULT_BACKUP_SPREADSHEET_ID = '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

function isDirectSheetsApiEnabled() {
  const raw = String(process.env.DIRECT_SHEETS_API_ENABLED || '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

function normalizePrivateKey(rawKey) {
  let key = String(rawKey || '').trim();
  if (!key) return '';
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n').trim();
}

function getDirectSheetsConfig(overrides = {}) {
  const email = String(overrides.email || process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKey = normalizePrivateKey(overrides.privateKey || process.env.GOOGLE_SHEETS_PRIVATE_KEY || '');
  const spreadsheetId = String(
    overrides.spreadsheetId ||
    process.env.GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID ||
    process.env.MIRROR_SPREADSHEET_ID ||
    DEFAULT_BACKUP_SPREADSHEET_ID
  ).trim();
  return { email, privateKey, spreadsheetId };
}

function sanitizeGoogleError(err, fallbackMsg = 'Google Sheets API request failed.') {
  const raw = String((err && err.message) || err || fallbackMsg);
  const redacted = raw
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, '[REDACTED_KEY]')
    .replace(/ya29\.[A-Za-z0-9\-_]+/g, '[REDACTED_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9\-_.~+/=]+/gi, 'Bearer [REDACTED]');
  return redacted.slice(0, 240);
}

function classifySheetsError(status, message) {
  const msg = String(message || '').toLowerCase();
  if (status === 401 || /invalid_grant|invalid jwt|unauthorized|unauthenticated/.test(msg)) return 'AUTH_ERROR';
  if (status === 403 || /permission|forbidden|does not have permission|not been used in project/.test(msg)) return 'PERMISSION_DENIED';
  if (status === 404 || /not found|requested entity was not found/.test(msg)) return 'NOT_FOUND';
  if (status === 429 || /quota|rate limit/.test(msg)) return 'RATE_LIMITED';
  return 'API_ERROR';
}

function createSheetsAuthClient(cfg, AuthCtor = JWT) {
  if (!cfg || !cfg.email) {
    const err = new Error('Missing GOOGLE_SHEETS_SERVICE_ACCOUNT_EMAIL.');
    err.category = 'MISSING_CONFIG';
    throw err;
  }
  if (!cfg.privateKey) {
    const err = new Error('Missing GOOGLE_SHEETS_PRIVATE_KEY.');
    err.category = 'MISSING_CONFIG';
    throw err;
  }
  if (!cfg.spreadsheetId) {
    const err = new Error('Missing GOOGLE_SHEETS_BACKUP_SPREADSHEET_ID.');
    err.category = 'MISSING_CONFIG';
    throw err;
  }
  return new AuthCtor({
    email: cfg.email,
    key: cfg.privateKey,
    scopes: [SHEETS_READONLY_SCOPE]
  });
}

async function createDirectSheetsClient(opts = {}) {
  const cfg = getDirectSheetsConfig(opts);
  const authClient = createSheetsAuthClient(cfg, opts.AuthCtor || JWT);

  async function authorizedGet(urlPath) {
    const headers = await authClient.getRequestHeaders();
    const res = await fetch(`${SHEETS_API_BASE}/${encodeURIComponent(cfg.spreadsheetId)}${urlPath}`, {
      method: 'GET',
      headers: Object.assign({}, headers, { Accept: 'application/json' })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (body && body.error && body.error.message) || `Google Sheets HTTP ${res.status}`;
      const e = new Error(sanitizeGoogleError(msg));
      e.status = res.status;
      e.category = classifySheetsError(res.status, msg);
      throw e;
    }
    return body;
  }

  return {
    spreadsheetId: cfg.spreadsheetId,
    scope: SHEETS_READONLY_SCOPE,
    async getMetadata(fields = 'properties.title,sheets.properties(sheetId,title)') {
      return authorizedGet(`?fields=${encodeURIComponent(fields)}`);
    },
    async getValues(range) {
      const r = String(range || '').trim();
      if (!r) throw new Error('A valid A1 range is required.');
      return authorizedGet(`/values/${encodeURIComponent(r)}?majorDimension=ROWS`);
    },
    async batchGetValues(ranges) {
      const list = Array.isArray(ranges) ? ranges.map(x => String(x || '').trim()).filter(Boolean) : [];
      if (!list.length) throw new Error('At least one A1 range is required.');
      const qs = list.map(r => `ranges=${encodeURIComponent(r)}`).join('&');
      return authorizedGet(`/values:batchGet?majorDimension=ROWS&${qs}`);
    }
  };
}

async function testDirectSheetsConnection(opts = {}) {
  const startedAt = Date.now();
  const enabled = isDirectSheetsApiEnabled();
  const tabName = String(opts.tabName || 'GMerged_Leads').trim() || 'GMerged_Leads';
  const sampleRange = String(opts.range || `${tabName}!A1:Z2`).trim();

  if (!enabled && opts.ignoreFeatureFlag !== true) {
    return {
      ok: false,
      connected: false,
      enabled: false,
      spreadsheetAccessible: false,
      sheetExists: false,
      headerColumnCount: 0,
      rowSampleCount: 0,
      latencyMs: Date.now() - startedAt,
      errorCategory: 'DISABLED',
      error: 'Direct Google Sheets API is disabled (DIRECT_SHEETS_API_ENABLED is not enabled).'
    };
  }

  try {
    const client = await createDirectSheetsClient(opts);
    const [meta, vals] = await Promise.all([
      client.getMetadata('properties.title,sheets.properties.title'),
      client.getValues(sampleRange)
    ]);
    const sheets = Array.isArray(meta && meta.sheets) ? meta.sheets : [];
    const sheetExists = sheets.some(s => String(s && s.properties && s.properties.title) === tabName);
    const rows = Array.isArray(vals && vals.values) ? vals.values : [];
    const headerColumnCount = Array.isArray(rows[0]) ? rows[0].length : 0;
    const rowSampleCount = Math.max(0, rows.length - 1);

    return {
      ok: true,
      connected: true,
      enabled,
      spreadsheetAccessible: true,
      spreadsheetId: client.spreadsheetId,
      spreadsheetTitle: String((meta && meta.properties && meta.properties.title) || ''),
      sheetExists,
      tabName,
      headerColumnCount,
      rowSampleCount,
      latencyMs: Date.now() - startedAt,
      errorCategory: '',
      error: ''
    };
  } catch (err) {
    return {
      ok: false,
      connected: false,
      enabled,
      spreadsheetAccessible: false,
      sheetExists: false,
      headerColumnCount: 0,
      rowSampleCount: 0,
      latencyMs: Date.now() - startedAt,
      errorCategory: (err && err.category) || 'API_ERROR',
      error: sanitizeGoogleError(err)
    };
  }
}

module.exports = {
  SHEETS_READONLY_SCOPE,
  DEFAULT_BACKUP_SPREADSHEET_ID,
  isDirectSheetsApiEnabled,
  normalizePrivateKey,
  getDirectSheetsConfig,
  sanitizeGoogleError,
  createSheetsAuthClient,
  createDirectSheetsClient,
  testDirectSheetsConnection
};
