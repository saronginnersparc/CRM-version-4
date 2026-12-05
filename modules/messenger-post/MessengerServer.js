/**
 * @module Messenger & Post
 * Apps Script reference server logic for Messenger Inbox.
 * Dependencies: Meta Graph API, GMerged_Leads
 */
//MessengerServer.gs
//
function inboxPage_(token,id) {
  var user=postSession_(token),page=postAllowedPages_(user).filter(function(p){return p.id===String(id);})[0];
  if(!page)throw new Error('This Page is not assigned to your account.');
  // Existing Messenger overrides remain valid; new Pages reuse Manage Pages credentials.
  var secret=PropertiesService.getScriptProperties().getProperty('messenger-token:'+page.id)||page.accessToken;
  if(!secret)throw new Error('Ask an admin to connect this Page in Post → Manage Pages.');
  return {id:page.id,name:page.name,version:page.version,accessToken:secret};
}
// The Node relay carries the original body/signature; verify again here.
function doPost(e) {
  try {
    var envelope=JSON.parse(e.postData.contents);
    if(envelope&&envelope.action&&typeof handleBuyerPortalBridgePost_==='function')return handleBuyerPortalBridgePost_(e);
    if(envelope.type==='botcake-contact')return inboxBotcakeResponse_(envelope);
    var secret=PropertiesService.getScriptProperties().getProperty('MESSENGER_APP_SECRET');
    if(!secret||typeof envelope.raw!=='string'||envelope.raw.length>1000000)throw new Error('Invalid webhook.');
    var signature='sha256='+Utilities.computeHmacSha256Signature(envelope.raw,secret,Utilities.Charset.UTF_8).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');
    var supplied=String(envelope.signature||''),diff=signature.length^supplied.length;
    for(var i=0;i<signature.length;i++)diff|=signature.charCodeAt(i)^(supplied.charCodeAt(i)||0);
    if(diff)throw new Error('Invalid signature.');
    var body=JSON.parse(envelope.raw);
    if(body.object!=='page')throw new Error('Invalid object.');
    var props=PropertiesService.getScriptProperties(),cache=CacheService.getScriptCache();
    (body.entry||[]).forEach(function(entry){var id=String(entry.id||'');if(/^\d+$/.test(id)&&props.getProperty(POST_PAGE_PREFIX_+id)){inboxInbound_(entry);cache.put('inbox-revision:'+id,Utilities.getUuid(),21600);}});
    return ContentService.createTextOutput('EVENT_RECEIVED');
  }catch(ignore){return ContentService.createTextOutput('REJECTED');}
}
// Separate authenticated contact route; never treat Botcake requests as Meta events.
function inboxBotcakeResponse_(envelope) {
  var result;
  try {
    result = inboxBotcakeContact_(envelope);
  } catch (error) {
    var message = String(error.message || '');
    var reason = 'other';

    if (error.messengerRejected) {
      reason = 'facebook_access';
    } else if (/migration is not complete/i.test(message)) {
      reason = 'migration_required';
    } else if (/column|Contact columns missing/i.test(message)) {
      reason = 'sheet_columns';
    } else if (/duplicate|collision/i.test(message)) {
      reason = 'duplicate_identity';
    } else if (/permission|authorized|access denied/i.test(message)) {
      reason = 'permissions';
    } else if (/lock|timed out/i.test(message)) {
      reason = 'timeout';
    }

    console.error('Botcake contact sync: ' + message);
    result = {
      ok: false,
      error: 'contact_sync_failed_v2_' + reason
    };
  }

  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}
function inboxBotcakeContact_(envelope){
  var props=PropertiesService.getScriptProperties(),secret=props.getProperty('BOTCAKE_SYNC_KEY');
  if(!secret||secret.length<32||typeof envelope.raw!=='string'||envelope.raw.length>16000)return {ok:false,error:'unauthorized'};
  var expected='sha256='+Utilities.computeHmacSha256Signature(envelope.raw,secret,Utilities.Charset.UTF_8).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');
  var signature=String(envelope.signature||''),diff=expected.length^signature.length;
  for(var i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^(signature.charCodeAt(i)||0);
  if(diff)return {ok:false,error:'unauthorized'};
  var body=JSON.parse(envelope.raw),age=Date.now()-body.received_at;
  if(body.object!=='botcake_contact'||typeof body.received_at!=='number'||!isFinite(age)||age< -30000||age>300000)return {ok:false,error:'expired_request'};
  var pageId=typeof body.page_id==='string'?body.page_id.trim():'',psid=typeof body.psid==='string'?body.psid.trim():'';
  if(!/^\d{1,30}$/.test(pageId)||!/^\d{1,30}$/.test(psid))return {ok:false,error:'invalid_identity'};
  var allowed=String(props.getProperty('BOTCAKE_ALLOWED_PAGE_IDS')||'').split(',').map(function(v){return v.trim();});
  var saved=props.getProperty(POST_PAGE_PREFIX_+pageId);
  if(allowed.indexOf(pageId)<0||!saved)return {ok:false,error:'page_not_allowed'};
  var page=JSON.parse(saved);if(String(page.id)!==pageId)return {ok:false,error:'page_not_allowed'};
  function value(field,max){
    if(body[field]===undefined||body[field]===null)return '';
    if(typeof body[field]!=='string')throw new Error('Invalid contact value');
    var text=body[field].trim();
    if(text.length>max||/[\x00-\x1f\x7f]/.test(text)||/\{\{|\}\}/.test(text))throw new Error('Unresolved or invalid contact value');
    return text;
  }
  var email=value('email',254),phone=value('phone',40),name=value('name',200);
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return {ok:false,error:'invalid_email'};
  if(phone&&(!/^\+?[0-9 ()\-.]+$/.test(phone)||phone.replace(/\D/g,'').length<7||phone.replace(/\D/g,'').length>15))return {ok:false,error:'invalid_phone'};
  if(!email&&!phone)return {ok:true,updatedFields:[],skippedFields:[],reason:'no_contact_values'};
  var customer={id:psid,name:name||'Facebook customer'},existing=inboxFindLead_(page,customer);
  if(!existing){
    // Validate a real Page conversation before creating a previously unknown lead.
    page.accessToken=props.getProperty('messenger-token:'+pageId)||page.accessToken;
    var threads=inboxGraph_(page,pageId+'/conversations?platform=messenger&user_id='+encodeURIComponent(psid)+'&fields=id,participants&limit=10');
    var participant=null,conversation='';
    (threads.data||[]).some(function(thread){
      var people=thread.participants&&thread.participants.data||[];
      participant=people.filter(function(p){return String(p.id)===psid;})[0];
      if(!participant)return false;conversation=String(thread.id||'');return true;
    });
    if(!participant)return {ok:false,error:'customer_not_found'};
    customer.name=participant.name||customer.name;inboxEnsureLead_(page,customer,conversation);
  }else inboxEnsureLead_(page,customer,'');
  var lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
    existing=inboxFindLead_(page,customer);if(!existing)return {ok:false,error:'lead_not_found'};
    var archive=inboxFindLeadInSheet_(getSpreadsheet().getSheetByName(PAGE_MESSAGE_SHEET_),page,customer);
    // Validate both schemas before contact writes. Never accept ownership/stage fields.
    [existing,archive].forEach(function(record){if(!record||record.hdr.canonical.indexOf('email')<0||record.hdr.canonical.indexOf('contact')<0)throw new Error('Contact columns missing');});
    var updated=[],skipped=[];
    [['email',email],['contact',phone]].forEach(function(pair){
      if(!pair[1])return;
      [archive,existing].forEach(function(record){
        var col=record.hdr.canonical.indexOf(pair[0]),old=String(record.found.row[col]||'').trim();
        // Fill blanks only. Preserve agent-entered contact information and all clears on blank input.
        if(!old){
          var range=record.sheet.getRange(record.found.rowNum,col+1);range.setNumberFormat('@');range.setValue(pair[1]);
          if(record===existing)updated.push(pair[0]);
        }else if(record===existing&&old!==pair[1])skipped.push(pair[0]);
      });
    });
    SpreadsheetApp.flush();
    CacheService.getScriptCache().put('inbox-revision:'+pageId,Utilities.getUuid(),21600);
    return {ok:true,leadId:existing.lead.id,updatedFields:updated,skippedFields:skipped};
  }finally{lock.releaseLock();}
}
function getMessengerRevision(token,id){try{inboxPage_(token,id);return {ok:true,revision:CacheService.getScriptCache().get('inbox-revision:'+id)||''};}catch(e){return {ok:false,error:e.message};}}
function inboxSafeGraphDetail_(message,secret){
  var detail=String(message||'');
  if(secret)detail=detail.split(String(secret)).join('[redacted]');
  return detail.replace(/https?:\/\/[^\s<>"']+/gi,'[URL removed]')
    .replace(/Bearer\s+\S+/gi,'Bearer [redacted]')
    .replace(/((?:access_token|appsecret_proof|client_secret|authorization)["']?\s*[:=]\s*["']?)[^\s,"'&}]+/gi,'$1[redacted]')
    .replace(/[A-Za-z0-9_\-]{80,}/g,'[redacted]')
    .replace(/[\x00-\x1f\x7f]/g,' ').slice(0,600);
}
function inboxGraph_(page,path,payload) {
  var options={headers:{Authorization:'Bearer '+page.accessToken},muteHttpExceptions:true};
  if(payload){options.method='post';options.contentType='application/json';options.payload=JSON.stringify(payload);}
  var response=UrlFetchApp.fetch('https://graph.facebook.com/'+page.version+'/'+path,options),body;
  try{body=JSON.parse(response.getContentText());}catch(e){throw new Error('Unreadable Messenger response. Refresh before retrying.');}
  if(response.getResponseCode()>=300||body.error){var rejected=new Error('Messenger rejected this request'+(body.error?' (code '+Number(body.error.code)+')':'')+'. Check token, messaging permissions and App Review access.');rejected.messengerRejected=true;rejected.graphDetail=inboxSafeGraphDetail_(body.error&&body.error.message,page.accessToken);throw rejected;}
  return body;
}
function getMessengerWorkspace(token) {
  try{var user=postSession_(token);return {ok:true,admin:user.admin,pages:postAllowedPages_(user).map(function(p){return {id:p.id,name:p.name};})};}catch(e){return {ok:false,error:e.message};}
}
function saveMessengerToken(token,id,secret) {
  try{
    var user=postSession_(token);if(!user.admin)throw new Error('Only admins can connect Messenger.');
    var page=postAllowedPages_(user).filter(function(p){return p.id===String(id);})[0];
    if(!page||typeof secret!=='string'||!secret.trim()||secret.length>4096)throw new Error('Select a Page and enter its Messenger Page token.');
    var connection={version:page.version,accessToken:secret.trim()};
    if(String(inboxGraph_(connection,'me?fields=id').id)!==page.id)throw new Error('Token belongs to a different Page.');
    inboxGraph_(connection,page.id+'/conversations?platform=messenger&limit=1&fields=id');
    PropertiesService.getScriptProperties().setProperty('messenger-token:'+page.id,secret.trim());return {ok:true};
  }catch(e){return {ok:false,error:e.message};}
}
function inboxCursor_(value){value=String(value||'');if(value.length>2048)throw new Error('Invalid cursor.');return value?'&after='+encodeURIComponent(value):'';}
// The lead row is the authority for ownership, including later admin transfers.
function inboxLeadKey_(page,customer){
  var key='messenger-'+page.id+'-'+String(customer.id);
  if(!/^messenger-\d+-\d+$/.test(key)||key.length>100)throw new Error('Invalid Messenger customer identity.');
  return key;
}
var PAGE_MESSAGE_SHEET_ = 'Page_Message_Leads';
// Read headers independently for the source and primary sheets.
function inboxLeadHeaders_(sheet){
  var raw=sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
  return {raw:raw,canonical:getCanonicalHeaders(raw),lastCol:raw.length};
}
function inboxFindLeadInSheet_(sheet,page,customer){
  if(!sheet)return null;
  var hdr=inboxLeadHeaders_(sheet),col=hdr.canonical.indexOf('createRequestId'),key='messenger-import:'+inboxLeadKey_(page,customer);
  if(col>=0&&sheet.getLastRow()>1){var rows=sheet.getRange(2,1,sheet.getLastRow()-1,hdr.lastCol).getValues();
    for(var i=0;i<rows.length;i++)if(String(rows[i][col])===key)return {sheet:sheet,hdr:hdr,found:{rowNum:i+2,row:rows[i]},lead:rowToLead_(hdr.canonical,rows[i])};
  }
  return null;
}
function inboxFindLead_(page,customer){
  // CRM and Messenger share the same authoritative owner, including transfers.
  return inboxFindLeadInSheet_(getLeadsSheet_(),page,customer);
}
// Called under the script lock; new Messenger leads now go directly to the CRM.
function inboxMessageSheet_(){
  var sheet=getLeadsSheet_();
  if(!sheet)throw new Error('GMerged_Leads is missing. Run migrateGMergedToPrimary first.');
  return sheet;
}

function inboxLeadData_(page,customer,conversation){
  var key=inboxLeadKey_(page,customer),now=new Date().toISOString();
  return {
    id:'PM-'+page.id+'-'+customer.id,
    name:String(customer.name||'Facebook customer').replace(/^[=+@-]/,"'"+'$&'),agent:'',email:'',
    source:'Facebook Messenger',leadSourcePage:String(page.name||'').replace(/^[=+@-]/,"'"+'$&'),
    stage:'Inquiry Stage',temperature:'Cold',createRequestId:'messenger-import:'+key,
    createdAt:now.split('T')[0],lastContact:now.split('T')[0],stageEnteredAt:now,
    sourcesheet:PAGE_MESSAGE_SHEET_,platform:'messenger',
    notes:'Messenger Page ID: '+page.id+'\nMessenger customer ID: '+customer.id+'\nConversation: '+String(conversation||'')
  };
}
// Called under the shared script lock. Source snapshots never receive CRM edits.
function inboxArchiveEntries_(page,entries){
  var ss=getSpreadsheet(),sheet=ss.getSheetByName(PAGE_MESSAGE_SHEET_);
  var primary=getLeadsSheet_(),required=inboxLeadHeaders_(primary).raw;
  if(!sheet)sheet=ss.insertSheet(PAGE_MESSAGE_SHEET_);
  if(!sheet.getLastRow()){
    if(sheet.getMaxColumns()<required.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),required.length-sheet.getMaxColumns());
    sheet.getRange(1,1,1,required.length).setValues([required]);
  }
  var hdr=inboxLeadHeaders_(sheet),requiredCanonical=getCanonicalHeaders(required);
  var missing=required.filter(function(h,i){return hdr.canonical.indexOf(requiredCanonical[i])<0;});
  if(missing.length){
    var all=hdr.raw.concat(missing);
    if(sheet.getMaxColumns()<all.length)sheet.insertColumnsAfter(sheet.getMaxColumns(),all.length-sheet.getMaxColumns());
    sheet.getRange(1,1,1,all.length).setValues([all]);hdr=inboxLeadHeaders_(sheet);
  }
  var index=Object.create(null),idCol=hdr.canonical.indexOf('id'),requestCol=hdr.canonical.indexOf('createRequestId');
  if(sheet.getLastRow()>1)sheet.getRange(2,1,sheet.getLastRow()-1,hdr.lastCol).getValues().forEach(function(row){
    var data=rowToLead_(hdr.canonical,row),key=String(row[requestCol]||'');
    if(key){if(index[key])throw new Error('Duplicate Messenger source identity. Resolve Page_Message_Leads duplicates.');index[key]=data;}
    var id=String(row[idCol]||'');if(id)index['id:'+id]=data;
  });
  var append=[];
  entries.forEach(function(entry){
    var data=inboxLeadData_(page,entry.customer,entry.conversation&&entry.conversation.id||''),key=data.createRequestId;
    if(index[key])return;
    if(index['id:'+data.id])throw new Error('Messenger source ID collision. Resolve Page_Message_Leads identity.');
    index[key]=data;index['id:'+data.id]=data;append.push(buildRowFromData(hdr.raw,data));
  });
  if(append.length){
    var start=sheet.getLastRow()+1,needed=start+append.length-1-sheet.getMaxRows();
    if(needed>0)sheet.insertRowsAfter(sheet.getMaxRows(),needed);
    sheet.getRange(start,1,append.length,hdr.lastCol).setValues(append);SpreadsheetApp.flush();
  }
  return index;
}
function inboxEnsureLead_(page,customer,conversation){
  var lock=LockService.getScriptLock();lock.waitLock(15000);
  try{
  var archive=inboxArchiveEntries_(page,[{customer:customer,conversation:{id:conversation}}]);
  var existing=inboxFindLead_(page,customer);if(existing){
    if(existing.lead.name==='Facebook customer'&&customer.name&&customer.name!=='Facebook customer'){
      var nameCol=existing.hdr.canonical.indexOf('name');if(nameCol>=0)existing.sheet.getRange(existing.found.rowNum,nameCol+1).setValue(String(customer.name).replace(/^[=+@-]/,function(value){return "'"+value;}));
    }
    return existing;
  }
    // Webhook and Inbox imports can arrive together. Recheck before appending.
    existing=inboxFindLead_(page,customer);if(existing)return existing;
    var sheet=inboxMessageSheet_(),hdr=inboxLeadHeaders_(sheet);
    ['id','name','agent','source','leadSourcePage','createRequestId'].forEach(function(field){
      if(hdr.canonical.indexOf(field)<0)throw new Error('GMerged_Leads is missing column: '+field);
    });
    var data=archive['messenger-import:'+inboxLeadKey_(page,customer)];
    // Preserve an existing source snapshot; primary values become editable after import.
    if(data.name==='Facebook customer'&&customer.name)data=Object.assign({},data,{name:customer.name});
    var values=buildRowFromData(hdr.raw,data);
    sheet.appendRow(values);SpreadsheetApp.flush();
    return {sheet:sheet,hdr:hdr,found:{rowNum:sheet.getLastRow(),row:values},lead:rowToLead_(hdr.canonical,values)};
  }finally{lock.releaseLock();}
}
// Request-local index only: never cache ownership across requests or users.
function inboxLeadIndex_(){
  var index=Object.create(null);
  [getLeadsSheet_()].forEach(function(sheet){
    if(!sheet||sheet.getLastRow()<2)return;
    var hdr=inboxLeadHeaders_(sheet),col=hdr.canonical.indexOf('createRequestId');
    if(col<0)return;
    var rows=sheet.getRange(2,1,sheet.getLastRow()-1,hdr.lastCol).getValues();
    rows.forEach(function(row,i){
      var key=String(row[col]||'');
      // Legacy CRM records win when both tabs contain the same customer.
      if(key.indexOf('messenger-import:messenger-')!==0||index[key])return;
      index[key]={sheet:sheet,hdr:hdr,found:{rowNum:i+2,row:row},lead:rowToLead_(hdr.canonical,row)};
    });
  });
  return index;
}
function inboxEnsureConversationLeads_(page,entries){
  if(!entries.length)return Object.create(null);
  var index;
  function key(entry){return 'messenger-import:'+inboxLeadKey_(page,entry.customer);}
  var lock=null,locked=false;
  try{
    lock=LockService.getScriptLock();lock.waitLock(15000);locked=true;
    var archive=inboxArchiveEntries_(page,entries);
    // Read current ownership only after acquiring the same lock as claims/transfers.
    index=inboxLeadIndex_();
    var missing=entries.some(function(entry){return !index[key(entry)];});
    if(missing){
      var sheet=null,hdr=null,start=0,append=[];
      entries.forEach(function(entry){
        var requestKey=key(entry);if(index[requestKey])return;
        if(!sheet){
          sheet=inboxMessageSheet_();hdr=inboxLeadHeaders_(sheet);start=sheet.getLastRow()+1;
          ['id','name','agent','source','leadSourcePage','createRequestId'].forEach(function(field){
            if(hdr.canonical.indexOf(field)<0)throw new Error(PAGE_MESSAGE_SHEET_+' is missing column: '+field);
          });
        }
        var source=archive[key(entry)];
        var values=buildRowFromData(hdr.raw,source);
        index[requestKey]={sheet:sheet,hdr:hdr,found:{rowNum:start+append.length,row:values},lead:rowToLead_(hdr.canonical,values)};
        append.push(values);
      });
      if(append.length){
        var needed=start+append.length-1-sheet.getMaxRows();
        if(needed>0)sheet.insertRowsAfter(sheet.getMaxRows(),needed);
        sheet.getRange(start,1,append.length,hdr.lastCol).setValues(append);
        SpreadsheetApp.flush();
      }
    }
    entries.forEach(function(entry){
      var record=index[key(entry)];
      if(record&&record.lead.name==='Facebook customer'&&entry.customer.name&&entry.customer.name!=='Facebook customer'){
        var col=record.hdr.canonical.indexOf('name');
        if(col>=0){
          var name=String(entry.customer.name).replace(/^[=+@-]/,"'"+'$&');
          record.sheet.getRange(record.found.rowNum,col+1).setValue(name);record.lead.name=name;
        }
      }
    });
    return index;
  }finally{if(locked)lock.releaseLock();}
}
function inboxCanReadLead_(user,lead){
  var owner=normalizeOwner_(lead.agent);
  return user.admin||!owner||owner===normalizeOwner_(getAgentDisplayNameByEmail_(user.email));
}
// One bounded metadata-only batch per request. Checkpoint advances only after both
// sheets are saved. Retrying an interrupted batch is safe because imports dedupe.
function importMessengerPageLeads(token,id,restart){
  var props,key,state,lease='',lock;
  try{
    var page=inboxPage_(token,id),user=postSession_(token);
    if(!user.admin)throw new Error('Only admins can import all Page leads.');
    props=PropertiesService.getScriptProperties();key='messenger-history:'+page.id;
    lock=LockService.getScriptLock();lock.waitLock(15000);
    try{
      state=JSON.parse(props.getProperty(key)||'null');
      if(state&&state.until>Date.now())throw new Error('A batch is still running. Retry in a minute.');
      if(!state||restart===true)state={cursor:'',processed:0,done:false};
      if(state.done)return {ok:true,pageId:page.id,processed:state.processed,saved:state.saved,done:true};
      lease=Utilities.getUuid();state.lease=lease;state.until=Date.now()+360000;
      props.setProperty(key,JSON.stringify(state));
    }finally{lock.releaseLock();}
    var body=inboxGraph_(page,page.id+'/conversations?platform=messenger&limit=25&fields=id,participants'+inboxCursor_(state.cursor));
    var entries=[];
    (body.data||[]).forEach(function(thread){
      var people=thread.participants&&thread.participants.data||[];
      if(!people.some(function(p){return String(p.id)===String(page.id);}))return;
      var customers=people.filter(function(p){return String(p.id)!==String(page.id);});
      if(customers.length!==1)return;
      entries.push({customer:{id:String(customers[0].id),name:customers[0].name||'Facebook customer'},conversation:{id:String(thread.id)}});
    });
    var next=body.paging&&body.paging.next&&body.paging.cursors&&body.paging.cursors.after||'';
    if(next&&next===state.cursor)throw new Error('Facebook returned the same history cursor. Retry or start a new scan.');
    inboxCursor_(next);
    var index=inboxEnsureConversationLeads_(page,entries);
    // Count saved customer identities for this Page only, including older leads.
    if(!entries.length)index=inboxLeadIndex_();
    var prefix='messenger-import:messenger-'+page.id+'-';
    state.saved=Object.keys(index).filter(function(key){return key.indexOf(prefix)===0;}).length;
    if(typeof invalidateLeadsCache_==='function')invalidateLeadsCache_();
    state.cursor=next;state.processed+=entries.length;state.done=!next;state.until=0;
    lock=LockService.getScriptLock();lock.waitLock(15000);
    try{
      var current=JSON.parse(props.getProperty(key)||'null');
      if(!current||current.lease!==lease)throw new Error('Import changed. Resume to read its latest checkpoint.');
      props.setProperty(key,JSON.stringify(state));
    }finally{lock.releaseLock();}
    return {ok:true,pageId:page.id,processed:state.processed,saved:state.saved,done:state.done};
  }catch(e){
    if(lease&&props){
      try{
        lock=LockService.getScriptLock();lock.waitLock(15000);
        try{var saved=JSON.parse(props.getProperty(key)||'null');if(saved&&saved.lease===lease){saved.until=0;props.setProperty(key,JSON.stringify(saved));}}
        finally{lock.releaseLock();}
      }catch(ignore){}
    }
    return {ok:false,error:e.message,retryable:/lock|still running|temporar|rate limit|too many|try again/i.test(e.message)};
  }
}
function inboxAuthorizedCustomer_(token,page,conversation){
  return inboxAuthorizedRecord_(token,page,conversation).customer;
}
function inboxAuthorizedRecord_(token,page,conversation){
  var customer=inboxCustomer_(page,conversation),record=inboxFindLead_(page,customer);
  if(!record)record=inboxEnsureLead_(page,customer,conversation);
  if(!record||!inboxCanReadLead_(postSession_(token),record.lead))throw new Error('This conversation is assigned to another agent.');
  return {customer:customer,lead:record.lead};
}
function inboxCanEditLead_(user,lead){
  if(user.admin)return true;
  var owner=normalizeOwner_(lead.agent);
  return !!owner&&owner===normalizeOwner_(getAgentDisplayNameByEmail_(user.email));
}
function inboxLeadPayload_(user,lead){
  return {id:lead.id,agent:lead.agent||'',automatic:true,canEdit:inboxCanEditLead_(user,lead),data:slimLeadsForClient_([lead])[0]};
}
function claimMessengerLead(token,id,conversation){
  try{
    var page=inboxPage_(token,id),user=postSession_(token);
    if(user.admin)throw new Error('Admins can assign leads using Force Transfer.');
    var record=inboxAuthorizedRecord_(token,page,conversation);
    if(normalizeOwner_(record.lead.agent))throw new Error('This lead is already assigned.');
    var res=manualTransferLead(user.email,record.lead.id,'',false);
    if(!res||!res.ok)return {ok:false,error:(res&&res.error)||'Could not claim this lead.'};
    CacheService.getScriptCache().put('inbox-revision:'+page.id,Utilities.getUuid(),21600);
    return {ok:true,toAgent:res.toAgent};
  }catch(e){return {ok:false,error:e.message};}
}
function updateMessengerLeadContact(token,id,conversation,contact,email,stage){
  try{
    var page=inboxPage_(token,id),user=postSession_(token);
    var record=inboxAuthorizedRecord_(token,page,conversation),lead=record.lead;
    if(!inboxCanEditLead_(user,lead))throw new Error('Only the assigned agent or an admin can edit this lead. Reply to the customer to claim it first.');
    contact=contact==null?'':String(contact).trim();
    email=email==null?'':String(email).trim();
    stage=stage==null?'':String(stage).trim();
    if(contact.length>40||email.length>254||/[\x00-\x1f\x7f]/.test(contact+email)||/\{\{|\}\}/.test(contact+email))throw new Error('Invalid contact value.');
    var digits=contact.replace(/\D/g,'');
    if(contact&&(!/^\+?[0-9 ()\-.]+$/.test(contact)||digits.length<7||digits.length>15))throw new Error('Enter a valid phone number (7–15 digits).');
    if(email&&(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||/^[=+\-@]/.test(email)))throw new Error('Enter a valid email address.');
    var STAGES=['Inquiry Stage','Qualifying Stage','Presentation Stage','Site Tour','Closed Sales','Lost Sales'];
    if(stage&&STAGES.indexOf(stage)<0)throw new Error('Invalid stage.');
    var data={};
    if(contact!==String(lead.contact||'').trim())data.contact=contact;
    if(email!==String(lead.email||'').trim())data.email=email;
    if(stage&&stage!==getSalesFunnelStage_(lead.stage))data.stage=stage;
    var current={contact:lead.contact||'',email:lead.email||'',stage:getSalesFunnelStage_(lead.stage),stageEnteredAt:lead.stageEnteredAt||''};
    if(!Object.keys(data).length)return {ok:true,unchanged:true,lead:current};
    if(data.contact!==undefined){
      var found=inboxFindLead_(page,record.customer);
      var col=found?found.hdr.canonical.indexOf('contact'):-1;
      if(col>=0)found.sheet.getRange(found.found.rowNum,col+1).setNumberFormat('@');
    }
    var res=updateLead(user.email,lead.id,data,{agent:lead.agent});
    if(!res||!res.ok)return {ok:false,error:(res&&res.error)||'Could not save.'};
    CacheService.getScriptCache().put('inbox-revision:'+page.id,Utilities.getUuid(),21600);
    return {ok:true,lead:{contact:res.lead.contact||'',email:res.lead.email||'',stage:res.lead.stage||'',stageEnteredAt:res.lead.stageEnteredAt||''}};
  }catch(e){return {ok:false,error:e.message};}
}
function getMessengerLeadOptions(token,id,conversation){
  try{var page=inboxPage_(token,id),record=inboxAuthorizedRecord_(token,page,conversation);
    return Object.assign({ok:true},inboxLeadPayload_(postSession_(token),record.lead));
  }catch(e){return {ok:false,error:e.message};}
}
// Backwards-compatible endpoint for clients opened before the automatic-save update.
// Saving never claims a lead; only an agent's reply can do that.
function saveMessengerLead(token,id,conversation){return getMessengerLeadOptions(token,id,conversation);}
function inboxInbound_(entry){
  var raw=PropertiesService.getScriptProperties().getProperty(POST_PAGE_PREFIX_+String(entry.id));if(!raw)return;
  var page=JSON.parse(raw);page.accessToken=PropertiesService.getScriptProperties().getProperty('messenger-token:'+page.id)||page.accessToken;
  (entry.messaging||[]).forEach(function(event){
    if(!event.message||event.message.is_echo||!event.sender||!event.recipient||String(event.recipient.id)!==page.id||String(event.sender.id)===page.id)return;
    var customer={id:String(event.sender.id),name:'Facebook customer'};
    var existing=inboxFindLead_(page,customer);
    if(existing&&existing.lead.name&&existing.lead.name!=='Facebook customer'){
      customer.name=existing.lead.name;inboxEnsureLead_(page,customer,'');return;
    }
    // Messenger profile access can be restricted. A missing name must not lose the lead.
    try{var profile=inboxGraph_(page,encodeURIComponent(customer.id)+'?fields=name,first_name,last_name');customer.name=profile.name||[profile.first_name,profile.last_name].filter(Boolean).join(' ')||customer.name;}catch(ignore){}
    var conversation='';
    if(customer.name==='Facebook customer'){
      try{
        var threads=inboxGraph_(page,page.id+'/conversations?platform=messenger&user_id='+encodeURIComponent(customer.id)+'&fields=id,participants&limit=10');
        (threads.data||[]).some(function(thread){
          var participants=thread.participants&&thread.participants.data||[];
          var match=participants.filter(function(person){return String(person.id)===customer.id&&person.name;})[0];
          if(!match)return false;
          customer.name=String(match.name);conversation=String(thread.id||'');return true;
        });
      }catch(ignore){}
    }
    inboxEnsureLead_(page,customer,conversation);
  });
}
function getMessengerConversations(token,id,cursor){
  try{
    var page=inboxPage_(token,id),body=inboxGraph_(page,page.id+'/conversations?platform=messenger&limit=25&fields='+encodeURIComponent('id,participants,updated_time,snippet,messages.limit(100){from,created_time}')+inboxCursor_(cursor));
    // Listing is read-only. Webhooks save new leads; admins import history explicitly.
    // Verify conversation shape here; check current CRM ownership when it is opened.
    var items=(body.data||[]).filter(function(c){
      var people=c.participants&&c.participants.data||[];
      return people.some(function(p){return String(p.id)===page.id;})&&people.filter(function(p){return String(p.id)!==page.id;}).length===1;
    }).map(function(c){
      var people=c.participants.data,customer=people.filter(function(p){return String(p.id)!==page.id;})[0];
      c.lastCustomerAt=(c.messages&&c.messages.data||[]).reduce(function(t,m){var n=Date.parse(m.created_time);return m.from&&String(m.from.id)===String(customer.id)&&n<=Date.now()&&n>t?n:t;},0);
      delete c.messages;return c;
    });
    return {ok:true,items:items,cursor:body.paging&&body.paging.next&&body.paging.cursors?body.paging.cursors.after:''};
  }catch(e){return {ok:false,error:e.message};}
}
function inboxCustomer_(page,id){
  if(!/^[a-zA-Z0-9_:\-]{1,256}$/.test(String(id||'')))throw new Error('Invalid conversation.');
  var body=inboxGraph_(page,encodeURIComponent(id)+'?fields=id,participants'),people=body.participants&&body.participants.data||[];
  if(!people.some(function(p){return String(p.id)===page.id;}))throw new Error('Conversation does not belong to this Page.');
  var customer=people.filter(function(p){return String(p.id)!==page.id;});if(customer.length!==1)throw new Error('Only individual conversations are supported.');return customer[0];
}
function getMessengerMessages(token,id,conversation,cursor){
  try{
    var page=inboxPage_(token,id),record=inboxAuthorizedRecord_(token,page,conversation);
    var fields='id,message,from,created_time,attachments{mime_type,name,size,image_data,video_data,file_url,generic_template},sticker';
    var path=encodeURIComponent(conversation)+'/messages?limit=50&fields=',body;
    // Optional fields vary by Graph version; keep media available on older versions.
    var variants=[fields+',shares{link},reply_to',fields+',shares{link}',fields];
    // Remember optional-field support, never messages or customer ownership.
    // Avoid repeating rejected Graph requests on every conversation click.
    var fieldCache=null,fieldKey='inbox-message-fields:'+page.id+':'+page.version,startAttempt=0;
    try{fieldCache=CacheService.getScriptCache();var supported=fieldCache.get(fieldKey);if(supported!==null&&supported!==undefined&&/^[0-2]$/.test(String(supported)))startAttempt=Number(supported);}catch(ignore){}
    for(var attempt=startAttempt;attempt<variants.length;attempt++){
      try{body=inboxGraph_(page,path+encodeURIComponent(variants[attempt])+inboxCursor_(cursor));if(fieldCache)try{fieldCache.put(fieldKey,String(attempt),3600);}catch(ignore){}break;}
      catch(error){if(attempt===variants.length-1||!error.messengerRejected||!/code 100\)/.test(error.message))throw error;}
    }
    return {ok:true,lead:inboxLeadPayload_(postSession_(token),record.lead),items:body.data||[],cursor:body.paging&&body.paging.next&&body.paging.cursors?body.paging.cursors.after:''};
  }catch(e){return {ok:false,error:e.message};}
}
function inboxProfileImage_(url){
  // Fetch only Meta's own image hosts. Never send Page tokens to image hosts.
  if(!/^https:\/\/(?:[a-z0-9-]+\.)*(?:fbcdn\.net|fbsbx\.com|facebook\.com)(?:\/|\?)/i.test(url))return '';
  try{
    var response=UrlFetchApp.fetch(url,{muteHttpExceptions:true}),blob=response.getBlob(),mime=String(blob.getContentType()).split(';')[0].toLowerCase(),bytes=blob.getBytes();
    if(response.getResponseCode()===200&&/^image\/(png|jpeg|gif|webp)$/.test(mime)&&bytes.length>0&&bytes.length<=524288)return 'data:'+mime+';base64,'+Utilities.base64Encode(bytes);
  }catch(ignore){}
  return '';
}
function inboxFacebookVideoUrl_(value){
  var url=String(value||'');
  if(url.length>2048||!/^https:\/\/(?:www\.|m\.|web\.)?facebook\.com\/(?:share\/(?:r|v)\/|reel\/|videos\/|watch(?:\/|\?)|video\.php\?|[^?#]*\/videos\/)[^\s<>]*$/i.test(url)&&!/^https:\/\/fb\.watch\/[a-z0-9_-]+\/?(?:\?[^\s<>]*)?$/i.test(url))return '';
  if(/[?&]access_token=/i.test(url))return '';
  return url;
}
function inboxResolveVideoUrl_(value){
  var url=inboxFacebookVideoUrl_(value);if(!url)throw new Error('Invalid Facebook video URL.');
  for(var hop=0;hop<4;hop++){
    var match=url.match(/\/(?:reel|videos)\/(?:[^/?#]+\/)?(\d+)(?:[/?#]|$)/i)||url.match(/[?&]v=(\d+)(?:[&#]|$)/i);
    if(match)return {url:url,id:match[1]};
    var response=UrlFetchApp.fetch(url,{followRedirects:false,muteHttpExceptions:true}),status=response.getResponseCode(),headers=response.getAllHeaders(),next='';
    if(status>=300&&status<400){
      Object.keys(headers).some(function(key){if(key.toLowerCase()==='location'){next=String(headers[key]);return true;}});
      if(next.charAt(0)==='/')next='https://www.facebook.com'+next;
    }else if(status===200){
      // Read only the public canonical URL, never scrape a video stream URL.
      var html=response.getContentText().slice(0,250000),tag=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i);
      var href=tag&&tag[0].match(/\bhref=["']([^"']+)["']/i);if(href)next=href[1].replace(/&amp;/g,'&');
    }
    if(!next||next===url||!inboxFacebookVideoUrl_(next))break;
    url=next;
  }
  return {url:url,id:''};
}
function getMessengerSharedVideo(token,id,conversation,url){
  try{
    var page=inboxPage_(token,id);inboxAuthorizedCustomer_(token,page,conversation);
    var resolved=inboxResolveVideoUrl_(url);
    if(!resolved.id)return {ok:true,playable:false,url:resolved.url,reason:'Facebook did not provide a direct video ID for this share link.'};
    var video;
    try{video=inboxGraph_(page,resolved.id+'?fields=id,from,source,permalink_url,picture,embeddable');}
    catch(error){
      if(!error.messengerRejected)throw error;
      if(/code 100\)/.test(error.message)){
        try{video=inboxGraph_(page,resolved.id+'?fields=id,from,file_url,permalink_url,picture,embeddable');}
        catch(ignore){return {ok:true,playable:false,url:resolved.url,reason:'Meta did not allow this Page connection to read the video file.'};}
      }else return {ok:true,playable:false,url:resolved.url,reason:'Meta did not allow this Page connection to read the video file.'};
    }
    // The direct-stream route is deliberately limited to the connected Page's
    // own videos. A native Inbox preview alone is not permission to fetch others.
    if(!video.from||String(video.from.id)!==String(page.id))return {ok:true,playable:false,url:resolved.url,reason:'Meta did not verify this video as owned by the connected Page.'};
    var source=String(video.source||video.file_url||''),poster=String(video.picture||'');
    var safe=/^https:\/\/(?:[a-z0-9-]+\.)*(?:fbcdn\.net|fbsbx\.com|facebook\.com)(?:\/|\?)/i;
    if(!safe.test(source)||/[?&]access_token=/i.test(source))return {ok:true,playable:false,url:resolved.url,reason:'Meta did not return a playable file URL for this Page video.'};
    return {ok:true,playable:true,source:source,poster:safe.test(poster)&&!/[?&]access_token=/i.test(poster)?poster:'',url:inboxFacebookVideoUrl_(video.permalink_url)||resolved.url};
  }catch(error){return {ok:false,error:String(error.message||'Could not check this Page video.')};}
}
function getMessengerCustomerProfile(token,id,conversation){
  try{
    var page=inboxPage_(token,id),customer=inboxAuthorizedCustomer_(token,page,conversation),profile={name:customer.name||'Facebook customer',picture:'',imageData:'',pictureStatus:'unavailable',pictureReason:''};
    // Profile permission failures must not prevent reading or replying.
    try{
      var body;
      try{body=inboxGraph_(page,encodeURIComponent(customer.id)+'?fields=name,profile_pic');}
      catch(error){body=inboxGraph_(page,encodeURIComponent(customer.id)+'?fields=profile_pic');}
      if(body.name)profile.name=String(body.name);
      var picture=String(body.profile_pic||'');
      if(/^https:\/\/[^/?#]+(?:\/|$)/i.test(picture)&&!/[?&]access_token=/i.test(picture))profile.picture=picture;
      profile.imageData=inboxProfileImage_(picture);
      if(profile.picture||profile.imageData)profile.pictureStatus='available';
      else profile.pictureReason=picture?'Meta returned a photo, but the CRM could not load it securely.':'Meta returned no profile photo for this Page/customer connection.';
    }catch(error){
      // Return only a numeric Graph code, never raw errors or token-bearing URLs.
      var code=String(error.message||'').match(/code (\d+)\)/);
      profile.pictureReason=code?'Profile photo request was rejected by Meta (code '+code[1]+').':'Profile photo request failed. Refresh to retry.';
      var detail=inboxSafeGraphDetail_(error.graphDetail,page.accessToken);
      if(detail)profile.pictureReason+=' '+detail;
      if(code&&/^(10|200)$/.test(code[1]))profile.pictureReason+=' Check this connected Page\'s messaging access and app permissions.';
      if(code&&code[1]==='190')profile.pictureReason+=' Reconnect this Page to renew its access token.';
    }
    profile.url=PropertiesService.getScriptProperties().getProperty('messenger-profile:'+page.id+':'+customer.id)||'';
    return {ok:true,profile:profile};
  }catch(e){return {ok:false,error:e.message};}
}
function saveMessengerCustomerProfileUrl(token,id,conversation,url){
  try{
    var page=inboxPage_(token,id),customer=inboxAuthorizedCustomer_(token,page,conversation);
    url=String(url||'').trim();
    var match=url.match(/^https:\/\/(?:www\.|m\.)?facebook\.com\/(profile\.php\?id=\d+|[a-zA-Z0-9.]+)\/?$/i);
    if(!match||/^(search|login|settings|messages|pages|groups|watch|marketplace|share|reel|reels|help)$/i.test(match[1]))throw new Error('Paste a Facebook profile URL, such as https://www.facebook.com/username or https://www.facebook.com/profile.php?id=123. Remove tracking parameters.');
    var canonical='https://www.facebook.com/'+match[1];
    PropertiesService.getScriptProperties().setProperty('messenger-profile:'+page.id+':'+customer.id,canonical);
    return {ok:true,url:canonical};
  }catch(e){return {ok:false,error:e.message};}
}
function inboxAttachment_(file){
  if(!file||typeof file.base64!=='string'||!file.base64.length||file.base64.length>13981016||!/^[A-Za-z0-9+/]*={0,2}$/.test(file.base64))throw new Error('Choose a file up to 10 MB.');
  var bytes=Utilities.base64Decode(file.base64);
  if(!bytes.length||bytes.length>10485760)throw new Error('Choose a file up to 10 MB.');
  var mime=String(file.mime||'application/octet-stream').toLowerCase();
  var type=/^image\/(jpeg|png|gif|webp)$/.test(mime)?'image':/^video\/(mp4|quicktime|webm)$/.test(mime)?'video':/^audio\/(mpeg|mp4|wav|ogg|webm|x-wav)$/.test(mime)?'audio':'file';
  if(!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime))mime='application/octet-stream';
  var name=String(file.name||'attachment').replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(0,150)||'attachment';
  return {type:type,blob:Utilities.newBlob(bytes,mime,name)};
}
function inboxUploadAttachment_(page,file){
  var response=UrlFetchApp.fetch('https://graph.facebook.com/'+page.version+'/'+page.id+'/message_attachments',{
    method:'post',headers:{Authorization:'Bearer '+page.accessToken},muteHttpExceptions:true,
    payload:{message:JSON.stringify({attachment:{type:file.type,payload:{is_reusable:true}}}),filedata:file.blob}
  });
  var body;try{body=JSON.parse(response.getContentText());}catch(ignore){throw new Error('Unreadable upload response. Refresh before retrying.');}
  if(response.getResponseCode()>=300||body.error||!body.attachment_id){
    var error=new Error('Messenger could not upload this file'+(body.error?' (code '+Number(body.error.code)+')':'')+'. Try another file or use Meta Business Suite.');
    error.messengerRejected=true;throw error;
  }
  return {attachment:{type:file.type,payload:{attachment_id:String(body.attachment_id)}}};
}
function sendMessengerAttachment(token,id,conversation,file,requestId){
  return sendMessengerReply(token,id,conversation,'',requestId,file);
}
// One user submission can contain text plus several files. Messenger receives
// individual messages; report confirmed progress if any later part fails.
function sendMessengerBundle(token,id,conversation,text,files,requestId){
  var textSent=false,sentFiles=0;
  try{
    if(typeof text!=='string'||text.length>2000||!Array.isArray(files)||files.length>10||(!text.trim()&&!files.length))throw new Error('Enter text or choose up to 10 files.');
    if(!/^[a-zA-Z0-9-]{16,60}$/.test(String(requestId||'')))throw new Error('Invalid request ID.');
    var total=0;
    files.forEach(function(file){inboxAttachment_(file);total+=file.base64.length;});
    if(total>27962032)throw new Error('Choose up to 20 MB of files per send (10 MB per file).');
    var result;
    if(text.trim()){
      result=sendMessengerReply(token,id,conversation,text,requestId+'-text');
      if(!result.ok)return {ok:false,error:result.error,textSent:false,sentFiles:0};
      textSent=true;
    }
    for(var i=0;i<files.length;i++){
      result=sendMessengerAttachment(token,id,conversation,files[i],requestId+'-file-'+i);
      if(!result.ok)return {ok:false,error:result.error,textSent:textSent,sentFiles:sentFiles};
      sentFiles++;
    }
    return {ok:true,textSent:textSent,sentFiles:sentFiles};
  }catch(e){return {ok:false,error:e.message,textSent:textSent,sentFiles:sentFiles};}
}
function sendMessengerReply(token,id,conversation,text,requestId,attachment){
  var lock=LockService.getScriptLock(),locked=false,claimed=null,sent=null;
  try{
    var page=inboxPage_(token,id),user=postSession_(token);
    var file=attachment?inboxAttachment_(attachment):null;
    if(!file&&(typeof text!=='string'||!text.trim()||text.length>2000))throw new Error('Enter 1–2,000 characters.');
    if(!/^[a-zA-Z0-9-]{16,80}$/.test(String(requestId||'')))throw new Error('Invalid request ID.');
    var customer=inboxAuthorizedCustomer_(token,page,conversation),recent=inboxGraph_(page,encodeURIComponent(conversation)+'/messages?limit=100&fields=from,created_time');
    var now=Date.now(),lastCustomerMessage=0;
    (recent.data||[]).forEach(function(m){var time=Date.parse(m.created_time);if(m.from&&String(m.from.id)===String(customer.id)&&isFinite(time)&&time<=now&&time>lastCustomerMessage)lastCustomerMessage=time;});
    if(!lastCustomerMessage||now-lastCustomerMessage>=7*86400000)throw new Error('No customer message within the last seven days was found in the latest 100 messages. Ask the customer to message the Page again.');
    // This authenticated Inbox action is a manually sent reply. Never reuse
    // HUMAN_AGENT for webhook automation, chatbot replies or broadcasts.
    var humanAgent=now-lastCustomerMessage>=86400000;
    lock.waitLock(10000);locked=true;
    var cache=CacheService.getScriptCache(),key='inbox-send:'+user.email+':'+requestId;
    if(cache.get(key))throw new Error('Reply already attempted. Refresh before sending again.');
    // Recheck ownership under the same lock used to reserve the first reply.
    var record=inboxFindLead_(page,customer);
    if(!record||!inboxCanReadLead_(user,record.lead))throw new Error('This conversation is assigned to another agent.');
    if(!user.admin&&!normalizeOwner_(record.lead.agent)){
      var name=getAgentDisplayNameByEmail_(user.email);if(!normalizeOwner_(name))throw new Error('Your agent account has no name.');
      claimed=record;
      updateLeadFields_(record.sheet,record.hdr,record.found,{agent:name,originalAgent:record.lead.originalAgent||name});
      SpreadsheetApp.flush();
    }
    cache.put(key,'attempted',21600);
    var message=file?inboxUploadAttachment_(page,file):{text:text.trim()};
    var payload={recipient:{id:customer.id},messaging_type:humanAgent?'MESSAGE_TAG':'RESPONSE',message:message};
    if(humanAgent)payload.tag='HUMAN_AGENT';
    sent=inboxGraph_(page,page.id+'/messages',payload);
    CacheService.getScriptCache().put('inbox-revision:'+page.id,Utilities.getUuid(),21600);
    return {ok:true,messageId:sent.message_id};
   }catch(e){
    // A definite rejection releases the reservation. On a timeout, retain it:
    // Meta may already have delivered the reply, so another agent must not send.
    if(claimed&&e.messengerRejected&&!sent){updateLeadFields_(claimed.sheet,claimed.hdr,claimed.found,{agent:claimed.lead.agent||'',originalAgent:claimed.lead.originalAgent||''});SpreadsheetApp.flush();}
    return {ok:false,error:e.message+' Refresh the conversation before retrying a send.'};}finally{if(locked)lock.releaseLock();}
}
