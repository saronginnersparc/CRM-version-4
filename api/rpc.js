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
  const leads = await getLeadsForRole(session.email, isAdmin);
  const unassigned = await getUnassignedLeadsForRole(session.email, isAdmin);

  const stageCounts = {};
  const tempCounts = { Hot: 0, Warm: 0, Cold: 0 };
  let totalBudget = 0;

  leads.forEach(l => {
    const st = String(l.stage || 'New').trim() || 'New';
    stageCounts[st] = (stageCounts[st] || 0) + 1;
    const t = String(l.temperature || '').trim();
    if (t === 'Hot' || t === 'Warm' || t === 'Cold') tempCounts[t]++;
    const b = parseFloat(String(l.budget || '').replace(/[^0-9.]/g, ''));
    if (isFinite(b)) totalBudget += b;
  });

  const recentLeads = leads.slice(-8).reverse();
  return {
    ok: true,
    data: {
      totalLeads: leads.length,
      unassignedCount: unassigned.length,
      stageCounts,
      tempCounts,
      totalBudget,
      recentLeads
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
  getMyAftersalesCases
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
