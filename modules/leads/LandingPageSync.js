/**
 * @module Leads
 * Apps Script reference helper for syncing Landing_Page_Leads into GMerged_Leads.
 * Dependencies: Landing_Page_Leads, GMerged_Leads
 */
//LandingPageSync.gs
// LANDING PAGE MIRROR ONLY. Replace the entire LandingPageSync.gs file with this code.
// Never reads/writes GMerged_Leads. Never writes to agent source files.
var CRM3_LPM_BOOK_ = '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU';
var CRM3_LPM_TARGET_ = 'Landing_Page_Leads';
var CRM3_LPM_BACKUP_ = '_Landing_Page_Mirror_Backup';
function crm3LPMSources_() {
  return [
    ['Annalyn Salting Violenta, Manny Alberto Violenta','1kyic8J-NQgELsIAa-6FkkvKDSozItBTPsLJ1fr_yhqM',0,'Home Partners PH'],
    ['Cynthia Mabilin Martin','1aEsiR0VJHryOHOLT1UZq8E84Fxe6Na2ISFVWFfhJAB4',0,'MPF Landing Page'],
    ['Erwin Gonzales Baguioan','1Q0-GKGzJMYRbnjQBp2q8td-CEtIja8zZxxl9D0AvMXA',1779396597,'Ang Probinsyanong Ahente'],
    ['Leniza Flores Pasion','10Bt-9yRAEZjV4USCBierXme1gunNKr6UYPutoLlj5-4',814308140,'Tahanan Natin - Inquiries'],
    ['Leniza Flores Pasion','10Bt-9yRAEZjV4USCBierXme1gunNKr6UYPutoLlj5-4',1077759421,'Tahanan Natin - Consultations'],
    ['Perlita Santiago Go','1Na8R_-7DVuwuA_606m3AzbJnuLZ8ztt_iGqlEBvO_Ko',0,'Pearl Go Leads'],
    ['Sheila Mae Fontelo Fajutagana','1VPn3ftShWB-J3e_bb7QqNnYGegRp_ZJJ89N6O3TXLKY',1393720946,'Sheila - Landing Page']
  ].map(function(s){return {agent:s[0],book:s[1],gid:s[2],label:s[3]};});
}
// Retain the previous staging column layout; queueStatus now means MIRROR_ONLY / TEST / INCOMPLETE.
function crm3LPMHeaders_() {
  return ['id','name','contact','email','temperature','source','stage','budget','location','property','agent','notes','createdAt','sourcesheet','leadSourcePage','createRequestId','stageEnteredAt','originalAgent','queueStatus','primaryId','sourceRow'];
}
function crm3LPMText_(v){return v===null||v===undefined?'':String(v).trim();}
function crm3LPMHeader_(v){return crm3LPMText_(v).toLowerCase().replace(/[^a-z0-9]/g,'');}
function crm3LPMValue_(v){return v instanceof Date?v.toISOString():crm3LPMText_(v);}
function crm3LPMHash_(v){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');}
function crm3LPMCell_(v){return typeof v==='string'&&/^[=+@-]/.test(v)?"'"+v:v;}
function crm3LPMPick_(headers,row,names){
  for(var i=0;i<names.length;i++){var j=headers.indexOf(crm3LPMHeader_(names[i]));if(j>=0&&crm3LPMText_(row[j]))return row[j];}return '';
}
function crm3LPMCheckHeaders_(raw,label){
  var headers=raw.map(crm3LPMHeader_);
  var aliases=['name','fullname','firstname','lastname','phone','mobile','mobilenumber','email','emailaddress','leadid','id','timestamp','createdat','submittedat','time'];
  aliases.forEach(function(h){if(headers.filter(function(x){return x===h;}).length>1)throw new Error(label+': duplicate identity/contact header '+h);});
  if(!headers.some(function(h){return ['name','fullname','firstname'].indexOf(h)>=0;})||!headers.some(function(h){return ['email','emailaddress','phone','mobile','mobilenumber'].indexOf(h)>=0;})||!headers.some(function(h){return ['leadid','id','timestamp','createdat','submittedat','time'].indexOf(h)>=0;}))throw new Error(label+': missing buyer headers. Mirror unchanged.');
  return headers;
}
function crm3LPMMap_(source,rawHeaders,row,sourceRow,occurrences){
  var headers=rawHeaders.map(crm3LPMHeader_);
  function pick(names){return crm3LPMPick_(headers,row,names);}
  var name=crm3LPMText_(pick(['Full Name','Name']));
  if(!name)name=[pick(['First Name']),pick(['Last Name'])].map(crm3LPMText_).filter(Boolean).join(' ');
  var email=crm3LPMText_(pick(['Email','Email Address'])),phone=crm3LPMText_(pick(['Phone','Mobile','Mobile Number']));
  var sourceId=crm3LPMText_(pick(['Lead ID','ID'])),stamp=crm3LPMValue_(pick(['Timestamp','Created At','Submitted At','Time']));
  // Preserve test and incomplete submissions so cleanup can be done in the source.
  var identity=sourceId?['id',sourceId]:['submission',stamp,name.toLowerCase(),email.toLowerCase(),phone];
  if(!sourceId&&!stamp)identity=['content',rawHeaders.map(function(h,c){return [h,crm3LPMValue_(row[c])];})];
  var hash=crm3LPMHash_(JSON.stringify([source.book,source.gid,identity]));
  var ordinal=(occurrences[hash]||0)+1;occurrences[hash]=ordinal;
  if(sourceId&&ordinal>1)throw new Error(source.label+': duplicate source Lead ID '+sourceId+'. Mirror unchanged.');
  // Keep identical submissions as separate rows, not merged by buyer/contact.
  var key='landing-mirror:'+hash+':'+ordinal;
  var explicit=/^(yes|true|1)$/i.test(crm3LPMText_(pick(['Test Record'])))||/^(test|testing|demo)(\b|[_-])/i.test(name)||/@(example\.(com|org|net)|test\.com)$/i.test(email);
  var state=explicit?'TEST':!name||(!email&&!phone)?'INCOMPLETE':'MIRROR_ONLY';
  var details=rawHeaders.map(function(h,c){return crm3LPMText_(h)&&crm3LPMText_(row[c])?String(h)+': '+crm3LPMValue_(row[c]):'';}).filter(Boolean).join('\n');
  var url='https://docs.google.com/spreadsheets/d/'+source.book+'/edit#gid='+source.gid;
  var notes='Mirror only - not connected to CRM leads\nSource: '+url+'\nSource row: '+sourceRow+'\n'+details;
  if(notes.length>45000)throw new Error(source.label+' row '+sourceRow+': notes exceed safe cell size. Mirror unchanged.');
  var record={id:'LPM-'+hash+(ordinal>1?'-'+ordinal:''),name:name,contact:phone,email:email,temperature:'',source:'Landing Page',stage:'',budget:crm3LPMValue_(pick(['Budget'])),location:crm3LPMValue_(pick(['Location','Preferred Location','Preferred Area'])),property:crm3LPMValue_(pick(['Property','Property Type','Property Types','Property Interest'])),agent:source.agent,notes:notes,createdAt:stamp,sourcesheet:'LandingPage:'+source.book+':'+source.gid,leadSourcePage:source.label,createRequestId:key,stageEnteredAt:'',originalAgent:source.agent,queueStatus:state,primaryId:'',sourceRow:sourceRow};
  return crm3LPMHeaders_().map(function(h){return record[h]===undefined?'':record[h];});
}
function crm3LPMReadAll_(){
  var cache={},rows=[],summary=[];
  crm3LPMSources_().forEach(function(source){
    var book=cache[source.book]||(cache[source.book]=SpreadsheetApp.openById(source.book));
    var sheet=book.getSheets().filter(function(s){return s.getSheetId()===source.gid;})[0];
    if(!sheet)throw new Error(source.label+': source tab missing. Mirror unchanged.');
    var last=sheet.getLastRow(),cols=sheet.getLastColumn();
    if(last>10000||cols>100)throw new Error(source.label+': source exceeds configured limits. Mirror unchanged.');
    if(!last||!cols)throw new Error(source.label+': header row missing. Mirror unchanged.');
    var data=sheet.getRange(1,1,last,cols).getValues();crm3LPMCheckHeaders_(data[0],source.label);
    var counts={source:source.label,tab:sheet.getName(),rows:0,test:0,incomplete:0},seen=Object.create(null);
    data.slice(1).forEach(function(row,i){
      if(!row.some(function(v){return crm3LPMText_(v)!=='';}))return;
      if(row.some(function(v){return /^#(REF!|N\/A|VALUE!|ERROR!|DIV\/0!|NAME\?|NUM!|SPILL!|CALC!|LOADING)/.test(crm3LPMText_(v));}))throw new Error(source.label+' row '+(i+2)+': spreadsheet error. Mirror unchanged.');
      var mapped=crm3LPMMap_(source,data[0],row,i+2,seen);rows.push(mapped);counts.rows++;
      if(mapped[18]==='TEST')counts.test++;if(mapped[18]==='INCOMPLETE')counts.incomplete++;
    });summary.push(counts);
  });return {rows:rows,summary:summary};
}
function crm3LPMEnsureCapacity_(sheet,rows,cols){if(rows>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),rows-sheet.getMaxRows());if(cols>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),cols-sheet.getMaxColumns());}
function crm3LPMCurrent_(ss){
  var sheet=ss.getSheetByName(CRM3_LPM_TARGET_),headers=crm3LPMHeaders_();
  if(!sheet||!sheet.getLastRow())return {sheet:sheet,values:[headers],rows:0};
  var values=sheet.getDataRange().getValues();
  if(values[0].length!==headers.length||values[0].join('|')!==headers.join('|'))throw new Error('Landing_Page_Leads column layout changed. Mirror unchanged.');
  return {sheet:sheet,values:values,rows:values.length-1};
}
function crm3LPMPlan_(old,incoming){
  // Rebuild the dedicated mirror only. Whole-table snapshot also reconciles edits where source has no immutable IDs.
  var values=[crm3LPMHeaders_()].concat(incoming.rows),same=JSON.stringify(old.values)===JSON.stringify(values);
  return {values:values,changed:!same,report:{ok:true,mode:'MIRROR ONLY',destination:CRM3_LPM_TARGET_,previousRows:old.rows,mirroredRows:incoming.rows.length,writtenToGMerged:0,changed:!same,sources:incoming.summary}};
}
function crm3PreviewLandingPageImport(){
  gmergedRequireOperator_();var incoming=crm3LPMReadAll_(),ss=SpreadsheetApp.openById(CRM3_LPM_BOOK_),plan=crm3LPMPlan_(crm3LPMCurrent_(ss),incoming);
  plan.report.mode='READ ONLY - MIRROR PREVIEW';Logger.log(JSON.stringify(plan.report));return plan.report;
}
function crm3SyncLandingPageLeads(){gmergedRequireOperator_();return crm3LPMRun_();}
// Keep the old timer name so an existing installation uses the new mirror-only logic.
function crm3LandingPageTimer_(){return crm3LPMRun_();}
function crm3LPMRun_(){
  // Every source must read and validate successfully BEFORE the destination can be modified.
  var incoming=crm3LPMReadAll_(),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    var ss=SpreadsheetApp.openById(CRM3_LPM_BOOK_),old=crm3LPMCurrent_(ss),plan=crm3LPMPlan_(old,incoming);
    if(!plan.changed&&old.sheet){Logger.log(JSON.stringify(plan.report));return plan.report;}
    // One rolling recovery copy of the destination BEFORE the last changed sync. No source copies.
    if(old.sheet&&old.sheet.getLastRow()){
      var backup=ss.getSheetByName(CRM3_LPM_BACKUP_)||ss.insertSheet(CRM3_LPM_BACKUP_);
      crm3LPMEnsureCapacity_(backup,Math.max(backup.getLastRow(),old.values.length),crm3LPMHeaders_().length);
      backup.clearContents();backup.getRange(1,1,old.values.length,crm3LPMHeaders_().length).setValues(old.values.map(function(row){return row.map(crm3LPMCell_);}));backup.hideSheet();SpreadsheetApp.flush();
    }
    var sheet=old.sheet||ss.insertSheet(CRM3_LPM_TARGET_),count=Math.max(sheet.getLastRow(),plan.values.length);
    crm3LPMEnsureCapacity_(sheet,count,crm3LPMHeaders_().length);
    // One write replaces the snapshot AND blanks obsolete trailing rows, including a fully emptied source.
    var values=plan.values.map(function(row){return row.map(crm3LPMCell_);});
    while(values.length<count)values.push(crm3LPMHeaders_().map(function(){return '';}));
    sheet.getRange(1,1,count,crm3LPMHeaders_().length).setValues(values);sheet.setFrozenRows(1);SpreadsheetApp.flush();
    Logger.log(JSON.stringify(plan.report));return plan.report;
  }finally{lock.releaseLock();}
}
function crm3InstallLandingPageSync(){
  gmergedRequireOperator_();crm3PreviewLandingPageImport();
  if(!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='crm3LandingPageTimer_';}))ScriptApp.newTrigger('crm3LandingPageTimer_').timeBased().everyMinutes(5).create();
  Logger.log('Mirror timer installed: agent sources -> Landing_Page_Leads only, every 5 minutes.');
}
function crm3StopLandingPageSync(){
  gmergedRequireOperator_();ScriptApp.getProjectTriggers().forEach(function(t){if(t.getHandlerFunction()==='crm3LandingPageTimer_')ScriptApp.deleteTrigger(t);});Logger.log('Landing mirror timer stopped. Data preserved.');
}
// Explicitly disabled legacy connection entry points. Do not call any GMerged import functions here.
function crm3PreviewStagedLandingConnection(){throw new Error('GMerged connection disabled. Landing mirror only.');}
function crm3ConnectStagedLandingLeads(){throw new Error('GMerged connection disabled. Landing mirror only.');}

function crm3LandingPageOneMinuteSync_() {
  if (PropertiesService.getScriptProperties().getProperty('PAUSE_LP_SYNC') === '1') {
    Logger.log('Landing sync paused.');
    return;
  }
  var mirror = crm3LPMRun_();
  var crm = syncGMergedLeads();

  Logger.log(JSON.stringify({
    mirror: mirror,
    crm: crm
  }));

  return {mirror: mirror, crm: crm};
}

function installCrm3LandingPageOneMinuteSync() {
  gmergedRequireOperator_();
  gmergedRequirePrimary_();

  // Remove only triggers owned by the account running this installer.
  var oldHandlers = {
    crm3LandingPageTimer_: true,
    syncGMergedLeads: true,
    crm3LandingPageOneMinuteSync_: true
  };

  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (oldHandlers[trigger.getHandlerFunction()]) {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('crm3LandingPageOneMinuteSync_')
    .timeBased()
    .everyMinutes(1)
    .create();

  Logger.log('One-minute landing page and CRM sync installed.');
}

function pauseLandingSync() {
  PropertiesService.getScriptProperties().setProperty('PAUSE_LP_SYNC', '1');
}
function resumeLandingSync() {
  PropertiesService.getScriptProperties().deleteProperty('PAUSE_LP_SYNC');
}