/**
 * @module Messenger & Post
 * Apps Script reference server logic for Facebook Page publishing & connections.
 * Dependencies: Meta Graph API, Facebook_Post_Log
 */
// PostServer.gs
// Page tokens stay in Script Properties. The browser receives only Page IDs/names.
var POST_PAGE_PREFIX_ = 'facebook-page:';
var POST_LOG_SHEET_ = 'Facebook_Post_Log';

function postSession_(token) {
  var email = calendarAgent_(token), role = calendarSessionRole_(token);
  if (role === 'admin' ? !isAdmin_(email) : !isAgent_(email)) throw new Error('Not authorized.');
  return { email: String(email).trim().toLowerCase(), admin: role === 'admin' };
}

function postPages_() {
  var props = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(props).filter(function(key) { return key.indexOf(POST_PAGE_PREFIX_) === 0; }).map(function(key) {
    try { return JSON.parse(props[key]); } catch (e) { return null; }
  }).filter(function(p) { return p && /^\d+$/.test(p.id) && p.accessToken && p.name; });
}

function postAllowedPages_(user) {
  return postPages_().filter(function(p) { return user.admin || (p.agentEmails || []).indexOf(user.email) >= 0; });
}

function postAssignmentAgents_() {
  var seen = {};
  return getActiveAgentAccounts_().map(function(a) {
    return { name: String(a.name || '').trim(), email: String(a.email || '').trim().toLowerCase() };
  }).filter(function(a) {
    if (!a.name || !a.email || seen[a.email]) return false;
    seen[a.email] = true; return true;
  }).sort(function(a,b) { return a.name.localeCompare(b.name); });
}

function getPostAssignmentAgents(token) {
  try {
    if (!postSession_(token).admin) throw new Error('Only an admin can view agent assignments.');
    return { ok: true, agents: postAssignmentAgents_() };
  } catch (e) { return { ok: false, error: e.message }; }
}

function saveFacebookPageAssignments(token, id, emails) {
  try {
    var user = postSession_(token);
    if (!user.admin) throw new Error('Only an admin can assign Pages.');
    if (!Array.isArray(emails)) throw new Error('Choose the agents for this Page.');
    var allowed = postAssignmentAgents_().map(function(a) { return a.email; });
    emails = emails.map(function(email) { return String(email).trim().toLowerCase(); })
      .filter(function(email, i, arr) { return arr.indexOf(email) === i; });
    if (emails.some(function(email) { return allowed.indexOf(email) < 0; })) throw new Error('An agent is no longer active. Refresh Pages.');

    // No script lock: read and write back immediately so the race window is tiny
    // and publishing never blocks agent assignment.
    var props = PropertiesService.getScriptProperties(), key = POST_PAGE_PREFIX_ + String(id);
    var raw = props.getProperty(key);
    if (!raw) throw new Error('Page is no longer connected.');
    var page = JSON.parse(raw);
    page.agentEmails = emails;
    props.setProperty(key, JSON.stringify(page));
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}

// Names are read from account records; no credentials are returned to the browser.
function postPublisherNames_() {
  var names = Object.create(null);
  [SHEET_AGENT_ACCOUNTS, SHEET_ADMIN_ACCOUNTS].forEach(function(sheetName) {
    readAccountsSheet_(sheetName, '').forEach(function(account) {
      var email = String(account.email || '').trim().toLowerCase(), name = String(account.name || '').trim();
      if (email && name) { names[email + ':' + (sheetName === SHEET_ADMIN_ACCOUNTS ? 'admin' : 'agent')] = name; if (!names[email]) names[email] = name; }
    });
  });
  return names;
}

function getPostWorkspace(token) {
  try {
    var user = postSession_(token);
    var sheet = getSpreadsheet().getSheetByName(POST_LOG_SHEET_);
    var history = [], publisherNames = postPublisherNames_();
    if (sheet && sheet.getLastRow() > 1) {
      var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
      for (var i = rows.length - 1; i >= 0; i--) {
        try { var job = JSON.parse(rows[i][0]); 
          if ( !job.archivedAt && (user.admin || String(job.email || '').trim().toLowerCase() === user.email) ) { job.publisherName = job.publisherName || publisherNames[String(job.email || '').trim().toLowerCase() + ':' + String(job.publisherRole || '').toLowerCase()] || publisherNames[String(job.email || '').trim().toLowerCase()] || job.email || 'Unknown account'; history.push(job); } 
        
        } catch (ignore) {}
      }
    }
    return { ok: true, admin: user.admin,
      version: PropertiesService.getScriptProperties().getProperty('facebook-api-version') || '',
      pages: postAllowedPages_(user).map(function(p) { var out = { id: p.id, name: p.name }; if (user.admin) { out.agentEmails = p.agentEmails || []; out.version = p.version || ''; out.verifiedAt = p.verifiedAt || ''; out.connectedAt = p.connectedAt || p.verifiedAt || ''; } return out; }),
      agents: user.admin ? postAssignmentAgents_() : [], history: history };
  } catch (e) { return { ok: false, error: e.message }; }
}

function connectFacebookPage(token, data) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    var user = postSession_(token);
    if (!user.admin) throw new Error('Only an admin can connect Facebook Pages.');
    data = data || {};
    var id = String(data.id || '').trim(), accessToken = String(data.accessToken || '').trim(), version = String(data.version || '').trim();
    var editingId = String(data.editingId || '').trim();
    if (editingId && editingId !== id) throw new Error('Facebook Page ID cannot change during an edit. Connect another Page instead.');
    var saved = editingId ? PropertiesService.getScriptProperties().getProperty(POST_PAGE_PREFIX_ + editingId) : null;
    if (editingId && !saved) throw new Error('Facebook Page is no longer connected. Refresh Pages.');
    if (!accessToken && saved) accessToken = JSON.parse(saved).accessToken || '';
    if (!/^\d{1,30}$/.test(id) || !accessToken || accessToken.length > 7000 || !/^v\d{1,2}\.\d$/.test(version)) throw new Error('Enter a valid Page ID, Page access token, and Meta API version.');
    var response = UrlFetchApp.fetch('https://graph.facebook.com/' + version + '/' + id + '?fields=id,name', {
      headers: { Authorization: 'Bearer ' + accessToken }, muteHttpExceptions: true
    });
    var body; try { body = JSON.parse(response.getContentText()); } catch (ignore) { throw new Error('Facebook could not verify this Page. Check the API version and token.'); }
    if (response.getResponseCode() !== 200 || !body.id || String(body.id) !== id || !body.name) throw new Error('Facebook could not verify this Page. Check the Page ID, API version, and Page token.');
    lock.waitLock(10000); locked = true;
    var previous = PropertiesService.getScriptProperties().getProperty(POST_PAGE_PREFIX_ + id);
    if (editingId && !previous) throw new Error('Facebook Page was disconnected during the edit. Refresh Pages.');
    var prev = previous ? JSON.parse(previous) : null;
    var assigned = prev ? prev.agentEmails || [] : [];
    // Keep the original connect date on edits; old pages fall back to their last verified date.
    var connectedAt = prev ? (prev.connectedAt || prev.verifiedAt || '') : new Date().toISOString();
    PropertiesService.getScriptProperties().setProperty(POST_PAGE_PREFIX_ + id, JSON.stringify({ id: id, name: String(body.name), accessToken: accessToken, version: version, agentEmails: assigned, verifiedAt: new Date().toISOString(), connectedAt: connectedAt }));
    PropertiesService.getScriptProperties().setProperty('facebook-api-version', version);
    return { ok: true, page: { id: id, name: String(body.name) } };
  } catch (e) { return { ok: false, error: 'Unable to connect Page. ' + (e.message.indexOf('Facebook') >= 0 || e.message.indexOf('Enter a valid') >= 0 || e.message.indexOf('Only an admin') >= 0 ? e.message : 'Please check your connection and try again.') }; }
  finally { if (locked) lock.releaseLock(); }
}

function disconnectFacebookPage(token, id) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    if (!postSession_(token).admin) throw new Error('Only an admin can disconnect Pages.');
    id = String(id || ''); if (!/^\d{1,30}$/.test(id)) throw new Error('Invalid Facebook Page ID.');
    lock.waitLock(10000); locked = true;
    PropertiesService.getScriptProperties().deleteProperty(POST_PAGE_PREFIX_ + id);
    PropertiesService.getScriptProperties().deleteProperty('messenger-token:' + id);
    return { ok: true, id: id };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { if (locked) lock.releaseLock(); }
}

function postPermalink_(page, postId) {
  var fallback = 'https://www.facebook.com/' + page.id + '/posts/' + String(postId).split('_').pop();
  try {
    var response = UrlFetchApp.fetch('https://graph.facebook.com/' + page.version + '/' + encodeURIComponent(postId) + '?fields=permalink_url', {
      headers: { Authorization: 'Bearer ' + page.accessToken }, muteHttpExceptions: true
    });
    var body = JSON.parse(response.getContentText());
    if (response.getResponseCode() === 200 && /^https:\/\/(?:www\.|m\.)?facebook\.com\//i.test(String(body.permalink_url || ''))) return body.permalink_url;
  } catch (ignore) {}
  return fallback;
}

function postEngagementRead_(page, path) {
  var response = UrlFetchApp.fetch('https://graph.facebook.com/' + page.version + '/' + path, {
    headers: { Authorization: 'Bearer ' + page.accessToken }, muteHttpExceptions: true
  });
  var body; try { body = JSON.parse(response.getContentText()); } catch (e) { throw new Error('Facebook returned an unreadable response. Try Refresh.'); }
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300 || body.error) {
    var code = body.error ? Number(body.error.code) : 0;
    throw new Error(code === 190 ? 'The Page token expired or is invalid. Ask an admin to reconnect this Page.' : code === 10 || code === 200 ? 'Facebook denied access. Ask an admin to authorize pages_read_engagement and pages_read_user_content, then reconnect this Page with a new Page token.' : 'Facebook could not load engagement. The post may be unavailable or restricted.');
  }
  return body;
}

function getFacebookPostEngagement(token, pageId, postId, after) {
  try {
    var user = postSession_(token);
    var page = postAllowedPages_(user).filter(function(p) { return p.id === String(pageId); })[0];
    postId = String(postId || ''); after = String(after || '');
    if (!page || !/^\d+(?:_\d+)?$/.test(postId) || postId.indexOf('_') >= 0 && postId.split('_')[0] !== page.id) throw new Error('This post is not available to your account.');
    if (after.length > 2048) throw new Error('Invalid comment cursor. Refresh engagement.');
    var out = { ok: true, pageId: page.id, postId: postId, reactions: null, commentCount: null, comments: [], nextCursor: '', checkedAt: new Date().toISOString() };
    if (!after) {
      try {
        var summary = postEngagementRead_(page, postId + '?fields=' + encodeURIComponent('reactions.limit(0).summary(true),comments.limit(0).summary(true)'));
        out.reactions = summary.reactions && summary.reactions.summary && typeof summary.reactions.summary.total_count === 'number' ? summary.reactions.summary.total_count : null;
        out.commentCount = summary.comments && summary.comments.summary && typeof summary.comments.summary.total_count === 'number' ? summary.comments.summary.total_count : null;
      } catch (e) { out.summaryError = e.message; }
    }
      if (!after) {
        try {
          var actual = postEngagementRead_(page, postId + '?fields=' + encodeURIComponent('message,created_time,permalink_url,full_picture,attachments{title,url,media,subattachments}'));
          var images = [];
          function addImage(value) { if (typeof value === 'string' && /^https:\/\//i.test(value) && images.indexOf(value) < 0 && images.length < 10) images.push(value); }
          (actual.attachments && actual.attachments.data || []).forEach(function(a) {
            if (a.media && a.media.image) addImage(a.media.image.src);
            (a.subattachments && a.subattachments.data || []).forEach(function(child) { if (child.media && child.media.image) addImage(child.media.image.src); });
          });
          if (!images.length) addImage(actual.full_picture);
          out.post = { message: String(actual.message || ''), createdAt: String(actual.created_time || ''), images: images, url: typeof actual.permalink_url === 'string' && /^https:\/\/(www\.)?facebook\.com\//i.test(actual.permalink_url) ? actual.permalink_url : 'https://www.facebook.com/' + page.id + '/posts/' + postId.split('_').pop() };
        } catch (e) { out.postError = 'Post preview unavailable. ' + e.message; }
        try {
          var types = ['LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'];
          var fields = types.map(function(type) { return 'reactions.type(' + type + ').limit(0).summary(true).as(reaction_' + type.toLowerCase() + ')'; }).join(',');
          var breakdown = postEngagementRead_(page, postId + '?fields=' + encodeURIComponent(fields));
          out.reactionTypes = types.map(function(type) {
            var value = breakdown['reaction_' + type.toLowerCase()];
            return { type: type, count: value && value.summary && typeof value.summary.total_count === 'number' ? value.summary.total_count : null };
          });
        } catch (e) { out.reactionTypesError = 'Reaction breakdown unavailable. ' + e.message; }
      }
      try {
        var comments = postCommentRead_(page, postId + '/comments?limit=20&order=reverse_chronological&fields=' + encodeURIComponent('id,message,from{id,name,picture},created_time,like_count,comment_count') + (after ? '&after=' + encodeURIComponent(after) : ''));
      out.comments = (comments.data || []).map(function(c) { return { id: String(c.id || ''), message: String(c.message || ''), authorId: String(c.from && c.from.id || ''), picture: String(c.from && c.from.picture && c.from.picture.data && c.from.picture.data.url || ''), author: String(c.from && c.from.name || 'Facebook user'), createdAt: String(c.created_time || ''), likes: Number(c.like_count) || 0, replies: Number(c.comment_count) || 0 }; });
      if (comments.paging && comments.paging.next && comments.paging.cursors) out.nextCursor = String(comments.paging.cursors.after || '');
    } catch (e) { out.commentsError = e.message; }
    return out;
  } catch (e) { return { ok: false, error: e.message }; }
}

function getFacebookPostUrl(token, pageId, postId) {
  try {
    var user = postSession_(token);
    var page = postAllowedPages_(user).filter(function(p) { return p.id === String(pageId); })[0];
    if (!page || !/^\d+(?:_\d+)?$/.test(String(postId)) || String(postId).indexOf('_') >= 0 && String(postId).split('_')[0] !== page.id) throw new Error('This post is not available to your account.');
    return { ok: true, url: postPermalink_(page, String(postId)) };
  } catch (e) { return { ok: false, error: e.message }; }
}

function postVerifyComment_(page, postId, commentId) {
    var comment = postEngagementRead_(page, commentId + '?fields=' + encodeURIComponent('id,object{id},parent{id}'));
    var objectId = String(comment.object && comment.object.id || '');
    var parentId = String(comment.parent && comment.parent.id || '');
    var belongs = objectId === postId || objectId === postId.split('_')[1] || parentId === postId || parentId === postId.split('_')[1];
    // Photo posts can expose a photo object as the comment parent instead of the feed post.
    // Verify membership through the selected post's comments rather than trusting the client.
    if (!belongs) {
      var cursor = '', seenCursors = {};
      for (var scan = 0; scan < 10; scan++) {
        var list = postEngagementRead_(page, postId + '/comments?fields=id&filter=stream&limit=100' + (cursor ? '&after=' + encodeURIComponent(cursor) : ''));
        belongs = (list.data || []).some(function(entry) { return String(entry.id) === commentId; });
        if (belongs) break;
        var next = list.paging && list.paging.next && list.paging.cursors && list.paging.cursors.after;
        if (!next || seenCursors[next]) break;
        seenCursors[next] = true; cursor = String(next);
      }
    }
    if (!belongs) throw new Error('Could not verify this comment on the selected post. Refresh comments and try again.');
}

function getFacebookCommentReplies(token, pageId, postId, commentId, after) {
  try {
    var user = postSession_(token), page = postAllowedPages_(user).filter(function(p) { return p.id === String(pageId); })[0];
    postId = String(postId || ''); commentId = String(commentId || ''); after = String(after || '');
    if (!page || !/^\d+_\d+$/.test(postId) || postId.split('_')[0] !== page.id || !/^\d+(?:_\d+)?$/.test(commentId) || after.length > 2048) throw new Error('Comment is not available to your account.');
    postVerifyComment_(page, postId, commentId);
    var result = postCommentRead_(page, commentId + '/comments?limit=20&fields=' + encodeURIComponent('id,message,from{id,name,picture},created_time,like_count') + (after ? '&after=' + encodeURIComponent(after) : ''));
    return { ok: true, replies: (result.data || []).map(function(c) { return { id: String(c.id || ''), authorId: String(c.from && c.from.id || ''), picture: String(c.from && c.from.picture && c.from.picture.data && c.from.picture.data.url || ''), author: String(c.from && c.from.name || 'Facebook user'), message: String(c.message || ''), createdAt: String(c.created_time || ''), likes: Number(c.like_count) || 0 }; }), nextCursor: result.data && result.data.length && result.paging && result.paging.next && result.paging.cursors ? String(result.paging.cursors.after || '') : '' };
  } catch (e) { return { ok: false, error: e.message }; }
}

function replyToFacebookComment(token, data) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    var user = postSession_(token); data = data || {};
    var postId = String(data.postId || ''), commentId = String(data.commentId || ''), message = String(data.message || '').trim(), requestId = String(data.requestId || '');
    var page = postAllowedPages_(user).filter(function(p) { return p.id === String(data.pageId); })[0];
    if (!page || !/^\d+_\d+$/.test(postId) || postId.split('_')[0] !== page.id || !/^\d+(?:_\d+)?$/.test(commentId)) throw new Error('Comment is not available to your account.');
    if (!message || message.length > 2000 || !/^[a-zA-Z0-9-]{1,100}$/.test(requestId)) throw new Error('Write a reply of 1–2,000 characters.');
    postVerifyComment_(page, postId, commentId);
    lock.waitLock(10000); locked = true;
    var ss = getSpreadsheet(), sheet = ss.getSheetByName('Facebook_Reply_Log');
    if (!sheet) { sheet = ss.insertSheet('Facebook_Reply_Log'); sheet.appendRow(['reply']); sheet.setFrozenRows(1); }
    var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues() : [], key = user.email + ':' + requestId;
    for (var i = 0; i < rows.length; i++) { var old;try { old = JSON.parse(rows[i][0]); } catch (ignore) { continue; }if (old.key === key) return { ok: true, status: old.status, replyId: old.replyId || '', error: old.error || '', replay: true }; }
    var entry = { key: key, pageId: page.id, postId: postId, commentId: commentId, author: user.email, message: message, createdAt: new Date().toISOString(), status: 'uncertain' };
    sheet.appendRow([JSON.stringify(entry)]); var row = sheet.getLastRow(); SpreadsheetApp.flush();
    try {
      var response = UrlFetchApp.fetch('https://graph.facebook.com/' + page.version + '/' + commentId + '/comments', {
        method: 'post', headers: { Authorization: 'Bearer ' + page.accessToken }, payload: { message: message }, muteHttpExceptions: true
      });
      var body = JSON.parse(response.getContentText());
      if (response.getResponseCode() >= 200 && response.getResponseCode() < 300 && body.id) { entry.status = 'published'; entry.replyId = String(body.id); }
      else if (body.error) { entry.status = 'failed'; entry.error = Number(body.error.code) === 190 ? 'The Page token expired. Ask an admin to reconnect the Page.' : 'Facebook rejected the reply. Ask an admin to authorize pages_manage_engagement and reconnect this Page.'; }
    } catch (ignore) { /* Unknown network outcome: preserve uncertain status; never resend on replay. */ }
    sheet.getRange(row, 1).setValue(JSON.stringify(entry)); SpreadsheetApp.flush();
    return { ok: true, status: entry.status, replyId: entry.replyId || '', error: entry.error || '' };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { if (locked) lock.releaseLock(); }
}

function postPhotoBlobs_(photos) {
  if (photos === undefined) return [];
  if (!Array.isArray(photos) || photos.length > 4) throw new Error('Choose up to 4 photos.');
  return photos.map(function(photo) {
    if (!photo || ['image/jpeg','image/png'].indexOf(photo.mimeType) < 0 || typeof photo.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.base64) || photo.base64.length > 1400000) throw new Error('Invalid photo. Reattach a JPG or PNG up to 1 MB after optimization.');
    var bytes = Utilities.base64Decode(photo.base64);
    var jpeg = bytes.length > 3 && (bytes[0] & 255) === 255 && (bytes[1] & 255) === 216 && (bytes[2] & 255) === 255;
    var png = bytes.length > 8 && (bytes[0] & 255) === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71 && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
    if (!bytes.length || bytes.length > 1050000 || (photo.mimeType === 'image/jpeg' ? !jpeg : !png)) throw new Error('Invalid image content. Choose another photo.');
    return Utilities.newBlob(bytes, photo.mimeType, 'post-photo.' + (jpeg ? 'jpg' : 'png'));
  });
}


function postVideoBlob_(video){
  if(video===undefined||video===null)return null;
  if(!video||video.mimeType!=='video/mp4'||typeof video.base64!=='string'||video.base64.length>27962028||!/^[A-Za-z0-9+/]+={0,2}$/.test(video.base64))throw new Error('Choose one MP4 video up to 20 MB.');
  var bytes=Utilities.base64Decode(video.base64);
  if(bytes.length<12||bytes.length>20971520||String.fromCharCode.apply(null,bytes.slice(4,8))!=='ftyp')throw new Error('Invalid MP4 video. Choose another file.');
  return Utilities.newBlob(bytes,'video/mp4','post-video.mp4');
}

function publishFacebookPost(token, data) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    var user = postSession_(token);
    data = data || {};
    var requestId = String(data.requestId || ''), message = String(data.message || '').trim(), link = String(data.link || '').trim();
    if (!/^[a-zA-Z0-9-]{1,100}$/.test(requestId)) throw new Error('Invalid submission. Refresh the Post page.');
    if (message.length > 5000) throw new Error('Write a message of up to 5,000 characters.');
    if (link && (!/^https?:\/\/[^\s]+$/i.test(link) || link.length > 2000)) throw new Error('Enter a valid website link.');
    var photos = postPhotoBlobs_(data.photos),video=postVideoBlob_(data.video);
    var scheduled=postScheduleTime_(data.scheduledAt),action=String(data.contactAction||''),number=String(data.contactNumber||''),ai=data.aiLabel===true,gif=String(data.gifUrl||'').trim();
    if(['','messenger','whatsapp','call'].indexOf(action)<0)throw new Error('Invalid contact option.');
    if((action==='whatsapp'||action==='call')&&!/^\+?[1-9]\d{7,14}$/.test(number))throw new Error('Enter a phone number with country code, for example +639171234567.');
    if(ai&&!video)throw new Error('The AI label is supported here for videos only.');
    if(gif){if(!/^https:\/\/[^\s/?#]+(?:\/[^\s]*)?$/i.test(gif)||gif.length>2000||(!/\.gif(?:[?#]|$)/i.test(gif)&&!/^https:\/\/(?:www\.)?(?:giphy\.com|tenor\.com)\//i.test(gif)))throw new Error('Paste a public HTTPS GIF, GIPHY or Tenor link.');if(photos.length||video||link)throw new Error('A GIF link cannot be combined with photos, video or a website link.');link=gif;}
    if(video&&photos.length)throw new Error('Choose photos or one video for this post, not both.');
    if(!message&&!photos.length&&!video&&!gif)throw new Error('Add a message, photos or a video.');
    var ids = Array.isArray(data.pageIds) ? data.pageIds.map(String).filter(function(id, i, arr) { return arr.indexOf(id) === i; }) : [];
    if (!ids.length || ids.length > 25) throw new Error('Select between 1 and 25 connected Pages per post.');
    var pages = postAllowedPages_(user);
    var selected = ids.map(function(id) { return pages.filter(function(p) { return p.id === id; })[0]; });
    selected.forEach(function(p){if(p&&postContactCaption_(message,p.id,action,number).length>5000)throw new Error('The message and contact link exceed 5,000 characters.');});
    if (selected.some(function(p) { return !p; })) throw new Error('A selected Page is no longer connected. Refresh Pages and try again.');
    try{lock.waitLock(120000);locked=true;}catch(lockError){return {ok:false,error:'Another CRM operation is still running. This attempt did not send anything to Facebook. Wait for the earlier operation to finish, then retry once.'};}
    var ss = getSpreadsheet(), sheet = ss.getSheetByName(POST_LOG_SHEET_);
    if (!sheet) { sheet = ss.insertSheet(POST_LOG_SHEET_); sheet.appendRow(['submission']); sheet.setFrozenRows(1); }
    var count = sheet.getLastRow(), values = count > 1 ? sheet.getRange(2, 1, count - 1, 1).getValues() : [];
    var key = user.email + ':' + requestId;
    for (var r = 0; r < values.length; r++) {
      var previous; try { previous = JSON.parse(values[r][0]); } catch (ignore) { continue; }
      if (previous.key === key) return { ok: true, results: previous.results, replay: true };
    }
    var job = { key: key, email: user.email, publisherName: postPublisherNames_()[user.email + ':' + (user.admin ? 'admin' : 'agent')] || user.email, publisherRole: user.admin ? 'Admin' : 'Agent', createdAt: new Date().toISOString(), message: message, link: link, photoCount: photos.length,videoCount:video?1:0,scheduledAt:scheduled?new Date(scheduled*1000).toISOString():'',aiLabel:ai,contactAction:action,contactNumber:number,
      results: selected.map(function(p) { return { id: p.id, name: p.name, status: 'pending' }; }) };
    // The JSON cell begins with '{', so user text cannot become a sheet formula.
    sheet.appendRow([JSON.stringify(job)]);
    var row = sheet.getLastRow();
    SpreadsheetApp.flush();
    selected.forEach(function(p, i) {
      var result = job.results[i];
      // Persist uncertain state BEFORE the network call. Replays never send again.
      result.status = 'uncertain';
      if(action){var requestedCta=postContactCta_(action,p.id,number);result.nativeCtaRequested=requestedCta.type;result.nativeCtaLink=requestedCta.value.link;}
      sheet.getRange(row, 1).setValue(JSON.stringify(job)); SpreadsheetApp.flush();
      try {
        var caption=postContactCaption_(message,p.id,action,number);
        if(video){
          var videoPayload={source:video,description:caption+(link?'\n\n'+link:''),published:scheduled?'false':'true'};if(scheduled)videoPayload.scheduled_publish_time=String(scheduled);if(ai)videoPayload.is_ai_generated='true';if(action)videoPayload.call_to_action=JSON.stringify(postContactCta_(action,p.id,number));
          var videoResponse=UrlFetchApp.fetch('https://graph.facebook.com/'+p.version+'/'+p.id+'/videos',{
            method:'post',headers:{Authorization:'Bearer '+p.accessToken},payload:videoPayload,muteHttpExceptions:true
          });
          var videoBody=JSON.parse(videoResponse.getContentText());
          if(videoResponse.getResponseCode()>=200&&videoResponse.getResponseCode()<300&&/^\d+$/.test(String(videoBody.id||''))){
            result.status=scheduled?'scheduled':'processing';if(scheduled)result.scheduledAt=new Date(scheduled*1000).toISOString();result.mediaType='video';result.postId=String(videoBody.id);result.url='https://www.facebook.com/'+p.id+'/videos/'+result.postId;if(action)postVerifyContactCta_(p,result);
          }else if(videoBody.error){result.status='failed';result.error=postFacebookError_(videoBody.error,p,'video');}
          sheet.getRange(row,1).setValue(JSON.stringify(job));SpreadsheetApp.flush();return;
        }
        var payload = { message: caption };if(action)payload.call_to_action=JSON.stringify(postContactCta_(action,p.id,number));if(scheduled){payload.published='false';payload.scheduled_publish_time=String(scheduled);}
        if (photos.length) {
          // Upload as unpublished photos, then attach all photos to ONE feed post per Page.
          var attached = photos.map(function(blob) {
            var upload = UrlFetchApp.fetch('https://graph.facebook.com/' + p.version + '/' + p.id + '/photos', {
              method: 'post', headers: { Authorization: 'Bearer ' + p.accessToken }, payload: { source: blob, published: 'false' }, muteHttpExceptions: true
            });
            var photoBody = JSON.parse(upload.getContentText());
            if (upload.getResponseCode() < 200 || upload.getResponseCode() >= 300 || !photoBody.id) {
              var photoError = new Error(postFacebookError_(photoBody.error,p,'photo upload'));photoError.photoRejected = true;throw photoError;
            }
            return { media_fbid: String(photoBody.id) };
          });
          payload.attached_media = JSON.stringify(attached);
          if (link) payload.message += '\n\n' + link;
        } else if (link) payload.link = link;
        var response = UrlFetchApp.fetch('https://graph.facebook.com/' + p.version + '/' + p.id + '/feed', {
          method: 'post', headers: { Authorization: 'Bearer ' + p.accessToken }, payload: payload, muteHttpExceptions: true
        });
        var body = JSON.parse(response.getContentText());
        if (response.getResponseCode() >= 200 && response.getResponseCode() < 300 && body.id) {
          result.status = scheduled?'scheduled':'published';if(scheduled)result.scheduledAt=new Date(scheduled*1000).toISOString();result.postId = String(body.id);
          result.url = postPermalink_(p, result.postId);if(photos.length&&!scheduled)postVerifyPublishedPhotos_(p,result,photos.length);if(action)postVerifyContactCta_(p,result);
        } else if (body.error) {
          result.status = 'failed';
          result.error = postFacebookError_(body.error,p,'post');
        }
      } catch (networkError) { if (networkError.photoRejected) { result.status = 'failed'; result.error = networkError.message; } /* Otherwise uncertain: do not blindly retry. */ }
      sheet.getRange(row, 1).setValue(JSON.stringify(job)); SpreadsheetApp.flush();
    });
    return { ok: true, results: job.results };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { if (locked) lock.releaseLock(); }
}
// Deletes only a recorded publication owned by the signed-in user on an allowed Page.
// Persist the attempt before contacting Facebook so interrupted requests are never retried blindly.
function deleteFacebookPost(token, pageId, postId) {
  var lock = LockService.getScriptLock(), locked = false;
  try {
    var user = postSession_(token);
    pageId = String(pageId || ''); postId = String(postId || '');
    var page = postAllowedPages_(user).filter(function(p) { return p.id === pageId; })[0];
    if (!page || !/^\d+(?:_\d+)?$/.test(postId) || postId.indexOf('_') >= 0 && postId.split('_')[0] !== pageId) throw new Error('This post is not available to your account.');
    lock.waitLock(10000); locked = true;
    var sheet = getSpreadsheet().getSheetByName(POST_LOG_SHEET_);
    if (!sheet || sheet.getLastRow() < 2) throw new Error('Publication record not found. Refresh posts.');
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues(), job, result, row;
    for (var i = values.length - 1; i >= 0; i--) {
      var candidate; try { candidate = JSON.parse(values[i][0]); } catch (ignore) { continue; }
      if (candidate.email !== user.email) continue;
      var match = (candidate.results || []).filter(function(r) { return String(r.id) === pageId && String(r.postId) === postId; })[0];
      if (match) { job = candidate; result = match; row = i + 2; break; }
    }
    if (!result || ['published','scheduled','deleted'].indexOf(result.status) < 0) throw new Error('Only your recorded published posts can be deleted.');
    if (result.status === 'deleted') return {ok:true,status:'deleted',result:result,replay:true};
    if (result.deletionStatus === 'uncertain') return {ok:true,status:'uncertain',result:result,replay:true};
    result.deletionStatus = 'uncertain';
    result.deletionAttemptedAt = new Date().toISOString(); result.deletionBy = user.email;
    result.deletionError = 'Deletion could not be confirmed. Check the original post on Facebook before taking further action.';
    sheet.getRange(row, 1).setValue(JSON.stringify(job)); SpreadsheetApp.flush();
    try {
      var response = UrlFetchApp.fetch('https://graph.facebook.com/' + page.version + '/' + encodeURIComponent(postId), {
        method:'delete', headers:{Authorization:'Bearer ' + page.accessToken}, muteHttpExceptions:true
      });
      var body = JSON.parse(response.getContentText()), code = response.getResponseCode();
      if (code >= 200 && code < 300 && (body === true || body && body.success === true)) {
        result.status = 'deleted'; result.deletionStatus = 'deleted'; result.deletedAt = new Date().toISOString(); delete result.deletionError;
      } else if (body && body.error && code >= 400 && code < 500) {
        result.deletionStatus = 'failed';
        result.deletionError = Number(body.error.code) === 190 ? 'The Page token expired or is invalid. Reconnect this Page before retrying deletion.' : 'Facebook rejected deletion. Check that the post was created by this app and the Page token has pages_manage_posts permission.';
      }
    } catch (networkError) { /* Keep uncertain after timeouts or unreadable responses. */ }
    sheet.getRange(row, 1).setValue(JSON.stringify(job)); SpreadsheetApp.flush();
    return {ok:true,status:result.deletionStatus,result:result};
  } catch (e) { return {ok:false,error:locked?'Unable to complete deletion. Refresh posts to check its status.':e.message}; }
  finally { if (locked) lock.releaseLock(); }
}

function archiveFacebookPostHistory(token, key) {
  var lock = LockService.getScriptLock(), locked = false;

  try {
    var user = postSession_(token);

    if (!user.admin) {
      throw new Error('Only an admin can remove CRM history entries.');
    }

    if (typeof key !== 'string' || !key || key.length > 500) {
      throw new Error('Refresh posts before removing this entry.');
    }

    lock.waitLock(10000);
    locked = true;

    var sheet = getSpreadsheet().getSheetByName(POST_LOG_SHEET_);
    var rows = sheet && sheet.getLastRow() > 1
      ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues()
      : [];

    for (var i = rows.length - 1; i >= 0; i--) {
      var job;

      try {
        job = JSON.parse(rows[i][0]);
      } catch (ignore) {
        continue;
      }

      if (job.key !== key) continue;

      if (!job.archivedAt) {
        job.archivedAt = new Date().toISOString();
        job.archivedBy = user.email;

        sheet.getRange(i + 2, 1).setValue(JSON.stringify(job));
        SpreadsheetApp.flush();
      }

      return { ok: true };
    }

    throw new Error('History entry not found. Refresh posts.');
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (locked) lock.releaseLock();
  }
}

// Poll only a recorded upload on a currently authorized Page. This never uploads again.
function getFacebookVideoStatus(token,pageId,videoId){
  var lock=LockService.getScriptLock(),locked=false;
  try{
    var user=postSession_(token),page=postAllowedPages_(user).filter(function(p){return p.id===String(pageId);})[0];
    if(!page||!/^\d+$/.test(String(videoId)))throw new Error('Video is not available to your account.');
    lock.waitLock(10000);locked=true;
    var sheet=getSpreadsheet().getSheetByName(POST_LOG_SHEET_);if(!sheet)throw new Error('Video upload not found.');
    var rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues():[];
    for(var i=rows.length-1;i>=0;i--){var job;try{job=JSON.parse(rows[i][0]);}catch(ignore){continue;}
      if(!user.admin&&job.email!==user.email)continue;
      var result=(job.results||[]).filter(function(r){return r.id===page.id&&r.mediaType==='video'&&r.postId===String(videoId);})[0];if(!result)continue;
      var body=postEngagementRead_(page,videoId+'?fields=status,published'),state=body.status&&body.status.video_status;
      if(state==='ready'&&body.published===true)result.status='published';
      else if(state==='error'){result.status='failed';result.error='Facebook could not process this video. Check the original on Facebook.';}
      sheet.getRange(i+2,1).setValue(JSON.stringify(job));SpreadsheetApp.flush();
      return {ok:true,status:result.status};
    }
    throw new Error('Video upload not found.');
  }catch(e){return {ok:false,error:e.message};}finally{if(locked)lock.releaseLock();}
}

function postScheduleTime_(value){
  if(value===undefined||value===null||value==='')return 0;
  if(typeof value!=='number'||!isFinite(value)||Math.floor(value)!==value)throw new Error('Invalid scheduled time.');
  var delay=value*1000-Date.now();if(delay<600000||delay>30*86400000)throw new Error('Schedule between 10 minutes and 30 days from now.');
  return value;
}
function postContactCaption_(message,pageId,action,number){return message;}
function getFacebookScheduledPostStatus(token,pageId,postId){
  var lock=LockService.getScriptLock(),locked=false;
  try{var user=postSession_(token),page=postAllowedPages_(user).filter(function(p){return p.id===String(pageId);})[0];
    if(!page||!/^\d+(?:_\d+)?$/.test(String(postId)))throw new Error('Post unavailable.');
    lock.waitLock(10000);locked=true;var sheet=getSpreadsheet().getSheetByName(POST_LOG_SHEET_);if(!sheet)throw new Error('Post not found.');
    var rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues():[];
    for(var i=rows.length-1;i>=0;i--){var job;try{job=JSON.parse(rows[i][0]);}catch(ignore){continue;}if(!user.admin&&job.email!==user.email)continue;
      var result=(job.results||[]).filter(function(r){return r.id===page.id&&r.postId===String(postId)&&r.scheduledAt;})[0];if(!result)continue;
      if(result.status==='deleted')return {ok:true,status:'deleted'};
      var body=postEngagementRead_(page,encodeURIComponent(postId)+'?fields='+(result.mediaType==='video'?'published,status':'is_published'));
      if(body.is_published===true||body.published===true)result.status='published';
      else if(body.status&&body.status.video_status==='error'){result.status='failed';result.error='Facebook could not process the scheduled video.';}
      sheet.getRange(i+2,1).setValue(JSON.stringify(job));SpreadsheetApp.flush();return {ok:true,status:result.status};
    }throw new Error('Scheduled post not found.');
  }catch(e){return {ok:false,error:e.message};}finally{if(locked)lock.releaseLock();}
}

function postMessengerCta_(pageId) {
  return {
    type: 'MESSAGE_PAGE',
    value: {
      link: 'https://m.me/' + String(pageId)
    }
  };
}
function postVerifyContactCta_(page,result){
  var label=postContactCtaLabel_(result.nativeCtaRequested);result.nativeCtaStatus='unconfirmed';
  result.nativeCtaNote='Facebook has not confirmed the '+label+' button. Open the original post to check; do not repost blindly.';
  try{
    var id=result.postId;
    if(result.mediaType==='video'){var video=postEngagementRead_(page,encodeURIComponent(id)+'?fields=post_id');if(!video.post_id)return;id=String(video.post_id);}
    var post=postEngagementRead_(page,encodeURIComponent(id)+'?fields=call_to_action');
    var cta=post.call_to_action;
    // Inspect Meta's response rather than equating an accepted post with a button.
    var actions=Array.isArray(cta)?cta:[cta];
    if(actions.some(function(a){return a&&a.type===result.nativeCtaRequested&&(!result.nativeCtaLink||!a.value||!a.value.link||String(a.value.link)===result.nativeCtaLink);})){
      result.nativeCtaStatus='confirmed';result.nativeCtaNote='Facebook confirmed the '+label+' call-to-action. Final placement is controlled by Facebook.';
    }
  }catch(ignore){}
}
function checkFacebookPostCta(token,pageId,postId){
  var lock=LockService.getScriptLock(),locked=false;
  try{var user=postSession_(token),page=postAllowedPages_(user).filter(function(p){return p.id===String(pageId);})[0];
    if(!page||!/^\d+(?:_\d+)?$/.test(String(postId)))throw new Error('Post unavailable to your account.');
    lock.waitLock(10000);locked=true;var sheet=getSpreadsheet().getSheetByName(POST_LOG_SHEET_);if(!sheet)throw new Error('Post not found.');
    var rows=sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,1).getValues():[];
    for(var i=rows.length-1;i>=0;i--){var job;try{job=JSON.parse(rows[i][0]);}catch(ignore){continue;}
      if(!user.admin&&job.email!==user.email)continue;
      var result=(job.results||[]).filter(function(r){return r.id===page.id&&r.postId===String(postId)&&['MESSAGE_PAGE','WHATSAPP_MESSAGE','CALL_NOW'].indexOf(r.nativeCtaRequested)>=0&&r.status!=='deleted';})[0];if(!result)continue;
      postVerifyContactCta_(page,result);sheet.getRange(i+2,1).setValue(JSON.stringify(job));SpreadsheetApp.flush();return {ok:true,result:result};
    }throw new Error('Recorded contact button request not found.');
  }catch(e){return {ok:false,error:e.message};}finally{if(locked)lock.releaseLock();}
}

function postContactCta_(action,pageId,number){
  if(action==='messenger')return postMessengerCta_(pageId);
  if(action==='whatsapp')return {type:'WHATSAPP_MESSAGE',value:{link:'https://wa.me/'+String(number).replace(/^\+/,'')}};
  if(action==='call')return {type:'CALL_NOW',value:{link:'tel:'+(String(number).charAt(0)==='+'?'':'+')+String(number)}};
  throw new Error('Invalid contact button.');
}
function postContactCtaLabel_(type){return type==='WHATSAPP_MESSAGE'?'WhatsApp':type==='CALL_NOW'?'Call now':'Send message';}
// Compatibility for tabs opened before all contact buttons became native requests.
function checkFacebookMessengerCta(token,pageId,postId){return checkFacebookPostCta(token,pageId,postId);}
function postVerifyMessengerCta_(page,result){result.nativeCtaRequested='MESSAGE_PAGE';postVerifyContactCta_(page,result);}

function getFacebookPagePicture(token,pageId){
  try{var user=postSession_(token),page=postAllowedPages_(user).filter(function(p){return p.id===String(pageId);})[0];if(!page)throw new Error('Page not assigned to your account.');
    var body,url='',lastError,connections=[page],messengerToken=PropertiesService.getScriptProperties().getProperty('messenger-token:'+page.id);
    if(messengerToken&&messengerToken!==page.accessToken)connections.push({id:page.id,version:page.version,accessToken:messengerToken});
    for(var connectionIndex=0;connectionIndex<connections.length&&!url;connectionIndex++){
      var connection=connections[connectionIndex];
      try{body=postEngagementRead_(connection,page.id+'/picture?redirect=false&type=normal');url=String(body.data&&body.data.url||'');}catch(error){lastError=error;}
      if(!url){try{body=postEngagementRead_(connection,page.id+'?fields=picture.type(large)');url=String(body.picture&&body.picture.data&&body.picture.data.url||'');}catch(error){lastError=error;}}
    }
    if(!url&&lastError)throw lastError;
    if(!/^https:\/\/[^\s]+$/i.test(url)||/[?&]access_token=/i.test(url))return {ok:true,picture:''};
    var imageData='';
    // Send a small thumbnail directly to avoid browser/CDN image-loading failures.
    if(/^https:\/\/[^/]*(?:\.fbcdn\.net|\.facebook\.com)\//i.test(url)){
      try{var response=UrlFetchApp.fetch(url,{muteHttpExceptions:true}),blob=response.getBlob(),mime=String(blob.getContentType()).split(';')[0].toLowerCase(),bytes=blob.getBytes();
        if(response.getResponseCode()===200&&/^image\/(png|jpeg|gif|webp)$/.test(mime)&&bytes.length<=524288)imageData='data:'+mime+';base64,'+Utilities.base64Encode(bytes);
      }catch(ignore){}
    }
    return {ok:true,picture:url,imageData:imageData};
  }catch(e){var reason=String(e&&e.message||'');return {ok:false,error:/^(The Page token expired|Facebook denied access|Not authorized\.|Page not assigned)/.test(reason)?reason:'Facebook could not return the Page photo. Check the Page connection in Manage Pages.'};}
}

function postVerifyPublishedPhotos_(page,result,expected){
 result.photoStatus='unconfirmed';result.photoNote='Post created; '+expected+' photo(s) sent. Photo attachment not yet confirmed. Check the original before reposting.';
 try{var body=postEngagementRead_(page,encodeURIComponent(result.postId)+'?fields=attachments{media,subattachments{media}}'),attachments=body.attachments&&body.attachments.data;if(!Array.isArray(attachments))return;
 var count=0;attachments.forEach(function(a){if(a.subattachments&&Array.isArray(a.subattachments.data)){a.subattachments.data.forEach(function(photo){if(photo.media&&photo.media.image)count++;});}else if(a.media&&a.media.image)count++;});
 result.photoStatus=count>=expected?'confirmed':'missing';result.photoNote=count>=expected?'Facebook returned '+count+' attached photo(s).':'Post created, but Facebook returned '+count+' of '+expected+' photo(s). Check the original; do not repost automatically.';
 }catch(ignore){}
}

// Return only diagnostic fields; never send response headers or Page credentials.
function postFacebookError_(error,page,operation){
 error=error||{};var code=Number(error.code)||0,subcode=Number(error.error_subcode)||0;
 var message=String(error.error_user_msg||error.message||'No explanation returned.');
 if(page&&page.accessToken)message=message.split(page.accessToken).join('[redacted]');
 message=message.replace(/access_token[=:\s]+[^\s&"']+/gi,'access_token=[redacted]').replace(/Bearer\s+[^\s"']+/gi,'Bearer [redacted]').replace(/EA[A-Za-z0-9]{30,}/g,'[redacted]').slice(0,700);
 var reference=String(error.fbtrace_id||'').replace(/[^A-Za-z0-9_-]/g,'').slice(0,100);
 var advice=code===368?' Facebook blocked this request. Check the explanation and account/app notices; pause retries.':code===190?' Reconnect this Page with a valid Page access token.':code===10||code===200?' Check this Page publishing permissions and access.':'';
 return 'Facebook rejected '+operation+' (code '+code+(subcode?', subcode '+subcode:'')+'): '+message+advice+(reference?' Reference: '+reference:'');
}

// Some commenter profiles do not expose a picture to the connected app.
function postCommentRead_(page,path){try{return postEngagementRead_(page,path);}catch(error){if(path.indexOf(encodeURIComponent('from{id,name,picture}'))<0)throw error;return postEngagementRead_(page,path.replace(encodeURIComponent('from{id,name,picture}'),'from'));}}
