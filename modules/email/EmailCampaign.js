/**
 * @module Email
 * Apps Script reference for bulk Email Campaigns, send logs, and open tracking.
 * Dependencies: Email Campaigns, Email Send Log
 */
// ============================================================
// Inner SPARC CRM — EmailCampaign.gs (admin broadcast emails)
// ============================================================

// ── SAFETY SWITCHES ──────────────────────────────────────────
var EC_TEST_MODE_ = false;                       // true = ONLY allowlisted addresses receive anything
var EC_TEST_ALLOWLIST_ = ['arevalo.innersparc@gmail.com']; // <-- CHANGE: your own account email(s)
var EC_TRACKING_URL_ = 'https://script.google.com/macros/s/AKfycbyc2PCgTREP_20ipphC-nMNeXPXTfmeDGzsV5uAfGBJPyPjs-fpv07U6HpY8ROnkE_q/exec';                      // later: your deployed /exec URL. Blank = no open tracking, please change to main url once code is transffereed to main.

var EC_SHEET_CAMPAIGNS_ = 'Email Campaigns';
var EC_SHEET_LOG_       = 'Email Send Log';
var EC_SHEET_OPENS_     = 'Email Open Log';
var EC_FOOTER_URL_ = 'https://i.imgur.com/j4iFl10.png';
var EC_LOGO_URL_        = 'https://i.imgur.com/TcCQCER.png';

var EC_CAMPAIGN_HEADERS_ = ['Campaign ID','Created At','Created By','Subject','Recipient Mode','Recipient Value',
  'Headline','Greeting','Body HTML','Signoff','Status','Scheduled For','Sent At','Recipient Count','Success Count','Failure Count'];
var EC_LOG_HEADERS_ = ['Timestamp','Campaign ID','Email','Display Name','Status','Error','Tracking ID','Opened At','Open Count','Last Opened At'];
var EC_OPEN_HEADERS_ = ['Timestamp','Tracking ID','Campaign ID','Email'];

// ── Sheet helpers (only creates a sheet when create === true) ──
function ec_sheet_(name, headers, create) {
  var ss = getSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh && create) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#222689').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}
function ec_findRow_(sh, id) {
  if (!sh || sh.getLastRow() < 2) return -1;
  var ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === String(id || '').trim()) return i + 2;
  }
  return -1;
}
function ec_requireAdmin_(email) {   // name kept so you don't have to edit every caller; it now means "Admin or Agent"
  if (!isAdmin_(email) && !isAgent_(email)) throw new Error('Not authorized. Admin or Agent access required.');
}
function ec_isOwner_(createdBy, userEmail) {
  return String(createdBy || '').trim().toLowerCase() === String(userEmail || '').trim().toLowerCase();
}
function ec_esc_(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
function ec_parseManual_(value) {
  var seen = {}, valid = [], invalid = [];
  String(value || '').split(/[;,\s]+/).forEach(function (e) {
    e = e.trim().toLowerCase();
    if (!e) return;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { if (!seen[e]) { seen[e] = true; valid.push(e); } }
    else invalid.push(e);
  });
  return { valid: valid, invalid: invalid };
}
function ec_fmt_(v) {
  return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a') : (v || '');
}

// ── Row <-> object ───────────────────────────────────────────
var EC_BODY_OVERFLOW_COLUMNS_ = 23;

function ec_readCampaign_(sheet, row) {
  var width = Math.min(sheet.getLastColumn(), EC_CAMPAIGN_HEADERS_.length + EC_BODY_OVERFLOW_COLUMNS_);
  return ec_rowToObj_(sheet.getRange(row, 1, 1, width).getValues()[0]);
}

function ec_rowToObj_(r) {
  return {
    campaignId: String(r[0] || ''), createdAt: r[1], createdBy: r[2] || '', subject: r[3] || '',
    recipientMode: r[4] || 'all', recipientValue: r[5] || '', headline: r[6] || '', greeting: r[7] || '',
    bodyHtml: (r[8] || '') + r.slice(EC_CAMPAIGN_HEADERS_.length).map(function (part) { return String(part || '').slice(1); }).join(''), signoff: r[9] || '', status: r[10] || 'Draft', scheduledFor: r[11],
    sentAt: r[12], recipientCount: Number(r[13]) || 0, successCount: Number(r[14]) || 0, failureCount: Number(r[15]) || 0
  };
}
function ec_objToRow_(c) {
  return [c.campaignId, c.createdAt, c.createdBy, c.subject, c.recipientMode, c.recipientValue,
    c.headline, c.greeting, c.bodyHtml, c.signoff, c.status, c.scheduledFor || '', c.sentAt || '',
    c.recipientCount || 0, c.successCount || 0, c.failureCount || 0];
}
function ec_audienceLabel_(mode, value) {
  if (mode === 'role') return 'Role: ' + value;
  if (mode === 'landing') return 'Landing-page leads';
  if (mode === 'manual' || mode === 'buyers') {
    var mc = ec_parseManual_(value).valid.length;
    return mc + ' buyer email' + (mc === 1 ? '' : 's');
  }
  if (mode === 'specific') {
    var n = String(value || '').split(';').filter(function (x) { return x.trim(); }).length;
    return n + ' specific recipient' + (n === 1 ? '' : 's');
  }
  return 'Everyone (all CRM users)';
}
function ec_clientView_(c, withBody) {
  var o = {};
  for (var k in c) o[k] = c[k];
  o.createdAt = ec_fmt_(c.createdAt);
  o.sentAt = ec_fmt_(c.sentAt);
  o.scheduledFor = c.scheduledFor instanceof Date ? c.scheduledFor.toISOString() : String(c.scheduledFor || '');
  o.scheduledForLabel = c.scheduledFor instanceof Date ? ec_fmt_(c.scheduledFor) : '';
  if (['buyers', 'landing'].indexOf(o.recipientMode) >= 0) o.recipientValue = String(o.recipientValue || '').replace(/^(admin|agent);/, '');
  o.audienceLabel = ec_audienceLabel_(c.recipientMode, c.recipientValue);
  o.snippet = ec_htmlToText_(c.bodyHtml.replace(/<[^>]*$/, '')).replace(/\s+/g, ' ').slice(0, 120);
  if (!withBody) delete o.bodyHtml;   // the list doesn't need the full body; it's fetched when you open/edit/preview
  return o;
}
function ec_saveCampaign_(c) {
  var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, true);
  var row = ec_findRow_(sh, c.campaignId);
  var vals = ec_objToRow_(c);
  var body = String(c.bodyHtml || '');
  var chunks = [];
  for (var start = 0; start < body.length;) {
    var end = start + 40000;
    if (/[\uD800-\uDBFF]/.test(body.charAt(end - 1))) end++;
    chunks.push(body.slice(start, end));
    start = end;
  }
  if (chunks.length > EC_BODY_OVERFLOW_COLUMNS_ + 1) throw new Error('This email is too large. Remove an image or choose a smaller file.');
  vals[8] = chunks.shift() || '';
  for (var i = 0; i < EC_BODY_OVERFLOW_COLUMNS_; i++) vals.push(chunks[i] ? ':' + chunks[i] : '');
  if (sh.getMaxColumns() < vals.length) sh.insertColumnsAfter(sh.getMaxColumns(), vals.length - sh.getMaxColumns());
  if (row > 0) sh.getRange(row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
}

// ── Sanitizing + email-safe styling ──────────────────────────
function ec_cleanCss_(css) {
  return String(css || '').replace(/expression\s*\(/gi, '')
    .replace(/url\s*\(\s*["']?\s*(?:javascript|vbscript|data|file|about|blob)\s*:[^)]*\)/gi, 'url()')
    .replace(/@import/gi, '').replace(/behaviou?r\s*:/gi, '').replace(/["<>]/g, '');
}
var EC_INLINE_IMAGE_ = /(<img\b[^>]*?\ssrc=)"data:image\/(png|jpeg|gif);base64,([A-Za-z0-9+/]+={0,2})"/gi;

function ec_sanitizeHtml_(html) {
  var out = String(html || '');
  var images = [];
  out = out.replace(EC_INLINE_IMAGE_, function (match, prefix, type, data) {
    images.push('data:image/' + type + ';base64,' + data);
    return prefix + '"ec-inline-image-' + (images.length - 1) + '"';
  });
  out = out.replace(/<!--[\s\S]*?-->/g, '');
  out = out.replace(/<\s*(script|iframe|object|embed|form|svg|math|noscript|template|style|link|meta|base|applet|audio|video|canvas)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '');
  out = out.replace(/<\s*\/?\s*(script|iframe|object|embed|form|input|select|textarea|svg|math|link|meta|base|style|applet|audio|video|source|track|canvas|noscript|template)\b[^>]*>/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '').replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '').replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '');
  out = out.replace(/\s(href|src|background|action|formaction)\s*=\s*("|')\s*(?:javascript|vbscript|data|file|about|blob)\s*:[^"']*\2/gi,
    function (m, attr) { return ' ' + attr + '="#"'; });
  out = out.replace(/style\s*=\s*"([^"]*)"/gi, function (m, css) { return 'style="' + ec_cleanCss_(css) + '"'; });
  out = out.replace(/style\s*=\s*'([^']*)'/gi, function (m, css) { return 'style="' + ec_cleanCss_(css) + '"'; });
  return out.replace(/(<img\b[^>]*?\ssrc=)"ec-inline-image-(\d+)"/gi, function (match, prefix, index) {
    return images[index] ? prefix + '"' + images[index] + '"' : match;
  });
}
function ec_withStyle_(html, tag, style) {
  var re = new RegExp('<' + tag + '\\b((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>', 'gi');
  return String(html).replace(re, function (m, rest) {
    var body = rest || '';
    if (/style\s*=\s*"/i.test(body)) {
      body = body.replace(/style\s*=\s*"([^"]*)"/i, function (mm, css) { return 'style="' + style + ';' + css + '"'; });
    } else {
      body += ' style="' + style + '"';
    }
    return '<' + tag + body + '>';
  });
}
function ec_styleBody_(html) {
  var o = ec_sanitizeHtml_(html);
  o = ec_withStyle_(o, 'p', 'margin:0 0 14px;font-size:15px;line-height:1.7;color:#2B2B33');
  o = ec_withStyle_(o, 'div', 'font-size:15px;line-height:1.7;color:#2B2B33');
  o = ec_withStyle_(o, 'h1', 'margin:0 0 10px;font-size:24px;line-height:1.3;font-weight:700;color:#1B1B22');
  o = ec_withStyle_(o, 'h2', 'margin:0 0 9px;font-size:20px;line-height:1.3;font-weight:700;color:#1B1B22');
  o = ec_withStyle_(o, 'h3', 'margin:0 0 8px;font-size:17px;line-height:1.35;font-weight:700;color:#1B1B22');
  o = ec_withStyle_(o, 'ul', 'margin:0 0 14px;padding-left:24px');
  o = ec_withStyle_(o, 'ol', 'margin:0 0 14px;padding-left:24px');
  o = ec_withStyle_(o, 'li', 'margin:0 0 6px;font-size:15px;line-height:1.7');
  o = ec_withStyle_(o, 'blockquote', 'margin:0 0 14px;padding:10px 16px;border-left:4px solid #222689;background:#F6F7FB;color:#5C5C68');
  o = ec_withStyle_(o, 'a', 'color:#222689;text-decoration:underline');
  o = ec_withStyle_(o, 'b', 'font-weight:700');
  o = ec_withStyle_(o, 'strong', 'font-weight:700');
  return o;
}
function ec_htmlToText_(html) {
  return String(html || '').replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/\s*(p|div|li|h[1-6]|tr|blockquote)\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '• ').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n').trim();
}

// ── Branded email ────────────────────────────────────────────
function ec_pixel_(trackingId) {
  if (!EC_TRACKING_URL_) return '';
  return '<img src="' + EC_TRACKING_URL_ + '?action=track&id=' + encodeURIComponent(trackingId) +
    '" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">';
}
function ec_buildHtml_(c, name, pixel) {
  var who = name || 'there';
  var greeting = String(c.greeting || 'Hi [Agent Name],').replace(/\[Agent Name\]/g, who);
  var body = ec_styleBody_(String(c.bodyHtml || '').replace(/\[Agent Name\]/g, ec_esc_(who)));
  var signoff = String(c.signoff || '').replace(/\[Agent Name\]/g, who).split(/\n\s*\n/).filter(function (p) { return p.trim(); })
    .map(function (p) {
      return '<p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:#2B2B33;">' + ec_esc_(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>' +
    '<body style="margin:0;padding:0;background:#F3F4FA;font-family:Arial,Helvetica,sans-serif;color:#2B2B33;">' +
    '<div style="padding:24px 10px;"><div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #E3E7F0;border-radius:14px;overflow:hidden;">' +
      '<div style="text-align:center;padding:26px 28px 16px;">' +
        '<img src="' + EC_LOGO_URL_ + '" alt="Inner SPARC Realty Corporation" width="150" style="display:block;margin:0 auto 10px;max-width:60%;height:auto;">' +
        '<div style="font-size:19px;font-weight:700;color:#222689;">Inner SPARC Realty Corporation</div>' +
        (c.headline ? '<div style="font-size:13px;color:#8B8B98;margin-top:3px;">' + ec_esc_(c.headline) + '</div>' : '') +
      '</div><div style="height:3px;background:#1C7D38;"></div>' +
      '<div style="padding:26px 30px 8px;">' +
        '<div style="font-size:22px;font-weight:700;color:#1B1B22;margin:0 0 12px;">' + ec_esc_(greeting) + '</div>' +
        body + signoff +
      '</div>' +
      '<div style="border-top:1px solid #EDEDF3;margin:10px 30px 0;padding:16px 0 22px;font-size:12px;line-height:1.6;color:#9A9AA6;">' +
        'If you have questions, please coordinate with the Inner SPARC Realty team.</div>' +
      '<div style="border-top:1px solid #EDEDF3;text-align:center;padding:14px;font-size:12px;color:#222689;font-weight:700;">' +
        'Together, We Rise. Together, We Grow!</div>' +
      ('<img src="' + ec_esc_(c.footerImageUrl || EC_FOOTER_URL_) + '" alt="Inner SPARC Realty Corporation" width="620" style="display:block;width:100%;max-width:620px;height:auto;border:0;">') +
    '</div></div>' + (pixel || '') + '</body></html>';
}
function ec_plain_(c, name) {
  var who = name || 'there';
  return [String(c.greeting || 'Hi [Agent Name],').replace(/\[Agent Name\]/g, who), '',
    ec_htmlToText_(String(c.bodyHtml || '').replace(/\[Agent Name\]/g, who)), '',
    String(c.signoff || '').replace(/\[Agent Name\]/g, who), '', '— Inner SPARC Realty Corporation'].join('\n');
}

// ── Recipients (from Admin_Accounts + Agent_Accounts, active only) ──
function ec_allAccounts_(keepBoth) {
  var out = [], seen = {};
  [[SHEET_ADMIN_ACCOUNTS, 'Admin'], [SHEET_AGENT_ACCOUNTS, 'Agent']].forEach(function (p) {
    var sh = getSpreadsheet().getSheetByName(p[0]);
    sheetRowsToObjects_(sh, { excludeFields: ['pin'] }).forEach(function (r) {
      var email = String(r.email || '').trim().toLowerCase();
      var key = keepBoth ? email + '|' + p[1].toLowerCase() : email;
      if (!email || email.indexOf('@') < 0 || seen[key]) return;
      if (String(r.status || 'active').toLowerCase() !== 'active') return;
      seen[key] = true;
      out.push({ email: email, name: String(r.name || email).trim(), role: p[1] });
    });
  });
  return out;
}
function ec_buyerSession_(email, token) {
  if (!ec_isOwner_(calendarAgent_(token), email)) throw new Error('Not authorized.');
  var role = calendarSessionRole_(token);
  if (role === 'admin' ? !isAdmin_(email) : role !== 'agent' || !isAgent_(email)) throw new Error('Not authorized.');
  return role === 'admin';
}

function ec_buyerContacts_(email, admin) {
  var leads = getLeadsForRole_(email, admin);
  if (!leads.ok) throw new Error(leads.error);
  var contacts = new Map();
  function add(address, name) {
    address = String(address || '').trim().toLowerCase();
    if (!/^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]+$/.test(address)) return;
    var label = String(name || '').trim();
    if (!contacts.has(address) || (label && contacts.get(address).name === address)) {
      contacts.set(address, { email: address, name: label || address, role: 'Buyer / Client' });
    }
  }
  leads.data.forEach(function (lead) { add(lead.email, lead.name); });
  var sheet = ec_sheet_(CM_SHEET_THREADS_, CM_THREAD_HEADERS_, false);
  if (sheet && sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues().forEach(function (row) {
      if (String(row[0]).indexOf('CMP-') === 0 || !String(row[0] || '').trim()) return;
      if (admin || ec_isOwner_(row[3], email)) add(row[2], row[1]);
    });
  }
  return Array.from(contacts.values()).sort(function (a, b) { return a.name.localeCompare(b.name); });
}

function ec_listBuyerRecipients(email, token) {
  try { return { ok: true, users: ec_buyerContacts_(email, ec_buyerSession_(email, token)) }; }
  catch (e) { return { ok: false, error: e.message }; }
}

function ec_landingContacts_(email, admin, selected) {
  var agent = admin ? '' : normalizeOwner_(getAgentNameByEmail_(email));
  if (!admin && !agent) return [];

  var mirror = crm3LPMCurrent_(SpreadsheetApp.openById(CRM3_LPM_BOOK_));
  var headers = mirror.values[0];
  var col = {};
  headers.forEach(function (name, i) { col[name] = i; });
  var contacts = [];
  for (var i = 1; i < mirror.values.length; i++) {
    var row = mirror.values[i];
    if (row[col.queueStatus] !== 'MIRROR_ONLY') continue;
    var owners = String(row[col.agent] || '').split(',').map(normalizeOwner_);
    if (!admin && owners.indexOf(agent) < 0) continue;
    var address = String(row[col.email] || '').trim().toLowerCase();
    if (!/^[^\s@;,<>]+@[^\s@;,<>]+\.[^\s@;,<>]+$/.test(address)) continue;

    // Pin the address the sender reviewed, even if the source keeps the same lead ID.
    var id = String(row[col.id]);
    if (selected && !selected.has(id)) continue;
    var token = id + '|' + crm3LPMHash_(address);
    if (selected && selected.get(id) !== token) continue;
    contacts.push({
      token: token,
      name: String(row[col.name] || '').trim(),
      email: address,
      role: String(row[col.leadSourcePage] || '').trim()
    });
  }
  return contacts;
}

function ec_listLandingRecipients(email, token) {
  try {
    var admin = ec_buyerSession_(email, token);
    return { ok: true, users: ec_landingContacts_(email, admin).filter(function (contact) {
      return !cm_marketingStopped_(contact.email);
    }) };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_resolveRecipients_(mode, value, email, buyerAdmin) {
  var list;
  mode = String(mode || 'all');
  if (mode === 'manual') {
    list = ec_parseManual_(value).valid.map(function (e) { return { email: e, name: '', role: 'Buyer' }; });
  } else if (mode === 'buyers') {
    var selectedBuyers = new Set(ec_parseManual_(value).valid);
    list = ec_buyerContacts_(email, buyerAdmin).filter(function (u) { return selectedBuyers.has(u.email); });
  } else if (mode === 'landing') {
    var selected = new Map();
    String(value || '').split(';').forEach(function (token) {
      if (/^LPM-[a-f0-9]{64}(?:-\d+)?\|[a-f0-9]{64}$/.test(token)) {
        selected.set(token.split('|')[0], token);
      }
    });
    var seen = new Set();
    list = selected.size ? ec_landingContacts_(email, buyerAdmin, selected).filter(function (contact) {
      if (seen.has(contact.email)) return false;
      seen.add(contact.email);
      return true;
    }) : [];
  } else if (mode === 'role') {
    var want = String(value || '').trim().toLowerCase();
    list = ec_allAccounts_(true).filter(function (u) { return u.role.toLowerCase() === want; });
  } else if (mode === 'specific') {
    var exact = {}, bare = {}, used = {};
    String(value || '').split(';').forEach(function (t) {
      t = t.trim().toLowerCase(); if (!t) return;
      if (t.indexOf('|') > -1) exact[t] = true; else bare[t] = true;   // bare = older drafts saved before role was added
    });
    list = ec_allAccounts_(true).filter(function (u) {
      if (used[u.email]) return false;
      if (exact[u.email + '|' + u.role.toLowerCase()] || bare[u.email]) { used[u.email] = true; return true; }
      return false;
    });
  } else {
    list = ec_allAccounts_(false);
  }
  if (EC_TEST_MODE_) {
    var allow = {};
    EC_TEST_ALLOWLIST_.forEach(function (e) { allow[String(e).trim().toLowerCase()] = true; });
    list = list.filter(function (u) { return allow[u.email]; });
  }
  return list.filter(function (recipient) { return !cm_marketingStopped_(recipient.email); });
}

// ── Validation / payload ─────────────────────────────────────
function ec_hasBody_(html) {
  var clean = ec_sanitizeHtml_(html);
  return !!ec_htmlToText_(clean) || !!clean.match(EC_INLINE_IMAGE_) || /<img\b[^>]*\ssrc="https:\/\/[^"\s]+"[^>]*>/i.test(clean);
}
function ec_validate_(p, needBody) {
  var subject = String(p.subject || '').trim();
  if (!subject) return 'Subject is required.';
  if (subject.length > 250) return 'Subject is too long (250 characters maximum).';
  var mode = String(p.recipientMode || 'all');
  if (['all', 'role', 'specific', 'manual', 'buyers', 'landing'].indexOf(mode) < 0) return 'Invalid audience.';
  if (mode === 'role' && ['admin', 'agent'].indexOf(String(p.recipientValue || '').toLowerCase()) < 0) return 'Please choose a role.';
  if ((mode === 'specific' || mode === 'buyers') && !String(p.recipientValue || '').trim()) return 'Please select at least one recipient.';
  if (mode === 'landing') {
    var selection = String(p.recipientValue || '');
    if (!selection && needBody) return 'Please select at least one landing-page lead.';
    if (selection.length > 49000) return 'Please select fewer landing-page leads for this email.';
    if (selection && !selection.split(';').every(function (token) {
      return /^LPM-[a-f0-9]{64}(?:-\d+)?\|[a-f0-9]{64}$/.test(token);
    })) return 'Invalid landing-page lead selection.';
  }
  if (mode === 'manual') {
    var pm = ec_parseManual_(p.recipientValue);
    if (!pm.valid.length) return 'Please enter at least one buyer email.';
    if (pm.invalid.length) return 'Invalid email address: ' + pm.invalid[0];
    if (pm.valid.length > 100) return 'Please send to 100 buyers or fewer at a time.';
  }
  if (needBody && !ec_hasBody_(p.bodyHtml)) return 'The message body is empty.';
  return '';
}
function ec_content_(p) {
  if (String(p.bodyHtml || '').length > 960000) {
    throw new Error('This email is too large. Remove an image or choose a smaller file.');
  }
  return {
    subject: String(p.subject || '').trim(), headline: String(p.headline || '').trim(),
    greeting: String(p.greeting || '').trim(), bodyHtml: ec_sanitizeHtml_(p.bodyHtml), signoff: String(p.signoff || '').trim()
  };
}
function ec_fromPayload_(userEmail, p) {
  var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, true);
  var c = ec_content_(p);
  c.campaignId = ''; c.createdAt = new Date(); c.createdBy = userEmail; c.status = 'Draft';
  c.scheduledFor = ''; c.sentAt = ''; c.recipientCount = 0; c.successCount = 0; c.failureCount = 0;
  if (p.campaignId) {
    var row = ec_findRow_(sh, p.campaignId);
    if (row > 0) {
      var ex = ec_readCampaign_(sh, row);
      if (['Draft', 'Scheduled'].indexOf(ex.status) < 0) return { error: 'That email was already sent and cannot be changed.' };
            if (!ec_isOwner_(ex.createdBy, userEmail)) return { error: 'You can only edit your own emails.' };
      c.campaignId = ex.campaignId; c.createdAt = ex.createdAt || c.createdAt; c.createdBy = ex.createdBy || userEmail;
    }
  }
  if (!c.campaignId) c.campaignId = 'CMP-' + Date.now();
  c.recipientMode = String(p.recipientMode || 'all');
  c.recipientValue = c.recipientMode === 'manual'
    ? ec_parseManual_(p.recipientValue).valid.join(';')
    : String(p.recipientValue || '');
  return { campaign: c };
}

// ── Delivery ─────────────────────────────────────────────────
function ec_mimeBase64Lines_(value) {
  return (value.match(/.{1,76}/g) || []).join('\r\n');
}

function ec_sendUtf8_(to, subject, plain, html, replyTo) {
  if (cm_checkMarketingStopBeforeSend_(to)) throw new Error('Recipient opted out of marketing. No email was sent.');
  if (CM_TRACK_CAMPAIGN_REPLIES_) replyTo = cm_replyMailbox_();
  var sender = cm_owner_();
  [to, sender, replyTo].forEach(function (address) {
    if (address && (!/^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(address) ||
        /@(gmial|gamil|gmai)\.com$/i.test(address))) throw new Error('Invalid email address.');
  });

  // Pull inline images out of the HTML once, so both send paths use the same content.
  var inline = [];
  html = html.replace(EC_INLINE_IMAGE_, function (match, prefix, type, data) {
    var cid = Utilities.getUuid() + '@crm';
    inline.push({ cid: cid, type: type, data: data });
    return prefix + '"cid:' + cid + '"';
  });

  try {
    ec_sendWithMailApp_(to, subject, plain, html, replyTo, inline);
  } catch (mailError) {
    Logger.log('MailApp failed for ' + to + ': ' + mailError);
    try {
      ec_sendRawGmail_(to, subject, plain, html, replyTo, sender, inline);
    } catch (gmailError) {
      throw new Error('Send failed. MailApp: ' + mailError.message + ' | Gmail API: ' + gmailError.message);
    }
  }
}

// Path 1: Gmail API with a hand-built MIME message (same as before).
function ec_sendRawGmail_(to, subject, plain, html, replyTo, sender, inline) {
  var utf8 = Utilities.Charset.UTF_8;
  var subjectWords = (String(subject).match(/[\s\S]{1,10}/gu) || []).map(function (part) {
    return '=?UTF-8?B?' + Utilities.base64Encode(part, utf8) + '?=';
  });
  var alternative = 'alt-' + Utilities.getUuid();
  var related = 'rel-' + Utilities.getUuid();
  var images = inline.map(function (img) {
    return ['Content-Type: image/' + img.type, 'Content-Transfer-Encoding: base64',
      'Content-ID: <' + img.cid + '>', 'Content-Disposition: inline', '', ec_mimeBase64Lines_(img.data)].join('\r\n');
  });
  var headers = ['From: Inner SPARC Realty Corporation <' + sender + '>', 'To: ' + to,
    'Subject: ' + subjectWords.join('\r\n '), 'MIME-Version: 1.0'];
  if (replyTo) headers.push('Reply-To: ' + replyTo);
  var altType = 'Content-Type: multipart/alternative; boundary="' + alternative + '"';
  var lines = headers.concat(images.length
    ? ['Content-Type: multipart/related; type="multipart/alternative"; boundary="' + related + '"',
       '', '--' + related, altType, '']
    : [altType, '']);
  [['plain', plain], ['html', html]].forEach(function (part) {
    lines.push('--' + alternative, 'Content-Type: text/' + part[0] + '; charset=UTF-8',
      'Content-Transfer-Encoding: base64', '', ec_mimeBase64Lines_(Utilities.base64Encode(part[1], utf8)));
  });
  lines.push('--' + alternative + '--');
  if (images.length) {
    images.forEach(function (image) { lines.push('--' + related, image); });
    lines.push('--' + related + '--');
  }
  var raw = Utilities.base64EncodeWebSafe(lines.join('\r\n') + '\r\n', utf8).replace(/=+$/, '');
  Gmail.Users.Messages.send({ raw: raw }, 'me');
}

// Path 2: MailApp fallback. Uses a different sending route, so it can work when the API path is refused.
function ec_sendWithMailApp_(to, subject, plain, html, replyTo, inline) {
  var inlineImages = {};
  inline.forEach(function (img) {
    inlineImages[img.cid] = Utilities.newBlob(
      Utilities.base64Decode(img.data), 'image/' + img.type, img.cid.split('@')[0] + '.' + img.type);
  });
  var options = { name: 'Inner SPARC Realty Corporation', htmlBody: html, inlineImages: inlineImages };
  if (replyTo) options.replyTo = replyTo;
  MailApp.sendEmail(to, subject, plain, options);
}

// Run from the Apps Script editor. Sends two short test emails to ONE Yahoo address and reports which route works.
// Set the address below first.
function ec_diagnoseYahooSend() {
  var to = 'its_beasarong@yahoo.com';
  if (to.indexOf('PUT_') === 0) throw new Error('Set the Yahoo address first.');
  var out = {};
  try {
    ec_sendRawGmail_(to, 'TEST A - Gmail API', 'Plain test A', '<p>Test A (Gmail API)</p>', '', cm_owner_(), []);
    out.gmailApi = 'OK';
  } catch (e) { out.gmailApi = 'ERROR: ' + e; }
  try {
    MailApp.sendEmail(to, 'TEST B - MailApp', 'Plain test B', {
      htmlBody: '<p>Test B (MailApp)</p>', name: 'Inner SPARC Realty Corporation' });
    out.mailApp = 'OK';
  } catch (e) { out.mailApp = 'ERROR: ' + e; }
  Logger.log(JSON.stringify(out, null, 2));
  return out;
}

function ec_deliver_(c, recipients) {
  var logSh = ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, true);
  var ok = 0, fail = 0;
  recipients.forEach(function (r) {
    var status = 'Sent', err = '', tid = Utilities.getUuid();
    try {
      var plain = ec_plain_(c, r.name), html = ec_buildHtml_(c, r.name, ec_pixel_(tid));
      ec_sendUtf8_(r.email, c.subject, plain, html, CM_TRACK_CAMPAIGN_REPLIES_ ? cm_owner_() : c.createdBy);
      ok++;
      if (CM_TRACK_CAMPAIGN_REPLIES_) {
        try { cm_logCampaignThread_(c, r); } catch (te) { Logger.log('cm_logCampaignThread_ failed for ' + r.email + ': ' + te); }
      }
    } catch (e) { status = 'Failed'; err = String(e); fail++; tid = ''; }
    try { logSh.appendRow([new Date(), c.campaignId, r.email, r.name, status, err, tid, '', 0, '']); }
    catch (le) { Logger.log('ec_deliver_ log failed for ' + r.email + ': ' + le); }
  });
  c.status = fail === recipients.length ? 'Failed' : (fail > 0 ? 'Partially Sent' : 'Sent');
  c.sentAt = new Date(); c.scheduledFor = '';
  c.recipientCount = recipients.length; c.successCount = ok; c.failureCount = fail;
  ec_saveCampaign_(c);
  return { ok: true, campaignId: c.campaignId, status: c.status, recipientCount: recipients.length, successCount: ok, failureCount: fail };
}

// ── PUBLIC (called from the page) ────────────────────────────
function ec_listCampaigns(userEmail) {
  try {
    ec_requireAdmin_(userEmail);
    var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    if (!sh || sh.getLastRow() < 2) return { ok: true, campaigns: [], testMode: EC_TEST_MODE_ };
    var stats = {};
    var lg = ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, false);
    if (lg && lg.getLastRow() > 1) {
      lg.getRange(2, 2, lg.getLastRow() - 1, 8).getValues().forEach(function (r) {   // columns B..I only
        var id = String(r[0] || ''); if (!id) return;
        var s = stats[id] || (stats[id] = { sent: 0, opened: 0 });
        if (r[3] === 'Sent') { s.sent++; if (Number(r[7]) > 0) s.opened++; }
      });
    }
    var list = sh.getRange(2, 1, sh.getLastRow() - 1, EC_CAMPAIGN_HEADERS_.length).getValues()
        .filter(function (r) { return String(r[0] || '').trim() && ec_isOwner_(r[2], userEmail); })
      .map(function (r) {
        var o = ec_clientView_(ec_rowToObj_(r));
        var s = stats[o.campaignId] || { sent: 0, opened: 0 };
        o.openSent = s.sent; o.openedCount = s.opened;
        return o;
      })
      .sort(function (a, b) { return String(b.campaignId).localeCompare(String(a.campaignId)); });
    return { ok: true, campaigns: list, testMode: EC_TEST_MODE_, trackingOn: !!EC_TRACKING_URL_ };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_getCampaign(userEmail, campaignId) {
  try {
    ec_requireAdmin_(userEmail);
    var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    var row = ec_findRow_(sh, campaignId);
    if (row < 0) return { ok: false, error: 'That email could not be found.' };
    var c = ec_readCampaign_(sh, row);
    if (!ec_isOwner_(c.createdBy, userEmail)) return { ok: false, error: 'That email could not be found.' };
    return { ok: true, campaign: ec_clientView_(c, true) };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_listRecipients(userEmail) {
  try {
    ec_requireAdmin_(userEmail);
    return { ok: true, users: ec_allAccounts_(true), testMode: EC_TEST_MODE_ };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_previewRecipients(userEmail, mode, value, token) {
  try {
    ec_requireAdmin_(userEmail);
    return { ok: true, count: ec_resolveRecipients_(mode, value, userEmail, ['buyers', 'landing'].indexOf(String(mode)) >= 0 && ec_buyerSession_(userEmail, token)).length, testMode: EC_TEST_MODE_ };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_previewHtml(userEmail, payload) {
  try {
    ec_requireAdmin_(userEmail);
    return { ok: true, html: ec_buildHtml_(ec_content_(payload || {}), 'Juan Dela Cruz', '') };
  } catch (e) { return { ok: false, error: e.message }; }
}

// Sends ONE copy to the logged-in admin only. Writes nothing to any sheet.
function ec_sendTestEmail(userEmail, payload) {
  try {
    ec_requireAdmin_(userEmail);
    var c = ec_content_(payload || {});
    if (!c.subject) return { ok: false, error: 'Subject is required.' };
    if (!ec_hasBody_(c.bodyHtml)) return { ok: false, error: 'The message body is empty.' };
    var name = resolveDisplayName_(userEmail);
    ec_sendUtf8_(userEmail, '[TEST] ' + c.subject, ec_plain_(c, name), ec_buildHtml_(c, name, ''), '');
    return { ok: true, sentTo: userEmail };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_saveDraft(userEmail, payload, token) {
  try {
    ec_requireAdmin_(userEmail); payload = payload || {};
    if (String(payload.recipientMode) === 'landing') ec_buyerSession_(userEmail, token);
    var bad = ec_validate_(payload, false); if (bad) return { ok: false, error: bad };
    var r = ec_fromPayload_(userEmail, payload); if (r.error) return { ok: false, error: r.error };
    r.campaign.status = 'Draft';
    ec_saveCampaign_(r.campaign);
    return { ok: true, campaignId: r.campaign.campaignId, status: 'Draft' };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_sendCampaign(userEmail, payload, token) {
  var lock = LockService.getUserLock();   // user lock: does NOT block lead edits/transfers
  try { lock.waitLock(30000); } catch (e) { return { ok: false, error: 'The server is busy. Please try again.' }; }
  try {
    ec_requireAdmin_(userEmail); payload = payload || {};
    var bad = ec_validate_(payload, true); if (bad) return { ok: false, error: bad };
    var recipients = ec_resolveRecipients_(payload.recipientMode, payload.recipientValue, userEmail,
      ['buyers', 'landing'].indexOf(String(payload.recipientMode)) >= 0 && ec_buyerSession_(userEmail, token));
    if (!recipients.length) return { ok: false, error: 'No valid recipients matched that audience. Nothing was sent.' };
    var quota = MailApp.getRemainingDailyQuota();
    if (quota < recipients.length) return { ok: false, error: 'Not enough email quota: ' + quota + ' left today, ' + recipients.length + ' recipients. Nothing was sent.' };
    var r = ec_fromPayload_(userEmail, payload); if (r.error) return { ok: false, error: r.error };
    var c = r.campaign;
    c.status = 'Sending'; c.recipientCount = recipients.length;
    ec_saveCampaign_(c);   // written first so a timeout still leaves a trace
    return ec_deliver_(c, recipients);
  } catch (e) { return { ok: false, error: e.message }; }
  finally { try { lock.releaseLock(); } catch (x) {} }
}

function ec_scheduleCampaign(userEmail, payload, scheduledForIso, token) {
  try {
    ec_requireAdmin_(userEmail); payload = payload || {};
    var bad = ec_validate_(payload, true); if (bad) return { ok: false, error: bad };
    var when = new Date(scheduledForIso);
    if (isNaN(when.getTime())) return { ok: false, error: 'Please choose a valid send date/time.' };
    if (when.getTime() <= Date.now() + 60000) return { ok: false, error: 'Please choose a time at least a minute in the future.' };
    var r = ec_fromPayload_(userEmail, payload); if (r.error) return { ok: false, error: r.error };
    var c = r.campaign;
    if (c.recipientMode === 'buyers') {
      var admin = ec_buyerSession_(userEmail, token);
      var buyers = ec_resolveRecipients_('buyers', c.recipientValue, userEmail, admin);
      if (!buyers.length) return { ok: false, error: 'No selected buyers or clients are available.' };
      c.recipientValue = buyers.map(function (buyer) { return buyer.email; }).join(';');
      c.recipientValue = (admin ? 'admin;' : 'agent;') + c.recipientValue;
    }
    if (c.recipientMode === 'landing') {
      var landingAdmin = ec_buyerSession_(userEmail, token);
      var leads = ec_resolveRecipients_('landing', c.recipientValue, userEmail, landingAdmin);
      if (!leads.length) return { ok: false, error: 'No selected landing-page leads are available.' };
      c.recipientValue = (landingAdmin ? 'admin;' : 'agent;') + leads.map(function (lead) {
        return lead.token;
      }).join(';');
    }
    c.status = 'Scheduled'; c.scheduledFor = when;
    ec_saveCampaign_(c);
    var warning = '';
    try { ec_ensureTrigger_(); }
    catch (te) { warning = 'Scheduled, but the auto-send trigger could not be created. Run ec_installScheduleTrigger once from the editor.'; }
    return { ok: true, campaignId: c.campaignId, scheduledFor: ec_fmt_(when), warning: warning };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_cancelSchedule(userEmail, campaignId) {
  try {
    ec_requireAdmin_(userEmail);
    var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    var row = ec_findRow_(sh, campaignId);
    if (row < 0) return { ok: false, error: 'That email could not be found.' };
    var c = ec_readCampaign_(sh, row);
    if (c.status !== 'Scheduled') return { ok: false, error: 'Only a scheduled email can be canceled.' };
    if (!ec_isOwner_(c.createdBy, userEmail)) return { ok: false, error: 'That email could not be found.' };
    c.status = 'Draft'; c.scheduledFor = '';
    ec_saveCampaign_(c);
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}

function ec_deleteRowsWhere_(sh, colIdx, idSet) {
  if (!sh || sh.getLastRow() < 2) return 0;
  var vals = sh.getRange(2, colIdx + 1, sh.getLastRow() - 1, 1).getValues(), rows = [];
  vals.forEach(function (v, i) { if (idSet[String(v[0] || '').trim()]) rows.push(i + 2); });
  rows.reverse().forEach(function (r) { sh.deleteRow(r); });
  return rows.length;
}
// Deletes Draft / Sent / Partially Sent / Failed emails + their send log + open log rows.
function ec_deleteCampaigns(userEmail, ids) {
  var lock = LockService.getUserLock();
  try { lock.waitLock(10000); } catch (e) { return { ok: false, error: 'The server is busy. Please try again.' }; }
  try {
    ec_requireAdmin_(userEmail);
    if (!Array.isArray(ids) || !ids.length) return { ok: false, error: 'Nothing selected.' };
    var wanted = {}; ids.forEach(function (id) { wanted[String(id || '').trim()] = true; });
    var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    if (!sh || sh.getLastRow() < 2) return { ok: true, deleted: 0 };
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, EC_CAMPAIGN_HEADERS_.length).getValues();
    var del = {}, delRows = [];
    rows.forEach(function (r, i) {
      var id = String(r[0] || '').trim();
      if (wanted[id] && ec_isOwner_(r[2], userEmail) && ['Draft', 'Sent', 'Partially Sent', 'Failed'].indexOf(String(r[10])) > -1) { del[id] = true; delRows.push(i + 2); }
    });
    ec_deleteRowsWhere_(ec_sheet_(EC_SHEET_OPENS_, EC_OPEN_HEADERS_, false), 2, del);
    ec_deleteRowsWhere_(ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, false), 1, del);
    delRows.reverse().forEach(function (r) { sh.deleteRow(r); });
    return { ok: true, deleted: delRows.length };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { try { lock.releaseLock(); } catch (x) {} }
}

function ec_getCampaignLog(userEmail, campaignId) {
  try {
    ec_requireAdmin_(userEmail);
    var csh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    var crow = ec_findRow_(csh, campaignId);
    if (crow < 0 || !ec_isOwner_(csh.getRange(crow, 3).getValue(), userEmail)) return { ok: false, error: 'That email could not be found.' };
    var sh = ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, false);
    if (!sh || sh.getLastRow() < 2) return { ok: true, log: [] };
    var log = sh.getRange(2, 1, sh.getLastRow() - 1, EC_LOG_HEADERS_.length).getValues()
      .filter(function (r) { return String(r[1] || '') === String(campaignId); })
      .map(function (r) {
        return { timestamp: ec_fmt_(r[0]), email: r[2] || '', displayName: r[3] || '', status: r[4] || '', error: r[5] || '',
          openedAt: ec_fmt_(r[7]), openCount: Number(r[8]) || 0, lastOpenedAt: ec_fmt_(r[9]) };
      });
    return { ok: true, log: log };
  } catch (e) { return { ok: false, error: e.message }; }
}

// ── Scheduler (time trigger, every 5 min) ────────────────────
function ec_ensureTrigger_() {
  var has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'ec_processScheduledCampaigns'; });
  if (!has) ScriptApp.newTrigger('ec_processScheduledCampaigns').timeBased().everyMinutes(5).create();
}
// Run ONCE from the editor, in ONE project only.
function ec_installScheduleTrigger() { ec_ensureTrigger_(); Logger.log('Schedule trigger ensured.'); }

function ec_processScheduledCampaigns() {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) return;
  try {
    var sh = ec_sheet_(EC_SHEET_CAMPAIGNS_, EC_CAMPAIGN_HEADERS_, false);
    if (!sh || sh.getLastRow() < 2) return;
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, EC_CAMPAIGN_HEADERS_.length).getValues();
    var now = Date.now();
    rows.forEach(function (r, index) {
      var c = ec_rowToObj_(r);
      if (c.status !== 'Scheduled' || !c.scheduledFor) return;
      var due = new Date(c.scheduledFor).getTime();
      if (isNaN(due) || due > now) return;
      c = ec_readCampaign_(sh, index + 2);
      var recips;
      try {
        if (c.recipientMode === 'landing') {
          var role = String(c.recipientValue).split(';')[0];
          var authorized = role === 'admin' ? isAdmin_(c.createdBy) : role === 'agent' && isAgent_(c.createdBy);
          if (!authorized) {
            c.status = 'Failed'; c.scheduledFor = ''; ec_saveCampaign_(c);
            return;
          }
        }
        var buyerAdmin = ['buyers', 'landing'].indexOf(c.recipientMode) >= 0 && /^admin;/.test(c.recipientValue) && isAdmin_(c.createdBy);
        recips = ec_resolveRecipients_(c.recipientMode, c.recipientValue, c.createdBy, buyerAdmin);
      } catch (e) {
        Logger.log('Could not resolve scheduled campaign ' + c.campaignId + ': ' + e);
        return;
      }
      if (c.recipientMode === 'landing' && recips.length && MailApp.getRemainingDailyQuota() < recips.length) return;
      c.status = 'Sending'; ec_saveCampaign_(c);   // claim it so it can't double-send
      if (!recips.length) { c.status = 'Failed'; c.recipientCount = 0; c.sentAt = new Date(); ec_saveCampaign_(c); return; }
      try { ec_deliver_(c, recips); }
      catch (e) { Logger.log('scheduled send failed ' + c.campaignId + ': ' + e); c.status = 'Failed'; ec_saveCampaign_(c); }
    });
  } finally { lock.releaseLock(); }
}

// ── Open tracking (only used when EC_TRACKING_URL_ is set) ───
function ec_handleTrackingRequest_(e) {
  try {
    var id = String((e && e.parameter && e.parameter.id) || '').trim();
    if (id) { try { ec_recordOpen_(id); } catch (err) { Logger.log('ec_recordOpen_ failed: ' + err); } }
  } catch (x) {}
  return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
}
function ec_recordOpen_(trackingId) {
  var lock = LockService.getUserLock();
  try { lock.waitLock(10000); } catch (e) { return; }
  try {
    var sh = ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, false);
    if (!sh || sh.getLastRow() < 2) return;
    var ids = sh.getRange(2, 7, sh.getLastRow() - 1, 1).getValues(), row = -1;
    for (var i = 0; i < ids.length; i++) { if (String(ids[i][0]) === trackingId) { row = i + 2; break; } }
    if (row < 0) return;
    var v = sh.getRange(row, 1, 1, 10).getValues()[0], now = new Date();
    if (!v[7]) sh.getRange(row, 8).setValue(now);
    sh.getRange(row, 9).setValue((Number(v[8]) || 0) + 1);
    sh.getRange(row, 10).setValue(now);
    ec_sheet_(EC_SHEET_OPENS_, EC_OPEN_HEADERS_, true).appendRow([now, trackingId, v[1], v[2]]);
  } finally { lock.releaseLock(); }
}
