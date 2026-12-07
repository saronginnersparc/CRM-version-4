/**
 * lib/agent-identity.js
 * Canonical Agent identity resolution linking Agent_Accounts (login) <-> Agents (master roster).
 *
 * Resolution priority (conservative, fail-closed on ambiguity):
 * 1. Explicit persisted link (Agent_Accounts.agentRosterId or Facebook_Post_Log link record)
 * 2. Unique exact normalized email (Agent_Accounts.email === Agents.email)
 * 3. Unique exact normalized 10-digit phone/contact (Agent_Accounts.phone === Agents.contact)
 * 4. Unique exact normalized full name (Agent_Accounts.name === Agents.name)
 *
 * Never auto-links when multiple candidates match. Never falls back to global data.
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

/**
 * Builds strict exact-owner aliases for a single resolved Agent (never loose partial matching).
 */
function buildStrictAgentAliases(canonicalName, accountName, persistedAliases = []) {
  const out = new Set();
  const add = (val) => {
    const s = normLower(val);
    if (s) out.add(s);
  };

  add(canonicalName);
  add(accountName);
  (Array.isArray(persistedAliases) ? persistedAliases : []).forEach(add);

  // If accountName has middle name(s) and matches canonicalName's first + last word (e.g. Cynthia Mabilin Martin <-> Cynthia Martin),
  // include the exact middle-initial forms (e.g. "cynthia m. martin", "cynthia m martin").
  const cw = normNameWords(canonicalName).split(' ').filter(Boolean);
  const aw = normNameWords(accountName).split(' ').filter(Boolean);
  if (cw.length >= 2 && aw.length >= 3 && cw[0] === aw[0] && cw[cw.length - 1] === aw[aw.length - 1]) {
    const midInit = aw[1][0];
    if (midInit) {
      add(`${aw[0]} ${midInit}. ${aw[aw.length - 1]}`);
      add(`${aw[0]} ${midInit} ${aw[aw.length - 1]}`);
    }
  }
  return Array.from(out);
}

/**
 * Resolves a single Agent_Accounts record against the canonical Agents master roster.
 * Returns { ok, canonical, matchMethod, aliases, reason }.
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

  // 1. Explicit persisted link (Agent_Accounts.agentRosterId or Facebook_Post_Log link)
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
      return {
        ok: true,
        canonical: c,
        matchMethod: 'explicit_roster_id',
        aliases: buildStrictAgentAliases(c.name, accName)
      };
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
      return {
        ok: true,
        canonical: c,
        matchMethod: 'persisted_link',
        aliases: buildStrictAgentAliases(c.name, accName, savedLink.aliases)
      };
    }
  }

  // 2. Unique exact normalized email
  if (accEmail) {
    const byEmail = agents.filter(a => a && normLower(a.email) === accEmail);
    if (byEmail.length === 1) {
      const c = byEmail[0];
      return {
        ok: true,
        canonical: c,
        matchMethod: 'email',
        aliases: buildStrictAgentAliases(c.name, accName)
      };
    }
    if (byEmail.length > 1) {
      return { ok: false, reason: 'Multiple canonical Agent records match your email. Please contact IT.' };
    }
  }

  // 3. Unique exact normalized 10-digit phone/contact
  if (accPhone) {
    const byPhone = agents.filter(a => a && normPhone10(a.contact || a.phone) === accPhone);
    if (byPhone.length === 1) {
      const c = byPhone[0];
      return {
        ok: true,
        canonical: c,
        matchMethod: 'phone',
        aliases: buildStrictAgentAliases(c.name, accName)
      };
    }
    if (byPhone.length > 1) {
      return { ok: false, reason: 'Multiple canonical Agent records match your phone number. Please contact IT.' };
    }
  }

  // 4. Unique exact normalized full name
  const accNameNorm = normNameWords(accName);
  if (accNameNorm) {
    const byName = agents.filter(a => a && normNameWords(a.name) === accNameNorm);
    if (byName.length === 1) {
      const c = byName[0];
      return {
        ok: true,
        canonical: c,
        matchMethod: 'exact_name',
        aliases: buildStrictAgentAliases(c.name, accName)
      };
    }
  }

  return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
}

/**
 * Builds a PostgREST agent ownership filter matching any of the resolved Agent's strict aliases.
 */
function buildSupabaseAgentOrFilter(aliases) {
  const list = Array.isArray(aliases) ? aliases.map(normLower).filter(Boolean) : [];
  if (!list.length) return '';
  if (list.length === 1) return `agent=ilike.${encodeURIComponent(list[0])}`;
  return `or=(${list.map(a => `agent.ilike.${encodeURIComponent(a)}`).join(',')})`;
}

module.exports = {
  normPhone10,
  normNameWords,
  buildStrictAgentAliases,
  resolveAccountToCanonicalAgent,
  buildSupabaseAgentOrFilter
};
