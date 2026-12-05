/**
 * @module Calendar
 * Apps Script reference server logic for Agent_Calendar_Notes.
 * Dependencies: Agent_Calendar_Notes
 */
//============================================
// Calendar.gs
//============================================
var CALENDAR_SHEET_ = 'Agent_Calendar_Notes';
var CALENDAR_REMINDER_FROM_ = 'innersparcrealtyservices@gmail.com';
var CALENDAR_REMINDER_FOOTER_IMAGE_ = 'https://i.imgur.com/j4iFl10.png';
var CALENDAR_LOCK_WAIT_MS_ = 25000;

// Tries the Script Lock, then the User Lock, until one is free.
function calendarAcquireLock_() {
  var locks = [LockService.getScriptLock(), LockService.getUserLock()];
  var deadline = Date.now() + CALENDAR_LOCK_WAIT_MS_;
  do {
    for (var i = 0; i < locks.length; i++) {
      if (locks[i].tryLock(1500)) return locks[i];
    }
  } while (Date.now() < deadline);
  throw new Error('The CRM is busy right now. Please wait a few seconds and press Save again.');
}
function calendarReleaseLock_(lock) {
  if (!lock) return;
  try { lock.releaseLock(); } catch (ignore) {}
}

// "kurt arevalo" / "JUAN DELA CRUZ" -> "Kurt Arevalo" / "Juan Dela Cruz"
function calendarTitleCase_(name) {
  return String(name || '').trim().toLowerCase()
    .replace(/(^|[\s\-'’])(\S)/g, function(m, sep, ch) { return sep + ch.toUpperCase(); });
}
// Calendar identity comes from a token issued only after successful PIN login.
function createCalendarSession_(email, role) {
  var token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('calendar:' + token, email.toLowerCase(), 21600);
  CacheService.getScriptCache().put('calendar-role:' + token, String(role || '').toLowerCase(), 21600);
  return token;
}
// Reports uses the role verified during PIN login, rather than email alone.
function calendarSessionRole_(token) {
  var role = CacheService.getScriptCache().get('calendar-role:' + String(token || ''));
  if (role !== 'agent' && role !== 'admin') throw new Error('Please sign out and sign in again to enable Reports.');
  return role;
}
function calendarAgent_(token) {
  var email = CacheService.getScriptCache().get('calendar:' + String(token || ''));
  if (!email || (!isAgent_(email) && !isAdmin_(email))) {
    throw new Error('Please sign out and sign in again to use your calendar.');
  }
  return email;
}
function calendarDate_(value) {
  var key = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error('Invalid calendar date.');
  var date = new Date(key + 'T00:00:00Z');
  if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== key) throw new Error('Invalid calendar date.');
  return key;
}
function calendarStoredDate_(value) {
  return value instanceof Date ? Utilities.formatDate(value, getSpreadsheet().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(value);
}
function getAgentCalendarNotes(token, month) {
  var lock = null;
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if ((role === 'admin' && !isAdmin_(email)) || (role === 'agent' && !isAgent_(email))) throw new Error('Not authorized.');
    month = String(month || '');
    calendarDate_(month + '-01');
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(CALENDAR_SHEET_);
    var notes = {};
    if (sheet && sheet.getLastRow() > 1) {
      var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
      var headers = sheet.getRange(1, 1, 1, 11).getDisplayValues()[0];
      if (rows.some(function(row) { return !row[4]; }) ||
          headers[7] !== 'reminderSentAt' ||
          headers[8] !== 'reminder24hSentAt' ||
          headers[9] !== 'reminder3hSentAt' ||
          headers[10] !== 'doneAt') {
        lock = calendarAcquireLock_();
        calendarEnsureIds_(sheet);
        rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
      }
      rows.forEach(function(row) {
        var date = calendarStoredDate_(row[1]);
        if (String(row[0]).toLowerCase() !== email || date.slice(0, 7) !== month) return;
        if (!notes[date]) notes[date] = [];
        var updated = row[3] instanceof Date ? row[3].getTime() : Date.parse(String(row[3] || ''));
        var doneAt = row[10] instanceof Date ? row[10].getTime() : Date.parse(String(row[10] || ''));
        notes[date].push({
          id: String(row[4]),
          text: String(row[2] || ''),
          time: row[5] instanceof Date ? Utilities.formatDate(row[5], ss.getSpreadsheetTimeZone(), 'HH:mm') : String(row[5] || ''),
          createdAt: row[6] ? (row[6] instanceof Date ? row[6].getTime() : Date.parse(String(row[6]))) || 0 : 0,
          updatedAt: isNaN(updated) ? 0 : updated,
          doneAt: isNaN(doneAt) ? 0 : doneAt
        });
      });
    }
    Object.keys(notes).forEach(function(date) {
      notes[date].sort(function(a, b) { return b.updatedAt - a.updatedAt; });
    });
    return { ok: true, notes: notes };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { calendarReleaseLock_(lock); }
}
function getAgentCalendarActivities(token, month) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if ((role === 'admin' && !isAdmin_(email)) || (role === 'agent' && !isAgent_(email))) throw new Error('Not authorized.');
    month = String(month || '');
    calendarDate_(month + '-01');
    var notes = {};
    calendarAddLeadActivities_(email, month, notes, role);
    Object.keys(notes).forEach(function(date) {
      notes[date].sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    });
    return { ok: true, notes: notes };
  } catch (e) { return { ok: false, error: e.message }; }
}
// Reads the activity date column first, then fetches full rows only for the selected month.
function calendarAddLeadActivities_(email, month, notes, role) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_LEAD_ACTIVITIES);
  if (!sheet || sheet.getLastRow() < 2) return;
  var leadsResult = getLeadsCached_();
  if (!leadsResult || !leadsResult.ok) throw new Error((leadsResult && leadsResult.error) || 'Unable to load leads.');
  var admin = role === 'admin';
  var allowedLeads = Object.create(null);
  var agentName = admin ? '' : normalizeOwner_(getAgentNameByEmail_(email));
  if (!admin && !agentName) throw new Error('Your agent account has no name. Ask an admin to update your account.');
  leadsResult.data.forEach(function(lead) {
    if (!admin && normalizeOwner_(lead.agent) !== agentName) return;
    allowedLeads[String(lead.id)] = { id: String(lead.id), name: String(lead.name || 'Lead #' + lead.id) };
  });
  var lastRow = sheet.getLastRow(), lastColumn = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0]
    .map(function(value) { return String(value || '').trim(); });
  var columns = {
    id: headers.indexOf('id'),
    leadId: headers.indexOf('leadId'),
    type: headers.indexOf('type'),
    description: headers.indexOf('description'),
    author: headers.indexOf('author'),
    createdAt: headers.indexOf('createdAt')
  };
  if ([columns.id, columns.leadId, columns.type, columns.description, columns.createdAt]
      .some(function(index) { return index < 0; })) {
    throw new Error('Lead_Activities is missing one or more required headers.');
  }
  var timezone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Asia/Manila';
  var dateValues = sheet.getRange(2, columns.createdAt + 1, lastRow - 1, 1).getValues();
  var matchingRows = [];
  for (var i = 0; i < dateValues.length; i++) {
    var rawDate = dateValues[i][0];
    if (!rawDate) continue;
    var recorded = rawDate instanceof Date ? rawDate : new Date(String(rawDate));
    if (isNaN(recorded.getTime())) continue;
    var date = Utilities.formatDate(recorded, timezone, 'yyyy-MM-dd');
    if (date.slice(0, 7) === month) matchingRows.push(i + 2);
  }
  var pos = 0;
  while (pos < matchingRows.length) {
    var start = pos;
    while (pos + 1 < matchingRows.length && matchingRows[pos + 1] === matchingRows[pos] + 1) pos++;
    var firstRow = matchingRows[start];
    var rowCount = pos - start + 1;
    var block = sheet.getRange(firstRow, 1, rowCount, lastColumn).getValues();
    block.forEach(function(row) {
      var lead = allowedLeads[String(row[columns.leadId] || '')];
      if (!lead) return;
      var recorded = row[columns.createdAt] instanceof Date ? row[columns.createdAt] : new Date(String(row[columns.createdAt] || ''));
      if (isNaN(recorded.getTime())) return;
      var date = Utilities.formatDate(recorded, timezone, 'yyyy-MM-dd');
      if (date.slice(0, 7) !== month) return;
      if (!notes[date]) notes[date] = [];
      notes[date].push({
        id: 'activity:' + String(row[columns.id] || ''),
        activity: true,
        leadId: lead.id,
        leadName: lead.name,
        type: crmActivityLabel_(row[columns.type]),
        text: String(row[columns.description] || ''),
        author: columns.author < 0 ? '' : String(row[columns.author] || ''),
        time: Utilities.formatDate(recorded, timezone, 'HH:mm'),
        updatedAt: recorded.getTime()
      });
    });
    pos++;
  }
}
// Migrate existing calendar rows by adding reminder status columns without changing note data.
function calendarEnsureIds_(sheet) {
  sheet.getRange(1, 1, 1, 11).setValues([[
    'agentEmail', 'date', 'note', 'updatedAt', 'noteId', 'noteTime', 'createdAt',
    'reminderSentAt', 'reminder24hSentAt', 'reminder3hSentAt', 'doneAt'
  ]]);
  if (sheet.getLastRow() < 2) return;
  var range = sheet.getRange(2, 5, sheet.getLastRow() - 1, 1);
  var values = range.getValues(), changed = false;
  values.forEach(function(row) { if (!row[0]) { row[0] = Utilities.getUuid(); changed = true; } });
  if (changed) range.setValues(values);
}
function saveAgentCalendarNote(token, date, note, noteId, remove, time) {
  var lock = null;
  try {
    var email = calendarAgent_(token);
    date = calendarDate_(date);
    note = String(note == null ? '' : note).trim();
    noteId = String(noteId || '');
    time = String(time || '').trim();
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Choose a valid time.');
    if (!remove && !note) throw new Error('Write a note before saving.');
    if (remove && !noteId) throw new Error('Select a saved note to delete.');
    if (note.length > 5000) throw new Error('Notes must be 5,000 characters or fewer.');
    lock = calendarAcquireLock_();
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(CALENDAR_SHEET_);
    if (!sheet) {
      if (remove || noteId) throw new Error('Note not found. Refresh your calendar.');
      sheet = ss.insertSheet(CALENDAR_SHEET_);
      sheet.appendRow(['agentEmail', 'date', 'note', 'updatedAt', 'noteId', 'noteTime', 'createdAt', 'reminderSentAt', 'reminder24hSentAt', 'reminder3hSentAt', 'doneAt']);
      sheet.setFrozenRows(1);
    }
    calendarEnsureIds_(sheet);
    var rows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues() : [];
    var rowNumber = 0;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === email && calendarStoredDate_(rows[i][1]) === date && String(rows[i][4]) === noteId) { rowNumber = i + 2; break; }
    }
    if (noteId && !rowNumber) throw new Error('Note not found. Refresh your calendar.');
    var now = new Date();
    var previousRow = rowNumber ? rows[rowNumber - 2] : null;
    var createdAt = previousRow ? previousRow[6] || '' : now;
    if (remove) {
      if (rowNumber) sheet.deleteRow(rowNumber);
      SpreadsheetApp.flush();
      return { ok: true, note: null, removedId: noteId };
    }
    var sameSchedule = previousRow && calendarStoredDate_(previousRow[1]) === date && String(previousRow[5] || '') === time;
    var reminderSentAt = sameSchedule ? previousRow[7] || '' : '';
    var reminder24hSentAt = sameSchedule ? previousRow[8] || '' : '';
    var reminder3hSentAt = sameSchedule ? previousRow[9] || '' : '';
    var doneAt = sameSchedule ? previousRow[10] || '' : '';
    rowNumber = rowNumber || sheet.getLastRow() + 1;
    // Preserve note text literally and write reminder status columns in one range call.
    sheet.getRange(rowNumber, 1, 1, 2).setNumberFormat('@').setValues([[email, date]]);
    sheet.getRange(rowNumber, 3).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(note).build());
    sheet.getRange(rowNumber, 4, 1, 8).setValues([[
      now, noteId || Utilities.getUuid(), time, createdAt,
      reminderSentAt, reminder24hSentAt, reminder3hSentAt, doneAt
    ]]);
    var savedId = noteId || String(sheet.getRange(rowNumber, 5).getValue());
    SpreadsheetApp.flush();
    return {
      ok: true,
      note: {
        id: savedId, text: note, time: time,
        createdAt: createdAt ? new Date(createdAt).getTime() : 0,
        updatedAt: now.getTime(),
        doneAt: doneAt instanceof Date ? doneAt.getTime() : (Date.parse(String(doneAt || '')) || 0)
      },
      removedId: ''
    };
  } catch (e) { return { ok: false, error: e.message }; }
  finally { calendarReleaseLock_(lock); }
}
function markAgentCalendarNoteDone(token, noteId) {
  var lock = null;
  try {
    var email = calendarAgent_(token);
    noteId = String(noteId || '');
    if (!noteId) throw new Error('Select a calendar note.');
    lock = calendarAcquireLock_();
    var sheet = getSpreadsheet().getSheetByName(CALENDAR_SHEET_);
    if (!sheet || sheet.getLastRow() < 2) throw new Error('Calendar note not found.');
    calendarEnsureIds_(sheet);
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).toLowerCase() === email && String(rows[i][4]) === noteId) {
        var doneAt = rows[i][10] || new Date();
        sheet.getRange(i + 2, 11).setValue(doneAt);
        SpreadsheetApp.flush();
        return { ok: true, doneAt: doneAt instanceof Date ? doneAt.getTime() : (Date.parse(String(doneAt)) || Date.now()) };
      }
    }
    throw new Error('Calendar note not found or it belongs to another agent.');
  } catch (e) { return { ok: false, error: e.message }; }
  finally { calendarReleaseLock_(lock); }
}
function getAgentCalendarReminderNotifications(token) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if ((role === 'admin' && !isAdmin_(email)) || (role === 'agent' && !isAgent_(email))) throw new Error('Not authorized.');
    var sheet = getSpreadsheet().getSheetByName(CALENDAR_SHEET_);
    if (!sheet || sheet.getLastRow() < 2) return { ok: true, data: [] };
    var headers = sheet.getRange(1, 1, 1, 11).getDisplayValues()[0];
    if (headers[10] !== 'doneAt' || headers[8] !== 'reminder24hSentAt' || headers[9] !== 'reminder3hSentAt') {
      var lock = calendarAcquireLock_();
      try { calendarEnsureIds_(sheet); } finally { calendarReleaseLock_(lock); }
    }
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
    var items = [];
    function stamp(value) {
      if (!value || String(value) === 'MISSED') return 0;
      if (value instanceof Date) return value.getTime();
      return Date.parse(String(value)) || 0;
    }
    rows.forEach(function(row) {
      if (String(row[0]).toLowerCase() !== email || row[10]) return;
      var date = calendarStoredDate_(row[1]);
      var time = row[5] instanceof Date
        ? Utilities.formatDate(row[5], getSpreadsheet().getSpreadsheetTimeZone(), 'HH:mm')
        : String(row[5] || '');
      if (!time) return;
      [
        { index: 8, label: '24-hour reminder', key: '24h' },
        { index: 9, label: '3-hour reminder', key: '3h' },
        { index: 7, label: 'Scheduled-time reminder', key: 'due' }
      ].forEach(function(config) {
        var sentAt = stamp(row[config.index]);
        if (!sentAt) return;
        items.push({
          id: String(row[4]) + ':' + config.key + ':' + date + ':' + time,
          noteId: String(row[4]),
          reminderType: config.label,
          date: date,
          time: time,
          text: String(row[2] || ''),
          firedAt: sentAt
        });
      });
    });
    items.sort(function(a, b) { return b.firedAt - a.firedAt; });
    return { ok: true, data: items };
  } catch (e) { return { ok: false, error: e.message }; }
}
// Run once as an admin to install or verify the five-minute calendar reminder job.
function setupAgentCalendarReminderTrigger() {
  requireAdmin_(Session.getEffectiveUser().getEmail());
  var matches = ScriptApp.getProjectTriggers().filter(function(trigger) {
    return trigger.getHandlerFunction() === 'sendAgentCalendarReminders_';
  });
  if (!matches.length) {
    ScriptApp.newTrigger('sendAgentCalendarReminders_').timeBased().everyMinutes(5).create();
  } else if (matches.length > 1) {
    matches.slice(1).forEach(function(trigger) { ScriptApp.deleteTrigger(trigger); });
  }
  Logger.log('Calendar reminder trigger is installed.');
}
function sendAgentCalendarReminders_() {
  // Serialize trigger runs for its owner without blocking the CRM's note-save
  // endpoints, which use ScriptLock while making short sheet updates.
  var lock = LockService.getUserLock();
  if (!lock.tryLock(10000)) return { ok: false, reason: 'busy' };
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(CALENDAR_SHEET_);
    if (!sheet || sheet.getLastRow() < 2) return { ok: true, sent: 0 };
    // Gmail only permits a From address configured as a Send mail as alias
    // for the account that owns this time-based trigger.
    var aliases = GmailApp.getAliases().map(function(alias) { return String(alias).toLowerCase(); });
    if (aliases.indexOf(CALENDAR_REMINDER_FROM_.toLowerCase()) < 0) {
      Logger.log('Calendar reminders not sent: add and verify ' + CALENDAR_REMINDER_FROM_ +
        ' as a Gmail Send mail as alias for the account that installed the trigger.');
      return { ok: false, sent: 0, error: 'Required sender alias is not configured: ' + CALENDAR_REMINDER_FROM_ };
    }
    calendarEnsureIds_(sheet);
    var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
    var timezone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Asia/Manila';
    var now = new Date(), sent = 0, maxPerRun = 25, agentNames = Object.create(null);
    var hourMs = 60 * 60 * 1000;
    rows.forEach(function(row, index) {
      if (sent >= maxPerRun) return;
      var email = String(row[0] || '').trim().toLowerCase();
      var date = calendarStoredDate_(row[1]);
      var time = row[5] instanceof Date
        ? Utilities.formatDate(row[5], timezone, 'HH:mm')
        : String(row[5] || '').trim();
      var isDone = !!row[10];
      if (!email || !time) return;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return;
      var scheduled;
      try { scheduled = Utilities.parseDate(date + ' ' + time, timezone, 'yyyy-MM-dd HH:mm'); }
      catch (ignore) { return; }
      if (!scheduled || isNaN(scheduled.getTime())) return;
      var remaining = scheduled.getTime() - now.getTime();
      var reminderType = '';
      var statusColumn = 0;
      var noteCreatedAt = row[6] instanceof Date
        ? row[6].getTime()
        : Date.parse(String(row[6] || ''));

      var existedBefore24HourPoint =
        !isNaN(noteCreatedAt) &&
        noteCreatedAt <= scheduled.getTime() - 24 * hourMs;

      if (!isDone && existedBefore24HourPoint &&
          remaining > 0 && remaining <= 24 * hourMs &&
          remaining > 3 * hourMs && !row[8]) {
        reminderType = '24-hour reminder';
        statusColumn = 9;
      } else if (remaining > 0 && remaining <= 3 * hourMs && !row[9]) {
        // The agent may still want the 3-hour heads-up even after marking
        // the note done from an earlier reminder notification.
        reminderType = '3-hour reminder';
        statusColumn = 10;
      } else if (!isDone && remaining <= 0 && !row[7]) {
        if (now.getTime() - scheduled.getTime() > 30 * 60 * 1000) {
          sheet.getRange(index + 2, 8).setValue('MISSED');
          return;
        }
        reminderType = 'scheduled-time reminder';
        statusColumn = 8;
      }
      if (!reminderType) return;
      if (MailApp.getRemainingDailyQuota() < 1) {
        Logger.log('Calendar reminder skipped: daily email quota is exhausted.');
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(agentNames, email)) {
        var displayName = String(getAgentDisplayNameByEmail_(email) || '').trim();
        if (!displayName) {
          // Admins are not in Agent_Accounts, so fall back to the general name lookup.
          var resolved = String(resolveDisplayName_(email) || '').trim();
          displayName = resolved.indexOf('@') > -1 ? '' : resolved;
        }
        agentNames[email] = calendarTitleCase_(displayName) || 'Agent';
      }
      var agent = agentNames[email];
      var subject = 'CRM Calendar Reminder — ' + reminderType;
      var noteText = String(row[2] || '');
      var displayDate = date;
      try {
        var dateParts = date.split('-');
        displayDate = new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2]))
          .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      } catch (ignoreDateFormat) {}
      var body = 'Hello ' + agent + ',\n\nThis is your ' + reminderType +
        ' for ' + displayDate + ' at ' + time + '.\n\n' + noteText +
        '\n\n— Inner SPARC Realty Corporation';
      var safeNote = typeof ec_esc_ === 'function'
        ? ec_esc_(noteText).replace(/\n/g, '<br>')
        : noteText.replace(/[&<>"']/g, function(ch) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]; }).replace(/\n/g, '<br>');
      var htmlBody = '';
      if (typeof ec_buildHtml_ === 'function') {
        htmlBody = ec_buildHtml_({
          greeting: 'Hi [Agent Name],',
          headline: reminderType,
          bodyHtml: '<p>This is your <strong>' + reminderType + '</strong> for:</p>' +
            '<p><strong>Date:</strong> ' + displayDate + '<br><strong>Time:</strong> ' + time + '</p>' +
            '<div style="padding:16px 18px;background:#F3F4FA;border-left:4px solid #222689;border-radius:8px;margin:18px 0;line-height:1.7;">' + safeNote + '</div>',
          signoff: 'Please mark this note as done in the CRM calendar when completed.',
          footerImageUrl: CALENDAR_REMINDER_FOOTER_IMAGE_
        }, agent, '');
      }
      try {
        GmailApp.sendEmail(email, subject, body, {
          from: CALENDAR_REMINDER_FROM_,
          name: 'Inner SPARC Realty Corporation',
          replyTo: CALENDAR_REMINDER_FROM_,
          htmlBody: htmlBody || '<div style="font-family:Arial,sans-serif;line-height:1.6"><p>Hello ' + agent + ',</p><p>This is your ' + reminderType + ' for ' + displayDate + ' at ' + time + '.</p><p>' + safeNote + '</p><p>— Inner SPARC Realty Corporation</p></div>',
          charset: 'UTF-8'
        });
        sheet.getRange(index + 2, statusColumn).setValue(new Date());
        sent++;
      } catch (mailError) {
        Logger.log('Calendar reminder email failed for row ' + (index + 2) + ': ' + mailError.message);
      }
    });
    SpreadsheetApp.flush();
    return { ok: true, sent: sent };
  } finally {
    lock.releaseLock();
  }
}


// Counts entries per month (notes + lead activities) so the side panel can list months that have data.
function getAgentCalendarMonthSummary(token) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if ((role === 'admin' && !isAdmin_(email)) || (role === 'agent' && !isAgent_(email))) throw new Error('Not authorized.');
    var ss = getSpreadsheet();
    var timezone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Asia/Manila';
    var months = {};
    function bump(key, field) {
      if (!months[key]) months[key] = { notes: 0, activities: 0 };
      months[key][field]++;
    }

    // Personal notes
    var sheet = ss.getSheetByName(CALENDAR_SHEET_);
    if (sheet && sheet.getLastRow() > 1) {
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function(row) {
        if (String(row[0]).toLowerCase() !== email) return;
        var date = calendarStoredDate_(row[1]);
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) bump(date.slice(0, 7), 'notes');
      });
    }

    // Lead activities (same visibility rules as getAgentCalendarActivities)
    var actSheet = ss.getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (actSheet && actSheet.getLastRow() > 1) {
      var leadsResult = getLeadsCached_();
      if (!leadsResult || !leadsResult.ok) throw new Error((leadsResult && leadsResult.error) || 'Unable to load leads.');
      var admin = role === 'admin';
      var agentName = admin ? '' : normalizeOwner_(getAgentNameByEmail_(email));
      if (!admin && !agentName) throw new Error('Your agent account has no name. Ask an admin to update your account.');
      var allowed = Object.create(null);
      leadsResult.data.forEach(function(lead) {
        if (!admin && normalizeOwner_(lead.agent) !== agentName) return;
        allowed[String(lead.id)] = true;
      });
      var lastRow = actSheet.getLastRow();
      var headers = actSheet.getRange(1, 1, 1, actSheet.getLastColumn()).getDisplayValues()[0]
        .map(function(v) { return String(v || '').trim(); });
      var leadCol = headers.indexOf('leadId'), dateCol = headers.indexOf('createdAt');
      if (leadCol < 0 || dateCol < 0) throw new Error('Lead_Activities is missing one or more required headers.');
      var leadIds = actSheet.getRange(2, leadCol + 1, lastRow - 1, 1).getValues();
      var dates = actSheet.getRange(2, dateCol + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < dates.length; i++) {
        if (!allowed[String(leadIds[i][0] || '')] || !dates[i][0]) continue;
        var recorded = dates[i][0] instanceof Date ? dates[i][0] : new Date(String(dates[i][0]));
        if (isNaN(recorded.getTime())) continue;
        bump(Utilities.formatDate(recorded, timezone, 'yyyy-MM'), 'activities');
      }
    }
    return { ok: true, months: months };
  } catch (e) { return { ok: false, error: e.message }; }
}
