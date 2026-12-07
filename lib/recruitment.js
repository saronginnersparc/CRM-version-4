/**
 * lib/recruitment.js
 * Read-only Recruitment Google Sheets ingestion -> dedicated Recruitment_Leads storage.
 *
 * CRITICAL SAFETY:
 * - Strictly READ ONLY on source Google Sheets (GET only, never writes/appends/updates/marks).
 * - Never writes or promotes Recruitment records into GMerged_Leads, Landing_Page_Leads, or Aftersales_Tracker.
 * - Uses canonical Agents names (never Agent_Accounts as business owner source).
 * - Uses deterministic createRequestId to prevent duplicate recruitment records.
 */
const crypto = require('node:crypto');
const landingPages = require('./landing-pages');

const RECRUITMENT_SOURCE_REGISTRY = [
  {
    key: 'recruit-erwin',
    assignedAgent: 'Erwin Baguioan',
    canonicalAgentEmail: 'irwindgonzales6@gmail.com',
    spreadsheetId: '18gQ5eL6beDCDO4F2sfWAd76UfcAM4O-vZxZGUmTZt9E',
    gid: 1507153027,
    tabName: '',
    label: 'Erwin Baguioan - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone', createdAt: 'Timestamp' },
    enabled: false,
    status: 'UNREADABLE_401',
    reason: 'Source Sheet returns HTTP 401; requires read-only sharing'
  },
  {
    key: 'recruit-pearl',
    assignedAgent: 'Perlita Go',
    canonicalAgentEmail: 'goinnersparc25@myyahoo.com',
    spreadsheetId: '',
    gid: null,
    tabName: '',
    label: 'Perlita Go - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone', createdAt: 'Timestamp' },
    enabled: false,
    status: 'NEEDS_SHEET_URL',
    reason: 'Credentials row points to credentials workbook instead of Recruitment Sheet'
  },
  {
    key: 'recruit-charlene',
    assignedAgent: 'Charlene Dellosa',
    canonicalAgentEmail: 'dellosacharlene1317@gmail.com',
    spreadsheetId: '1wQChL6Mjg37EgIuCr-2e1V16lE-124XyVyDsFw1F75s',
    gid: 186374443,
    tabName: '',
    label: 'Charlene Dellosa - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone', createdAt: 'Timestamp' },
    enabled: false,
    status: 'UNREADABLE_401',
    reason: 'Source Sheet returns HTTP 401; requires read-only sharing'
  },
  {
    key: 'recruit-leniza',
    assignedAgent: 'Leniza Pasion',
    canonicalAgentEmail: 'lenizapasion51@gmail.com',
    spreadsheetId: '196sivh0MOzMVgVN6Kefhk5DKH-dKxNkD9JUDEHcDM5M',
    gid: 548915551,
    tabName: 'Recruitment Applicants',
    label: 'Tahanan Natin - Recruitment',
    headerMap: { name: 'Applicant Name', email: 'Email', contact: 'Mobile', createdAt: 'Timestamp', status: 'Application Status' },
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'recruit-sheila',
    assignedAgent: 'Sheila Mae Fajutagana',
    canonicalAgentEmail: 'sheilamaefajutagana09@gmail.com',
    spreadsheetId: '1lEpMAxNnrpeYsPKMU1mpljxmK8onM5c4jXeAfRNV-fY',
    gid: 0,
    tabName: 'Applicants',
    label: 'Sheila - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Mobile', createdAt: 'Date received', status: 'Status' },
    enabled: true,
    status: 'VERIFIED_ENABLED'
  },
  {
    key: 'recruit-violenta',
    assignedAgent: 'Manny Violenta',
    canonicalAgentEmail: 'violentamanny@gmail.com',
    spreadsheetId: '1QJeht491pxs7k39zw6jAFGujlQKfcEb97BOnEQSr5gA',
    gid: 0,
    tabName: 'Sheet1',
    label: 'Home Partners PH - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Mobile', createdAt: 'Time', status: 'Status' },
    enabled: false,
    status: 'NEEDS_CANONICAL_OWNER',
    reason: 'Shared column MANNY/ANNALYN VIOLENTA requires single canonical owner confirmation'
  },
  {
    key: 'recruit-cynthia',
    assignedAgent: 'Cynthia Martin',
    canonicalAgentEmail: 'martincynthia9210@gmail.com',
    spreadsheetId: '12Kjw8ct06MoehdNFkKM8Sujpmln-p7FWJuPx_3M1WW8',
    gid: 132215862,
    tabName: 'Recruits',
    label: 'Cynthia Martin - Recruitment',
    headerMap: { name: 'Name', email: 'Email', contact: 'Phone', createdAt: 'Timestamp' },
    enabled: true,
    status: 'VERIFIED_ENABLED'
  }
];

function cleanText(v) {
  return v === null || v === undefined ? '' : String(v).trim();
}

function normHeader(v) {
  return cleanText(v).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickField(headers, row, names) {
  for (const n of names) {
    const idx = headers.indexOf(normHeader(n));
    if (idx >= 0 && cleanText(row[idx])) return cleanText(row[idx]);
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

function validateRecruitmentHeaders(rawHeaders, label, headerMap = {}) {
  const headers = (rawHeaders || []).map(normHeader);
  const nameAliases = ['name', 'fullname', 'applicantname'];
  const emailAliases = ['email', 'emailaddress'];
  if (headerMap && cleanText(headerMap.name)) nameAliases.unshift(normHeader(headerMap.name));
  if (headerMap && cleanText(headerMap.email)) emailAliases.unshift(normHeader(headerMap.email));
  const hasName = headers.some(h => nameAliases.includes(h));
  const hasEmail = headers.some(h => emailAliases.includes(h));
  if (!hasName || !hasEmail) {
    throw new Error(`${label}: missing required recruitment headers (Name & Email)`);
  }
  return headers;
}

function normalizeRecruitmentRow(source, rawHeaders, row, sourceRow, resolvedAgentName) {
  const headers = (rawHeaders || []).map(normHeader);
  const hm = (source && source.headerMap) || {};
  const withMapped = (m, defs) => (cleanText(m) ? [cleanText(m), ...defs] : defs);

  const name = pickField(headers, row, withMapped(hm.name, ['Applicant Name', 'Full Name', 'Name']));
  const email = normalizeEmail(pickField(headers, row, withMapped(hm.email, ['Email', 'Email Address'])));
  const rawPhone = pickField(headers, row, withMapped(hm.contact, ['Phone', 'Mobile', 'Mobile Number', 'Contact Number']));
  const stamp = pickField(headers, row, withMapped(hm.createdAt, ['Timestamp', 'Date received', 'Time', 'Date Submitted', 'Created At']));
  const sheetStatus = pickField(headers, row, withMapped(hm.status, ['Application Status', 'Status']));

  const identityPart = sha256Hex(JSON.stringify(
    stamp
      ? [stamp, name.toLowerCase(), email, rawPhone]
      : ['row', sourceRow, name.toLowerCase(), email, rawPhone]
  ));
  const createRequestId = `recruitment-import:${source.spreadsheetId}:${source.gid}:${identityPart}`;
  const id = 'REC-' + sha256Hex(createRequestId).slice(0, 16);
  const importedAt = new Date().toISOString();
  const dateSubmitted = stamp || importedAt.split('T')[0];
  const isReady = Boolean(name && email);

  return {
    id,
    name,
    email,
    phone: rawPhone,
    assignedAgent: cleanText(resolvedAgentName || source.assignedAgent || source.agentLabel),
    recruitmentSource: cleanText(source.label),
    sourceSpreadsheet: cleanText(source.spreadsheetId),
    sourceTab: cleanText(source.tabName || `gid_${source.gid}`),
    sourceRow: Number(sourceRow) || 2,
    dateSubmitted,
    status: sheetStatus || (isReady ? 'New' : 'Incomplete'),
    importedAt,
    createRequestId,
    _ready: isReady
  };
}

function resolveRecruitmentAgent(source, masterAgents) {
  const ownershipType = landingPages.normalizeOwnershipType(source.ownershipType);
  if (ownershipType !== 'AGENT' && !cleanText(source.canonicalAgentEmail) && !cleanText(source.assignedAgent) && !cleanText(source.agentLabel)) {
    return { ok: true, name: 'Unassigned', email: '' };
  }
  const activeAgents = (Array.isArray(masterAgents) ? masterAgents : [])
    .filter(a => a && landingPages.isActiveMasterAgentStatus(a.status));
  const targetEmail = cleanText(source.canonicalAgentEmail).toLowerCase();
  if (targetEmail) {
    const byEmail = activeAgents.find(a => cleanText(a.email).toLowerCase() === targetEmail);
    if (byEmail) return { ok: true, name: cleanText(byEmail.name), email: targetEmail };
  }
  const targetName = cleanText(source.assignedAgent || source.agentLabel).toLowerCase();
  const byName = activeAgents.filter(a => cleanText(a.name).toLowerCase() === targetName);
  if (byName.length === 1) {
    return { ok: true, name: cleanText(byName[0].name), email: cleanText(byName[0].email).toLowerCase() };
  }
  return { ok: false, reason: `Canonical Agents record not resolved for "${source.assignedAgent || source.agentLabel}"` };
}

async function syncRecruitmentSources(deps, opts = {}) {
  const {
    sbSelectAll,
    sbFetch,
    fetchSheetTab = landingPages.readGoogleSheetTabReadOnly
  } = deps;
  const registry = (opts && opts.registry) || deps.registry || RECRUITMENT_SOURCE_REGISTRY;

  const masterAgents = await sbSelectAll('Agents', 'select=name,email,status,role,team');
  let useDedicatedTable = true;
  let existingRows = [];
  try {
    existingRows = await sbSelectAll('Recruitment_Leads', 'select=id,createRequestId,_sheet_row');
  } catch (e) {
    useDedicatedTable = false;
    const fbRows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=submission,_sheet_row&submission=like.*${encodeURIComponent('"__type":"recruitment-lead"')}*`
    ).catch(() => []);
    existingRows = fbRows.map(r => {
      try { return Object.assign({ _sheet_row: r._sheet_row }, JSON.parse(r.submission || '{}')); } catch { return null; }
    }).filter(Boolean);
  }

  const seenReqIds = new Set(existingRows.map(r => cleanText(r.createRequestId)).filter(Boolean));
  const usedSheetRows = new Set(existingRows.map(r => Number(r._sheet_row)).filter(n => Number.isInteger(n) && n >= 1));

  // Load existing landing-page-sync-state so Recruitment shares the exact same per-source status model
  let stateRowId = null;
  let checkpointState = { updatedAt: '', sources: {} };
  try {
    const stateRows = await sbSelectAll(
      'Facebook_Post_Log',
      `select=_sheet_row,submission&submission=like.*${encodeURIComponent('"__type":"landing-page-sync-state"')}*&order=_sheet_row.desc&limit=1`
    );
    if (Array.isArray(stateRows) && stateRows.length && stateRows[0].submission) {
      stateRowId = stateRows[0]._sheet_row;
      const parsed = JSON.parse(stateRows[0].submission);
      if (parsed && parsed.__type === 'landing-page-sync-state' && parsed.sources) {
        checkpointState = parsed;
      }
    }
  } catch {}
  checkpointState.sources = checkpointState.sources || {};

  const report = {
    ok: true,
    checkedAt: new Date().toISOString(),
    sourcesEvaluated: 0,
    sourcesSynced: 0,
    inserted: 0,
    skippedDuplicates: 0,
    skippedIncomplete: 0,
    errors: 0,
    perSource: []
  };

  const onlyAgentLower = cleanText(opts.agentName).toLowerCase();
  const onlySourceKey = cleanText(opts.sourceKey);

  for (const source of registry) {
    if (onlySourceKey && source.key !== onlySourceKey) continue;
    if (!source.enabled || !source.spreadsheetId || source.gid === null || source.gid === undefined) continue;
    const resolved = resolveRecruitmentAgent(source, masterAgents);
    if (!resolved.ok) {
      report.perSource.push({ key: source.key, label: source.label, status: 'SKIPPED', reason: resolved.reason });
      continue;
    }
    if (onlyAgentLower && resolved.name.toLowerCase() !== onlyAgentLower) continue;

    report.sourcesEvaluated++;
    const stat = { key: source.key, label: source.label, assignedAgent: resolved.name, processed: 0, inserted: 0, duplicates: 0, incomplete: 0, errors: 0, error: '' };
    const prevState = checkpointState.sources[source.key] || {};

    try {
      landingPages.assertReadOnlySourceOperation('GET', `Recruitment Sheet ${source.spreadsheetId} gid=${source.gid}`);
      const sheet = await fetchSheetTab(source.spreadsheetId, source.gid);
      validateRecruitmentHeaders(sheet.headers, source.label, source.headerMap);

      for (let i = 0; i < sheet.rows.length; i++) {
        const rawRow = sheet.rows[i];
        if (!Array.isArray(rawRow) || !rawRow.some(v => cleanText(v) !== '')) continue;
        stat.processed++;

        const rec = normalizeRecruitmentRow(source, sheet.headers, rawRow, i + 2, resolved.name);
        if (!rec._ready) {
          stat.incomplete++;
          report.skippedIncomplete++;
          continue;
        }
        if (seenReqIds.has(rec.createRequestId)) {
          stat.duplicates++;
          report.skippedDuplicates++;
          continue;
        }

        let sheetRow = rec.sourceRow;
        while (usedSheetRows.has(sheetRow)) sheetRow++;
        usedSheetRows.add(sheetRow);

        const dbRow = {
          _sheet_row: sheetRow,
          id: rec.id,
          name: rec.name,
          email: rec.email,
          phone: rec.phone,
          assignedAgent: rec.assignedAgent,
          recruitmentSource: rec.recruitmentSource,
          sourceSpreadsheet: rec.sourceSpreadsheet,
          sourceTab: rec.sourceTab,
          sourceRow: rec.sourceRow,
          dateSubmitted: rec.dateSubmitted,
          status: rec.status,
          importedAt: rec.importedAt,
          createRequestId: rec.createRequestId
        };

        if (useDedicatedTable) {
          await sbFetch('Recruitment_Leads', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: [dbRow]
          });
        } else {
          await sbFetch('Facebook_Post_Log', {
            method: 'POST',
            body: [{ _sheet_row: Date.now() + stat.inserted, submission: JSON.stringify(Object.assign({ __type: 'recruitment-lead', archivedAt: '__recruitment__' }, dbRow)) }]
          });
        }

        seenReqIds.add(rec.createRequestId);
        stat.inserted++;
        report.inserted++;
      }
      const syncedAt = new Date().toISOString();
      checkpointState.sources[source.key] = {
        spreadsheetId: source.spreadsheetId,
        gid: source.gid,
        lastSuccessAt: syncedAt,
        lastAttemptAt: syncedAt,
        processed: stat.processed,
        inserted: stat.inserted,
        enriched: 0,
        skipped: stat.duplicates + stat.incomplete,
        errors: 0,
        error: ''
      };
      report.sourcesSynced++;
      report.perSource.push(Object.assign({ status: 'SYNCED', lastSuccessAt: syncedAt }, stat));
    } catch (err) {
      const attemptAt = new Date().toISOString();
      stat.errors++;
      stat.error = String((err && err.message) || err);
      checkpointState.sources[source.key] = {
        spreadsheetId: source.spreadsheetId,
        gid: source.gid,
        lastSuccessAt: prevState.lastSuccessAt || '',
        lastAttemptAt: attemptAt,
        processed: stat.processed,
        inserted: stat.inserted,
        enriched: 0,
        skipped: stat.duplicates + stat.incomplete,
        errors: stat.errors,
        error: stat.error
      };
      report.errors++;
      report.perSource.push(Object.assign({ status: 'ERROR', reason: stat.error, lastAttemptAt: attemptAt }, stat));
    }
  }

  if (report.sourcesEvaluated > 0) {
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
  }

  return report;
}

module.exports = {
  RECRUITMENT_SOURCE_REGISTRY,
  validateRecruitmentHeaders,
  normalizeRecruitmentRow,
  resolveRecruitmentAgent,
  syncRecruitmentSources
};
