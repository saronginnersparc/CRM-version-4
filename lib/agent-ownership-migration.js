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
      report.ambiguousRecords.push({
        table: tbl,
        id: cleanStr(row.id),
        agent: rawAgent,
        reason: ownerMap.ambiguousAliases.has(low) ? 'AMBIGUOUS_MULTI_CANDIDATE' : 'UNMATCHED_OWNER'
      });
    }
    report.perTable[tbl] = stat;
  }
  return report;
}

async function migrateLegacyOwnership(deps, opts = {}) {
  const { sbSelectAll, sbFetch } = deps;
  const dryRun = opts.dryRun !== false;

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

  let migrated = 0;
  let cynthiaMigrated = 0;
  if (!dryRun) {
    const nowIso = new Date().toISOString();
    for (const tbl of ['GMerged_Leads', 'Landing_Page_Leads', 'Aftersales_Tracker']) {
      for (const u of audit.perTable[tbl].updates) {
        const filter = u.id
          ? `id=eq.${encodeURIComponent(u.id)}`
          : `_sheet_row=eq.${encodeURIComponent(String(u._sheet_row))}`;
        const patch = { agent: u.toAgent, db_updated_at: nowIso };
        // Preserve existing originalAgent if set; only populate if blank
        if (tbl !== 'Aftersales_Tracker' && !u.originalAgent) {
          patch.originalAgent = u.toAgent;
        }
        await sbFetch(`${tbl}?${filter}`, { method: 'PATCH', body: patch });
        migrated++;
        if (u.toAgent.toLowerCase() === 'cynthia martin') cynthiaMigrated++;
      }
    }
  }

  return {
    ok: true,
    dryRun,
    migrated,
    cynthiaMigrated,
    audit
  };
}

module.exports = {
  buildCanonicalOwnerMap,
  auditLegacyOwnership,
  migrateLegacyOwnership
};
