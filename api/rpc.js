// Plain Node.js Vercel Serverless API for Inner SPARC CRM v4
// Connects directly to Supabase REST API using Vercel Environment Variables.
const crypto = require('crypto');

const SUPABASE_URL = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '');

function assertSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables.');
  }
}

async function sbFetch(pathAndQuery, options = {}) {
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
      return text ? JSON.parse(text) : null;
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
    throw new Error(`Supabase ${res.status}: ${text}`);
  }
  throw new Error('Supabase request failed after dropping unknown columns: ' + dropped.join(', '));
}

async function sbSelectAll(table, query = 'select=*') {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await sbFetch(`${encodeURIComponent(table)}?${query}&limit=1000&offset=${offset}`);
    if (!Array.isArray(page) || page.length === 0) break;
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

// HMAC-signed session token (stateless, works across Vercel serverless invocations)
function signSession(email, role) {
  const payload = Buffer.from(JSON.stringify({
    email: String(email || '').trim().toLowerCase(),
    role: String(role || '').trim().toLowerCase(),
    exp: Date.now() + 12 * 60 * 60 * 1000
  })).toString('base64url');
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

async function loginWithPin(identifier, pin) {
  if (!identifier || !pin) return { ok: false, error: 'Please enter your email/name and PIN.' };
  const idLower = String(identifier).trim().toLowerCase();
  const pinStr = String(pin).trim();

  for (const [table, role] of [['Admin_Accounts', 'Admin'], ['Agent_Accounts', 'Agent']]) {
    const rows = await sbSelectAll(table, 'select=*');
    const match = rows.find(r =>
      String(r.email || '').trim().toLowerCase() === idLower ||
      String(r.username || '').trim().toLowerCase() === idLower
    );
    if (!match) continue;
    const status = String(match.status || 'active').trim().toLowerCase();
    if (status !== 'active') {
      return { ok: false, error: 'This account is inactive. Contact an admin.' };
    }
    if (String(match.pin || '').trim() !== pinStr) {
      return { ok: false, error: 'Incorrect PIN.' };
    }
    const email = String(match.email || '').trim();
    return {
      ok: true,
      email,
      name: String(match.name || '').trim(),
      phone: String(match.phone || '').trim(),
      role,
      calendarToken: signSession(email, role)
    };
  }
  return { ok: false, error: 'Invalid email or PIN.' };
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

async function getLookups() {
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
}

async function getAgentNameByEmail(email) {
  const rows = await sbSelectAll('Agent_Accounts', 'select=email,name');
  const found = rows.find(r => String(r.email || '').trim().toLowerCase() === String(email || '').trim().toLowerCase());
  return found ? String(found.name || '').trim().toLowerCase() : '';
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

async function getLeadsForRole(email, isAdmin) {
  const all = (await sbSelectAll('GMerged_Leads', 'select=*&order=db_created_at.asc,id.asc')).map(normalizeLeadFromDb);
  if (isAdmin) return all;
  const agentName = await getAgentNameByEmail(email);
  if (!agentName) return [];
  return all.filter(r => String(r.agent || '').trim().toLowerCase() === agentName);
}

async function getUnassignedLeadsForRole(email, isAdmin) {
  const all = (await sbSelectAll('GMerged_Leads', 'select=*&order=db_created_at.asc,id.asc')).map(normalizeLeadFromDb);
  return all.filter(r => {
    const a = String(r.agent || '').trim().toLowerCase();
    return a === '' || a === 'unassigned';
  });
}

async function getFastDashboardForSession(token) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  const selectCols = 'select=id,name,contact,email,stage,temperature,budget,agent,property,source,createdAt,created_time,db_created_at';
  const all = await sbSelectAll('GMerged_Leads', `${selectCols}&order=db_created_at.asc,id.asc`);

  let agentName = '';
  if (!isAdmin) {
    agentName = await getAgentNameByEmail(session.email);
  }

  const leads = isAdmin
    ? all
    : (agentName ? all.filter(r => String(r.agent || '').trim().toLowerCase() === agentName) : []);
  const unassignedCount = all.filter(r => {
    const a = String(r.agent || '').trim().toLowerCase();
    return a === '' || a === 'unassigned';
  }).length;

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

async function getLeadsPageDataForSession(token) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  const [leads, unassigned, lookups] = await Promise.all([
    getLeadsForRole(session.email, isAdmin),
    getUnassignedLeadsForRole(session.email, isAdmin),
    getLookups()
  ]);
  return {
    ok: true,
    data: {
      leads,
      unassigned,
      unassignedCount: unassigned.length,
      agents: (lookups.data && lookups.data.agents) || [],
      projectModels: (lookups.data && lookups.data.projectModels) || [],
      projectTcp: (lookups.data && lookups.data.projectTcp) || [],
      projectTcpOk: lookups.data ? lookups.data.projectTcpOk !== false : true,
      followUps: []
    }
  };
}

async function getLeadActivities(userEmail, leadId) {
  const rows = await sbSelectAll('Lead_Activities', `select=*&leadId=eq.${encodeURIComponent(String(leadId || ''))}`);
  rows.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return { ok: true, data: rows };
}

async function addLeadActivity(userEmail, leadId, type, description) {
  if (!description || !String(description).trim()) return { ok: false, error: 'Description is required.' };
  const id = 'ACT-' + Date.now();
  const createdAt = new Date().toISOString();
  const row = {
    _sheet_row: Date.now(),
    id,
    leadId: String(leadId || ''),
    type: String(type || 'Note'),
    description: String(description).trim(),
    author: String(userEmail || ''),
    createdAt
  };
  await sbFetch('Lead_Activities', { method: 'POST', body: [row] });
  return { ok: true, id };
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
  const rows = await sbSelectAll('Agent_Accounts', 'select=email,name');
  const found = rows.find(r => String(r.email || '').trim().toLowerCase() === String(email || '').trim().toLowerCase());
  return found ? String(found.name || '').trim() : '';
}

async function addLeadForSession(token, data) {
  const session = verifySession(token);
  const isAdmin = session.role === 'admin';
  const payload = Object.assign({}, data || {});

  if (!isAdmin) {
    const owner = await getAgentDisplayNameByEmail(session.email);
    if (!owner) return { ok: false, error: 'Your agent account has no name. Ask an admin to update your account.' };
    payload.agent = owner;
  }

  const reqId = String(payload.createRequestId || '').trim();
  if (reqId) {
    const dup = await sbSelectAll('GMerged_Leads', `select=*&createRequestId=eq.${encodeURIComponent(reqId)}`);
    if (dup.length > 0) {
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
  await addLeadActivity(session.email, id, 'Note', `Lead created (${row.stage})`).catch(() => {});
  const aftersalesSync = await ensureAftersalesForClosedLead(row, session.email).catch(e => ({ ok: false, error: e.message }));

  const normalizedRow = normalizeLeadFromDb(row);
  return { ok: true, id, data: normalizedRow, lead: normalizedRow, aftersalesSync };
}

async function updateLead(userEmail, id, data) {
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  const patch = toDbLeadRow(Object.assign({}, data || {}, { db_updated_at: new Date().toISOString() }));
  delete patch.id;
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: patch
  });

  let aftersalesSync = null;
  if (isClosedStage(patch.stage)) {
    const rows = await sbSelectAll('GMerged_Leads', `select=*&id=eq.${encodeURIComponent(String(id))}`);
    if (rows[0]) {
      aftersalesSync = await ensureAftersalesForClosedLead(rows[0], userEmail).catch(e => ({ ok: false, error: e.message }));
    }
  }
  return { ok: true, aftersalesSync };
}

async function updateLeadForSession(token, id, data) {
  const session = verifySession(token);
  return updateLead(session.email, id, data);
}

async function deleteLead(userEmail, id) {
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(id))}`, { method: 'DELETE' });
  return { ok: true };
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

async function createLead(userEmail, data) {
  const id = String((data && data.id) || ('LEAD-' + Date.now()));
  const row = Object.assign({}, data || {}, {
    id,
    createdAt: (data && data.createdAt) || new Date().toISOString()
  });
  await sbFetch('GMerged_Leads', { method: 'POST', body: [toDbLeadRow(row)] });
  const aftersalesSync = await ensureAftersalesForClosedLead(row, userEmail).catch(e => ({ ok: false, error: e.message }));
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

async function getMyAftersalesCases(userEmail, userRole) {
  const role = String(userRole || '').trim().toLowerCase();
  const emailLower = String(userEmail || '').trim().toLowerCase();
  if (role !== 'admin' && role !== 'agent') {
    return { ok: false, error: 'Not authorized.' };
  }

  let agentName = '';
  if (role === 'admin') {
    const admins = await sbSelectAll('Admin_Accounts', 'select=email,status');
    const ok = admins.some(a =>
      String(a.email || '').trim().toLowerCase() === emailLower &&
      String(a.status || 'active').trim().toLowerCase() === 'active'
    );
    if (!ok) return { ok: false, error: 'Not authorized.' };
  } else {
    const agents = await sbSelectAll('Agent_Accounts', 'select=email,name,status');
    const found = agents.find(a =>
      String(a.email || '').trim().toLowerCase() === emailLower &&
      String(a.status || 'active').trim().toLowerCase() === 'active'
    );
    if (!found) return { ok: false, error: 'Not authorized.' };
    agentName = String(found.name || '').trim().toLowerCase();
    if (!agentName) return { ok: true, data: [] };
  }

  let cases = await sbSelectAll('Aftersales_Tracker', 'select=*&order=_sheet_row.desc');
  if (role !== 'admin') {
    cases = cases.filter(c => String(c.agent || '').trim().toLowerCase() === agentName);
  }
  cases = cases.filter(c => c.buyerPortalDeleted !== true && String(c.buyerPortalDeleted || '').toLowerCase() !== 'true');

  // Enrich linked cases with live Buyer Portal status & current milestone
  const hasLinked = cases.some(c => String(c.clientReferenceCode || '').trim());
  let buyersByRef = {};
  let milestonesByRef = {};
  let portalSyncOk = true;

  if (hasLinked && BUYER_PORTAL_SHEET_ID) {
    try {
      const [buyers, milestoneRows] = await Promise.all([
        readBuyerPortalTab('Buyers'),
        readBuyerPortalTab('MilestoneStatus')
      ]);
      buyers.forEach(b => {
        const ref = String(b.ClientReferenceCode || '').trim().toUpperCase();
        if (ref) buyersByRef[ref] = b;
      });
      milestoneRows.forEach(m => {
        const ref = String(m.ClientReferenceCode || '').trim().toUpperCase();
        if (!ref) return;
        if (!milestonesByRef[ref]) milestonesByRef[ref] = [];
        milestonesByRef[ref].push({
          id: String(m.MilestoneId || '').trim(),
          status: String(m.Status || '').trim().toUpperCase(),
          title: String(m.Title || '').trim()
        });
      });
    } catch (e) {
      portalSyncOk = false;
    }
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

  return { ok: true, data: cases };
}

async function getEligibleLeadsForAftersales(userEmail) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  const admins = await sbSelectAll('Admin_Accounts', 'select=email,status');
  const isAdmin = admins.some(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active'
  );
  let agentName = '';
  if (!isAdmin) {
    agentName = await getAgentNameByEmail(userEmail);
    if (!agentName) return { ok: true, data: [] };
  }

  const [leads, cases] = await Promise.all([
    sbSelectAll('GMerged_Leads', 'select=*&order=db_created_at.desc'),
    sbSelectAll('Aftersales_Tracker', 'select=leadId')
  ]);
  const existingLeadIds = new Set(cases.map(c => String(c.leadId || '').trim().toUpperCase()).filter(Boolean));
  const eligible = leads
    .map(normalizeLeadFromDb)
    .filter(l => isClosedStage(l.stage))
    .filter(l => !existingLeadIds.has(String(l.id || '').trim().toUpperCase()))
    .filter(l => isAdmin || String(l.agent || '').trim().toLowerCase() === agentName);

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
      if (role === 'agent') {
        const agentName = await getAgentNameByEmail(userEmail);
        const assigned = String(buyer.AgentInCharge || '').trim().toLowerCase();
        if (agentName && assigned && assigned !== agentName) {
          return { ok: false, error: 'Not authorized to access this buyer.' };
        }
      }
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

  if (role === 'agent') {
    const agentName = await getAgentNameByEmail(userEmail);
    const assigned = String(rawBuyer.AgentInCharge || '').trim().toLowerCase();
    if (agentName && assigned && assigned !== agentName) {
      return { ok: false, error: 'Not authorized to access this buyer.' };
    }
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

  return {
    ok: true,
    data: {
      buyer,
      milestones
    }
  };
}

async function callBuyerPortalWebApp(action, payload) {
  const webAppUrl = String(
    process.env.BUYER_PORTAL_BRIDGE_URL ||
    process.env.BUYER_PORTAL_WEBAPP_URL ||
    ''
  ).trim();
  if (!webAppUrl) {
    return { ok: false, error: 'BUYER_PORTAL_BRIDGE_URL (or BUYER_PORTAL_WEBAPP_URL) is not configured in Vercel Environment Variables.' };
  }
  const bridgeSecret = String(process.env.BUYER_PORTAL_BRIDGE_SECRET || '').trim();
  const bodyObj = Object.assign({ action }, payload || {});
  if (bridgeSecret) bodyObj.bridgeSecret = bridgeSecret;

  const res = await fetch(webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify(bodyObj)
  });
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
    const snippet = (title && title.toLowerCase() !== 'error' ? `${title}: ${bodyText}` : bodyText || title).slice(0, 180);
    return {
      ok: false,
      error: `Buyer Portal Web App returned non-JSON response (${res.status})${snippet ? ': ' + snippet : '.'}`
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

async function getLeadReportData(token) {
  const session = verifySession(token);
  const admin = session.role === 'admin';
  const selectCols = 'select=id,name,agent,temperature,stage,source,location,createdAt,lastContact,db_created_at';
  const [allLeads, agentAccounts] = await Promise.all([
    sbSelectAll('GMerged_Leads', `${selectCols}&order=db_created_at.asc,id.asc`),
    admin ? sbSelectAll('Agent_Accounts', 'select=name') : Promise.resolve([])
  ]);

  let filtered = allLeads;
  if (!admin) {
    const agentName = await getAgentNameByEmail(session.email);
    filtered = agentName
      ? allLeads.filter(l => String(l.agent || '').trim().toLowerCase() === agentName)
      : [];
  }

  const agents = admin
    ? agentAccounts.map(a => ({ name: String(a.name || '').trim() })).filter(a => !!a.name)
    : [];

  return {
    ok: true,
    admin,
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
      lastContact: l.lastContact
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

async function ec_listCampaigns(userEmail) {
  const emailLower = String(userEmail || '').trim().toLowerCase();
  const [campaigns, logs] = await Promise.all([
    sbSelectAll('Email Campaigns', 'select=*'),
    sbSelectAll('Email Send Log', 'select=*')
  ]);

  const stats = {};
  logs.forEach(l => {
    const id = String(l['Campaign ID'] || '').trim();
    if (!id) return;
    const s = stats[id] || (stats[id] = { sent: 0, opened: 0 });
    if (String(l['Status'] || '') === 'Sent') {
      s.sent++;
      if (Number(l['Open Count']) > 0) s.opened++;
    }
  });

  const list = campaigns
    .filter(c => {
      const id = String(c['Campaign ID'] || '').trim();
      const owner = String(c['Created By'] || '').trim().toLowerCase();
      return id && (!emailLower || !owner || owner === emailLower);
    })
    .map(c => {
      const o = ecMapCampaignRow(c, false);
      const s = stats[o.campaignId] || { sent: 0, opened: 0 };
      o.openSent = s.sent;
      o.openedCount = s.opened;
      return o;
    })
    .sort((a, b) => String(b.campaignId).localeCompare(String(a.campaignId)));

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

async function getPostWorkspace(token) {
  const session = verifySession(token);
  const admin = session.role === 'admin';
  const [postRows, admins, agents] = await Promise.all([
    sbSelectAll('Facebook_Post_Log', 'select=submission,_sheet_row&order=_sheet_row.desc'),
    sbSelectAll('Admin_Accounts', 'select=email,name'),
    sbSelectAll('Agent_Accounts', 'select=email,name')
  ]);

  const nameByEmail = {};
  agents.forEach(a => { nameByEmail[String(a.email || '').trim().toLowerCase()] = String(a.name || '').trim(); });
  admins.forEach(a => { nameByEmail[String(a.email || '').trim().toLowerCase()] = String(a.name || '').trim(); });

  const history = [];
  postRows.forEach(r => {
    try {
      const job = JSON.parse(r.submission || '{}');
      if (!job || job.archivedAt) return;
      const jobEmail = String(job.email || '').trim().toLowerCase();
      if (admin || jobEmail === session.email) {
        job.publisherName = job.publisherName || nameByEmail[jobEmail] || job.email || 'Unknown account';
        history.push(job);
      }
    } catch (ignore) {}
  });

  let pages = [];
  try {
    const rawPages = JSON.parse(process.env.FACEBOOK_PAGES_JSON || '[]');
    if (Array.isArray(rawPages)) {
      pages = rawPages
        .filter(p => p && p.id && p.name && (admin || (p.agentEmails || []).map(e => String(e).toLowerCase()).includes(session.email)))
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
    }
  } catch (ignore) {}

  return {
    ok: true,
    admin,
    version: String(process.env.FACEBOOK_API_VERSION || ''),
    pages,
    agents: admin ? agents.map(a => ({ name: String(a.name || '').trim(), email: String(a.email || '').trim() })).filter(a => a.email) : [],
    history
  };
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
    tasks.push(sbSelectAll('GMerged_Leads', 'select=id,name,agent,temperature,stage,budget').then(rows => {
      const nameLower = user.displayName.toLowerCase();
      let sysTotal = 0, sysHot = 0, sysWarm = 0, sysCold = 0, sysBudget = 0, unassigned = 0;
      let pTotal = 0, pHot = 0, pWarm = 0, pCold = 0, pBudget = 0;
      const pStages = {}, sysStages = {}, sample = [];

      rows.forEach(r => {
        if (!r.id) return;
        sysTotal++;
        const ag = String(r.agent || '').trim().toLowerCase();
        const t = String(r.temperature || 'Cold').trim().toLowerCase();
        const st = String(r.stage || 'Inquiry').trim() || 'Inquiry';
        const b = parseFloat(String(r.budget || '').replace(/[^0-9.]/g, '')) || 0;

        if (!ag || ag === 'unassigned') unassigned++;
        if (t === 'hot') sysHot++; else if (t === 'warm') sysWarm++; else sysCold++;
        sysStages[st] = (sysStages[st] || 0) + 1;
        sysBudget += b;

        const isMine = nameLower && (ag === nameLower || ag.includes(nameLower) || nameLower.includes(ag));
        if (isMine && ag && ag !== 'unassigned') {
          pTotal++;
          if (t === 'hot') pHot++; else if (t === 'warm') pWarm++; else pCold++;
          pStages[st] = (pStages[st] || 0) + 1;
          pBudget += b;
          if (sample.length < 5) sample.push(`${r.name || r.id} (${r.temperature || 'Cold'}, ${st})`);
        }
      });

      lines.push(`Personal Assigned Leads: total=${pTotal}, Hot=${pHot}, Warm=${pWarm}, Cold=${pCold}, budget_sum=₱${Math.round(pBudget).toLocaleString()}, est_commission_3pct=₱${Math.round(pBudget * 0.03).toLocaleString()}`);
      lines.push(`Personal Stages: ${JSON.stringify(pStages)}`);
      if (sample.length) lines.push(`Personal Sample Leads: ${sample.join('; ')}`);
      lines.push(`Unassigned Leads (claimable): ${unassigned}`);
      if (user.isAdmin) {
        lines.push(`Company-Wide Leads (Admin only): total=${sysTotal}, Hot=${sysHot}, Warm=${sysWarm}, Cold=${sysCold}, budget_sum=₱${Math.round(sysBudget).toLocaleString()}`);
        lines.push(`Company Stages: ${JSON.stringify(sysStages)}`);
      }
    }));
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
  const admins = await sbSelectAll('Admin_Accounts', 'select=email,status');
  const ok = admins.some(a =>
    String(a.email || '').trim().toLowerCase() === emailLower &&
    String(a.status || 'active').trim().toLowerCase() === 'active'
  );
  if (!ok) throw new Error('Admin access required.');
}

function dbResolveCutoffDate(retentionMode, customValue) {
  const cutoff = new Date();
  if (retentionMode === '3m') cutoff.setMonth(cutoff.getMonth() - 3);
  else if (retentionMode === '6m') cutoff.setMonth(cutoff.getMonth() - 6);
  else if (retentionMode === '12m') cutoff.setMonth(cutoff.getMonth() - 12);
  else if (retentionMode === 'custom_months') {
    const m = Math.max(1, Math.min(120, Number(customValue || 3)));
    cutoff.setMonth(cutoff.getMonth() - m);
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

async function getDatabaseStorageOverview(adminEmail) {
  await requireActiveAdmin(adminEmail);
  const stats = await sbFetch('rpc/get_supabase_storage_stats', { method: 'POST', body: {} });
  const match = SUPABASE_URL.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co$/);
  const sheetId = String(process.env.AY_SOURCE_SPREADSHEET_ID || '').trim();
  return {
    ok: true,
    projectRef: match ? match[1] : 'supabase',
    quotaMb: 500,
    stats,
    backupSheet: {
      id: sheetId,
      name: 'Backup Google Spreadsheet (Archive)',
      url: sheetId ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit` : '#'
    },
    auditLog: []
  };
}

async function previewDatabaseArchive(adminEmail, retentionMode, customValue) {
  await requireActiveAdmin(adminEmail);
  const cutoff = dbResolveCutoffDate(retentionMode, customValue);
  const cutoffMs = cutoff.getTime();
  const stats = await sbFetch('rpc/get_supabase_storage_stats', { method: 'POST', body: {} });
  const tableMap = {};
  ((stats && stats.tables) || []).forEach(t => { tableMap[t.table_name] = t; });

  const tables = [];
  let totalEligible = 0;
  let estimatedFreedMb = 0;

  for (const spec of DB_ARCHIVABLE_TABLES) {
    const cols = Array.from(new Set([spec.pk, ...spec.dateCols]));
    const rows = await sbSelectAll(spec.name, `select=${cols.map(encodeURIComponent).join(',')}`);
    let eligible = 0;
    rows.forEach(r => {
      const d = dbPickDate(r, spec.dateCols);
      if (d && d.getTime() < cutoffMs) eligible++;
    });
    const st = tableMap[spec.name] || { row_count: rows.length, size_mb: 0 };
    const denom = Math.max(rows.length, Number(st.row_count) || 0, 1);
    const estMb = Number(((eligible / denom) * (Number(st.size_mb) || 0)).toFixed(3));
    totalEligible += eligible;
    estimatedFreedMb += estMb;
    tables.push({
      tableName: spec.name,
      totalRows: rows.length,
      eligibleRows: eligible,
      estimatedFreedMb: estMb
    });
  }

  return {
    ok: true,
    cutoffIso: cutoff.toISOString(),
    totalEligible,
    estimatedFreedMb: Number(estimatedFreedMb.toFixed(2)),
    tables
  };
}

async function transferToSpreadsheetDatabase(adminEmail) {
  await requireActiveAdmin(adminEmail);
  return {
    ok: false,
    error: 'Direct Google Sheet writes run from the Apps Script copy project (19GjTvNBBY4xYpOMLWbuSBjKIletUpMjjCOiWj8VNd7cbtl8y23wkPMju). Storage stats and archive preview are live here on Vercel.'
  };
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

const HANDLERS = {
  getAftersalesCaseById,
  updateAftersalesStep,
  approveDownpaymentMonthForCRM,
  requestDownpaymentMonthRevisionForCRM,
  updateDownpaymentTermForCRM,
  loginWithPin,
  getAgents,
  getLookups,
  getFastDashboardForSession,
  getLeadsPageDataForSession,
  getLeadsForSession: async (token) => {
    const s = verifySession(token);
    return { ok: true, data: await getLeadsForRole(s.email, s.role === 'admin') };
  },
  getUnassignedLeadsForSession: async (token) => {
    const s = verifySession(token);
    return { ok: true, data: await getUnassignedLeadsForRole(s.email, s.role === 'admin') };
  },
  getLeadActivities,
  addLeadActivity,
  addLeadForSession,
  updateLead,
  updateLeadForSession,
  deleteLead,
  claimLeadForSession,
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
  getPostWorkspace,
  askSupportBot,
  getDatabaseStorageOverview,
  previewDatabaseArchive,
  transferToSpreadsheetDatabase
};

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
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    if (msg.startsWith('SESSION_EXPIRED:')) {
      res.status(200).json({ result: { ok: false, code: 'SESSION_EXPIRED', error: msg } });
      return;
    }
    res.status(200).json({ __rpcError: msg });
  }
};
