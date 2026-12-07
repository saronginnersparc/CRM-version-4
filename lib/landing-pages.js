/**
 * lib/landing-pages.js
 * Read-only Landing Page ingestion -> Supabase Landing_Page_Leads staging ->
 * canonical Agent resolution -> GMerged_Leads promotion -> Lead_Activities.
 *
 * CRITICAL SAFETY:
 * - Never writes to, modifies, or installs triggers on source Google Spreadsheets.
 * - Never ingests RECRUITMENT sources into GMerged_Leads.
 * - Never dedupes across different Agents or solely by buyer name.
 */
const crypto = require('node:crypto');

const BUYER_FAMILIES = new Set(['LEADS_LANDING_PAGE', 'ALARA', 'SAVIA']);
const OWNERSHIP_TYPES = new Set(['AGENT', 'PROJECT_SUBDIVISION', 'SHARED_UNASSIGNED']);
function normalizeOwnershipType(val) {
  const s = String(val || '').trim().toUpperCase();
  return OWNERSHIP_TYPES.has(s) ? s : 'AGENT';
}
function isActiveMasterAgentStatus(status) {
  const s = String(status || 'active').trim().toLowerCase();
  return s === 'active' || s === 'active - old' || s === 'active - new';
}
function isEligibleLeadOwnerRole(role) {
  const r = String(role || 'agent').trim().toLowerCase();
  if (!r) return true;
  return !/\b(it|multimedia|admin|hr|accounting|finance|marketing|intern|staff|support|graphics|editor|developer|non-sales)\b/i.test(r);
}
const FORBIDDEN_SOURCE_WRITE_OPS = new Set([
  'append', 'update', 'write', 'setvalues', 'clear', 'insert', 'delete', 'patch', 'put', 'post'
]);

const GMERGED_DB_COLUMN_ALIASES = {
  leadSourcePage: 'Lead Source Page',
  sourceSheet: 'Source Sheet',
  companyNameChat: 'Company Name (Chat)',
  jobTitleChat: 'Job Title (Chat)'
};

function normalizeLeadFromDb(row) {
  if (!row || typeof row !== 'object') return row;
  const out = Object.assign({}, row);
  for (const [appKey, dbKey] of Object.entries(GMERGED_DB_COLUMN_ALIASES)) {
    if (out[appKey] === undefined && out[dbKey] !== undefined) out[appKey] = out[dbKey];
  }
  return out;
}

function toDbLandingStagingRow(staged, existingStagingByReqId, usedSheetRows) {
  const out = Object.assign({}, staged || {});
  delete out._meta;
  const reqId = cleanText(out.createRequestId);
  const existing = existingStagingByReqId && reqId ? existingStagingByReqId.get(reqId) : null;
  const parsedSourceRow = Number(out.sourceRow);
  const baseRow = Number.isInteger(parsedSourceRow) && parsedSourceRow >= 1 ? parsedSourceRow : 2;

  let sheetRow = existing && Number.isInteger(Number(existing._sheet_row)) && Number(existing._sheet_row) >= 1
    ? Number(existing._sheet_row)
    : baseRow;

  if (!existing && usedSheetRows) {
    while (usedSheetRows.has(sheetRow)) {
      sheetRow++;
    }
    usedSheetRows.add(sheetRow);
  }

  out.sourceRow = baseRow;
  out._sheet_row = sheetRow;
  out.sourcesheet = cleanText(out.sourcesheet);
  out.leadSourcePage = cleanText(out.leadSourcePage);
  out.createRequestId = reqId;
  out.queueStatus = cleanText(out.queueStatus) || 'INCOMPLETE';
  out.createdAt = cleanText(out.createdAt) || new Date().toISOString().split('T')[0];
  out.agent = cleanText(out.agent);
  out.originalAgent = cleanText(out.originalAgent || out.agent);
  return out;
}

function validateLandingStagingRow(dbRow, opts = {}) {
  const requiredStrings = ['id', 'sourcesheet', 'leadSourcePage', 'createRequestId', 'queueStatus', 'createdAt'];
  if (!opts || !opts.allowUnassigned) {
    requiredStrings.push('agent', 'originalAgent');
  }
  for (const field of requiredStrings) {
    if (!cleanText(dbRow && dbRow[field])) {
      throw new Error(`Landing_Page_Leads schema validation failed: missing required field "${field}"`);
    }
  }
  const sr = Number(dbRow && dbRow._sheet_row);
  if (!Number.isInteger(sr) || sr < 1) {
    throw new Error('Landing_Page_Leads schema validation failed: invalid "_sheet_row"');
  }
  return true;
}
function toDbLeadRow(data) {
  const out = Object.assign({}, data || {});
  for (const [appKey, dbKey] of Object.entries(GMERGED_DB_COLUMN_ALIASES)) {
    if (Object.prototype.hasOwnProperty.call(out, appKey)) {
      if (out[dbKey] === undefined) out[dbKey] = out[appKey];
      delete out[appKey];
    }
  }
  return out;
}

function assertReadOnlySourceOperation(opName, target = 'landing-source') {
  const op = String(opName || 'read').trim().toLowerCase();
  if (op === 'get' || op === 'read' || op === 'fetch' || op === 'inspect') return true;
  if (FORBIDDEN_SOURCE_WRITE_OPS.has(op) || op) {
    throw new Error(`SOURCE_WRITE_GUARD: Forbidden write operation "${opName}" blocked on read-only ${target}.`);
  }
  return true;
}

/**
 * 7 Agents x 4 Landing Page Families = 28 source model.
 * Only verified buyer/property sources are eligible; RECRUITMENT is permanently excluded.
 * Controlled rollout starts with 1 verified source enabled (`cynthia-leads`).
 */
const LANDING_PAGE_SOURCE_REGISTRY = [
  // --- LEADS LANDING PAGE (7) ---
  {
    key: 'cynthia-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Cynthia Martin',
    canonicalAgentEmail: 'martincynthia9210@gmail.com',
    agentAccountId: '',
    spreadsheetId: '1aEsiR0VJHryOHOLT1UZq8E84Fxe6Na2ISFVWFfhJAB4',
    gid: 70694963,
    tabName: 'EmailList',
    label: 'MPF Landing Page (EmailList)',
    enabled: true, // Controlled Phase 1 source
    status: 'VERIFIED_CONTROLLED'
  },
  {
    key: 'erwin-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Erwin Gonzales Baguioan',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '1Q0-GKGzJMYRbnjQBp2q8td-CEtIja8zZxxl9D0AvMXA',
    gid: 1779396597,
    tabName: 'Inquiries',
    label: 'Ang Probinsyanong Ahente',
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'leniza-inquiries',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Leniza Flores Pasion',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '10Bt-9yRAEZjV4USCBierXme1gunNKr6UYPutoLlj5-4',
    gid: 814308140,
    tabName: 'Inquiries',
    label: 'Tahanan Natin - Inquiries',
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'leniza-consultations',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Leniza Flores Pasion',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '10Bt-9yRAEZjV4USCBierXme1gunNKr6UYPutoLlj5-4',
    gid: 1077759421,
    tabName: 'Consultations',
    label: 'Tahanan Natin - Consultations',
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'pearl-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Perlita Santiago Go',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '1Na8R_-7DVuwuA_606m3AzbJnuLZ8ztt_iGqlEBvO_Ko',
    gid: 0,
    tabName: 'Sheet1',
    label: 'Pearl Go Leads',
    enabled: false,
    status: 'BLOCKED / NEEDS MAPPING',
    reason: 'Row 1 has generic Column 1..12 headers; requires explicit column mapping or named header tab verification'
  },
  {
    key: 'sheila-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Sheila Mae Fontelo Fajutagana',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '1VPn3ftShWB-J3e_bb7QqNnYGegRp_ZJJ89N6O3TXLKY',
    gid: 1393720946,
    tabName: 'Leads',
    label: 'Sheila - Landing Page',
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'violenta-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Annalyn Salting Violenta, Manny Alberto Violenta',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '1kyic8J-NQgELsIAa-6FkkvKDSozItBTPsLJ1fr_yhqM',
    gid: 0,
    tabName: 'Sheet1',
    label: 'Home Partners PH',
    enabled: false,
    status: 'NEEDS_MAPPING',
    reason: 'Ambiguous shared owner: Annalyn Salting Violenta (anniemazing2@gmail.com) vs Manny Alberto Violenta (violentamanny@gmail.com)'
  },
  {
    key: 'charlene-leads',
    family: 'LEADS_LANDING_PAGE',
    sourceType: 'BUYER_LEAD',
    agentLabel: 'Charlene Dellosa',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '',
    gid: null,
    label: 'Charlene Dellosa - Leads Landing Page',
    enabled: false,
    status: 'BLOCKED / NEEDS MAPPING',
    reason: 'Spreadsheet ID and gid not yet verified from credentials workbook'
  },

  // --- ALARA (7) ---
  ...['Erwin Baguioan', 'Pearl Go', 'Charlene Dellosa', 'Leniza Pasion', 'Sheila Fajutagana', 'Manny / Annalyn Violenta', 'Cynthia Martin'].map((ag, idx) => ({
    key: `alara-${idx + 1}`,
    family: 'ALARA',
    sourceType: 'PROPERTY_SPECIFIC_BUYER_LEAD',
    agentLabel: ag,
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '',
    gid: null,
    label: `ALARA - ${ag}`,
    enabled: false,
    status: 'BLOCKED / NEEDS MAPPING',
    reason: 'Spreadsheet ID, gid, and buyer header schema not yet verified'
  })),

  // --- SAVIA (7) ---
  ...['Erwin Baguioan', 'Pearl Go', 'Charlene Dellosa', 'Leniza Pasion', 'Sheila Fajutagana', 'Manny / Annalyn Violenta', 'Cynthia Martin'].map((ag, idx) => ({
    key: `savia-${idx + 1}`,
    family: 'SAVIA',
    sourceType: 'PROPERTY_SPECIFIC_BUYER_LEAD',
    agentLabel: ag,
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '',
    gid: null,
    label: `SAVIA - ${ag}`,
    enabled: false,
    status: 'BLOCKED / NEEDS MAPPING',
    reason: 'Spreadsheet ID, gid, and buyer header schema not yet verified'
  })),

  // --- RECRUITMENT (7, managed in Landing Page Monitor, routed to Recruitment module only — never GMerged_Leads) ---
  {
    key: 'recruitment-1',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Erwin Baguioan',
    canonicalAgentEmail: 'irwindgonzales6@gmail.com',
    agentAccountId: '',
    spreadsheetId: '18gQ5eL6beDCDO4F2sfWAd76UfcAM4O-vZxZGUmTZt9E',
    gid: 1507153027,
    tabName: '',
    label: 'Erwin Baguioan - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone' },
    enabled: false,
    excluded: false,
    status: 'NEEDS_MAPPING',
    reason: 'Source Sheet returns HTTP 401; requires read-only sharing'
  },
  {
    key: 'recruitment-2',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Perlita Go',
    canonicalAgentEmail: 'goinnersparc25@myyahoo.com',
    agentAccountId: '',
    spreadsheetId: '',
    gid: null,
    tabName: '',
    label: 'Perlita Go - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone' },
    enabled: false,
    excluded: false,
    status: 'NEEDS_MAPPING',
    reason: 'Spreadsheet ID and gid not yet configured'
  },
  {
    key: 'recruitment-3',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Charlene Dellosa',
    canonicalAgentEmail: 'dellosacharlene1317@gmail.com',
    agentAccountId: '',
    spreadsheetId: '1wQChL6Mjg37EgIuCr-2e1V16lE-124XyVyDsFw1F75s',
    gid: 186374443,
    tabName: '',
    label: 'Charlene Dellosa - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone' },
    enabled: false,
    excluded: false,
    status: 'NEEDS_MAPPING',
    reason: 'Source Sheet returns HTTP 401; requires read-only sharing'
  },
  {
    key: 'recruitment-4',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Leniza Pasion',
    canonicalAgentEmail: 'lenizapasion51@gmail.com',
    agentAccountId: '',
    spreadsheetId: '196sivh0MOzMVgVN6Kefhk5DKH-dKxNkD9JUDEHcDM5M',
    gid: 548915551,
    tabName: 'Recruitment Applicants',
    label: 'Tahanan Natin - Recruitment',
    headerMap: { name: 'Applicant Name', email: 'Email', contact: 'Mobile' },
    enabled: true,
    excluded: false,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'recruitment-5',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Sheila Mae Fajutagana',
    canonicalAgentEmail: 'sheilamaefajutagana09@gmail.com',
    agentAccountId: '',
    spreadsheetId: '1lEpMAxNnrpeYsPKMU1mpljxmK8onM5c4jXeAfRNV-fY',
    gid: 0,
    tabName: 'Applicants',
    label: 'Sheila - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Mobile' },
    enabled: true,
    excluded: false,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'recruitment-6',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Manny / Annalyn Violenta',
    canonicalAgentEmail: '',
    agentAccountId: '',
    spreadsheetId: '1QJeht491pxs7k39zw6jAFGujlQKfcEb97BOnEQSr5gA',
    gid: 0,
    tabName: 'Sheet1',
    label: 'Home Partners PH - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Mobile' },
    enabled: false,
    excluded: false,
    status: 'NEEDS_MAPPING',
    reason: 'Ambiguous shared owner; select canonical Agent or Shared / Unassigned'
  },
  {
    key: 'recruitment-7',
    family: 'RECRUITMENT',
    sourceType: 'RECRUITMENT',
    agentLabel: 'Cynthia Martin',
    canonicalAgentEmail: 'martincynthia9210@gmail.com',
    agentAccountId: '',
    spreadsheetId: '12Kjw8ct06MoehdNFkKM8Sujpmln-p7FWJuPx_3M1WW8',
    gid: 132215862,
    tabName: 'Recruits',
    label: 'Cynthia Martin - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone' },
    enabled: true,
    excluded: false,
    status: 'VERIFIED_ENABLED'
  }
];

function cleanText(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function normHeader(v) {
  return cleanText(v).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizePhone(raw) {
  const text = cleanText(raw);
  if (!text) return '';
  // Reject ISO timestamps, prices/currency, or obvious non-phone strings
  if (/^\d{4}-\d{2}-\d{2}/.test(text) || /[₱$]|php|\d+\.\d+\s*[mk]\b/i.test(text)) return '';
  const digits = text.replace(/\D/g, '');
  if (!digits) return '';
  if (/^639\d{9}$/.test(digits)) return '0' + digits.slice(2);
  if (/^9\d{9}$/.test(digits)) return '0' + digits;
  if (/^09\d{9}$/.test(digits)) return digits;
  // Reject 13-digit Unix epoch ms timestamps
  if (/^1[6-9]\d{11}$/.test(digits)) return '';
  if (digits.length >= 7 && digits.length <= 15) {
    return text.startsWith('+') ? '+' + digits : digits;
  }
  return '';
}

function normalizeEmail(raw) {
  const em = cleanText(raw).toLowerCase();
  return /^[^\s@;,<>]+@[^\s@;,<>]+\.[^\s@;,<>]+$/.test(em) ? em : '';
}

function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function pickField(headers, row, names) {
  for (const n of names) {
    const idx = headers.indexOf(normHeader(n));
    if (idx >= 0 && cleanText(row[idx])) return cleanText(row[idx]);
  }
  return '';
}

function resolveCanonicalAgent(source, masterAgents, agentAccounts = []) {
  if (!source) return { ok: false, status: 'NEEDS_MAPPING', reason: 'Missing source config' };
  const ownershipType = normalizeOwnershipType(source.ownershipType);
  const allAgents = Array.isArray(masterAgents) ? masterAgents : [];
  const activeAgents = allAgents.filter(a => a && cleanText(a.email) && isActiveMasterAgentStatus(a.status) && isEligibleLeadOwnerRole(a.role));
  const linkAccountId = (emailLower) => {
    const acc = (Array.isArray(agentAccounts) ? agentAccounts : []).find(x => x && cleanText(x.email).toLowerCase() === emailLower);
    return acc ? cleanText(acc.id) : '';
  };

  if (ownershipType !== 'AGENT' && !cleanText(source.canonicalAgentEmail) && !cleanText(source.agentLabel)) {
    return { ok: true, unassigned: true, email: '', id: '', name: '' };
  }

  if (source.canonicalAgentEmail) {
    const targetEmail = source.canonicalAgentEmail.trim().toLowerCase();
    const byEmail = activeAgents.find(a => cleanText(a.email).toLowerCase() === targetEmail);
    if (!byEmail) {
      return { ok: false, status: 'NEEDS_MAPPING', reason: `Canonical email ${targetEmail} not active/eligible in Agents roster` };
    }
    return {
      ok: true,
      email: cleanText(byEmail.email).toLowerCase(),
      id: linkAccountId(targetEmail) || cleanText(byEmail.id),
      name: cleanText(byEmail.name) || targetEmail
    };
  }

  // Reject ambiguous multi-owner labels like "Annalyn..., Manny..."
  const label = cleanText(source.agentLabel);
  if (!label || label.includes(',') || label.includes('/')) {
    return { ok: false, status: 'NEEDS_MAPPING', reason: `Ambiguous agent owner label: ${label}` };
  }

  const targetName = label.toLowerCase();
  const matches = activeAgents.filter(a => cleanText(a.name).toLowerCase() === targetName);
  if (matches.length !== 1) {
    return {
      ok: false,
      status: 'NEEDS_MAPPING',
      reason: matches.length === 0
        ? `No active eligible Agents row for "${label}"`
        : `Multiple active Agents rows match "${label}"`
    };
  }
  const ag = matches[0];
  const em = cleanText(ag.email).toLowerCase();
  return {
    ok: true,
    email: em,
    id: linkAccountId(em) || cleanText(ag.id),
    name: cleanText(ag.name)
  };
}

function parseGoogleSpreadsheetRef(urlOrId, explicitGid) {
  const raw = cleanText(urlOrId);
  let spreadsheetId = '';
  const urlMatch = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) spreadsheetId = urlMatch[1];
  else if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) spreadsheetId = raw;

  let gid = explicitGid !== undefined && explicitGid !== null && String(explicitGid).trim() !== ''
    ? Number(String(explicitGid).trim())
    : NaN;
  if (!Number.isInteger(gid) || gid < 0) {
    const gidMatch = raw.match(/[?#&]gid=(\d+)/);
    gid = gidMatch ? Number(gidMatch[1]) : NaN;
  }
  return { spreadsheetId, gid: Number.isInteger(gid) && gid >= 0 ? gid : null };
}

function validateBuyerHeaders(rawHeaders, label, headerMap = null) {
  const headers = (rawHeaders || []).map(normHeader);
  const nameAliases = ['name', 'fullname', 'customername', 'clientname', 'buyername', 'firstname'];
  const emailAliases = ['email', 'emailaddress'];
  if (headerMap && cleanText(headerMap.name)) nameAliases.unshift(normHeader(headerMap.name));
  if (headerMap && cleanText(headerMap.email)) emailAliases.unshift(normHeader(headerMap.email));

  const hasName = headers.some(h => nameAliases.includes(h));
  const hasEmail = headers.some(h => emailAliases.includes(h));
  if (!hasName || !hasEmail) {
    throw new Error(`${label}: missing required buyer lead headers`);
  }
  return headers;
}

function normalizeLandingSubmissionRow(source, rawHeaders, row, sourceRow, resolvedAgent) {
  const headers = (rawHeaders || []).map(normHeader);
  const hm = (source && source.headerMap && typeof source.headerMap === 'object') ? source.headerMap : {};
  const withMapped = (mapped, defaults) => {
    const m = cleanText(mapped);
    return m ? [m, ...defaults] : defaults;
  };
  const pick = (names) => pickField(headers, row, names);

  let name = pick(withMapped(hm.name, ['Full Name', 'Name', 'Customer Name', 'Client Name', 'Buyer Name']));
  if (!name) name = [pick(['First Name']), pick(['Last Name'])].filter(Boolean).join(' ');
  const email = normalizeEmail(pick(withMapped(hm.email, ['Email', 'Email Address'])));
  const rawPhone = pick(withMapped(hm.contact, [
    'Phone', 'Mobile', 'Mobile Number', 'Contact Number', 'Contact No.', 'Contact No',
    'Phone Number', 'Cellphone Number', 'Cellphone'
  ]));
  const contact = normalizePhone(rawPhone);
  const sourceLeadId = pick(['Lead ID', 'ID']);
  const stamp = pick(['Timestamp', 'FirstSeenDate', 'First Seen Date', 'Date Submitted', 'Submitted At', 'Created At', 'Date', 'Time']);
  const sourceMeta = pick(['Source', 'Lead Source']);
  const budget = pick(['Budget']);
  const location = pick(['Location', 'Preferred Location', 'Preferred Area']);
  const property = pick(['Property', 'Property Type', 'Property Types', 'Property Interest']);

  const identityPart = sourceLeadId
    ? sourceLeadId
    : sha256Hex(JSON.stringify(
        stamp
          ? [stamp, name.toLowerCase(), email, contact]
          : ['row', sourceRow, name.toLowerCase(), email, contact]
      ));
  const createRequestId = `landing-page-import:${source.spreadsheetId}:${source.gid}:${identityPart}`;
  const stagingId = 'LPM-' + sha256Hex(`${source.spreadsheetId}:${source.gid}:${identityPart}`).slice(0, 24);

  const isTest = /^(yes|true|1)$/i.test(pick(['Test Record'])) ||
    /^(test|testing|demo)(\b|[_-])/i.test(name) ||
    /@(example\.(com|org|net)|test\.com)$/i.test(email);
  const isIncomplete = !name || !email;
  const queueStatus = isTest ? 'TEST' : (isIncomplete ? 'INCOMPLETE' : 'READY');

  const safeDetails = (rawHeaders || [])
    .map((h, i) => (cleanText(h) && cleanText(row[i]) ? `${cleanText(h)}: ${cleanText(row[i])}` : ''))
    .filter(Boolean)
    .join('\n')
    .slice(0, 4000);

  const sourceUrl = `https://docs.google.com/spreadsheets/d/${source.spreadsheetId}/edit#gid=${source.gid}`;
  const notes = [
    `Landing Family: ${source.family}`,
    sourceMeta ? `Source Channel: ${sourceMeta}` : '',
    `Agent Email: ${resolvedAgent ? resolvedAgent.email : 'UNRESOLVED'}`,
    `Source: ${sourceUrl}`,
    `Source row: ${sourceRow}`,
    safeDetails
  ].filter(Boolean).join('\n');

  return {
    id: stagingId,
    name,
    contact,
    email,
    temperature: 'Cold',
    source: 'Landing Page',
    stage: 'Inquiry Stage',
    budget,
    location,
    property,
    agent: resolvedAgent ? resolvedAgent.name : source.agentLabel,
    notes,
    createdAt: stamp || new Date().toISOString().split('T')[0],
    sourcesheet: `LandingPage:${source.spreadsheetId}:${source.gid}`,
    leadSourcePage: source.label,
    createRequestId,
    stageEnteredAt: new Date().toISOString(),
    originalAgent: resolvedAgent ? resolvedAgent.name : source.agentLabel,
    queueStatus,
    primaryId: '',
    sourceRow,
    _meta: {
      family: source.family,
      spreadsheetId: source.spreadsheetId,
      gid: source.gid,
      canonicalAgentEmail: resolvedAgent ? resolvedAgent.email : '',
      agentAccountId: resolvedAgent ? resolvedAgent.id : ''
    }
  };
}

function resolveCanonicalAgentSelection(selection, masterAgents, agentAccounts = []) {
  const sel = (selection && typeof selection === 'object') ? selection : {};
  const ownershipType = normalizeOwnershipType(sel.ownershipType);
  const agents = Array.isArray(masterAgents) ? masterAgents : [];
  const targetEmail = cleanText(sel.canonicalAgentEmail).toLowerCase();

  if (ownershipType !== 'AGENT' && !targetEmail) {
    return { ok: true, unassigned: true, id: '', name: '', email: '', active: true, eligibleRole: true };
  }
  if (!targetEmail) {
    return { ok: false, error: 'Please select a valid CRM Agent.' };
  }
  const match = agents.find(a => a && cleanText(a.email).toLowerCase() === targetEmail);
  if (!match || !cleanText(match.email)) {
    return { ok: false, error: 'Please select a valid CRM Agent.' };
  }
  const active = isActiveMasterAgentStatus(match.status);
  const eligibleRole = isEligibleLeadOwnerRole(match.role);
  const linkedAcc = (Array.isArray(agentAccounts) ? agentAccounts : [])
    .find(x => x && cleanText(x.email).toLowerCase() === targetEmail);

  return {
    ok: true,
    id: linkedAcc ? cleanText(linkedAcc.id) : cleanText(match.id),
    name: cleanText(match.name) || targetEmail,
    email: targetEmail,
    team: cleanText(match.team),
    role: cleanText(match.role),
    active,
    eligibleRole
  };
}

function buildLandingSourceAuditFields(prev, actor = {}, nowIso = new Date().toISOString()) {
  const actorName = cleanText(actor.name) || cleanText(actor.email) || 'IT User';
  const actorEmail = cleanText(actor.email).toLowerCase();
  const actorUserId = cleanText(actor.userId);
  const p = (prev && typeof prev === 'object') ? prev : null;

  return {
    addedByName: cleanText(p && (p.addedByName || p.createdByName)) || actorName,
    addedByEmail: cleanText(p && (p.addedByEmail || p.createdBy)).toLowerCase() || actorEmail,
    addedByUserId: cleanText(p && p.addedByUserId) || actorUserId,
    addedAt: cleanText(p && (p.addedAt || p.createdAt)) || nowIso,
    updatedByName: actorName,
    updatedByEmail: actorEmail,
    updatedByUserId: actorUserId,
    updatedAt: nowIso
  };
}

function mergeLandingSourceRegistry(baseRegistry, customOrOverrideSources) {
  const base = Array.isArray(baseRegistry) ? baseRegistry : [];
  const extras = Array.isArray(customOrOverrideSources) ? customOrOverrideSources : [];
  const byKey = new Map();
  for (const s of extras) {
    if (s && s.key && !byKey.has(s.key)) byKey.set(s.key, s);
  }
  const merged = base.map(s => {
    const ov = byKey.get(s.key);
    return ov ? Object.assign({}, s, ov) : s;
  });
  const baseKeys = new Set(base.map(s => s.key));
  for (const [k, s] of byKey.entries()) {
    if (!baseKeys.has(k)) merged.push(s);
  }
  return merged;
}

async function discoverGoogleSheetTabsReadOnly(spreadsheetId, fetchImpl = fetch) {
  assertReadOnlySourceOperation('GET', `Sheet ${spreadsheetId} htmlview`);
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/htmlview`;
  try {
    const res = await fetchImpl(url, { method: 'GET' });
    if (!res.ok) return [];
    const html = await res.text();
    const tabs = [];
    const seen = new Set();
    const itemRe = /items\.push\(\{name:\s*"([^"]+)"[^}]*?gid:\s*"(\d+)"/g;
    let m;
    while ((m = itemRe.exec(html)) !== null) {
      const gid = Number(m[2]);
      if (!seen.has(gid)) {
        seen.add(gid);
        tabs.push({ gid, name: cleanText(m[1]) || `gid_${gid}` });
      }
    }
    if (!tabs.length) {
      const liRe = /id="sheet-button-(\d+)"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/g;
      while ((m = liRe.exec(html)) !== null) {
        const gid = Number(m[1]);
        const name = cleanText(String(m[2] || '').replace(/<[^>]+>/g, ''));
        if (!seen.has(gid)) {
          seen.add(gid);
          tabs.push({ gid, name: name || `gid_${gid}` });
        }
      }
    }
    return tabs;
  } catch {
    return [];
  }
}

async function inspectLandingPageSourceReadOnly(spreadsheetUrlOrId, explicitGid, fetchImpl = fetch) {
  const parsed = parseGoogleSpreadsheetRef(spreadsheetUrlOrId, explicitGid);
  if (!parsed.spreadsheetId) {
    throw new Error('Valid Google Spreadsheet URL or ID is required.');
  }
  const tabs = await discoverGoogleSheetTabsReadOnly(parsed.spreadsheetId, fetchImpl);
  const targetGid = parsed.gid !== null ? parsed.gid : (tabs.length ? tabs[0].gid : 0);
  const sheetData = await readGoogleSheetTabReadOnly(parsed.spreadsheetId, targetGid, fetchImpl);
  const matchedTab = tabs.find(t => Number(t.gid) === Number(targetGid));
  return {
    ok: true,
    spreadsheetId: parsed.spreadsheetId,
    gid: targetGid,
    tabName: matchedTab ? matchedTab.name : '',
    tabs,
    headers: sheetData.headers.filter(Boolean),
    rowCount: sheetData.rows.filter(r => Array.isArray(r) && r.some(v => cleanText(v) !== '')).length
  };
}

async function previewLandingPageSourceReadOnly(sourceConfig, masterAgents, fetchImpl = fetch, agentAccounts = []) {
  const source = Object.assign({}, sourceConfig || {});
  const parsed = parseGoogleSpreadsheetRef(source.spreadsheetUrlOrId || source.spreadsheetId, source.gid);
  if (!parsed.spreadsheetId || parsed.gid === null) {
    throw new Error('Spreadsheet ID and numeric gid are required to preview.');
  }
  source.spreadsheetId = parsed.spreadsheetId;
  source.gid = parsed.gid;

  const resolvedAgent = resolveCanonicalAgent(source, Array.isArray(masterAgents) ? masterAgents : [], agentAccounts);
  const sheetData = await readGoogleSheetTabReadOnly(source.spreadsheetId, source.gid, fetchImpl);

  let headersValid = true;
  let headerError = '';
  try {
    validateBuyerHeaders(sheetData.headers, source.label || 'Preview', source.headerMap);
  } catch (e) {
    headersValid = false;
    headerError = String((e && e.message) || e);
  }

  let ready = 0;
  let incomplete = 0;
  let test = 0;
  const samples = [];
  const nonEmptyRows = sheetData.rows.filter(r => Array.isArray(r) && r.some(v => cleanText(v) !== ''));

  for (let i = 0; i < nonEmptyRows.length; i++) {
    const staged = normalizeLandingSubmissionRow(
      source,
      sheetData.headers,
      nonEmptyRows[i],
      i + 2,
      resolvedAgent.ok ? resolvedAgent : null
    );
    if (staged.queueStatus === 'READY') ready++;
    else if (staged.queueStatus === 'TEST') test++;
    else incomplete++;

    if (samples.length < 5) {
      samples.push({
        name: staged.name,
        email: staged.email,
        contact: staged.contact,
        createdAt: staged.createdAt,
        budget: staged.budget,
        location: staged.location,
        property: staged.property,
        queueStatus: staged.queueStatus
      });
    }
  }

  const ownershipType = normalizeOwnershipType(source.ownershipType);
  const agentOwnerLabel = resolvedAgent.unassigned
    ? (ownershipType === 'PROJECT_SUBDIVISION' ? 'Unassigned (Project / Subdivision)' : 'Unassigned (Shared / Unassigned)')
    : (resolvedAgent.ok ? resolvedAgent.name : cleanText(source.agentLabel));
  return {
    ok: true,
    agentOwner: agentOwnerLabel,
    agentResolved: !!resolvedAgent.ok,
    agentReason: resolvedAgent.ok ? '' : (resolvedAgent.reason || ''),
    sourceName: cleanText(source.label),
    tabName: cleanText(source.tabName) || `gid_${source.gid}`,
    gid: source.gid,
    detectedRows: nonEmptyRows.length,
    headersValid,
    headerError,
    counts: { ready, incomplete, test },
    samples
  };
}

/**
 * Default read-only Google Sheets fetcher using public/shared gviz JSON endpoint.
 * Never writes or mutates the source spreadsheet.
 */
async function readGoogleSheetTabReadOnly(spreadsheetId, gid, fetchImpl = fetch) {
  assertReadOnlySourceOperation('GET', `Sheet ${spreadsheetId} gid=${gid}`);
  const readOnlyFetch = (reqUrl, reqOpts = {}) => {
    const method = String((reqOpts && reqOpts.method) || 'GET').trim().toUpperCase();
    if (method !== 'GET') {
      assertReadOnlySourceOperation(method, `Sheet ${spreadsheetId} gid=${gid}`);
    }
    return fetchImpl(reqUrl, { method: 'GET' });
  };
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/gviz/tq?tqx=out:json&headers=1&gid=${encodeURIComponent(String(gid))}`;
  const res = await readOnlyFetch(url, { method: 'GET' });
  if (!res.ok) throw new Error(`HTTP ${res.status} reading source Sheet ${spreadsheetId} gid=${gid}`);
  const text = await res.text();
  const match = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
  if (!match) throw new Error(`Unexpected response format from Sheet ${spreadsheetId} gid=${gid}`);
  const parsed = JSON.parse(match[1]);
  const table = parsed && parsed.table;
  if (!table || !Array.isArray(table.cols) || !Array.isArray(table.rows)) {
    throw new Error(`Missing table data in Sheet ${spreadsheetId} gid=${gid}`);
  }
  let headers = table.cols.map(c => cleanText(c && (c.label || c.id)));
  let rows = table.rows.map(r => (r.c || []).map(cell => (cell && cell.f != null ? cell.f : (cell && cell.v != null ? cell.v : ''))));
  // Fallback if gviz returned generic column letters A,B,C... and row 0 holds the actual header names
  if (rows.length && headers.every(h => /^[A-Z]{1,3}$/.test(h))) {
    headers = rows[0].map(cleanText);
    rows = rows.slice(1);
  }
  return { headers, rows };
}

/**
 * Runs read-only Landing Page ingestion -> Supabase staging -> Agent-scoped promotion -> Lead_Activities.
 */
async function syncLandingPageSources(deps, opts = {}) {
  const {
    sbSelectAll,
    sbFetch,
    fetchSheetTab = readGoogleSheetTabReadOnly,
    registry = LANDING_PAGE_SOURCE_REGISTRY
  } = deps;

  const [masterAgents, agentAccounts, rawExistingLeads, existingStagingRows, stateRows] = await Promise.all([
    sbSelectAll('Agents', 'select=name,email,team,role,status'),
    sbSelectAll('Agent_Accounts', 'select=id,name,email,phone,status').catch(() => []),
    sbSelectAll(
      'GMerged_Leads',
      'select=id,name,contact,email,agent,budget,location,property,notes,createRequestId,%22Source%20Sheet%22,%22Lead%20Source%20Page%22'
    ),
    sbSelectAll('Landing_Page_Leads', 'select=id,_sheet_row,createRequestId').catch(() => []),
    sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc').catch(() => [])
  ]);
  const existingLeads = rawExistingLeads.map(normalizeLeadFromDb);
  const existingStagingByReqId = new Map();
  const usedSheetRows = new Set();
  for (const sr of existingStagingRows) {
    if (sr && sr.createRequestId) existingStagingByReqId.set(String(sr.createRequestId), sr);
    const n = Number(sr && sr._sheet_row);
    if (Number.isInteger(n) && n >= 1) usedSheetRows.add(n);
  }

  let stateRowId = null;
  let checkpointState = { sources: {} };
  const customSources = [];
  for (const r of stateRows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'landing-page-sync-state' && !stateRowId) {
        stateRowId = r._sheet_row;
        checkpointState = p;
      } else if (p && p.__type === 'landing-page-custom-source' && p.key) {
        customSources.push(p);
      }
    } catch {}
  }
  if (!checkpointState.sources) checkpointState.sources = {};
  const effectiveRegistry = mergeLandingSourceRegistry(registry, customSources);

  const leadsByReqId = new Map();
  const leadsByAgentAndContact = new Map();
  const leadsByAgentAndEmail = new Map();

  for (const l of existingLeads) {
    if (l.createRequestId) leadsByReqId.set(String(l.createRequestId), l);
    const agKey = cleanText(l.agent).toLowerCase();
    if (!agKey) continue;
    const normPh = normalizePhone(l.contact);
    if (normPh) leadsByAgentAndContact.set(`${agKey}|${normPh}`, l);
    const normEm = normalizeEmail(l.email);
    if (normEm) leadsByAgentAndEmail.set(`${agKey}|${normEm}`, l);
  }

  const report = {
    ok: true,
    checkedAt: new Date().toISOString(),
    sourcesEvaluated: 0,
    sourcesSynced: 0,
    sourcesSkipped: 0,
    stagedRows: 0,
    inserted: 0,
    enriched: 0,
    deduped: 0,
    activitiesLogged: 0,
    errors: 0,
    perSource: []
  };

  const onlyKey = cleanText(opts.sourceKey);

  for (const source of effectiveRegistry) {
    if (onlyKey && source.key !== onlyKey) continue;
    report.sourcesEvaluated++;

    // Hard safety guard: RECRUITMENT must NEVER enter GMerged_Leads
    if (source.family === 'RECRUITMENT' || source.excluded || !BUYER_FAMILIES.has(source.family)) {
      report.sourcesSkipped++;
      report.perSource.push({ key: source.key, status: 'EXCLUDED_RECRUITMENT' });
      continue;
    }

    if (!source.enabled || !source.spreadsheetId || source.gid === null || source.gid === undefined) {
      report.sourcesSkipped++;
      report.perSource.push({ key: source.key, status: source.status || 'DISABLED' });
      continue;
    }

    const resolvedAgent = resolveCanonicalAgent(source, masterAgents, agentAccounts);
    if (!resolvedAgent.ok) {
      report.sourcesSkipped++;
      report.perSource.push({ key: source.key, status: resolvedAgent.status, reason: resolvedAgent.reason });
      continue;
    }

    const srcStat = {
      key: source.key,
      label: source.label,
      agentEmail: resolvedAgent.email,
      spreadsheetId: source.spreadsheetId,
      gid: source.gid,
      processed: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      errors: 0
    };

    try {
      assertReadOnlySourceOperation('read', `Sheet ${source.spreadsheetId} gid=${source.gid}`);
      const sheetData = await fetchSheetTab(source.spreadsheetId, source.gid);
      validateBuyerHeaders(sheetData.headers, source.label, source.headerMap);

      const cp = checkpointState.sources[source.key] || { seenRequestIds: [] };
      const seenSet = new Set(Array.isArray(cp.seenRequestIds) ? cp.seenRequestIds : []);
      const agKey = resolvedAgent.name.toLowerCase();

      for (let i = 0; i < sheetData.rows.length; i++) {
        const rawRow = sheetData.rows[i];
        if (!Array.isArray(rawRow) || !rawRow.some(v => cleanText(v) !== '')) continue;

        const staged = normalizeLandingSubmissionRow(source, sheetData.headers, rawRow, i + 2, resolvedAgent);
        srcStat.processed++;

        // Incremental checkpoint skip: already processed & promoted
        if (!opts.fullRescan && seenSet.has(staged.createRequestId)) {
          srcStat.skipped++;
          continue;
        }

        // 1. Upsert into Supabase Landing_Page_Leads staging (with required _sheet_row)
        const dbStaged = toDbLandingStagingRow(staged, existingStagingByReqId, usedSheetRows);
        validateLandingStagingRow(dbStaged, { allowUnassigned: !!resolvedAgent.unassigned });
        await sbFetch('Landing_Page_Leads', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: [dbStaged]
        });
        existingStagingByReqId.set(dbStaged.createRequestId, dbStaged);
        report.stagedRows++;

        // 2. Promotion gate: only READY buyer submissions enter GMerged_Leads
        if (staged.queueStatus !== 'READY') {
          srcStat.skipped++;
          seenSet.add(staged.createRequestId);
          continue;
        }

        const nowIso = new Date().toISOString();
        const today = nowIso.split('T')[0];

        // Priority 1: exact createRequestId
        if (leadsByReqId.has(staged.createRequestId)) {
          report.deduped++;
          srcStat.skipped++;
          seenSet.add(staged.createRequestId);
          continue;
        }

        // Priority 2: same normalized phone or email SCOPED TO SAME AGENT
        const normPh = normalizePhone(staged.contact);
        const normEm = normalizeEmail(staged.email);
        const existingSameAgent =
          (normPh && leadsByAgentAndContact.get(`${agKey}|${normPh}`)) ||
          (normEm && leadsByAgentAndEmail.get(`${agKey}|${normEm}`)) ||
          null;

        if (existingSameAgent) {
          const patch = {};
          if (!cleanText(existingSameAgent.contact) && staged.contact) patch.contact = staged.contact;
          if (!cleanText(existingSameAgent.email) && staged.email) patch.email = staged.email;
          if (!cleanText(existingSameAgent.budget) && staged.budget) patch.budget = staged.budget;
          if (!cleanText(existingSameAgent.location) && staged.location) patch.location = staged.location;
          if (!cleanText(existingSameAgent.property) && staged.property) patch.property = staged.property;
          if (Object.keys(patch).length) {
            patch.db_updated_at = nowIso;
            await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(existingSameAgent.id)}`, {
              method: 'PATCH',
              body: patch
            });
            Object.assign(existingSameAgent, patch);
          }

          await sbFetch('Lead_Activities', {
            method: 'POST',
            body: [{
              _sheet_row: Date.now(),
              id: `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              leadId: existingSameAgent.id,
              type: 'Landing Page',
              description: `Repeat submission via ${source.label} (${source.family})` +
                (staged.property ? ` · Property: ${staged.property}` : '') +
                ` · Submitted: ${staged.createdAt}`,
              agent: resolvedAgent.name,
              author: resolvedAgent.email,
              createdAt: nowIso
            }]
          });
          report.enriched++;
          report.activitiesLogged++;
          srcStat.enriched++;
          seenSet.add(staged.createRequestId);
          continue;
        }

        // 3. Insert new buyer lead into GMerged_Leads under canonical Agent
        const newLeadId = `LP-${sha256Hex(staged.createRequestId).slice(0, 16)}`;
        const newLead = {
          id: newLeadId,
          name: staged.name,
          contact: staged.contact,
          email: staged.email,
          temperature: 'Cold',
          source: 'Landing Page',
          stage: 'Inquiry Stage',
          budget: staged.budget,
          location: staged.location,
          property: staged.property,
          agent: resolvedAgent.name,
          originalAgent: resolvedAgent.name,
          lastContact: today,
          notes: staged.notes,
          createdAt: staged.createdAt,
          stageEnteredAt: nowIso,
          sourceSheet: 'Landing_Page_Leads',
          leadSourcePage: source.label,
          createRequestId: staged.createRequestId
        };
        await sbFetch('GMerged_Leads', { method: 'POST', body: [toDbLeadRow(newLead)] });
        leadsByReqId.set(newLead.createRequestId, newLead);
        if (agKey && normPh) leadsByAgentAndContact.set(`${agKey}|${normPh}`, newLead);
        if (agKey && normEm) leadsByAgentAndEmail.set(`${agKey}|${normEm}`, newLead);

        await sbFetch('Lead_Activities', {
          method: 'POST',
          body: [{
            _sheet_row: Date.now(),
            id: `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            leadId: newLeadId,
            type: 'Landing Page',
            description: `Lead captured from ${source.label} (${source.family})` +
              (staged.property ? ` · Property: ${staged.property}` : '') +
              ` · Submitted: ${staged.createdAt}`,
            agent: resolvedAgent.name || '',
            author: resolvedAgent.email || 'landing-page-sync',
            createdAt: nowIso
          }]
        });

        report.inserted++;
        report.activitiesLogged++;
        srcStat.inserted++;
        seenSet.add(staged.createRequestId);
      }

      checkpointState.sources[source.key] = {
        spreadsheetId: source.spreadsheetId,
        gid: source.gid,
        lastSuccessAt: new Date().toISOString(),
        lastProcessedCreateRequestId: Array.from(seenSet).slice(-1)[0] || '',
        seenRequestIds: Array.from(seenSet).slice(-500),
        processed: srcStat.processed,
        inserted: srcStat.inserted,
        enriched: srcStat.enriched,
        skipped: srcStat.skipped,
        errors: srcStat.errors
      };
      report.sourcesSynced++;
      report.perSource.push(Object.assign({ status: 'SYNCED' }, srcStat));
    } catch (err) {
      srcStat.errors++;
      report.errors++;
      report.perSource.push(Object.assign({ status: 'ERROR', reason: String((err && err.message) || err) }, srcStat));
    }
  }

  // Persist checkpoint in Supabase Facebook_Post_Log (never in source Sheets)
  const cpPayload = {
    __type: 'landing-page-sync-state',
    archivedAt: '__config__',
    updatedAt: new Date().toISOString(),
    sources: checkpointState.sources
  };
  if (stateRowId) {
    await sbFetch(`Facebook_Post_Log?_sheet_row=eq.${encodeURIComponent(String(stateRowId))}`, {
      method: 'PATCH',
      body: { submission: JSON.stringify(cpPayload), db_updated_at: cpPayload.updatedAt }
    }).catch(() => {});
  } else {
    await sbFetch('Facebook_Post_Log', {
      method: 'POST',
      body: [{ _sheet_row: Date.now(), submission: JSON.stringify(cpPayload) }]
    }).catch(() => {});
  }

  return report;
}

module.exports = {
  BUYER_FAMILIES,
  OWNERSHIP_TYPES,
  normalizeOwnershipType,
  isActiveMasterAgentStatus,
  isEligibleLeadOwnerRole,
  FORBIDDEN_SOURCE_WRITE_OPS,
  GMERGED_DB_COLUMN_ALIASES,
  LANDING_PAGE_SOURCE_REGISTRY,
  resolveCanonicalAgentSelection,
  buildLandingSourceAuditFields,
  mergeLandingSourceRegistry,
  parseGoogleSpreadsheetRef,
  discoverGoogleSheetTabsReadOnly,
  inspectLandingPageSourceReadOnly,
  previewLandingPageSourceReadOnly,
  assertReadOnlySourceOperation,
  normalizeLeadFromDb,
  toDbLeadRow,
  toDbLandingStagingRow,
  validateLandingStagingRow,
  resolveCanonicalAgent,
  validateBuyerHeaders,
  normalizeLandingSubmissionRow,
  readGoogleSheetTabReadOnly,
  syncLandingPageSources
};
