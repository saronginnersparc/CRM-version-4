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

const SHARED_ACCOUNT_MAPPINGS = [
  {
    accountId: 'U006',
    username: 'annalyn&manny',
    accountEmail: 'anniemazing2@gmail.com',
    canonicalName: 'Manny Alberto Violenta',
    canonicalEmail: 'violentamanny@gmail.com',
    memberEmails: ['violentamanny@gmail.com', 'anniemazing2@gmail.com'],
    primaryEmail: 'violentamanny@gmail.com',
    sharedDisplayName: 'Manny / Annalyn Violenta'
  }
];

function findSharedAccountMapping(account) {
  if (!account || typeof account !== 'object') return null;
  const accId = normLower(account.id);
  const accUser = normLower(account.username);
  const accEmail = normLower(account.email);
  return SHARED_ACCOUNT_MAPPINGS.find(m =>
    (accId && accId === normLower(m.accountId)) ||
    (accUser && accUser === normLower(m.username)) ||
    (accEmail && accEmail === normLower(m.accountEmail))
  ) || null;
}

function toCanonicalAgentObject(c, sharedDisplayName) {
  const out = {
    name: cleanStr(c.name),
    email: normLower(c.email),
    contact: cleanStr(c.contact || c.phone),
    team: cleanStr(c.team),
    role: cleanStr(c.role || 'Agent'),
    status: cleanStr(c.status || 'Active'),
    sheetRow: c._sheet_row != null ? Number(c._sheet_row) : null
  };
  if (sharedDisplayName) {
    out.displayName = cleanStr(sharedDisplayName);
    out.sharedAccount = true;
  }
  return out;
}

/**
 * Resolves a single Agent_Accounts record against the canonical Agents master roster.
 * Returns { ok, canonical, canonicalAgent, matchMethod, reason }.
 */
function resolveAccountToCanonicalAgent(account, masterAgents, persistedLinks = [], pairings = []) {
  const agents = Array.isArray(masterAgents) ? masterAgents : [];
  const links = Array.isArray(persistedLinks) ? persistedLinks : [];
  const pairingList = Array.isArray(pairings) ? pairings : [];
  if (!account) {
    return { ok: false, reason: 'Unable to resolve your Agent account. Please contact IT.' };
  }

  const accId = cleanStr(account.id);
  const accUser = normLower(account.username);
  const accEmail = normLower(account.email);
  const accName = cleanStr(account.name);
  const accPhone = normPhone10(account.phone || account.contact);

  // 0a. Persisted IT-configured Shared CRM Account Pairing
  const persistedPairing = pairingList.find(p =>
    p && p.active !== false && (
      (accId && cleanStr(p.accountId).toLowerCase() === accId.toLowerCase()) ||
      (accUser && normLower(p.username) === accUser) ||
      (accEmail && normLower(p.accountEmail) === accEmail)
    )
  );
  if (persistedPairing && Array.isArray(persistedPairing.memberEmails) && persistedPairing.memberEmails.length) {
    const resolvedMembers = [];
    for (const memEm of persistedPairing.memberEmails) {
      const m = agents.find(a => a && normLower(a.email) === normLower(memEm));
      if (m) resolvedMembers.push(m);
    }
    if (resolvedMembers.length) {
      const primaryEm = normLower(persistedPairing.primaryEmail);
      const primary = resolvedMembers.find(m => normLower(m.email) === primaryEm) || resolvedMembers[0];
      const disp = cleanStr(persistedPairing.displayName) || cleanStr(primary.name);
      const ca = Object.assign(toCanonicalAgentObject(primary, disp), {
        primaryName: cleanStr(primary.name),
        primaryEmail: normLower(primary.email),
        memberNames: resolvedMembers.map(m => cleanStr(m.name)),
        memberEmails: resolvedMembers.map(m => normLower(m.email)),
        canonicalAgents: resolvedMembers.map(m => toCanonicalAgentObject(m)),
        sharedAccount: resolvedMembers.length > 1 || Boolean(persistedPairing.displayName)
      });
      return {
        ok: true,
        canonical: primary,
        canonicalAgent: ca,
        canonicalAgents: ca.canonicalAgents,
        sharedDisplayName: disp,
        matchMethod: 'shared_account_pairing'
      };
    }
  }

  // 0b. Explicit default shared-account mapping (checked only if not explicitly disabled/overridden)
  const disabledExplicit = pairingList.some(p =>
    p && p.active === false && (
      (accId && cleanStr(p.accountId).toLowerCase() === accId.toLowerCase()) ||
      (accUser && normLower(p.username) === accUser)
    )
  );
  const sharedMapping = disabledExplicit ? null : findSharedAccountMapping(account);
  if (sharedMapping) {
    const memberEmails = Array.isArray(sharedMapping.memberEmails) && sharedMapping.memberEmails.length
      ? sharedMapping.memberEmails
      : [sharedMapping.canonicalEmail];
    const resolvedMembers = [];
    for (const memEm of memberEmails) {
      const m = agents.find(a => a && normLower(a.email) === normLower(memEm));
      if (m) resolvedMembers.push(m);
    }
    const byCanonName = agents.filter(a => a && normNameWords(a.name) === normNameWords(sharedMapping.canonicalName));
    const byCanonEmail = agents.filter(a => a && normLower(a.email) === normLower(sharedMapping.canonicalEmail));
    const target = byCanonName.length === 1 ? byCanonName[0] : (byCanonEmail.length === 1 ? byCanonEmail[0] : resolvedMembers[0] || null);
    if (target) {
      const members = resolvedMembers.length ? resolvedMembers : [target];
      const ca = Object.assign(toCanonicalAgentObject(target, sharedMapping.sharedDisplayName), {
        primaryName: cleanStr(target.name),
        primaryEmail: normLower(target.email),
        memberNames: members.map(m => cleanStr(m.name)),
        memberEmails: members.map(m => normLower(m.email)),
        canonicalAgents: members.map(m => toCanonicalAgentObject(m)),
        sharedAccount: true
      });
      return {
        ok: true,
        canonical: target,
        canonicalAgent: ca,
        canonicalAgents: ca.canonicalAgents,
        sharedDisplayName: sharedMapping.sharedDisplayName,
        matchMethod: 'shared_account_mapping'
      };
    }
  }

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
  SHARED_ACCOUNT_MAPPINGS,
  findSharedAccountMapping,
  normPhone10,
  normNameWords,
  toCanonicalAgentObject,
  resolveAccountToCanonicalAgent
};
