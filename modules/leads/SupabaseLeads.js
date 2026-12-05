/**
 * @module Leads
 * Apps Script reference helper for paginated Unassigned leads & fast dashboard queries.
 * Dependencies: Supabase rpc/crm_unassigned_page
 */
/** Phase 1: copy CRM leads to Supabase; existing CRM/email paths stay operational. */
/** Temporary editor-only setup. Remove this function after running successfully. */
function configureSupabase() {
  var url = 'PASTE_YOUR_SUPABASE_URL';
  var key = 'PASTE_YOUR_SERVICE_ROLE_KEY';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
      !key || key.indexOf('PASTE_') === 0) {
    throw new Error('Replace both Supabase placeholders before running.');
  }
  PropertiesService.getScriptProperties().setProperties({
    SUPABASE_URL: url,
    SUPABASE_SERVICE_KEY: key
  }, false);
  console.log('Supabase properties saved. Remove configureSupabase from the source now.');
}

function sbLeadRequest_(method, path, body, includeCount, returnRows) {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('SUPABASE_URL') || '').replace(/\/$/, '');
  var key = props.getProperty('SUPABASE_SERVICE_KEY');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key) {
    throw new Error('Set valid SUPABASE_URL and SUPABASE_SERVICE_KEY Script Properties.');
  }
  var options = {method:method, muteHttpExceptions:true, headers:{apikey:key,
    Authorization:'Bearer ' + key, Prefer:'resolution=merge-duplicates,return=minimal'}};
  if (key.indexOf('sb_secret_') === 0) delete options.headers.Authorization;
  if (includeCount) options.headers.Prefer='count=exact';
  if (returnRows) options.headers.Prefer='return=representation';
  if (body !== undefined) { options.contentType='application/json'; options.payload=JSON.stringify(body); }
  var response = UrlFetchApp.fetch(url + '/rest/v1/' + path, options);
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    // Do not log response bodies containing lead data or credentials.
    throw new Error('Supabase lead request failed (HTTP ' + response.getResponseCode() + ').');
  }
  var parsed=response.getContentText() ? JSON.parse(response.getContentText()) : null;
  if(includeCount) {
    var responseHeaders=response.getAllHeaders(), range='';
    Object.keys(responseHeaders).forEach(function(h){if(h.toLowerCase()==='content-range')range=String(responseHeaders[h]);});
    var total=Number(range.split('/')[1]);
    return {data:parsed,total:isFinite(total)?total:null};
  }
  return parsed;
}

/** Run in the editor. Validates all IDs before uploading; safe to retry. */
function syncCrmLeadsToSupabase() {
  gmergedRequireOperator_();
  return sbSyncCrmLeads_();
}

function sbSyncCrmLeads_() {
  if (sbLeadsEnabled_()) throw new Error('Sheet copy is disabled after Supabase activation to protect CRM edits.');
  var lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) return {ok:false,reason:'CRM busy; retry next run'};
  try {
    var values=getLeadsSheet_().getDataRange().getValues(), headers=values.shift();
    var ids=Object.create(null), requests=Object.create(null), rows=[];
    var idCol=headers.indexOf('id'), requestCol=headers.indexOf('createRequestId');
    if(idCol<0) throw new Error('GMerged_Leads id header missing.');
    values.forEach(function(row,index){
      if(row.every(function(v){return v==='' || v===null;})) return;
      var id=String(row[idCol] || '').trim();
      if(!id || ids[id]) throw new Error('Missing or duplicate lead ID at row '+(index+2)+'. Import stopped.');
      ids[id]=true;
      var request=requestCol<0?'':String(row[requestCol] || '');
      if(request && requests[request]) throw new Error('Duplicate createRequestId at row '+(index+2)+'. Import stopped.');
      if(request) requests[request]=true;
      var record={};
      headers.forEach(function(h,i){record[String(h)]=row[i] instanceof Date ? row[i].toISOString() : String(row[i]==null?'':row[i]);});
      record.id=id; rows.push(record);
    });
    for(var start=0;start<rows.length;start+=100){
      sbLeadRequest_('post','crm_leads?on_conflict=id',rows.slice(start,start+100));
    }
    var result={ok:true,uploaded:rows.length,mode:'Sheets to Supabase copy; CRM still uses Sheets'};
    console.log(JSON.stringify(result)); return result;
  } finally {lock.releaseLock();}
}

function sbLeadsEnabled_() {
  return PropertiesService.getScriptProperties().getProperty('CRM_LEADS_STORE') === 'supabase';
}

/** Single-lead claim: session identity is authoritative; conditional update wins once. */
function claimLeadForSession(token, leadId) {
  var lock=LockService.getScriptLock(), locked=false;
  try {
    var user=postSession_(token);
    if(user.admin)throw new Error('Only an agent can claim a lead.');
    var owner=String(getAgentNameByEmail_(user.email)||'').trim();
    if(!normalizeOwner_(owner))throw new Error('Your agent account has no name.');
    leadId=String(leadId||'').trim();if(!leadId)throw new Error('Lead ID is required.');
    if(!sbLeadsEnabled_())return manualTransferLead(user.email,leadId,'__SELF__',false);
    if(!lock.tryLock(5000))throw new Error('Another CRM save is running. Please retry in a moment.');
    locked=true;
    var path='crm_leads?id=eq.'+encodeURIComponent(leadId);
    var records=sbLeadRequest_('get',path+'&limit=1');
    if(!records.length)throw new Error('Lead not found.');
    var record=records[0], hs=Object.keys(record);
    var lead=rowToLead_(getCanonicalHeaders(hs),hs.map(function(h){return record[h];}));
    var current=normalizeOwner_(lead.agent);
    if(current&&current!==normalizeOwner_(owner))throw new Error('This lead has already been assigned to another agent.');
    if(!current&&!unassignedLeadVisibility_(user.email,false)(lead))throw new Error('This lead belongs to a Page not assigned to you.');
    var original=String(record.originalAgent||'').trim()||getFirstAgentFromHistory_(leadId)||owner;
    if(!current){
      // Preserve the same "newest first" behavior as the Sheets store:
      // a successful claim is stamped with its claim time, so it returns at
      // the top after a refresh as well as immediately in the browser.
      var claimStamp=new Date().toISOString();
      var ownerMatch=record.agent == null ? '&agent=is.null' : '&agent=eq.'+encodeURIComponent(record.agent||'');
      var saved=sbLeadRequest_('patch',path+ownerMatch,{agent:owner,originalAgent:original,createdAt:claimStamp},false,true);
      if(!saved||saved.length!==1)throw new Error('The lead changed while claiming. Refresh before retrying.');
      invalidateLeadsCache_();
      // A completed database claim must not be reported as failed by an audit error.
      try {
        logAssignmentHistory_(leadId,lead.name,'CLAIM',lead.agent||'Unassigned',owner,user.email);
        var audit=addLeadActivity(user.email,leadId,'Other','Lead Claim — assigned to '+owner+'.');
        if(!audit.ok)lead.claimAuditWarning=audit.error;
      } catch(auditError){lead.claimAuditWarning='Claim saved; activity log could not be updated.';}
    }
    lead.agent=owner;lead.originalAgent=original;
    if(typeof claimStamp!=='undefined')lead.createdAt=claimStamp;
    return {ok:true,leadId:leadId,toAgent:owner,originalAgent:original,lead:lead,warning:lead.claimAuditWarning||''};
  } catch(e){return {ok:false,error:String(e.message||e)};}
  finally {if(locked)lock.releaseLock();}
}

function getUnassignedPageForSession(token, options) {
  var started=Date.now();
  var timings={},mark=started;
  function timing(name){var now=Date.now();timings[name]=now-mark;mark=now;}
  try {
    var user=postSession_(token);
    timing('accountCheckMs');
    if(!sbLeadsEnabled_()) return {ok:true,legacy:true};
    options=options||{};
    var page=Math.max(1,Math.min(100000,Math.floor(Number(options.page)||1)));
    var stages=null, stage=String(options.stage||'');
    if(stage){
      stages=Object.keys(SALES_FUNNEL_STAGE_MAP_).filter(function(raw){
        return (raw==='closed lost'?'Closed Lost':getSalesFunnelStage_(raw))===stage;
      });
      if(stage==='Inquiry Stage')stages.push('');
      if(stage==='Unknown') throw new Error('Select a recognized stage for Unassigned leads.');
    }
    var pages=user.admin?[]:postPages_().map(function(p){return {
      id:String(p.id),name:String(p.name||''),allowed:(p.agentEmails||[]).some(function(email){return String(email).trim().toLowerCase()===user.email;})
    };});
    timing('prepareAndPageAccessMs');
    var data=sbLeadRequest_('post','rpc/crm_unassigned_page',{
      p_admin:user.admin,p_pages:pages,p_offset:(page-1)*30,
      p_search:String(options.search||'').slice(0,500),p_source:String(options.source||''),
      p_temperature:String(options.temperature||''),p_source_page:String(options.sourcePage||''),
      p_stages:stages,p_followup_ids:Array.isArray(options.followupIds)?options.followupIds.map(String):null
    });
    timing('supabaseMs');
    if(data.databaseMs!==undefined)timings.databaseMs=Number(data.databaseMs);
    var leads=(data.leads||[]).map(function(record){
      var hs=Object.keys(record);return rowToLead_(getCanonicalHeaders(hs),hs.map(function(h){return record[h];}));
    });
    // Defense in depth: never send an assigned/invisible lead to the browser.
    var visible=unassignedLeadVisibility_(user.email,user.admin);
    if(leads.some(function(l){return normalizeOwner_(l.agent)||!visible(l);}))throw new Error('Unassigned visibility verification failed.');
    timing('mappingAndVisibilityMs');
    console.log('Unassigned timing '+JSON.stringify(timings));
    return {ok:true,data:leads,total:Number(data.total)||0,page:page,elapsedMs:Date.now()-started,timings:timings};
  } catch(e){return {ok:false,error:String(e.message||e)};}
}

function sbGetUnassignedLeads_() {
  var cache=CacheService.getScriptCache(), version=cache.get('sb:unassigned:version');
  if(!version){version=Utilities.getUuid();cache.put('sb:unassigned:version',version,21600);}
  var prefix='sb:unassigned:'+version+':';
  try {
    var chunks=Number(cache.get(prefix+'meta'));
    if(chunks>0){
      var keys=Array.from({length:chunks},function(_,i){return prefix+i;}), parts=cache.getAll(keys);
      if(keys.every(function(k){return !!parts[k];}))return {ok:true,data:JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(keys.map(function(k){return parts[k];}).join('')))).getDataAsString()),cached:true};
    }
  } catch(ignore) {}
  var leads=[], headers=null, canonical=null;
  var first=sbLeadRequest_('get','rpc/crm_unassigned_leads?limit=1000&offset=0',undefined,true);
  function collect(records) {
    records.forEach(function(record){
      if(!headers) {
        headers=Object.keys(record).filter(function(h){return h!=='db_created_at'&&h!=='db_updated_at';});
        canonical=getCanonicalHeaders(headers);
      }
      leads.push(rowToLead_(canonical,headers.map(function(h){return record[h];})));
    });
  }
  collect(first.data);
  if(first.total!==null && first.total>1000) {
    var props=PropertiesService.getScriptProperties(), base=String(props.getProperty('SUPABASE_URL')).replace(/\/$/,''), key=props.getProperty('SUPABASE_SERVICE_KEY');
    var requests=[];
    for(var offset=1000;offset<first.total;offset+=1000) {
      var auth={apikey:key};if(key.indexOf('sb_secret_')!==0)auth.Authorization='Bearer '+key;
      requests.push({url:base+'/rest/v1/rpc/crm_unassigned_leads?limit=1000&offset='+offset,method:'get',headers:auth,muteHttpExceptions:true});
    }
    for(var start=0;start<requests.length;start+=8) {
      UrlFetchApp.fetchAll(requests.slice(start,start+8)).forEach(function(response){
        if(response.getResponseCode()<200||response.getResponseCode()>=300)throw new Error('Unassigned page request failed (HTTP '+response.getResponseCode()+').');
        collect(JSON.parse(response.getContentText()));
      });
    }
  } else if(first.total===null && first.data.length===1000) {
    for(var next=1000;;next+=1000){var page=sbLeadRequest_('get','rpc/crm_unassigned_leads?limit=1000&offset='+next);collect(page);if(page.length<1000)break;}
  }
  try {
    var packed=Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(leads))).getBytes()), put={};
    var count=Math.ceil(packed.length/90000);
    for(var c=0;c<count;c++)put[prefix+c]=packed.slice(c*90000,(c+1)*90000);
    put[prefix+'meta']=String(count); cache.putAll(put,60);
  } catch(ignore) {}
  return {ok:true,data:leads};
}

/** Dashboard returns aggregates and eight recent leads, never the full lead table. */
function getFastDashboardForSession(token) {
  try {
    var email=calendarAgent_(token), role=calendarSessionRole_(token);
    var admin=role==='admin';
    if(admin ? !isAdmin_(email) : role!=='agent'||!isAgent_(email)) throw new Error('Not authorized.');
    if(!sbLeadsEnabled_()) return {ok:true,legacy:true};
    var owner=admin?null:normalizeOwner_(getAgentNameByEmail_(email));
    if(!admin&&!owner) throw new Error('Your agent account has no name.');
    var summary=sbLeadRequest_('post','rpc/crm_dashboard_summary',{p_agent:owner});
    var visible=unassignedLeadVisibility_(email,admin), count=0;
    (summary.unassigned||[]).forEach(function(group){
      if(group.page_id) group.createRequestId='messenger-import:messenger-'+group.page_id+'-0';
      if(visible(group)) count+=Number(group.count);
    });
    delete summary.unassigned; summary.unassignedCount=count;
    return {ok:true,data:summary};
  } catch(e) {return {ok:false,error:String(e.message||e)};}
}

// Keep the existing row-based business rules, permissions and email lookups.
// This facade implements only the lead-range operations used by the CRM.
function sbLeadStore_() {
  if (REQ_.supabaseLeads) return REQ_.supabaseLeads;
  var headers = ['id','name','contact','email','temperature','source','stage','budget','employment','financing','salaryRange','civilStatus','location','property','agent','lastContact','notes','dpPaid','dpProgress','createdAt','created_time','ad_id','ad_name','adset_id','adset_name','campaign_id','campaign_name','form_id','form_name','is_organic','platform','what_is_your_full_name?','what_is_your_phone_number?','what_is_your_email_address?','what_is_your_preffered_monthly_budget?👇👇👇','inbox_url','lead_status','full_name','phone_number','Company Name (Chat)','Job Title (Chat)','Source Sheet','Lead Source Page','followUpDate','createRequestId','stageEnteredAt','originalAgent'];
  var data = null;
  function load() {
    if (data) return;
    data = [headers.slice()];
    for (var offset=0;;offset+=1000) {
      var records=sbLeadRequest_('get','crm_leads?select=*&order=db_created_at.asc,id.asc&limit=1000&offset='+offset);
      records.forEach(function(record){data.push(headers.map(function(h){return record[h]==null?'':record[h];}));});
      if(records.length<1000) break;
    }
  }
  function record(row) {
    var result={}; headers.forEach(function(h,i){result[h]=row[i]==null?'':String(row[i]);}); return result;
  }
  function range(r,c,n,m) {
    if(typeof r!=='number') {
      var match=String(r).match(/^([A-Z]+)(\d+)$/);
      if(!match) throw new Error('Unsupported database lead range: '+r);
      c=0; match[1].split('').forEach(function(ch){c=c*26+ch.charCodeAt(0)-64;}); r=Number(match[2]);
    }
    n=n||1; m=m||1;
    var result={
      getValues:function(){load();return Array.from({length:n},function(_,i){return Array.from({length:m},function(_,j){var v=data[r+i-1] && data[r+i-1][c+j-1];return v==null?'':v;});});},
      getDisplayValues:function(){return result.getValues().map(function(row){return row.map(String);});},
      getValue:function(){return result.getValues()[0][0];},
      getFormula:function(){return '';},
      getFormulas:function(){return Array.from({length:n},function(){return Array(m).fill('');});},
      setValue:function(v){return result.setValues([[v]]);},
      setValues:function(values){
        load();
        if(r<2 || c<1 || c+m-1>headers.length || values.length!==n || values.some(function(v){return v.length!==m;})) throw new Error('Invalid database lead write.');
        for(var i=0;i<n;i++) {
          var pos=r+i-1, old=data[pos], next=old ? old.slice() : Array(headers.length).fill('');
          for(var j=0;j<m;j++) next[c+j-1]=values[i][j]==null?'':String(values[i][j]);
          if(!next[0]) throw new Error('Lead ID required.');
          if(old) {
            if(next[0]!==old[0]) throw new Error('Lead IDs cannot be changed after migration.');
            var patch={}; for(var k=0;k<m;k++) patch[headers[c+k-1]]=next[c+k-1];
            sbLeadRequest_('patch','crm_leads?id=eq.'+encodeURIComponent(old[0]),patch);
          } else sbLeadRequest_('post','crm_leads',record(next));
          data[pos]=next;
        }
        invalidateLeadsCache_(); return result;
      },
      setNumberFormat:function(){return result;}
    }; return result;
  }
  var store={
    getName:function(){return 'GMerged_Leads';},
    getLastColumn:function(){return headers.length;},
    getMaxColumns:function(){return headers.length;},
    getLastRow:function(){load();return data.length;},
    getMaxRows:function(){load();return data.length;},
    getRange:range,
    getDataRange:function(){load();return range(1,1,data.length,headers.length);},
    appendRow:function(row){load();return range(data.length+1,1,1,headers.length).setValues([row]);},
    deleteRow:function(row){load();if(row<2||!data[row-1])throw new Error('Lead not found.');sbLeadRequest_('delete','crm_leads?id=eq.'+encodeURIComponent(data[row-1][0]));data.splice(row-1,1);invalidateLeadsCache_();},
    insertRowsAfter:function(){return store;},
    insertColumnsAfter:function(){throw new Error('Database lead schema changes require a SQL migration.');}
  };
  REQ_.supabaseLeads=store; return store;
}

/** Run manually only after deploying all companion changes. No emails sent. */
function activateSupabaseLeads() {
  gmergedRequireOperator_();
  var lock=LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var props=PropertiesService.getScriptProperties();
    if(sbLeadsEnabled_()) return {ok:true,alreadyEnabled:true};
    // Final copy catches edits made since the initial import. No nested lock.
    var sheet=getSpreadsheet().getSheetByName('GMerged_Leads');
    var values=sheet.getDataRange().getValues(), headers=values.shift();
    var seen=Object.create(null), requests=Object.create(null), rows=[];
    values.forEach(function(row,i){
      if(row.every(function(v){return v===''||v===null;}))return;
      var record={}; headers.forEach(function(h,c){record[h]=row[c] instanceof Date?row[c].toISOString():String(row[c]==null?'':row[c]);});
      record.id=String(record.id||'').trim();
      if(!record.id||seen[record.id])throw new Error('Missing/duplicate lead ID at row '+(i+2));
      if(record.createRequestId&&requests[record.createRequestId])throw new Error('Duplicate request ID at row '+(i+2));
      seen[record.id]=true;if(record.createRequestId)requests[record.createRequestId]=true;rows.push(record);
    });
    for(var start=0;start<rows.length;start+=100)sbLeadRequest_('post','crm_leads?on_conflict=id',rows.slice(start,start+100));
    REQ_.supabaseLeads=null;
    var actual=sbLeadStore_().getDataRange().getValues();
    var actualHeaders=actual.shift(), remote=Object.create(null);
    actual.forEach(function(r){remote[r[0]]=r;});
    rows.forEach(function(record){
      var stored=remote[record.id];
      if(!stored||actualHeaders.some(function(h,c){return String(stored[c])!==String(record[h]==null?'':record[h]);}))throw new Error('Supabase verification failed. CRM remains on Sheets.');
    });
    if(actual.length!==rows.length)throw new Error('Supabase contains extra leads. Review before activation.');
    props.setProperty('CRM_LEADS_STORE','supabase');
    ScriptApp.getProjectTriggers().forEach(function(trigger){
      if(trigger.getHandlerFunction()==='sbSyncCrmLeads_') ScriptApp.deleteTrigger(trigger);
    });
    var hasImport=ScriptApp.getProjectTriggers().some(function(trigger){
      return ['syncGMergedLeads','crm3LandingPageOneMinuteSync_'].indexOf(trigger.getHandlerFunction())>=0;
    });
    if(!hasImport) ScriptApp.newTrigger('syncGMergedLeads').timeBased().everyMinutes(5).create();
    REQ_.leadsSheet=null;REQ_.leadHdr=null;invalidateLeadsCache_();
    console.log(JSON.stringify({ok:true,store:'supabase',verified:rows.length}));
    return {ok:true,store:'supabase',verified:rows.length};
  } finally {lock.releaseLock();}
}

/** Optional scheduled copy. Installs only this module's trigger. */
function installSupabaseLeadCopy() {
  gmergedRequireOperator_();
  var result=sbSyncCrmLeads_();
  if(!result.ok) throw new Error(result.reason);
  if(!ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='sbSyncCrmLeads_';})) {
    ScriptApp.newTrigger('sbSyncCrmLeads_').timeBased().everyMinutes(5).create();
  }
  return result;
}

/**
 * One-way safety rollback from the Supabase lead store to GMerged_Leads.
 *
 * Run this manually from the Apps Script editor while the CRM is quiet. It
 * copies the current Supabase records, makes a timestamped in-spreadsheet
 * backup, verifies every imported lead ID, and only then changes the active
 * store to Google Sheets. It deliberately leaves the Supabase project and
 * credentials intact so that the database remains a recovery copy.
 */
function rollbackSupabaseLeadsToSheets() {
  gmergedRequireOperator_();
  var lock=LockService.getScriptLock(), locked=false;
  try {
    if(!sbLeadsEnabled_()) {
      return {ok:true,alreadyUsingSheets:true,message:'CRM_LEADS_STORE is already set to Sheets.'};
    }
    lock.waitLock(30000); locked=true;

    var ss=getSpreadsheet(), sheet=ss.getSheetByName(SHEET_MERGED_LEADS);
    if(!sheet) throw new Error('GMerged_Leads sheet not found. Rollback stopped.');

    // Keep a recoverable copy before touching the live sheet. This is a
    // Spreadsheet copy, so formulas, formatting, and old rows are preserved.
    var stamp=Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyyMMdd-HHmmss');
    var backupName=sbRollbackSheetName_(ss,'GMerged_Leads_Backup_'+stamp);
    var backup=sheet.copyTo(ss); backup.setName(backupName);

    // The table schema originated from this sheet, but retain both header
    // sets in case a column was added while Supabase was active.
    var existingWidth=sheet.getLastColumn();
    var existingHeaders=existingWidth?sheet.getRange(1,1,1,existingWidth).getValues()[0]:[];
    var remoteHeaders=null, targetHeaders=null, remoteByCanonical=null;
    var imported=0, ids=Object.create(null), offset=0, pageSize=500;

    // Fetch and write in small pages. The ScriptLock prevents all CRM writes
    // that use the lead-store paths from changing Supabase during the snapshot.
    for(;;) {
      var records=sbLeadRequest_('get','crm_leads?select=*&order=db_created_at.asc,id.asc&limit='+pageSize+'&offset='+offset);
      if(!Array.isArray(records)) throw new Error('Supabase returned an invalid leads page. Rollback stopped.');
      if(records.length) {
        if(!remoteHeaders) {
          remoteHeaders=Object.keys(records[0]).filter(function(h){return h!=='db_created_at'&&h!=='db_updated_at';});
          targetHeaders=sbRollbackHeaders_(existingHeaders,remoteHeaders);
          remoteByCanonical=sbRollbackCanonicalMap_(remoteHeaders);
          if(targetHeaders.map(sbRollbackCanonical_).indexOf('id')<0) throw new Error('No ID column is available for the Sheets rollback.');

          if(sheet.getMaxColumns()<targetHeaders.length) {
            sheet.insertColumnsAfter(sheet.getMaxColumns(),targetHeaders.length-sheet.getMaxColumns());
          }
          sheet.clearContents();
          sheet.getRange(1,1,1,targetHeaders.length).setValues([targetHeaders]);
        }

        var values=records.map(function(record){
          var id=String(record.id==null?'':record.id).trim();
          if(!id) throw new Error('Supabase returned a lead without an ID. Rollback stopped.');
          if(ids[id]) throw new Error('Supabase returned duplicate lead ID '+id+'. Rollback stopped.');
          ids[id]=true;
          return targetHeaders.map(function(header){return sbRollbackValue_(record,header,remoteByCanonical);});
        });
        var firstRow=imported+2, needed=firstRow+values.length-1-sheet.getMaxRows();
        if(needed>0) sheet.insertRowsAfter(sheet.getMaxRows(),needed);
        sheet.getRange(firstRow,1,values.length,targetHeaders.length).setValues(values);
        imported+=values.length;
      }
      if(records.length<pageSize) break;
      offset+=records.length;
    }

    // An empty database is valid, but still retain the prior sheet headers.
    if(!targetHeaders) {
      targetHeaders=existingHeaders.filter(function(h){return String(h||'').trim()!=='';});
      if(!targetHeaders.length) throw new Error('Neither Supabase nor GMerged_Leads has headers. Rollback stopped.');
      sheet.clearContents();
      sheet.getRange(1,1,1,targetHeaders.length).setValues([targetHeaders]);
    }

    SpreadsheetApp.flush();
    var verifyHeaders=sheet.getRange(1,1,1,targetHeaders.length).getValues()[0];
    var idColumn=verifyHeaders.map(sbRollbackCanonical_).indexOf('id');
    var saved=imported?sheet.getRange(2,1,imported,targetHeaders.length).getValues():[];
    var savedIds=Object.create(null);
    saved.forEach(function(row,index){
      var id=String(row[idColumn]==null?'':row[idColumn]).trim();
      if(!id || savedIds[id]) throw new Error('Sheets verification failed at row '+(index+2)+'. CRM remains on Supabase.');
      savedIds[id]=true;
    });
    if(saved.length!==imported || Object.keys(savedIds).length!==Object.keys(ids).length ||
      Object.keys(ids).some(function(id){return !savedIds[id];})) {
      throw new Error('Sheets verification failed: imported lead IDs do not match Supabase. CRM remains on Supabase.');
    }

    var props=PropertiesService.getScriptProperties();
    props.setProperties({
      CRM_LEADS_STORE:'sheets',
      CRM_LEADS_ROLLBACK_AT:new Date().toISOString(),
      CRM_LEADS_ROLLBACK_BACKUP:backupName
    },false);
    ScriptApp.getProjectTriggers().forEach(function(trigger){
      if(trigger.getHandlerFunction()==='sbSyncCrmLeads_') ScriptApp.deleteTrigger(trigger);
    });
    REQ_.leadsSheet=null; REQ_.leadHdr=null; REQ_.supabaseLeads=null;
    invalidateLeadsCache_();
    SpreadsheetApp.flush();
    return {ok:true,store:'sheets',imported:imported,backupSheet:backupName,
      message:'Verified '+imported+' lead IDs and switched CRM reads and writes to GMerged_Leads.'};
  } catch(e) {
    return {ok:false,error:String(e.message||e),message:'CRM remains on Supabase. The backup sheet, if created, was not deleted.'};
  } finally {
    if(locked) { try { lock.releaseLock(); } catch(ignore) {} }
  }
}

function sbRollbackCanonical_(header) {
  return String(header==null?'':header).toLowerCase().replace(/[^a-z0-9]/g,'');
}

function sbRollbackHeaders_(existing, remote) {
  var out=[], seen=Object.create(null);
  existing.concat(remote).forEach(function(header){
    header=String(header==null?'':header).trim();
    if(!header) return;
    var key=sbRollbackCanonical_(header);
    if(!key || seen[key]) return;
    seen[key]=true; out.push(header);
  });
  return out;
}

function sbRollbackCanonicalMap_(headers) {
  var out=Object.create(null);
  headers.forEach(function(header){
    var key=sbRollbackCanonical_(header);
    if(key && out[key]===undefined) out[key]=header;
  });
  return out;
}

function sbRollbackValue_(record, header, remoteByCanonical) {
  var key=Object.prototype.hasOwnProperty.call(record,header)?header:remoteByCanonical[sbRollbackCanonical_(header)];
  var value=key===undefined?'':record[key];
  return value===null||value===undefined?'':value;
}

function sbRollbackSheetName_(ss, preferred) {
  var base=String(preferred).slice(0,99), name=base, suffix=1;
  while(ss.getSheetByName(name)) {
    suffix++;
    name=base.slice(0,99-String(suffix).length-1)+'_'+suffix;
  }
  return name;
}
