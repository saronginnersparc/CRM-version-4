/**
 * Batch Data Loader for Inner SPARC CRM v4 Exact-Mirror Supabase Schema
 *
 * Reads active tabs from Google Sheet `1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc`
 * (or AY_SOURCE_SPREADSHEET_ID Script Property) and upserts rows into the
 * exact-mirror Supabase tables (`vrghumdniniprisqrvan`).
 *
 * Setup (Script Properties — never hard-code secrets):
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_KEY
 *   AY_SOURCE_SPREADSHEET_ID (optional override; defaults to copy sheet)
 */

var MIRROR_DEFAULT_SPREADSHEET_ID_ = '1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc';
var MIRROR_BATCH_SIZE_ = 300;
var MIRROR_FILTER_2026_GMERGED_ = true; // Set false to load all years of GMerged_Leads

var MIRROR_TABS_ = [
  // Parents first (for FK integrity)
  { name: 'GMerged_Leads', conflictCol: 'id' },
  { name: 'Email Campaigns', conflictCol: 'Campaign ID' },
  { name: 'Client Email Threads', conflictCol: 'Thread ID' },
  { name: 'Agents', conflictCol: 'email' },
  { name: 'Agent_Accounts', conflictCol: 'email' },
  { name: 'Admin_Accounts', conflictCol: 'email' },
  { name: 'Aftersales_Tracker', conflictCol: 'id' },

  // Remaining core & reference tabs
  { name: 'Leads', conflictCol: '_sheet_row' },
  { name: 'Page_Message_Leads', conflictCol: '_sheet_row' },
  { name: 'Chat_Leads', conflictCol: '_sheet_row' },
  { name: 'Landing_Page_Leads', conflictCol: '_sheet_row' },
  { name: 'Users', conflictCol: '_sheet_row' },
  { name: 'Project Models', conflictCol: '_sheet_row' },

  // Child / workflow / log tabs
  { name: 'Lead_Activities', conflictCol: '_sheet_row' },
  { name: 'Lead_Assignment_History', conflictCol: '_sheet_row' },
  { name: 'Lead_Transfer_Requests', conflictCol: '_sheet_row' },
  { name: 'Agent_Calendar_Notes', conflictCol: '_sheet_row' },
  { name: 'Aftersales-DST', conflictCol: '_sheet_row' },
  { name: 'Email Send Log', conflictCol: '_sheet_row' },
  { name: 'Email Open Log', conflictCol: '_sheet_row' },
  { name: 'Client Email Messages', conflictCol: '_sheet_row' },
  { name: 'Nurture Automation', conflictCol: '_sheet_row' },
  { name: 'Buyer Follow-up Log', conflictCol: '_sheet_row' },
  { name: 'Buyer Follow-up Approval', conflictCol: '_sheet_row' },
  { name: 'Buyer Follow-up Open Rates', conflictCol: '_sheet_row' },
  { name: 'Support Reports', conflictCol: '_sheet_row' },
  { name: 'Sparky Knowledge', conflictCol: '_sheet_row' },
  { name: 'Facebook_Post_Log', conflictCol: '_sheet_row' },
  { name: 'Facebook_Reply_Log', conflictCol: '_sheet_row' }
];

var MIRROR_FK_PARENT_MAP_ = {
  'Lead_Activities': { 'leadId': 'GMerged_Leads' },
  'Lead_Assignment_History': { 'leadId': 'GMerged_Leads' },
  'Lead_Transfer_Requests': { 'leadId': 'GMerged_Leads' },
  'Aftersales_Tracker': { 'leadId': 'GMerged_Leads' },
  'Aftersales-DST': { 'leadId': 'GMerged_Leads' },
  'Client Email Threads': { 'Lead ID': 'GMerged_Leads' },
  'Client Email Messages': { 'Thread ID': 'Client Email Threads' },
  'Email Send Log': { 'Campaign ID': 'Email Campaigns' },
  'Email Open Log': { 'Campaign ID': 'Email Campaigns' },
  'Nurture Automation': { 'Lead ID': 'GMerged_Leads' }
};

/**
 * Loads all 29 active tabs in safe batches.
 * Re-runnable safely via upsert (`resolution=merge-duplicates`).
 */
function runExactMirrorBatchLoad() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('SUPABASE_URL') || '').replace(/\/$/, '');
  var key = String(props.getProperty('SUPABASE_SERVICE_KEY') || '');
  if (!url || !key) {
    throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY in Script Properties.');
  }

  var schemaCols = mirrorFetchTableColumns_(url, key);
  var ssId = props.getProperty('AY_SOURCE_SPREADSHEET_ID') || MIRROR_DEFAULT_SPREADSHEET_ID_;
  var ss = SpreadsheetApp.openById(ssId);
  var summary = [];
  var loadedParentIds = {
    'GMerged_Leads': {},
    'Email Campaigns': {},
    'Client Email Threads': {}
  };

  MIRROR_TABS_.forEach(function (spec) {
    var sheet = ss.getSheetByName(spec.name);
    if (!sheet || sheet.getLastRow() < 2) {
      summary.push({ tab: spec.name, loaded: 0, status: 'empty_or_missing' });
      return;
    }

    var allowedCols = schemaCols[spec.name] || null;
    var values = sheet.getDataRange().getValues();
    var headers = values[0].map(function (h) { return String(h == null ? '' : h).trim(); });
    var fkMap = MIRROR_FK_PARENT_MAP_[spec.name] || {};
    var rows = [];
    var seenConflictKeys = {};
    var skippedCols = {};

    for (var r = 1; r < values.length; r++) {
      var raw = values[r];
      var hasContent = raw.some(function (cell) { return cell !== '' && cell !== null; });
      if (!hasContent) continue;

      var rec = { _sheet_row: r + 1 };
      for (var c = 0; c < headers.length; c++) {
        var col = headers[c];
        if (!col) continue;
        if (allowedCols && !allowedCols[col]) {
          skippedCols[col] = true;
          continue;
        }
        var val = raw[c];
        if (val instanceof Date) {
          val = isNaN(val.getTime()) ? String(val) : val.toISOString();
        } else if (val === undefined || val === null) {
          val = '';
        } else {
          val = String(val);
        }

        if (Object.prototype.hasOwnProperty.call(fkMap, col)) {
          var trimmed = val.trim();
          var parentTab = fkMap[col];
          var parentSet = loadedParentIds[parentTab] || {};
          if (trimmed === '' || !parentSet[trimmed]) {
            val = null;
          } else {
            val = trimmed;
          }
        }
        rec[col] = val;
      }

      if (spec.name === 'GMerged_Leads' && MIRROR_FILTER_2026_GMERGED_) {
        var created = String(rec.createdAt || rec.created_time || '');
        if (created && created.indexOf('2026') === -1) continue;
      }

      if (spec.conflictCol !== '_sheet_row') {
        var pkVal = rec[spec.conflictCol] == null ? '' : String(rec[spec.conflictCol]).trim();
        if (!pkVal) continue;
        rec[spec.conflictCol] = pkVal;
        if (seenConflictKeys[pkVal]) continue;
        seenConflictKeys[pkVal] = true;
      }

      if (loadedParentIds[spec.name] && rec[spec.conflictCol]) {
        loadedParentIds[spec.name][String(rec[spec.conflictCol])] = true;
      }

      rows.push(rec);
    }

    var loaded = 0;
    for (var i = 0; i < rows.length; i += MIRROR_BATCH_SIZE_) {
      var batch = rows.slice(i, i + MIRROR_BATCH_SIZE_);
      mirrorUpsertBatch_(url, key, spec.name, spec.conflictCol, batch);
      loaded += batch.length;
    }

    var entry = { tab: spec.name, loaded: loaded, status: 'ok' };
    var extra = Object.keys(skippedCols);
    if (extra.length) entry.skippedExtraSheetCols = extra;
    summary.push(entry);
  });

  Logger.log(JSON.stringify(summary, null, 2));
  return summary;
}

function mirrorFetchTableColumns_(baseUrl, serviceKey) {
  var headers = {
    apikey: serviceKey,
    Accept: 'application/openapi+json'
  };
  if (serviceKey.indexOf('sb_secret_') !== 0) {
    headers.Authorization = 'Bearer ' + serviceKey;
  }
  var res = UrlFetchApp.fetch(baseUrl + '/rest/v1/', {
    method: 'get',
    headers: headers,
    muteHttpExceptions: true
  });
  if (res.getResponseCode() < 200 || res.getResponseCode() >= 300) {
    return {};
  }
  var spec = JSON.parse(res.getContentText() || '{}');
  var defs = spec.definitions || {};
  var map = {};
  Object.keys(defs).forEach(function (tableName) {
    var props = (defs[tableName] && defs[tableName].properties) || {};
    var colSet = {};
    Object.keys(props).forEach(function (col) { colSet[col] = true; });
    map[tableName] = colSet;
  });
  return map;
}

function mirrorUpsertBatch_(baseUrl, serviceKey, tableName, conflictCol, rows) {
  var endpoint = baseUrl + '/rest/v1/' + encodeURIComponent(tableName) +
    '?on_conflict=' + encodeURIComponent(conflictCol);
  var headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal'
  };
  if (serviceKey.indexOf('sb_secret_') !== 0) {
    headers.Authorization = 'Bearer ' + serviceKey;
  }

  var res = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: headers,
    payload: JSON.stringify(rows),
    muteHttpExceptions: true
  });

  var code = res.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Upsert failed for ' + tableName + ' (HTTP ' + code + '): ' + res.getContentText());
  }
}
