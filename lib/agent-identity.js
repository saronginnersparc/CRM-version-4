/**
 * lib/agent-identity.js
 * Canonical Agent identity resolution linking Agent_Accounts (login/auth only) -> Agents (canonical master roster).
 *
 * Resolution priority (conservative, fail-closed on ambiguity):
 * 1. Explicit persisted link (Agent_Accounts.agentRosterId or Facebook_Post_Log link record)
 * 2. Unique exact normalized 10-digit phone/contact (Agent_Accounts.phone === Agents.contact)
 * 3. Unique exact normalized email (Agent_Accounts.email === Agents.email)
 * 4. Unique exact normalized full name (Agent_Accounts.name === Agents.name)
 *
 * Never auto-links when multiple candidates match. Never generates alias OR queries. Never falls back to global data.
 */

function cleanStr(v) {
  return String(v == null ? '' : v).trim();
}

function normLower(v) {
  return cleanStr(v).toLowerCase();
}

function normPhone10(v) {
  const digits = String(v == null ? '' : v).replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

function normNameWords(v) {
  return cleanStr(v).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function toCanonicalAgentObject(c) {
  return {
    name: cleanStr(c.name),
    email: normLower(c.email),
    contact: cleanStr(c.contact || c.phone),
    team: cleanStr(c.team),
    role: cleanStr(c.role || 'Agent'),
    status: cleanStr(c.status || 'Active'),
    sheetRow: c._sheet_row != null ? Number(c._sheet_row) : null
  };
}

/**
 * Resolves a single Agent_Accounts record against the canonical Agents master roster.
 * Returns { ok, canonical, canonicalAgent, matchMethod, reason }.
 */
function resolveAccountToCanonicalAgent(account, masterAgents, persistedLinks = []) {
  const agents = Array.isArray(masterAgents) ? masterAgents : [];
  const links = Array.isArray(persistedLinks) ? persistedLinks : [];
  if (!account) {
    return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
  }

  const accId = cleanStr(account.id);
  const accEmail = normLower(account.email);
  const accName = cleanStr(account.name);
  const accPhone = normPhone10(account.phone || account.contact);

  // 1. Existing explicit Agent mapping / Agent ID
  const explicitRosterId = cleanStr(account.agentRosterId);
  if (explicitRosterId) {
    const byRosterId = agents.filter(a =>
      a && (
        normLower(a.email) === explicitRosterId.toLowerCase() ||
        String(a._sheet_row || '') === explicitRosterId
      )
    );
    if (byRosterId.length === 1) {
      const c = byRosterId[0];
      return { ok: true, canonical: c, canonicalAgent: toCanonicalAgentObject(c), matchMethod: 'explicit_roster_id' };
    }
  }

  const savedLink = links.find(l =>
    l && (
      (accId && cleanStr(l.accountId) === accId) ||
      (accEmail && normLower(l.accountEmail) === accEmail)
    )
  );
  if (savedLink) {
    const targetEmail = normLower(savedLink.canonicalAgentEmail);
    const targetRow = cleanStr(savedLink.canonicalSheetRow);
    const bySaved = agents.filter(a =>
      a && (
        (targetEmail && normLower(a.email) === targetEmail) ||
        (targetRow && String(a._sheet_row || '') === targetRow)
      )
    );
    if (bySaved.length === 1) {
      const c = bySaved[0];
      return { ok: true, canonical: c, canonicalAgent: toCanonicalAgentObject(c), matchMethod: 'persisted_link' };
    }
  }

  // 2. Normalized exact Agent_Accounts.phone <-> Agents.contact
  if (accPhone) {
    const byPhone = agents.filter(a => a && normPhone10(a.contact || a.phone) === accPhone);
    if (byPhone.length === 1) {
      const c = byPhone[0];
      return { ok: true, canonical: c, canonicalAgent: toCanonicalAgentObject(c), matchMethod: 'phone' };
    }
    if (byPhone.length > 1) {
      return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
    }
  }

  // 3. Normalized exact email
  if (accEmail) {
    const byEmail = agents.filter(a => a && normLower(a.email) === accEmail);
    if (byEmail.length === 1) {
      const c = byEmail[0];
      return { ok: true, canonical: c, canonicalAgent: toCanonicalAgentObject(c), matchMethod: 'email' };
    }
    if (byEmail.length > 1) {
      return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
    }
  }

  // 4. Unique exact normalized full name
  const accNameNorm = normNameWords(accName);
  if (accNameNorm) {
    const byName = agents.filter(a => a && normNameWords(a.name) === accNameNorm);
    if (byName.length === 1) {
      const c = byName[0];
      return { ok: true, canonical: c, canonicalAgent: toCanonicalAgentObject(c), matchMethod: 'exact_name' };
    }
  }

  return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
}

module.exports = {
  normPhone10,
  normNameWords,
  toCanonicalAgentObject,
  resolveAccountToCanonicalAgent
};
