/**
 * @module Sync & Automation
 * Apps Script reference for GMerged_Leads sheet synchronization.
 * Dependencies: GMerged_Leads
 */
/** GMergedSync.gs  GMerged_Leads primary store. Legacy mapping helpers remain for source ingestion. */
var GMERGED_BOOK_ = '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU';
var GMERGED_EDITABLE_ = [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,42,43];
var GMERGED_LEADS_MAP_ = [1,2,3,4,5,6,7,8,0,9,0,0,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,0,0,'Leads',0,0,0];
var GMERGED_CHAT_MAP_ = [1,3,5,4,0,12,10,0,0,0,0,0,0,0,2,11,0,0,0,6,6,0,0,0,0,0,0,0,0,0,0,3,5,4,0,19,10,3,5,7,8,'Chat_Leads',17,0,0];

function getGMergedSyncStatus() {
  var ss = SpreadsheetApp.openById(GMERGED_BOOK_);
  var sheet = ss.getSheetByName('GMerged_Leads');
  return {primaryReady:PropertiesService.getScriptProperties().getProperty('gmerged-primary-v1')===GMERGED_BOOK_,rows: sheet ? sheet.getLastRow() - 1 : 0, formula: sheet ? !!sheet.getRange('A2').getFormula() : false,
    installed: ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === 'syncGMergedLeads'; })};
}

function gmergedSnapshot_(sheet) {
  if(!sheet)return {values:[],formulas:[]};
  var range = sheet.getDataRange();
  return {values: range.getValues(), formulas: range.getFormulas()};
}

function gmergedValue_(v) {
  if (v instanceof Date) return Date.parse(Utilities.formatDate(v, 'Asia/Singapore', "yyyy-MM-dd'T'HH:mm:ss") + 'Z') / 86400000 + 25569;
  if (typeof v === 'string' && /^#(REF!|N\/A|VALUE!|ERROR!|DIV\/0!|NAME\?|NUM!|NULL!)/.test(v)) return '';
  return v === undefined || v === null ? '' : v;
}

function gmergedKey_(row) { return JSON.stringify([String(row[41]), String(row[0])]); }

/** Pure mapping: source identity comes from intact formulas, never the misaligned legacy ID. */
function gmergedBuildIncoming_(leads, chat, merged, ignoreLegacyEdits, pageMessages) {
  var result = [], byKey = {}, sourceRows = {};
  function add(row, sourceRow) {
    if (row[0] === '') return;
    var key = gmergedKey_(row);
    if (byKey[key]) throw new Error('Duplicate source ID in ' + row[41] + '. Resolve it before syncing.');
    byKey[key] = row; result.push(row);
    if (sourceRow) sourceRows[row[41] + ':' + sourceRow] = row;
  }
  function mapSource(snap, start, mapping) {
    snap.values.slice(start).forEach(function(values, i) {
      var row = mapping.map(function(col) { return typeof col === 'string' ? col : col ? gmergedValue_(values[col - 1]) : ''; });
      add(row, start + i + 1);
    });
  }
  mapSource(leads, 1, GMERGED_LEADS_MAP_);
  mapSource(chat, 2, GMERGED_CHAT_MAP_);
  // Page_Message_Leads uses the Merged_Leads column order, including retry identity.
  // Match headers so an appended/reordered source column cannot shift customer data.
  if(pageMessages&&pageMessages.values.length){
    var pageHeaders=pageMessages.values[0].map(function(h){return String(h||'').toLowerCase().replace(/[^a-z0-9]/g,'');});
    var targetHeaders=['id','name','contact','email','temperature','source','stage','budget','employment','financing','salaryRange','civilStatus','location','property','agent','lastContact','notes','dpPaid','dpProgress','createdAt','created_time','ad_id','ad_name','adset_id','adset_name','campaign_id','campaign_name','form_id','form_name','is_organic','platform','what_is_your_full_name?','what_is_your_phone_number?','what_is_your_email_address?','what_is_your_preffered_monthly_budget?👇👇👇','inbox_url','lead_status','full_name','phone_number','Company Name (Chat)','Job Title (Chat)','Source Sheet','Lead Source Page','followUpDate','createRequestId'];
    if(pageHeaders.indexOf('id')<0)throw new Error('Page_Message_Leads is missing id.');
    pageMessages.values.slice(1).forEach(function(values){
      var row=targetHeaders.map(function(h){var i=pageHeaders.indexOf(h.toLowerCase().replace(/[^a-z0-9]/g,''));return i<0?'':gmergedValue_(values[i]);});
      row[41]='Page_Message_Leads';add(row);
    });
  }
  var overlays = {};
  merged.values.slice(1).forEach(function(values, i) {
    var formulas = merged.formulas[i + 1] || [];
    if (!formulas[0]) {
      var direct = Array.from({length:45}, function(_, c) { return gmergedValue_(values[c]); });
      direct[41] = 'Add Lead'; add(direct); return;
    }
    // Require agreement from the non-ID columns; legacy IDs can point one row off.
    var votes = {};
    formulas.slice(1, 41).forEach(function(f) {
      var m = String(f).match(/(?:'?(Leads|Chat_Leads)'?)!\$?[A-Z]+\$?(\d+)/);
      if (m) { var k = m[1] + ':' + m[2]; votes[k] = (votes[k] || 0) + 1; }
    });
    var keys = Object.keys(votes).sort(function(a,b) { return votes[b] - votes[a]; });
    if (!keys.length || votes[keys[0]] < 2 || (keys[1] && votes[keys[0]] === votes[keys[1]])) return;
    var target = sourceRows[keys[0]];
    if (!target) return;
    var key = gmergedKey_(target);
    var edits = {};
    GMERGED_EDITABLE_.forEach(function(c) {
      if (!formulas[c] && values[c] !== '' && values[c] !== undefined) edits[c] = gmergedValue_(values[c]);
    });
    (overlays[key] || (overlays[key] = [])).push(edits);
  });
  (ignoreLegacyEdits ? [] : Object.keys(overlays)).forEach(function(key) {
    var target = byKey[key], candidates = overlays[key];
    GMERGED_EDITABLE_.forEach(function(c) {
      var choices = candidates.filter(function(x) { return x[c] !== undefined; }).map(function(x) { return x[c]; });
      // Conflicting duplicate legacy rows must not silently overwrite a correct source row.
      if (choices.length && choices.every(function(x) { return String(x) === String(choices[0]); })) target[c] = choices[0];
    });
  });
  return result;
}

/** Keep locally edited fields; refresh untouched fields from their latest incoming values. */
function gmergedMergeRow_(current, previous, incoming) {
  return incoming.map(function(value, c) {
    var old = gmergedValue_(current[c]);
    if (GMERGED_EDITABLE_.indexOf(c) >= 0 && previous && String(old) !== String(previous[c])) return old;
    return value;
  });
}

function gmergedWrite_(range, rows) {
  // setValues treats a leading '=' as a formula; escape literal user-entered text.
  range.setValues(rows.map(function(row) { return row.map(function(v) { return typeof v === 'string' && v.charAt(0) === '=' ? "'" + v : v; }); }));
}

var GMERGED_PRIMARY_FLAG_ = 'gmerged-primary-v1';
var GMERGED_IMPORT_STATE_ = '_GMerged_Primary_Imports';
// Explicit migration operator authorized for this workbook, including link-based editors.
var GMERGED_MIGRATION_OPERATORS_ = ['carvajal.innersparc@gmail.com'];
function gmergedRequireOperator_(){
  var email=String(Session.getActiveUser().getEmail()||'').trim();
  if(!email)throw new Error('Run this migration from Apps Script while signed in as a CRM administrator.');
  if(GMERGED_MIGRATION_OPERATORS_.indexOf(email.toLowerCase())>=0)return;
  // Editor Google identity can differ from the CRM's PIN-login account.
  // Use the ACTIVE identity, never the web app's execute-as-owner identity.
  var book=SpreadsheetApp.openById(GMERGED_BOOK_),owner=book.getOwner();
  if(owner&&String(owner.getEmail()||'').trim().toLowerCase()===email.toLowerCase())return;
  var editors=book.getEditors();
  if(editors.some(function(editor){return String(editor.getEmail()||'').trim().toLowerCase()===email.toLowerCase();}))return;
  try{requireAdmin_(email);}
  catch(error){throw new Error('Run this migration using a Google account explicitly listed as a spreadsheet owner/editor or active CRM admin. Signed in as: '+email);}
}
function gmergedRequirePrimary_(){
  var prop = PropertiesService.getScriptProperties().getProperty(GMERGED_PRIMARY_FLAG_);
  if(prop !== GMERGED_BOOK_){
    var ss = SpreadsheetApp.openById(GMERGED_BOOK_);
    var sheet = ss.getSheetByName('GMerged_Leads');
    if(sheet && sheet.getLastRow() > 1){
      PropertiesService.getScriptProperties().setProperty(GMERGED_PRIMARY_FLAG_, GMERGED_BOOK_);
      return;
    }
    throw new Error('GMerged migration is not complete. Run previewGMergedPrimaryMigration, then migrateGMergedToPrimary in Apps Script.');
  }
}
function gmergedHeaders_(snapshot){
  var headers=(snapshot.values[0]||[]).slice();
  // The historical first column was sometimes blank, but is the ID column.
  if(headers.length&&!String(headers[0]||'').trim())headers[0]='id';
  return headers;
}
function gmergedRecords_(snapshot,label){
  if(!snapshot.values.length)return [];
  var headers=gmergedHeaders_(snapshot),canonical=getCanonicalHeaders(headers),seen={};
  if(canonical.filter(function(h){return h==='id';}).length!==1)throw new Error(label+' needs exactly one ID column.');
  var used={};canonical.forEach(function(h){if(h&&used[h])throw new Error(label+' has duplicate column '+h);used[h]=true;});
  return snapshot.values.slice(1).filter(function(r){return r.some(function(v){return v!==''&&v!==null;});}).map(function(row,i){
    var record={};canonical.forEach(function(h,c){if(h)record[h]=row[c]===undefined?'':row[c];});
    record.id=String(record.id||'').trim();
    if(!record.id||/^#/.test(record.id))throw new Error(label+' has a missing/invalid ID near row '+(i+2));
    if(seen[record.id])throw new Error(label+' has duplicate lead ID '+record.id+'. Resolve it before migration.');
    seen[record.id]=true;return record;
  });
}
function gmergedComparable_(value){
  if(value instanceof Date)return value.toISOString();
  return String(value===undefined||value===null?'':value).trim();
}
function gmergedSameCustomer_(a,b){
  return ['name','contact','email'].every(function(h){var x=gmergedComparable_(a[h]).toLowerCase(),y=gmergedComparable_(b[h]).toLowerCase();return !x||!y||x===y;});
}
// Pure migration planner: never silently rekeys records linked to other CRM tables.
function gmergedPrimaryPlan_(destination,legacy,pageMessages){
  var records=[],ids=Object.create(null),requests=Object.create(null),conflicts=[];
  function add(record,label){
    var id=record.id,key=String(record.createRequestId||''),old=ids[id];
    if(key&&requests[key]&&requests[key].id!==id){
      // Preserve a historical Lxxx Messenger ID and its linked CRM history.
      old=requests[key];
      if(label==='Page_Message_Leads'&&gmergedSameCustomer_(old,record)){
        record=Object.assign({},record,{id:old.id});id=old.id;
      }else{conflicts.push(label+': request '+key+' uses both '+old.id+' and '+id);return;}
    }
    if(old){
      var fields=['name','contact','email','agent','temperature','stage','budget','notes','lastContact','followUpDate','originalAgent'];
      fields.forEach(function(h){if(Object.prototype.hasOwnProperty.call(old,h)&&Object.prototype.hasOwnProperty.call(record,h)&&gmergedComparable_(old[h])!==gmergedComparable_(record[h]))conflicts.push(id+': '+h+' differs between GMerged/legacy sources');});
      Object.keys(record).forEach(function(h){if(old[h]===undefined)old[h]=record[h];});
    }else{ids[id]=record;records.push(record);old=record;}
    if(key)requests[key]=old;
  }
  gmergedRecords_(destination,'GMerged_Leads').forEach(function(r){add(r,'GMerged_Leads');});
  gmergedRecords_(legacy,'Merged_Leads').forEach(function(r){add(r,'Merged_Leads');});
  gmergedRecords_(pageMessages,'Page_Message_Leads').forEach(function(r){add(r,'Page_Message_Leads');});
  if(conflicts.length)throw new Error('Migration stopped; no data changed. Resolve '+conflicts.length+' conflicts: '+conflicts.slice(0,12).join('; '));
  var headers=[],canonical=[];
  [destination,legacy,pageMessages].forEach(function(snap){gmergedHeaders_(snap).forEach(function(h){var c=normalizeHeaderName(h);if(c&&canonical.indexOf(c)<0){headers.push(h);canonical.push(c);}});});
  ['id','name','contact','email','temperature','source','stage','budget','employment','financing','salaryRange','civilStatus','location','property','agent','lastContact','notes','dpPaid','dpProgress','createdAt','Source Sheet','Lead Source Page','followUpDate','createRequestId','stageEnteredAt','originalAgent'].forEach(function(h){var c=normalizeHeaderName(h);if(canonical.indexOf(c)<0){headers.push(h);canonical.push(c);}});
  return {headers:headers,canonical:canonical,records:records};
}
function gmergedIncomingSources_(ss){
  var empty={values:[],formulas:[]};
  var rows=gmergedBuildIncoming_(gmergedSnapshot_(ss.getSheetByName('Leads')),gmergedSnapshot_(ss.getSheetByName('Chat_Leads')),empty,true);
  var headers=['id','name','contact','email','temperature','source','stage','budget','employment','financing','salaryRange','civilStatus','location','property','agent','lastContact','notes','dpPaid','dpProgress','createdAt','created_time','ad_id','ad_name','adset_id','adset_name','campaign_id','campaign_name','form_id','form_name','is_organic','platform','what_is_your_full_name?','what_is_your_phone_number?','what_is_your_email_address?','what_is_your_preffered_monthly_budget?👇👇👇','inbox_url','lead_status','full_name','phone_number','Company Name (Chat)','Job Title (Chat)','Source Sheet','Lead Source Page','followUpDate','createRequestId'];
  var mapped=rows.map(function(row){var r={};getCanonicalHeaders(headers).forEach(function(h,i){r[h]=row[i];});r.id=String(r.id).trim();return r;});
  var messages=gmergedSnapshot_(ss.getSheetByName('Page_Message_Leads'));
  if(messages.values.length){
    var messageHeaders=getCanonicalHeaders(gmergedHeaders_(messages));
    var idCol=messageHeaders.indexOf('id'),nameCol=messageHeaders.indexOf('name');
    if(idCol<0||nameCol<0)throw new Error('Page_Message_Leads needs id and name columns.');
    // A manual edit may fire while the user is still typing. Do not import or
    // ledger incomplete rows, so adding the missing name later can import them.
    messages.values=[messages.values[0]].concat(messages.values.slice(1).filter(function(row){
      return String(row[idCol]||'').trim()!==''&&String(row[nameCol]||'').trim()!=='';
    }));
  }
  gmergedRecords_(messages,'Page_Message_Leads').forEach(function(r){
    r.sourcesheet='Page_Message_Leads';
    if(!String(r.temperature||'').trim())r.temperature='Cold';
    if(!String(r.stage||'').trim())r.stage='Inquiry Stage';
    if(!String(r.source||'').trim())r.source='Facebook Messenger';
    mapped.push(r);
  });
  gmergedLandingPageIncoming_(ss).records.forEach(function(r){mapped.push(r);});
  return mapped;
}

// Import only reviewed, complete rows from the landing-page mirror. TEST and
// INCOMPLETE rows stay in Landing_Page_Leads for cleanup and never enter CRM.
function gmergedLandingPageIncoming_(ss){
  var sheet=ss.getSheetByName('Landing_Page_Leads');
  if(!sheet||sheet.getLastRow()<2)return {records:[],counts:{mirrorRows:0,ready:0,test:0,incomplete:0,other:0}};
  var snapshot=gmergedSnapshot_(sheet),rows=gmergedRecords_(snapshot,'Landing_Page_Leads');
  var counts={mirrorRows:rows.length,ready:0,test:0,incomplete:0,other:0},records=[];
  rows.forEach(function(r){
    // getCanonicalHeaders() normalizes unknown headers to lowercase keys.
    var status=String(r.queuestatus||r.queueStatus||'').trim().toUpperCase();
    if(status==='TEST'){counts.test++;return;}
    if(status==='INCOMPLETE'||!String(r.name||'').trim()||
       (!String(r.contact||'').trim()&&!String(r.email||'').trim())){counts.incomplete++;return;}
    if(status!=='MIRROR_ONLY'){counts.other++;return;}
    var incoming=Object.assign({},r);
    incoming.id=String(r.id||'').trim();
    incoming.sourcesheet='Landing_Page_Leads';
    incoming.source='Landing Page';
    incoming.temperature=String(r.temperature||'').trim()||'Cold';
    incoming.stage=String(r.stage||'').trim()||'Inquiry Stage';
    incoming.leadSourcePage=String(r.leadSourcePage||'').trim()||'Landing Page';
    incoming.originalAgent=String(r.originalAgent||r.agent||'').trim();
    incoming.createRequestId='landing-page-import:'+String(r.createRequestId||r.id);
    delete incoming.queuestatus;
    delete incoming.queueStatus;
    delete incoming.primaryid;
    delete incoming.primaryId;
    delete incoming.sourcerow;
    delete incoming.sourceRow;
    counts.ready++;
    records.push(incoming);
  });
  return {records:records,counts:counts};
}

// Read-only check before connecting current mirror rows to the CRM.
function previewLandingPageLeadsToGMerged(){
  gmergedRequireOperator_();gmergedRequirePrimary_();
  var ss=SpreadsheetApp.openById(GMERGED_BOOK_),landing=gmergedLandingPageIncoming_(ss);
  var dest=gmergedRecords_(gmergedSnapshot_(ss.getSheetByName('GMerged_Leads')),'GMerged_Leads');
  var state=ss.getSheetByName(GMERGED_IMPORT_STATE_);
  if(!state)throw new Error('Primary store/import ledger missing.');
  var ledger=state.getDataRange().getValues().slice(1).filter(function(r){return r[0];});
  var plan=gmergedPlanImports_(dest,landing.records,ledger);
  var result={ok:true,mode:'READ ONLY - PREVIEW',source:'Landing_Page_Leads',
    mirrorRows:landing.counts.mirrorRows,eligibleRows:landing.counts.ready,
    testRowsSkipped:landing.counts.test,incompleteRowsSkipped:landing.counts.incomplete,
    otherStatusRowsSkipped:landing.counts.other,readyToImport:plan.append.length,
    alreadyImportedOrTracked:landing.records.length-plan.append.length};
  Logger.log(JSON.stringify(result));return result;
}

// One-time/manual initial import; limits this run to landing-page rows only.
function syncLandingPageLeadsToGMerged(){
  gmergedRequireOperator_();gmergedRequirePrimary_();
  var lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    var ss=SpreadsheetApp.openById(GMERGED_BOOK_),dest=ss.getSheetByName('GMerged_Leads');
    var state=ss.getSheetByName(GMERGED_IMPORT_STATE_);
    if(!dest||!state)throw new Error('Primary store/import ledger missing.');
    var snapshot=gmergedSnapshot_(dest),records=gmergedRecords_(snapshot,'GMerged_Leads');
    var headers=gmergedHeaders_(snapshot),canonical=getCanonicalHeaders(headers);
    var landing=gmergedLandingPageIncoming_(ss);
    var ledger=state.getDataRange().getValues().slice(1).filter(function(r){return r[0];});
    var plan=gmergedPlanImports_(records,landing.records,ledger);
    gmergedCapacity_(dest,dest.getLastRow()+plan.append.length,headers.length);
    if(plan.append.length)gmergedWrite_(dest.getRange(dest.getLastRow()+1,1,plan.append.length,headers.length),
      gmergedRows_({records:plan.append,canonical:canonical}));
    gmergedCapacity_(state,plan.ledger.length+1,2);
    if(plan.ledger.length)gmergedWrite_(state.getRange(2,1,plan.ledger.length,2),plan.ledger);
    if(plan.append.length&&typeof invalidateLeadsCache_==='function')invalidateLeadsCache_();
    SpreadsheetApp.flush();
    gmergedInstallPrimaryTrigger_();
    var result={ok:true,source:'Landing_Page_Leads',appended:plan.append.length,
      eligibleRows:landing.counts.ready,testRowsSkipped:landing.counts.test,
      incompleteRowsSkipped:landing.counts.incomplete,otherStatusRowsSkipped:landing.counts.other,
      alreadyImportedOrTracked:landing.records.length-plan.append.length,
      totalLeads:dest.getLastRow()-1,ongoingSyncTriggerInstalled:true};
    Logger.log(JSON.stringify(result));return result;
  }finally{lock.releaseLock();}
}
function gmergedImportKey_(r){return JSON.stringify([String(r.sourcesheet||''),String(r.id)]);}
// Import only new identities. Existing CRM rows, including edits and clears, are authoritative.
// Keeping the ledger entry after a CRM deletion prevents resurrection by the next sync.
function gmergedPlanImports_(records,incoming,ledger){
  var ids=Object.create(null),requests=Object.create(null),known=Object.create(null),append=[],saved=ledger.map(function(r){return r.slice();});
  records.forEach(function(r){if(ids[r.id])throw new Error('Duplicate primary ID '+r.id);ids[r.id]=r;if(r.createRequestId)requests[String(r.createRequestId)]=r;});
  ledger.forEach(function(r){known[String(r[0])]=true;});
  incoming.forEach(function(r){
    var key=gmergedImportKey_(r);if(known[key])return;
    var existing=r.createRequestId&&requests[String(r.createRequestId)]||ids[r.id];
    // A stable Messenger retry identity survives edited names/contact/email in the CRM.
    var sameMessenger=existing&&/^messenger-import:messenger-\d+-\d+$/.test(String(r.createRequestId||''))&&String(existing.createRequestId)===String(r.createRequestId);
    if(existing&&!sameMessenger&&!gmergedSameCustomer_(existing,r))throw new Error('Source ID collision '+r.id+'. Nothing imported; resolve the conflicting customer first.');
    if(!existing){append.push(r);ids[r.id]=r;if(r.createRequestId)requests[String(r.createRequestId)]=r;}
    saved.push([key,existing?existing.id:r.id]);known[key]=true;
  });
  return {append:append,ledger:saved};
}
function gmergedMigrationPlan_(ss){
  var dest=gmergedSnapshot_(ss.getSheetByName('GMerged_Leads')),empty={values:[],formulas:[]};
  if(!dest.values.length)throw new Error('GMerged_Leads must contain the cleaned lead table before migration.');
  // The cleaned destination is authoritative. Never rebuild it from legacy rows.
  var plan=gmergedPrimaryPlan_(dest,empty,empty),ids=Object.create(null),requests=Object.create(null),known=Object.create(null);
  plan.records.forEach(function(r){ids[r.id]=r;if(r.createRequestId)requests[String(r.createRequestId)]=r;});
  plan.ledger=[];plan.skippedExistingSources=0;
  // Baseline all existing source identities, even ones deliberately omitted from GMerged.
  // Only identities arriving AFTER this baseline can be imported by the five-minute job.
  gmergedIncomingSources_(ss).forEach(function(r){
    // Existing landing-page mirror rows are imported by the first normal sync
    // after migration, while TEST/INCOMPLETE rows remain excluded.
    if(String(r.sourcesheet||'')==='Landing_Page_Leads')return;
    var key=gmergedImportKey_(r);if(known[key])return;known[key]=true;
    var current=r.createRequestId&&requests[String(r.createRequestId)]||ids[r.id];
    plan.ledger.push([key,current?current.id:'']);if(!current)plan.skippedExistingSources++;
  });
  return plan;
}
// Editor-only preview, no writes or emails.
function previewGMergedPrimaryMigration(){
  gmergedRequireOperator_();
  var plan=gmergedMigrationPlan_(SpreadsheetApp.openById(GMERGED_BOOK_));
  var result={ok:true,rows:plan.records.length,columns:plan.headers.length,startingData:'GMerged_Leads only',existingSourceRowsNotImported:plan.skippedExistingSources,idsUnchanged:true};Logger.log(JSON.stringify(result));return result;
}
function gmergedCapacity_(sheet,rows,cols){
  if(rows>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),rows-sheet.getMaxRows());
  if(cols>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),cols-sheet.getMaxColumns());
}
function gmergedRows_(plan){return plan.records.map(function(r){return plan.canonical.map(function(h){return r[h]===undefined?'':r[h];});});}
function gmergedInstallPrimaryTrigger_(){
  if(!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='syncGMergedLeads';}))ScriptApp.newTrigger('syncGMergedLeads').timeBased().everyMinutes(5).create();
}
function gmergedMigrationResult_(result){Logger.log(JSON.stringify(result));return result;}
function migrateGMergedToPrimary(){
  gmergedRequireOperator_();
  var lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    var props=PropertiesService.getScriptProperties(),ss=SpreadsheetApp.openById(GMERGED_BOOK_);
    if(props.getProperty(GMERGED_PRIMARY_FLAG_)===GMERGED_BOOK_)return gmergedMigrationResult_({ok:true,alreadyMigrated:true});
    var plan=gmergedMigrationPlan_(ss); // Validate everything before writing anything.
    var dest=ss.getSheetByName('GMerged_Leads'),backupName='GMerged_Primary_Backup',backupFlag='gmerged-primary-backup-v1';
    if(props.getProperty(backupFlag)!==GMERGED_BOOK_){
      // One value-only backup, without cloning legacy formulas/formatting four times.
      // Finish this phase in its own execution to reduce Sheets timeout pressure.
      var original=dest.getDataRange().getValues(),backup=ss.getSheetByName(backupName)||ss.insertSheet(backupName);
      gmergedCapacity_(backup,original.length,original[0].length);
      gmergedWrite_(backup.getRange(1,1,original.length,original[0].length),original);
      SpreadsheetApp.flush();props.setProperty(backupFlag,GMERGED_BOOK_);
      return gmergedMigrationResult_({ok:false,phase:'backup-complete',needsAnotherRun:true,backup:backupName,message:'Backup complete. Run migrateGMergedToPrimary again to activate. CRM remains blocked.'});
    }
    if(!ss.getSheetByName(backupName))throw new Error('Migration backup is missing. Restore it before retrying.');
    gmergedCapacity_(dest,plan.records.length+1,plan.headers.length);
    // Keep cleaned rows untouched. Only normalize/extend the header row.
    gmergedWrite_(dest.getRange(1,1,1,plan.headers.length),[plan.headers]);
    dest.setFrozenRows(1);
    var state=ss.getSheetByName(GMERGED_IMPORT_STATE_)||ss.insertSheet(GMERGED_IMPORT_STATE_);
    gmergedCapacity_(state,plan.ledger.length+1,2);state.getDataRange().clearContent();
    gmergedWrite_(state.getRange(1,1,1,2),[['sourceKey','primaryId']]);
    if(plan.ledger.length)gmergedWrite_(state.getRange(2,1,plan.ledger.length,2),plan.ledger);state.hideSheet();
    dest.getRange('A1').setNote('Primary CRM lead store. CRM and Messenger write here. The source sync imports NEW identities only; edits and deletions here are authoritative. Merged_Leads and Page_Message_Leads are legacy archives.');
    SpreadsheetApp.flush();gmergedInstallPrimaryTrigger_();props.setProperty(GMERGED_PRIMARY_FLAG_,GMERGED_BOOK_);
    if(typeof REQ_!=='undefined'){REQ_.leadsSheet=null;REQ_.leadHdr=null;}
    return gmergedMigrationResult_({ok:true,phase:'complete',rows:plan.records.length,columns:plan.headers.length,backup:backupName});
  }finally{lock.releaseLock();}
}
function installGMergedLeadsSync(){gmergedRequireOperator_();gmergedRequirePrimary_();gmergedInstallPrimaryTrigger_();return syncGMergedLeads();}
// Optional fast path for complete manual source rows; five-minute sync remains a retry.
function installPageMessageLeadSync(){
  gmergedRequireOperator_();gmergedRequirePrimary_();gmergedInstallPrimaryTrigger_();
  if(!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='pageMessageLeadsOnEdit';}))
    ScriptApp.newTrigger('pageMessageLeadsOnEdit').forSpreadsheet(GMERGED_BOOK_).onEdit().create();
  return syncGMergedLeads();
}
function pageMessageLeadsOnEdit(e){
  if(!e||!e.range||!e.source||e.source.getId()!==GMERGED_BOOK_)return;
  if(e.range.getSheet().getName()!=='Page_Message_Leads'||e.range.getLastRow()<2)return;
  return syncGMergedLeads();
}
function syncGMergedLeads(){
  gmergedRequirePrimary_();var lock=LockService.getScriptLock();if(!lock.tryLock(25000))return {ok:false,reason:'busy'};
  try{
    var ss=SpreadsheetApp.openById(GMERGED_BOOK_),dest=getLeadsSheet_(),state=ss.getSheetByName(GMERGED_IMPORT_STATE_);
    if(!dest||!state)throw new Error('Primary store/import ledger missing. Restore the migration backup before proceeding.');
    var snapshot=gmergedSnapshot_(dest),records=gmergedRecords_(snapshot,'GMerged_Leads'),headers=gmergedHeaders_(snapshot),canonical=getCanonicalHeaders(headers);
    var plan=gmergedPlanImports_(records,gmergedIncomingSources_(ss),state.getDataRange().getValues().slice(1).filter(function(r){return r[0];}));
    gmergedCapacity_(dest,dest.getLastRow()+plan.append.length,headers.length);
    if(plan.append.length)gmergedWrite_(dest.getRange(dest.getLastRow()+1,1,plan.append.length,headers.length),gmergedRows_({records:plan.append,canonical:canonical}));
    gmergedCapacity_(state,plan.ledger.length+1,2);
    if(plan.ledger.length)gmergedWrite_(state.getRange(2,1,plan.ledger.length,2),plan.ledger);
    if(plan.append.length&&typeof invalidateLeadsCache_==='function')invalidateLeadsCache_();
    SpreadsheetApp.flush();return {ok:true,appended:plan.append.length,updatedCells:0,rows:dest.getLastRow()-1};
  }finally{lock.releaseLock();}
}

function crm3InspectLandingPageQueueStatus() {
  var ss = SpreadsheetApp.openById(GMERGED_BOOK_);
  var sheet = ss.getSheetByName('Landing_Page_Leads');

  if (!sheet) {
    throw new Error('Landing_Page_Leads sheet not found.');
  }

  var values = sheet.getDataRange().getDisplayValues();

  if (values.length < 2) {
    Logger.log(JSON.stringify({message: 'No data rows found.'}));
    return;
  }

  var headers = values[0].map(function(header) {
    return String(header || '').trim();
  });

  var statusColumn = headers.findIndex(function(header) {
    return header.toLowerCase().replace(/[^a-z0-9]/g, '') === 'queuestatus';
  });

  if (statusColumn < 0) {
    Logger.log(JSON.stringify({headers: headers}));
    throw new Error('queueStatus column not found. Check the logged headers.');
  }

  var counts = {};

  for (var row = 1; row < values.length; row++) {
    var status = String(values[row][statusColumn] || '').trim() || '(blank)';
    counts[status] = (counts[status] || 0) + 1;
  }

  Logger.log(JSON.stringify({
    statusHeader: headers[statusColumn],
    statusCounts: counts
  }));
}

function baselineExistingLandingPageRows() {
  gmergedRequireOperator_();
  gmergedRequirePrimary_();

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    var ss = SpreadsheetApp.openById(GMERGED_BOOK_);
    var landingSheet = ss.getSheetByName('Landing_Page_Leads');
    var stateSheet = ss.getSheetByName(GMERGED_IMPORT_STATE_);

    if (!landingSheet || !stateSheet) {
      throw new Error('Landing_Page_Leads or the import ledger is missing.');
    }

    var rows = gmergedRecords_(
      gmergedSnapshot_(landingSheet),
      'Landing_Page_Leads'
    );

    var ledgerRows = stateSheet.getDataRange().getValues();
    var known = Object.create(null);

    ledgerRows.slice(1).forEach(function(row) {
      if (row[0]) known[String(row[0])] = true;
    });

    var entries = [];

    rows.forEach(function(row) {
      row.sourcesheet = 'Landing_Page_Leads';
      var key = gmergedImportKey_(row);

      if (!known[key]) {
        entries.push([key, '']);
        known[key] = true;
      }
    });

    if (entries.length) {
      gmergedCapacity_(
        stateSheet,
        stateSheet.getLastRow() + entries.length,
        2
      );

      gmergedWrite_(
        stateSheet.getRange(
          stateSheet.getLastRow() + 1,
          1,
          entries.length,
          2
        ),
        entries
      );
    }

    SpreadsheetApp.flush();

    Logger.log(JSON.stringify({
      baselinedRows: rows.length,
      newLedgerEntries: entries.length,
      message: 'Existing landing-page rows marked as already handled; CRM leads were not changed.'
    }));
  } finally {
    lock.releaseLock();
  }
}
