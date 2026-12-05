/**
 * @module Email
 * Apps Script reference for client email threads & welcome emails.
 * Dependencies: Client Email Threads, GmailApp/MailApp
 */
// ============================================================
// ClientMail.gs — welcome email + campaign replies, shown as chats
// Reuses helpers from EmailCampaign.gs (ec_sheet_, ec_buildHtml_, etc.)
// ============================================================
var CM_SHEET_THREADS_ = 'Client Email Threads';
var CM_SHEET_MSGS_    = 'Client Email Messages';
var CM_THREAD_HEADERS_ = ['Lead ID','Lead Name','Client Email','Agent Email','Thread ID','Subject','Sent At','Last Client Reply At','Unread'];
var CM_MSG_HEADERS_    = ['Thread ID','Message ID','Direction','From','Body','Timestamp'];
var CM_SUBJECT_ = "💙 Nagsisimula ka nang tumingin ng bahay. Saan ka magsisimula sa pagpili?";
var CM_SAVIA_SUBJECT_ = "🏡 Sa susunod na bahay, anong simpleng araw ang gusto mong maranasan?";
function cm_isWelcomeSubject_(s) {
  var x = String(s || '').trim().toLowerCase();
  return x === String(CM_SUBJECT_).toLowerCase() || x === String(CM_SAVIA_SUBJECT_).toLowerCase() || x === NE_ALARA_SUBJECT.toLowerCase();
}
// Same alias your follow-up/weekly emails already send from. Set to '' to send the welcome from the script owner's own address.
var CM_FROM_ALIAS_ = 'innersparcrealtyservices@gmail.com';

// ── SWITCHES ─────────────────────────────────────────────────
var CM_TRACK_CAMPAIGN_REPLIES_ = true;   // true = replies to "My Emails" campaigns show in Client Replies
var CM_NOTIFY_AGENT_ = true;             // true = email the agent when a new client reply arrives
var CM_POLL_DAYS_ = 100;                 // stop checking a conversation this many days after it was sent

function cm_validEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '')); }

// Per-address Script Properties survive runs and prevent later re-enrollment.
// These apply to marketing/nurture sends, not calendar or operational notifications.
function cm_marketingStopKey_(email) {
  email = String(email || '').trim().toLowerCase();
  if (!cm_validEmail_(email)) throw new Error('A valid recipient email is required.');
  return 'CM_MARKETING_STOP_' + email;
}
function cm_marketingStopped_(email) {
  return PropertiesService.getScriptProperties().getProperty(cm_marketingStopKey_(email)) !== null;
}

// Send-time enforcement reads the persistent opt-out list only.
// cm_processReplies records new STOP requests asynchronously; do not scan
// Gmail history or resync old conversations in the send path.
function cm_checkMarketingStopBeforeSend_(email) {
  return cm_marketingStopped_(email);
}
function cm_stopMarketing_(email, reason) {
  var key = cm_marketingStopKey_(email);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty(key)) {
    props.setProperty(key, JSON.stringify({ stoppedAt: new Date().toISOString(), reason: reason }));
  }
}

// Editor-only workflow: set CM_STOP_EMAIL in Project Settings > Script Properties,
// then run this function. It sends no email and does not use Google Sheets.
function cm_stopRecipientFromEditor() {
  var props = PropertiesService.getScriptProperties();
  var email = String(props.getProperty('CM_STOP_EMAIL') || '').trim().toLowerCase();
  cm_stopMarketing_(email, 'Manual stop requested by administrator');
  props.deleteProperty('CM_STOP_EMAIL');
  Logger.log('Marketing and nurture stopped for ' + email + '. No email was sent.');
  return { stopped: true, email: email };
}

function cm_messageAddress_(from) {
  var value = String(from || '').trim().toLowerCase();
  var match = value.match(/<([^<>]+)>\s*$/);
  return match ? match[1].trim() : value;
}
function cm_isStopRequest_(body) {
  var first = cm_cleanBody_(body).split(/\n/)[0].trim().toLowerCase();
  first = first.replace(/[.!?,]+$/g, '').trim();
  return /^(?:(?:please|pls|paki)\s+)?(?:stop(?:\s+(?:po|na|emails?|emailing(?:\s+me)?|sending(?:\s+me)?(?:\s+(?:emails?|messages?))?))?|unsubscribe(?:\s+me)?|remove\s+me(?:\s+from\s+(?:(?:your|the|this)\s+)?(?:email\s+|mailing\s+)?list)?|tigil(?:\s+na)?|ayoko\s+na)$/.test(first);
}
function cm_threadsSheet_() { return ec_sheet_(CM_SHEET_THREADS_, CM_THREAD_HEADERS_, true); }
function cm_msgsSheet_()    { return ec_sheet_(CM_SHEET_MSGS_, CM_MSG_HEADERS_, true); }

function cm_owner_() { return String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); }
function cm_senders_() {
  var s = [cm_owner_()];
  if (CM_FROM_ALIAS_) s.push(String(CM_FROM_ALIAS_).toLowerCase());
  return s;
}
// Replies from clients go to the script owner's mailbox, which is the one this script reads.
var CM_REPLY_MAILBOX_CACHE_ = '';
function cm_replyMailbox_() {
  if (CM_REPLY_MAILBOX_CACHE_) return CM_REPLY_MAILBOX_CACHE_;
  // Use the actual Gmail account read by GmailApp, not a typed reply address.
  var profile = Gmail.Users.getProfile('me');
  var email = String(profile.emailAddress || '').trim().toLowerCase();
  if (!cm_validEmail_(email) || /@(gmial|gamil|gmai)\.com$/.test(email)) {
    throw new Error('Cannot verify the Gmail reply mailbox. No email was sent.');
  }
  CM_REPLY_MAILBOX_CACHE_ = email;
  return email;
}

// Run in the Apps Script editor to inspect routing; sends no email and changes nothing.
function cm_checkReplyRouting() {
  var result = {
    replyTo: cm_replyMailbox_(),
    effectiveUser: cm_owner_(),
    fromAlias: CM_FROM_ALIAS_ || '(authenticated Gmail account)'
  };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

function cm_mailOpts_(extra, withFrom) {
  var o = { name: 'Inner SPARC Realty Corporation' };
  if (CM_FROM_ALIAS_ && withFrom !== false) o.from = CM_FROM_ALIAS_;
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  // Keep all replies in the mailbox monitored by the reply checker.
  o.replyTo = cm_replyMailbox_();
  return o;
}
 

function cm_welcomeContent_(agentName) {
  agentName = String(agentName || '').trim() || 'Your Inner SPARC Agent';
  var body =
    "<p>Salamat sa pag-inquire sa Inner SPARC Realty Corporation! 💙</p>" +
    "<p>Nabanggit mo sa katrabaho na tumitingin na kayo ng property.</p>" +
    "<p>“Saan ninyo gusto?” tanong niya.</p>" +
    "<p>May nasabi kang lugar. Tapos naalala mo ang trabaho ng kasama mo, school ng bata, at budget na hindi pa ninyo napag-uusapan nang buo.</p>" +
    "<p>“Actually, inaalam pa namin kung ano ang bagay.”</p>" +
    "<p>Pagdating sa bahay, ipinakita mo ang ilang listing na nakita mo. May nagtanong tungkol sa presyo. May gustong malaman ang biyahe. Ikaw, naiisip kung paano magkakasya ang mga gamit ninyo.</p>" +
    "<p>Wala namang maling tanong. Hindi mo lang alam kung alin ang magandang sagutin muna.</p>" +
    "<p>Gusto mong may maipakitang progress sa pamilya. Pero mahirap magsabing “ito na” kung hindi mo pa makita kung paano magsasama-sama ang lahat ng kailangan ninyo.</p>" +
    "<p>Minsan, doon nagsisimulang bumigat ang home search. Excited ka sa posibilidad, pero bawat magandang property ay may tanong na hindi mo alam kung paano sisimulan. 🤔</p>" +
    "<p>Hindi kailangang buo na ang sagot mo bago ka makipag-usap sa amin.</p>" +
    "<p>You can begin with the part of family life you most want to improve. Baka oras ng uwi, puwesto para sa lumalaking pamilya, o gastos na gusto mong mapaghandaan nang mas malinaw.</p>" +
    "<p>💡 MAY TAONG PUWEDE MONG KASAMANG MAGLINAW.</p>" +
    "<p>Your assigned Inner SPARC agent can help you connect those priorities to available property information. May makakausap ka tungkol sa detalye na hindi malinaw, at may matatanungan kung anong reference ang kailangan bago magkumpara.</p>" +
    "<p>📍 Location at araw-araw — Ikuwento ang regular destinations at routine ninyo. Doon puwedeng simulan ang available location information at mga route question na kailangan pang i-check sa totoong oras ng biyahe.</p>" +
    "<p>💰 Budget na may context — Kung may amount kang nakita, puwedeng linawin kung para saan iyon at hingin ang current applicable payment details. Mas madaling pag-usapan ang paghahanda kapag malinaw ang assumptions at hindi caption lang ang basehan.</p>" +
    "<p>🏠 Options na may dahilan — Sabihin ang activity o pangangailangang gusto mong maisama sa bahay. Makakatulong ang available layouts para makita kung anong option ang worth balikan at anong detalye ang kulang pa.</p>" +
    "<p>Hindi kailangang pareho agad ang preference ng bawat kasama. Kapag narinig ang dahilan ng bawat isa, mas madaling pumili ng questions na may saysay para sa inyong pamilya.</p>" +
    "<p>The goal of our first conversation is a clearer starting point, with information you can bring back and discuss together.</p>" +
    "<p>Sa mga susunod naming email, may mga everyday situations tayong babalikan tungkol sa pagpili ng bahay. Puwede mong iugnay ang mga iyon sa sariling routine habang mas nakikilala mo ang priorities ninyo.</p>" +
    "<p>Sa ngayon, isang bagay muna ang ikuwento mo.</p>" +
    "<p><strong>💬 Ano ang isang bagay sa kasalukuyan ninyong tirahan o routine na gusto mong mas maging maayos sa susunod na bahay?</strong></p>";

  return {
    subject: CM_SUBJECT_,
    headline: "🏡 MAY MGA GUSTO KAYONG BAGUHIN SA BUHAY. ALIN ANG UUNAHIN SA PAGHAHANAP NG BAHAY?",
    greeting: 'Hi [Agent Name],',
    bodyHtml: body,
    signoff:
      'Warm regards,\n\n' +
      agentName + '\n' +
      'Inner SPARC Realty Corporation'
  };
}


// Finds the Gmail thread of an email we sent (skips threads already logged, picks the earliest one sent after sentAt).
function cm_findThread_(email, used, tries, subject, sentAt) {
  subject = String(subject || CM_SUBJECT_);
  var q = 'in:sent to:' + email + ' subject:"' + subject.replace(/["\\]/g, ' ') + '"';
  var minMs = sentAt instanceof Date ? sentAt.getTime() - 120000 : 0;
  tries = tries || 3;
  for (var t = 0; t < tries; t++) {
    var best = '', bestMs = 0;
    GmailApp.search(q, 0, 10).forEach(function (th) {
      var id = th.getId();
      if (used[id]) return;
      if (th.getFirstMessageSubject() !== subject) return;
      var first = th.getMessages()[0].getDate().getTime();
      if (first < minMs) return;
      if (!best || first < bestMs) { best = id; bestMs = first; }
    });
    if (best) return best;
    if (t < tries - 1) Utilities.sleep(1500);
  }
  return '';
}
function cm_usedThreads_(sh) {
  var used = {};
  if (sh.getLastRow() > 1) sh.getRange(2, 5, sh.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0]) used[String(r[0])] = true; });
  return used;
}

function cm_cleanBody_(t) {
  t = String(t || '').replace(/\r/g, '');
  var cut = t.search(/\n+On [\s\S]{0,200}?wrote:/i);
  if (cut > 0) t = t.slice(0, cut);
  cut = t.search(/\n+-{2,}\s*Original Message|\n+From: .+\n(Sent|Date):/i);
  if (cut > 0) t = t.slice(0, cut);
  t = t.split('\n').filter(function (l) { return !/^\s*>/.test(l); }).join('\n');
  return t.trim().slice(0, 5000);
}

// Emails the agent when a client replies (their replies no longer land in the agent's own Gmail).
function cm_notifyAgent_(agentEmail, clientName, clientEmail, subject, body) {
  try {
    if (!CM_NOTIFY_AGENT_ || !cm_validEmail_(agentEmail)) return;
    var snippet = String(body || '').replace(/\s+/g, ' ').slice(0, 300);
    var who = String(clientName || clientEmail);
    MailApp.sendEmail({
      to: agentEmail,
      subject: 'New client reply — ' + who,
      body: who + ' (' + clientEmail + ') replied to "' + subject + '":\n\n' + snippet +
            '\n\nOpen the CRM, then Emails > Client Replies, to answer: https://innersparcleadscenter.vercel.app/',
      htmlBody: '<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2B2B33;">' +
        '<p><strong>' + ec_esc_(who) + '</strong> (' + ec_esc_(clientEmail) + ') replied to &ldquo;' + ec_esc_(subject) + '&rdquo;:</p>' +
        '<blockquote style="margin:0 0 14px;padding:10px 14px;border-left:4px solid #222689;background:#F6F7FB;">' + ec_esc_(snippet) + '</blockquote>' +
        '<p>Open the CRM, then <b>Emails &gt; Client Replies</b>, to answer.</p>' +
        '<p><a href="https://innersparcleadscenter.vercel.app/" style="color:#222689;">Open CRM</a></p></div>',
      name: 'Inner SPARC CRM'
    });
  } catch (e) { Logger.log('cm_notifyAgent_: ' + e); }
}

// Copies any new Gmail messages of ONE thread row into the Messages sheet.
function cm_syncRow_(sh, row) {
  var v = sh.getRange(row, 1, 1, 9).getValues()[0];
  var tid = String(v[4] || '').trim(), client = String(v[2] || '').trim().toLowerCase();
  if (!tid) {
    tid = cm_findThread_(client, cm_usedThreads_(sh), 1, v[5], v[6]);
    if (!tid) return false;
    sh.getRange(row, 5).setValue(tid);
  }
  var thread = GmailApp.getThreadById(tid);
  if (!thread) return false;
  var msh = cm_msgsSheet_(), known = {};
  if (msh.getLastRow() > 1) msh.getRange(2, 1, msh.getLastRow() - 1, 2).getValues().forEach(function (r) {
    if (String(r[0]) === tid) known[String(r[1])] = true;
  });
  var senders = cm_senders_();
  var newClient = 0, lastClient = '', lastBody = '';
  thread.getMessages().forEach(function (m) {
    var id = m.getId(); if (known[id]) return;
    var from = String(m.getFrom() || ''), low = from.toLowerCase(), dir;
    if (cm_messageAddress_(from) === client) dir = 'Client';
    else if (senders.some(function (s) { return s && low.indexOf(s) > -1; })) {
      // If Gmail ever merged two recipients into one thread, skip our messages to the OTHER people.
      if (String(m.getTo() || '').toLowerCase().indexOf(client) < 0) return;
      dir = 'Agent';
    } else dir = 'Other';
    var body = cm_cleanBody_(m.getPlainBody());
    // Persist explicit stop requests before marking the message as processed.
    if (dir === 'Client' && cm_isStopRequest_(body)) {
      cm_stopMarketing_(client, 'Client requested stop in Gmail message ' + id);
    }
    msh.appendRow([tid, id, dir, from, body, m.getDate()]);
    if (dir === 'Client') { newClient++; lastClient = m.getDate(); lastBody = body; }
  });
  if (newClient) {
    sh.getRange(row, 8).setValue(lastClient);
    sh.getRange(row, 9).setValue((Number(v[8]) || 0) + newClient);
    cm_notifyAgent_(String(v[3]), v[1], client, String(v[5]), lastBody);
  }
  return true;
}

// IDs of threads with any activity in the last N days (one cheap search instead of opening every thread).
function cm_recentThreadIds_(days) {
  var ids = {}, start = 0;
  for (var p = 0; p < 5; p++) {
    var ts = GmailApp.search('newer_than:' + days + 'd', start, 100);
    ts.forEach(function (t) { ids[t.getId()] = true; });
    if (ts.length < 100) break;
    start += 100;
  }
  return ids;
}

function cm_syncAll_(onlyUser, days) {
  var sh = cm_threadsSheet_();
  var result = { checked: 0, synced: 0, unresolved: 0, errors: 0, incomplete: false };
  if (sh.getLastRow() < 2) return result;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues(), started = Date.now();
  var recent = cm_recentThreadIds_(days || 3);
  var cutoff = Date.now() - CM_POLL_DAYS_ * 86400000;
  for (var i = 0; i < rows.length; i++) {
    if (Date.now() - started > 4.5 * 60 * 1000) { result.incomplete = true; break; }
    var r = rows[i];
    if (onlyUser && String(r[3]).toLowerCase() !== String(onlyUser).toLowerCase()) continue;
    var sent = r[6] instanceof Date ? r[6].getTime() : 0;
    if (sent && sent < cutoff) continue;
    var tid = String(r[4] || '').trim();
    if (tid && !recent[tid]) continue;            // no recent activity: nothing new to read
    result.checked++;
    try {
      if (cm_syncRow_(sh, i + 2) === true) result.synced++;
      else result.unresolved++;
    } catch (e) {
      result.errors++;
      Logger.log('cm sync row ' + (i + 2) + ': ' + e);
    }
  }
  return result;
}

function cm_findThreadRow_(sh, threadId, userEmail) {
  if (!sh || sh.getLastRow() < 2) return -1;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][4]) === String(threadId) &&
        String(rows[i][3]).toLowerCase() === String(userEmail).toLowerCase()) return i + 2;
  }
  return -1;
}

// Called by ec_deliver_ (EmailCampaign.gs) after each campaign email is sent.
function cm_logCampaignThread_(c, r) {
  cm_threadsSheet_().appendRow([c.campaignId, r.name || r.email, String(r.email).toLowerCase(),
    c.createdBy, '', c.subject, new Date(), '', 0]);
}

// ── PUBLIC: called after the agent clicks Save Changes ───────
// Only the lead ID comes from the browser. Name + email are read from the sheet.
function cm_sendWelcome(userEmail, leadId) {
  var lock = LockService.getUserLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'The server is busy.' }; }

  try {
    ec_requireAdmin_(userEmail);

    leadId = String(leadId || '').trim();
    if (!leadId) return { ok: false, error: 'Lead ID is required.' };

    var all = getLeads_();
    if (!all.ok) return { ok: false, error: all.error };

    var lead = all.data.filter(function (l) { return String(l.id) === leadId; })[0];
    if (!lead) return { ok: false, error: 'Lead not found.' };

    var access = requireLeadEditAccess_(userEmail, lead);
    if (!access.ok) return { ok: false, error: access.error };

    var email = String(lead.email || '').trim().toLowerCase();
    if (!cm_validEmail_(email)) return { ok: true, sent: false, reason: 'no-valid-email' };
    if (cm_marketingStopped_(email)) return { ok: true, sent: false, reason: 'recipient-opted-out' };

    var name = String(lead.name || '').trim() || 'there';
    var source = ne_leadSourceFromObj_(lead);
    var isAlara = ne_isAlaraLead_(source) || ne_isAlaraLead_(lead.leadSourcePage);
    var isSavia = ne_isSaviaLead_(source);
    var welcomeSubject = isAlara ? NE_ALARA_SUBJECT : (isSavia ? CM_SAVIA_SUBJECT_ : CM_SUBJECT_);
    var sh = cm_threadsSheet_();

    // Never send the welcome twice for the same lead + email.
    if (sh.getLastRow() > 1) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues();
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][0] || '').trim() === leadId &&
            String(rows[i][2] || '').trim().toLowerCase() === email &&
            cm_isWelcomeSubject_(rows[i][5]) &&
            rows[i][6]) {
          var existingEnrollment;
          try {
            existingEnrollment = na_enrollAfterWelcome(leadId, email, rows[i][6]);
          } catch (enrollError) {
            Logger.log('Nurture enrollment retry failed for ' + leadId + ': ' + enrollError.message);
            existingEnrollment = { ok: false, error: enrollError.message };
          }
          return { ok: true, sent: false, reason: 'already-sent', nurtureEnrollment: existingEnrollment };
        }
      }
    }

    if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'Daily email quota reached.' };

    var htmlBody, plainBody;
    if (isAlara) {
      var alara = ne_alaraWelcomeTemplate_(name);
      htmlBody = ne_buildAlaraHtml_(alara);
      plainBody = ne_alaraPlain_(alara);
    } else if (isSavia) {
      var sv = ne_saviaWelcomeTemplate_(name);
      htmlBody = ne_buildSaviaHtml_(sv);
      plainBody = ne_htmlToText_(sv.greeting + '\n\n' + sv.body + '\n\nTeam Savia Parkway');
    } else {
      var agentName = resolveDisplayName_(userEmail);
      var c = cm_welcomeContent_(agentName);
      htmlBody = ec_buildHtml_(c, name, '');
      plainBody = ec_plain_(c, name);
    }

    if (isAlara) {
      ne_sendUtf8Email_(email, welcomeSubject, plainBody, cm_mailOpts_({ htmlBody: htmlBody, name: NE_ALARA_TEAM }));
    } else {
      GmailApp.sendEmail(email, welcomeSubject, plainBody,
        cm_mailOpts_({ htmlBody: htmlBody, charset: 'UTF-8' }));
    }

    // Record only after the send succeeds.
    sh.appendRow([leadId, name, email, userEmail, '', welcomeSubject, new Date(), '', 0]);
    var row = sh.getLastRow();

    try { cm_syncRow_(sh, row); } catch (e2) { Logger.log('cm first sync: ' + e2); }

    try { addLeadActivity(userEmail, leadId, 'Email', 'Automated welcome email sent to ' + email); } catch (e3) {}

    // Enroll in nurture only after the welcome was sent and logged. This never sends mail.
    var nurtureEnrollment;
    try {
      nurtureEnrollment = na_enrollAfterWelcome(leadId, email, new Date());
    } catch (enrollError) {
      Logger.log('Nurture enrollment failed for ' + leadId + ': ' + enrollError.message);
      nurtureEnrollment = { ok: false, error: enrollError.message };
    }

    return { ok: true, sent: true, sentTo: email, nurtureEnrollment: nurtureEnrollment };

  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

// ── PUBLIC: Emails tab → Client Replies ──────────────────────
function cm_listThreads(userEmail) {
  try {
    ec_requireAdmin_(userEmail);
    var sh = cm_threadsSheet_();
    if (sh.getLastRow() < 2) return { ok: true, threads: [] };
    var last = {}, clientSeen = {}, msh = cm_msgsSheet_();
    if (msh.getLastRow() > 1) msh.getRange(2, 1, msh.getLastRow() - 1, 6).getValues().forEach(function (r) {
      var t = String(r[0]), ms = r[5] instanceof Date ? r[5].getTime() : 0;
      if (r[2] === 'Client') clientSeen[t] = true;
      if (!last[t] || ms >= last[t].ms) last[t] = { ms: ms, dir: r[2], body: String(r[4] || '').replace(/\s+/g, ' ').slice(0, 90) };
    });
    var list = sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues()
      .filter(function (r) {
        if (!String(r[4] || '') || String(r[3]).toLowerCase() !== String(userEmail).toLowerCase()) return false;
        // Campaign threads only appear once the client has actually replied.
        if ((String(r[0]).indexOf('CMP-') === 0 || na_isNurtureSubject_(r[5])) && !clientSeen[String(r[4])]) return false;
        return true;
      })
      .map(function (r) {
        var l = last[String(r[4])] || { ms: 0, dir: '', body: '' };
        return { leadId: String(r[0]), leadName: r[1], clientEmail: r[2], subject: String(r[5] || ''), threadId: String(r[4]),
          lastReply: ec_fmt_(r[7]), unread: Number(r[8]) || 0, preview: l.body, lastDir: l.dir, sortMs: l.ms };
      })
      .sort(function (a, b) { return b.sortMs - a.sortMs; });
    return { ok: true, threads: list };
  } catch (e) { return { ok: false, error: e.message }; }
}

function cm_getMessages(userEmail, threadId) {
  try {
    ec_requireAdmin_(userEmail);
    var sh = cm_threadsSheet_(), row = cm_findThreadRow_(sh, threadId, userEmail);
    if (row < 0) return { ok: false, error: 'Conversation not found.' };
    var v = sh.getRange(row, 1, 1, 9).getValues()[0];
    if (Number(v[8]) > 0) sh.getRange(row, 9).setValue(0);   // mark as read
    var msh = cm_msgsSheet_(), msgs = [], hasClient = false;
    if (msh.getLastRow() > 1) msh.getRange(2, 1, msh.getLastRow() - 1, 6).getValues().forEach(function (r) {
      if (String(r[0]) !== String(threadId)) return;
      if (r[2] === 'Client') hasClient = true;
      msgs.push({ dir: r[2], from: r[3], body: r[4], time: ec_fmt_(r[5]), ms: r[5] instanceof Date ? r[5].getTime() : 0 });
    });
    msgs.sort(function (a, b) { return a.ms - b.ms; });
    return { ok: true, leadName: v[1], clientEmail: v[2], subject: String(v[5] || ''), hasClient: hasClient, messages: msgs };
  } catch (e) { return { ok: false, error: e.message }; }
}

function cm_syncNow(userEmail) {
  try { ec_requireAdmin_(userEmail); cm_syncAll_(userEmail, 14); return { ok: true }; }
  catch (e) { return { ok: false, error: e.message }; }
}

function cm_reply(userEmail, threadId, text) {
  var lock = LockService.getUserLock();
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'The server is busy.' }; }
  try {
    ec_requireAdmin_(userEmail);
    text = String(text || '').trim();
    if (!text) return { ok: false, error: 'Please type a reply.' };
    if (text.length > 5000) return { ok: false, error: 'Reply is too long.' };
    var sh = cm_threadsSheet_(), row = cm_findThreadRow_(sh, threadId, userEmail);
    if (row < 0) return { ok: false, error: 'Conversation not found.' };
    var client = String(sh.getRange(row, 3).getValue()).toLowerCase();
    var thread = GmailApp.getThreadById(threadId);
    if (!thread) return { ok: false, error: 'The Gmail thread could not be found.' };
    var target = null;
    thread.getMessages().forEach(function (m) { if (String(m.getFrom()).toLowerCase().indexOf(client) > -1) target = m; });
    if (!target) return { ok: false, error: 'You can reply once the client has replied.' };
    var full = text + '\n\n— ' + resolveDisplayName_(userEmail) + ', Inner SPARC Realty Corporation';
    var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#2B2B33;">' + ec_esc_(full).replace(/\n/g, '<br>') + '</div>';
    try { target.reply(full, cm_mailOpts_({ htmlBody: html })); }
    catch (fromErr) { target.reply(full, cm_mailOpts_({ htmlBody: html }, false)); }   // retry without the alias if Gmail rejects it
    cm_syncRow_(sh, row);
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { try { lock.releaseLock(); } catch (x) {} }
}

// ── Trigger (every 5 min) ────────────────────────────────────
function cm_processReplies() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) {
    var busy = { busy: true, message: 'Reply sync is busy. Retry after the current run finishes.' };
    Logger.log(JSON.stringify(busy));
    return busy;
  }
  try {
    var result = cm_syncAll_('', 3);
    Logger.log(JSON.stringify(result, null, 2));
    return result;
  } finally { lock.releaseLock(); }
}
// Run ONCE from the editor (this also asks you to authorize Gmail access). Safe to run again.
function cm_installTrigger() {
  GmailApp.getInboxUnreadCount();
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'cm_processReplies'; });
  if (!has) ScriptApp.newTrigger('cm_processReplies').timeBased().everyMinutes(5).create();
  Logger.log('Client reply trigger ensured.');
}

function cm_authorizeGmail() {
  GmailApp.getInboxUnreadCount();
  Logger.log('Gmail access authorized.');
}
