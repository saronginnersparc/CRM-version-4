/**
 * lib/agent-ownership-migration.js
 * Controlled legacy Agent ownership audit & migration.
 *
 * Rules:
 * - Never performs broad fuzzy-name replacement.
 * - Resolves aliases strictly via canonical Agents <-> Agent_Accounts identity links.
 * - Ambiguous or unmatched values are never auto-migrated; they are reported for manual review.
 * - Preserves historical originalAgent values when already present.
 * - Never writes to source Google Sheets.
 */
const agentIdentity = require('./agent-identity');

function cleanStr(v) {
  return String(v == null ? '' : v).trim();
}

function normLower(v) {
  return cleanStr(v).toLowerCase();
}

function isUnassignedValue(v) {
  const s = normLower(v);
  return s === '' || s === 'unassigned';
}

/**
 * Builds a conservative alias -> canonical Agents.name map.
 * Any alias claimed by >1 canonical Agent is moved to `ambiguousAliases` and excluded from migration.
 */
function buildCanonicalOwnerMap(masterAgents = [], agentAccounts = [], persistedLinks = []) {
  const exactCanonicalByLower = new Map();
  const aliasCandidates = new Map(); // lowerAlias -> Set(canonicalDisplayName)

  for (const ag of masterAgents) {
    const cname = cleanStr(ag && ag.name);
    if (!cname) continue;
    exactCanonicalByLower.set(cname.toLowerCase(), cname);
    if (!aliasCandidates.has(cname.toLowerCase())) aliasCandidates.set(cname.toLowerCase(), new Set());
    aliasCandidates.get(cname.toLowerCase()).add(cname);
  }

  for (const acc of agentAccounts) {
    const res = agentIdentity.resolveAccountToCanonicalAgent(acc, masterAgents, persistedLinks);
    if (!res.ok || !res.canonicalAgent || !res.canonicalAgent.name) continue;
    const cname = cleanStr(res.canonicalAgent.name);
    const accName = cleanStr(acc && acc.name);
    const addCandidate = (val) => {
      const k = normLower(val);
      if (!k) return;
      if (!aliasCandidates.has(k)) aliasCandidates.set(k, new Set());
      aliasCandidates.get(k).add(cname);
    };
    addCandidate(accName);

    // Strict middle-initial form only when first+last match canonical name (e.g. Cynthia Mabilin Martin -> Cynthia M. Martin)
    const cw = agentIdentity.normNameWords(cname).split(' ').filter(Boolean);
    const aw = agentIdentity.normNameWords(accName).split(' ').filter(Boolean);
    if (cw.length >= 2 && aw.length >= 3 && cw[0] === aw[0] && cw[cw.length - 1] === aw[aw.length - 1]) {
      const midInit = aw[1][0];
      if (midInit) {
        addCandidate(`${aw[0]} ${midInit}. ${aw[aw.length - 1]}`);
        addCandidate(`${aw[0]} ${midInit} ${aw[aw.length - 1]}`);
      }
    }
  }

  const confidentAliasToCanonical = new Map();
  const ambiguousAliases = new Set();
  for (const [aliasLower, targets] of aliasCandidates.entries()) {
    if (targets.size === 1) {
      const target = Array.from(targets)[0];
      if (exactCanonicalByLower.get(aliasLower) !== target) {
        confidentAliasToCanonical.set(aliasLower, target);
      }
    } else if (targets.size > 1) {
      ambiguousAliases.add(aliasLower);
    }
  }

  return { exactCanonicalByLower, confidentAliasToCanonical, ambiguousAliases };
}

function auditLegacyOwnership(tablesData, ownerMap) {
  const tableNames = ['GMerged_Leads', 'Landing_Page_Leads', 'Aftersales_Tracker'];
  const report = {
    ok: true,
    perTable: {},
    aliasesByCanonical: {},
    ambiguousRecords: [],
    totalLegacyRecords: 0,
    ambiguousCount: 0,
    unmatchedCount: 0,
    tablesAffected: [],
    cynthia: { found: 0, migratable: 0, ambiguous: 0 }
  };

  for (const tbl of tableNames) {
    const rows = Array.isArray(tablesData && tablesData[tbl]) ? tablesData[tbl] : [];
    const stat = { total: rows.length, exactCanonical: 0, confidentAlias: 0, unassigned: 0, ambiguousOrUnmatched: 0, updates: [] };

    for (const row of rows) {
      const rawAgent = cleanStr(row && row.agent);
      const low = rawAgent.toLowerCase();
      if (isUnassignedValue(rawAgent)) {
        stat.unassigned++;
        continue;
      }
      if (ownerMap.exactCanonicalByLower.has(low)) {
        stat.exactCanonical++;
        if (low === 'cynthia martin') report.cynthia.found++;
        continue;
      }
      if (ownerMap.confidentAliasToCanonical.has(low) && !ownerMap.ambiguousAliases.has(low)) {
        const target = ownerMap.confidentAliasToCanonical.get(low);
        stat.confidentAlias++;
        if (!report.aliasesByCanonical[target]) report.aliasesByCanonical[target] = {};
        report.aliasesByCanonical[target][rawAgent] = (report.aliasesByCanonical[target][rawAgent] || 0) + 1;
        stat.updates.push({
          table: tbl,
          id: cleanStr(row.id),
          _sheet_row: row._sheet_row,
          fromAgent: rawAgent,
          toAgent: target,
          originalAgent: cleanStr(row.originalAgent)
        });
        if (target.toLowerCase() === 'cynthia martin') {
          report.cynthia.found++;
          report.cynthia.migratable++;
        }
        continue;
      }
      stat.ambiguousOrUnmatched++;
      if (/cynthia|martin/i.test(rawAgent)) report.cynthia.ambiguous++;
      const isAmbiguous = ownerMap.ambiguousAliases.has(low);
      if (isAmbiguous) report.ambiguousCount++;
      else report.unmatchedCount++;
      report.ambiguousRecords.push({
        table: tbl,
        id: cleanStr(row.id),
        agent: rawAgent,
        reason: isAmbiguous ? 'AMBIGUOUS_MULTI_CANDIDATE' : 'UNMATCHED_OWNER'
      });
    }
    report.totalLegacyRecords += stat.confidentAlias;
    if (stat.updates.length > 0) report.tablesAffected.push(tbl);
    report.perTable[tbl] = stat;
  }
  return report;
}

async function auditAgentOwnershipOnly(deps) {
  const { sbSelectAll } = deps;

  const [masterAgents, agentAccounts, linkRows, gmRows, lpRows, asRows] = await Promise.all([
    sbSelectAll('Agents', 'select=name,email,contact,status,role,team,_sheet_row'),
    sbSelectAll('Agent_Accounts', 'select=id,name,email,phone,status'),
    sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"agent-identity-link"')}*&order=_sheet_row.desc`
    ).catch(() => []),
    sbSelectAll('GMerged_Leads', 'select=id,name,agent,originalAgent,_sheet_row'),
    sbSelectAll('Landing_Page_Leads', 'select=id,name,agent,originalAgent,_sheet_row').catch(() => []),
    sbSelectAll('Aftersales_Tracker', 'select=id,leadId,agent,_sheet_row').catch(() => [])
  ]);

  const persistedLinks = [];
  for (const r of linkRows) {
    try {
      const p = JSON.parse(r.submission || '{}');
      if (p && p.__type === 'agent-identity-link') persistedLinks.push(p);
    } catch {}
  }

  const ownerMap = buildCanonicalOwnerMap(masterAgents, agentAccounts, persistedLinks);
  const audit = auditLegacyOwnership(
    { GMerged_Leads: gmRows, Landing_Page_Leads: lpRows, Aftersales_Tracker: asRows },
    ownerMap
  );

  // Compare Agent_Accounts vs Agents for mismatches & unresolved mappings (read-only)
  const unresolvedAccounts = [];
  const accountMismatches = [];
  for (const acc of agentAccounts) {
    const res = agentIdentity.resolveAccountToCanonicalAgent(acc, masterAgents, persistedLinks);
    if (!res.ok || !res.canonicalAgent) {
      unresolvedAccounts.push({
        id: cleanStr(acc && acc.id),
        name: cleanStr(acc && acc.name),
        email: normLower(acc && acc.email),
        reason: res.reason || 'Unresolved'
      });
      continue;
    }
    const ca = res.canonicalAgent;
    const nameDiff = normLower(acc.name) !== normLower(ca.name);
    const emailDiff = normLower(acc.email) !== normLower(ca.email);
    if (nameDiff || emailDiff) {
      accountMismatches.push({
        accountId: cleanStr(acc.id),
        accountName: cleanStr(acc.name),
        accountEmail: normLower(acc.email),
        canonicalName: cleanStr(ca.name),
        canonicalEmail: normLower(ca.email),
        matchMethod: res.matchMethod,
        nameMismatch: nameDiff,
        emailMismatch: emailDiff
      });
    }
  }

  // Safe read-only diagnostics for Cynthia & CRM LP TEST 1207 (no secrets/PINs/tokens)
  const lpTestRow = lpRows.find(r => /crm\s*lp\s*test\s*1207/i.test(String(r && r.name || '')));
  const gmTestRow = gmRows.find(r => /crm\s*lp\s*test\s*1207/i.test(String(r && r.name || '')));
  const cynAcc = agentAccounts.find(a => a && (/cynthia/i.test(String(a.name || '')) || /mommypropertyfinder/i.test(String(a && a.email || ''))));
  const cynRes = cynAcc ? agentIdentity.resolveAccountToCanonicalAgent(cynAcc, masterAgents, persistedLinks) : { ok: false };
  const cynCanon = (cynRes.ok && cynRes.canonicalAgent) ? cynRes.canonicalAgent : null;

  let visibilityCause = '';
  if (!cynCanon) {
    visibilityCause = 'Logged-in Cynthia account could not be resolved to a canonical Agents record, so session fails closed with 0 records.';
  } else if (!gmTestRow) {
    visibilityCause = 'CRM LP TEST 1207 was not found in GMerged_Leads.';
  } else if (normLower(gmTestRow.agent) === normLower(cynCanon.name)) {
    visibilityCause = `Visible: GMerged_Leads.agent ("${cleanStr(gmTestRow.agent)}") matches canonical Agents.name ("${cleanStr(cynCanon.name)}").`;
  } else {
    visibilityCause = `Hidden: Session resolves to canonical Agents.name "${cleanStr(cynCanon.name)}" (via ${cynRes.matchMethod || 'match'}), so GMerged_Leads queries filter agent=ilike.${cleanStr(cynCanon.name)}. CRM LP TEST 1207 has GMerged_Leads.agent="${cleanStr(gmTestRow.agent)}", which does not equal "${cleanStr(cynCanon.name)}".`;
  }

  return {
    ok: true,
    readOnly: true,
    dryRun: true,
    migrated: 0,
    unresolvedAccounts,
    accountMismatches,
    cynthiaDiagnostics: {
      agents: cynCanon ? { name: cleanStr(cynCanon.name), email: normLower(cynCanon.email), contact: cleanStr(cynCanon.contact) } : null,
      agentAccounts: cynAcc ? { id: cleanStr(cynAcc.id), name: cleanStr(cynAcc.name), email: normLower(cynAcc.email), phone: cleanStr(cynAcc.phone) } : null,
      landingPageLeads: {
        found: !!lpTestRow,
        agent: lpTestRow ? cleanStr(lpTestRow.agent) : '',
        originalAgent: lpTestRow ? cleanStr(lpTestRow.originalAgent) : ''
      },
      gmergedLeads: {
        found: !!gmTestRow,
        agent: gmTestRow ? cleanStr(gmTestRow.agent) : '',
        originalAgent: gmTestRow ? cleanStr(gmTestRow.originalAgent) : ''
      },
      matchMethod: cynRes.matchMethod || '',
      visibleToCanonicalCynthia: !!(cynCanon && gmTestRow && normLower(gmTestRow.agent) === normLower(cynCanon.name)),
      visibilityCause
    },
    audit
  };
}

module.exports = {
  buildCanonicalOwnerMap,
  auditLegacyOwnership,
  auditAgentOwnershipOnly
};
