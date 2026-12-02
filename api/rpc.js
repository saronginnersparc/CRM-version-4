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
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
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

async function getLookups() {
  const [agentsRes, modelRows] = await Promise.all([
    getAgents(),
    sbSelectAll('Project Models', 'select=project,houseModel')
  ]);
  const projectModels = {};
  modelRows.forEach(r => {
    const p = String(r.project || '').trim();
    const m = String(r.houseModel || '').trim();
    if (!p) return;
    if (!projectModels[p]) projectModels[p] = [];
    if (m && !projectModels[p].includes(m)) projectModels[p].push(m);
  });
  return {
    ok: true,
    data: {
      agents: agentsRes.data,
      projectModels,
      projectTcp: [],
      projectTcpOk: true
    }
  };
}

async function getAgentNameByEmail(email) {
  const rows = await sbSelectAll('Agent_Accounts', 'select=email,name');
  const found = rows.find(r => String(r.email || '').trim().toLowerCase() === String(email || '').trim().toLowerCase());
  return found ? String(found.name || '').trim().toLowerCase() : '';
}

async function getLeadsForRole(email, isAdmin) {
  const all = await sbSelectAll('GMerged_Leads', 'select=*&order=db_created_at.asc,id.asc');
  if (isAdmin) return all;
  const agentName = await getAgentNameByEmail(email);
  if (!agentName) return [];
  return all.filter(r => String(r.agent || '').trim().toLowerCase() === agentName);
}

async function getUnassignedLeadsForRole(email, isAdmin) {
  const all = await sbSelectAll('GMerged_Leads', 'select=*&order=db_created_at.asc,id.asc');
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
  const [leads, unassigned] = await Promise.all([
    getLeadsForRole(session.email, isAdmin),
    getUnassignedLeadsForRole(session.email, isAdmin)
  ]);
  return { ok: true, data: { leads, unassigned } };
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

async function updateLead(userEmail, id, data) {
  if (!id) return { ok: false, error: 'Lead ID is required.' };
  const patch = Object.assign({}, data || {}, { db_updated_at: new Date().toISOString() });
  delete patch.id;
  await sbFetch(`GMerged_Leads?id=eq.${encodeURIComponent(String(id))}`, {
    method: 'PATCH',
    body: patch
  });
  return { ok: true };
}

async function createLead(userEmail, data) {
  const id = String((data && data.id) || ('LEAD-' + Date.now()));
  const row = Object.assign({}, data || {}, {
    id,
    createdAt: (data && data.createdAt) || new Date().toISOString()
  });
  await sbFetch('GMerged_Leads', { method: 'POST', body: [row] });
  return { ok: true, id };
}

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
  cases = cases
    .filter(c => c.buyerPortalDeleted !== true && String(c.buyerPortalDeleted || '').toLowerCase() !== 'true')
    .map(c => {
      if (!String(c.clientReferenceCode || '').trim() && !c.portalStageLabel) {
        c.portalStageLabel = 'Not linked';
      }
      return c;
    });

  return { ok: true, data: cases };
}

const BUYER_PORTAL_SHEET_ID = String(
  process.env.BUYER_PORTAL_SPREADSHEET_ID || '1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho'
).trim();

const BP_MILESTONE_DEFS = [
  { id: 'requirements-submission', index: 1, label: 'Requirements Submission' },
  { id: 'downpayment', index: 2, label: 'Downpayment Stage' },
  { id: 'housing-loan-application', index: 3, label: 'Housing Loan Application' },
  { id: 'loan-take-out', index: 4, label: 'Loan Take Out' },
  { id: 'house-inspection', index: 5, label: 'House Inspection' },
  { id: 'house-turnover', index: 6, label: 'House Turn Over' }
];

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

  const knownMilestoneIds = new Set(BP_MILESTONE_DEFS.map(d => d.id));
  Object.keys(statusById).forEach(id => {
    if (id && !knownMilestoneIds.has(id)) {
      knownMilestoneIds.add(id);
      BP_MILESTONE_DEFS.push({ id, index: BP_MILESTONE_DEFS.length + 1, label: bpFormatReqLabel(id) });
    }
  });

  const milestones = BP_MILESTONE_DEFS.map(def => {
    const st = statusById[def.id] || {};
    const mFiles = filesForRef.filter(f => String(f.MilestoneId || '').trim() === def.id);
    const reqMap = {};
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

const HANDLERS = {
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
  updateLead,
  createLead,
  getMyAftersalesCases,
  getBuyerPortalCaseDataForCRM,
  getLeadReportData,
  ec_listCampaigns,
  ec_getCampaign,
  getPostWorkspace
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
