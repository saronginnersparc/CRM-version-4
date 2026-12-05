/**
 * @module Sync & Automation
 * Apps Script reference for scheduled lead nurture automation.
 * Dependencies: Nurture Automation
 */

/**
 * NurtureAutomation.gs
 *
 * SAFE INITIAL VERSION:
 * - Does not send emails.
 * - Does not install an automatic trigger.
 * - Does not modify existing welcome-email functions.
 * - Uses Client Email Threads as the enrollment source.
 */

var NA_CONFIG = {
  TRACKING_SHEET: 'Nurture Automation',
  THREADS_SHEET: 'Client Email Threads',
  INTERVAL_DAYS: 3,
  MAX_EMAILS: 30,
  SEND_START_HOUR: 8,    // Manila time, 24h clock
  SEND_END_HOUR: 20,     // no sends at or after 8 PM
  DRY_RUN: false
};

var NA_HEADERS = [
  'Enrollment Key',
  'Lead ID',
  'Client Name',
  'Client Email',
  'Agent Email',
  'Welcome Sent At',
  'Next Email Number',
  'Next Send At',
  'Status',
  'Last Nurture Sent At',
  'Last Nurture Subject',
  'Reply Detected At',
  'Notes'
];

/**
 * Run this first.
 * Creates the tracking sheet without enrolling or emailing anyone.
 */
function na_setupTrackingSheet() {
var ss = SpreadsheetApp.openById('1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU');
var sheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);

  if (!sheet) {
    sheet = ss.insertSheet(NA_CONFIG.TRACKING_SHEET);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, NA_HEADERS.length)
      .setValues([NA_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, NA_HEADERS.length)
      .setFontWeight('bold');
    sheet.autoResizeColumns(1, NA_HEADERS.length);
  } else {
    var existing = sheet.getRange(
      1, 1, 1, Math.max(sheet.getLastColumn(), NA_HEADERS.length)
    ).getDisplayValues()[0];

    if (NA_HEADERS.some(function (header, i) {
      return existing[i] !== header;
    })) {
      throw new Error(
        'Tracking sheet headers do not match. ' +
        'No changes were made to existing rows.'
      );
    }
  }

  Logger.log('Tracking sheet is ready. No emails were sent.');
  return 'Tracking sheet ready. Dry-run only.';
}
/**
 * Preview genuine CRM leads who have a matching welcome-email record.
 * Does not create enrollments, modify sheets, or send emails.
 */
function na_previewEnrollment() {
  var ss = SpreadsheetApp.openById(
    '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
  );

  var leadsSheet = getLeadsSheet_();
  var threadsSheet = ss.getSheetByName(
    NA_CONFIG.THREADS_SHEET
  );

  if (!leadsSheet) {
    throw new Error('Missing sheet: Gmerged_Leads');
  }

  if (!threadsSheet) {
    throw new Error(
      'Missing sheet: ' + NA_CONFIG.THREADS_SHEET
    );
  }

  var leadValues = leadsSheet.getDataRange().getValues();
  var threadValues = threadsSheet.getDataRange().getValues();

  if (leadValues.length < 2) {
    Logger.log('No CRM leads found. No emails sent.');
    return 'No CRM leads found. No emails sent.';
  }

  var leadHeaders = leadValues[0].map(function (v) {
    return String(v).trim();
  });

  var threadHeaders = threadValues.length
    ? threadValues[0].map(function (v) {
        return String(v).trim();
      })
    : [];

  var li = {};
  var ti = {};

  leadHeaders.forEach(function (h, i) {
    li[h] = i;
  });

  threadHeaders.forEach(function (h, i) {
    ti[h] = i;
  });

  ['id', 'name', 'email', 'agent'].forEach(function (h) {
    if (li[h] === undefined) {
      throw new Error(
        'Missing column "' + h + '" in Gmerged_Leads'
      );
    }
  });

  [
    'Lead ID',
    'Client Email',
    'Agent Email',
    'Subject',
    'Sent At'
  ].forEach(function (h) {
    if (ti[h] === undefined) {
      throw new Error(
        'Missing column "' + h + '" in ' +
        NA_CONFIG.THREADS_SHEET
      );
    }
  });

  // Index only confirmed welcome-email conversation records.
  // Campaign IDs such as CMP-... remain in ClientMail,
  // but are not eligible for nurture enrollment.
  var welcomeRecords = {};

  for (var r = 1; r < threadValues.length; r++) {
    var tr = threadValues[r];

    var threadLeadId = String(
      tr[ti['Lead ID']] || ''
    ).trim();

    var threadEmail = String(
      tr[ti['Client Email']] || ''
    ).trim().toLowerCase();

    var subject = String(
      tr[ti['Subject']] || ''
    ).trim().toLowerCase();

    var sentAt = tr[ti['Sent At']];

    if (!threadLeadId ||
        /^CMP-/i.test(threadLeadId) ||
        !threadEmail ||
        !sentAt ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(threadEmail)) {
      continue;
    }

    if (subject !==
        'welcome to inner sparc realty corporation!') {
      continue;
    }

    var key = threadLeadId + '|' + threadEmail;

    if (!welcomeRecords[key]) {
      welcomeRecords[key] = sentAt;
    }
  }

  var eligible = [];
  var skipped = 0;
  var seen = {};

  for (var r = 1; r < leadValues.length; r++) {
    var row = leadValues[r];

    var leadId = String(row[li['id']] || '').trim();
    var clientName = String(row[li['name']] || '').trim();
    var email = String(row[li['email']] || '')
      .trim().toLowerCase();
    var agentEmail = String(row[li['agent']] || '').trim();

    if (!leadId ||
        !email ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      skipped++;
      continue;
    }

    var key = leadId + '|' + email;

    if (seen[key]) {
      skipped++;
      continue;
    }

    seen[key] = true;

    if (!welcomeRecords[key]) {
      skipped++;
      continue;
    }

    eligible.push({
      leadId: leadId,
      clientName: clientName,
      email: email,
      agentEmail: agentEmail,
      welcomeSentAt: welcomeRecords[key]
    });
  }

  var result = {
    mode: 'PREVIEW ONLY — NO EMAILS SENT',
    leadSource: 'Gmerged_Leads',
    welcomeVerification: 'Client Email Threads',
    candidateCount: eligible.length,
    skippedRows: skipped,
    candidates: eligible.slice(0, 25)
  };

  Logger.log(JSON.stringify(result, null, 2));

  return 'Preview complete. Candidates: ' +
    eligible.length + '; skipped rows: ' + skipped +
    '. No emails sent. See Apps Script execution logs.';
}


/**
 * Validate the 30-template library.
 * Does not send emails.
 */
function na_validateTemplateLibrary() {
  var stages = ['cold', 'warm', 'hot'];
  var total = 0;

  stages.forEach(function (stage) {
    if (!NE_EMAIL_LIBRARY[stage] ||
        NE_EMAIL_LIBRARY[stage].length !== 10) {
      throw new Error(
        'Expected exactly 10 templates for stage: ' + stage
      );
    }

    NE_EMAIL_LIBRARY[stage].forEach(function (item, index) {
      if (!item.subject || !item.body || !item.angle) {
        throw new Error(
          'Missing subject, body, or angle: ' +
          stage + ' template ' + (index + 1)
        );
      }

      total++;
    });
  });

  Logger.log('Validated ' + total + ' templates.');
  return 'Validated ' + total + ' templates. No emails sent.';
}


function na_diagnoseEnrollmentMatching() {
  var ss = SpreadsheetApp.openById(
    '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
  );

  var leadsSheet = getLeadsSheet_();
  var threadsSheet = ss.getSheetByName(
    NA_CONFIG.THREADS_SHEET
  );

  if (!leadsSheet || !threadsSheet) {
    throw new Error('Could not find one or both source sheets.');
  }

  var leads = leadsSheet.getDataRange().getValues();
  var threads = threadsSheet.getDataRange().getValues();

  function getIndexes(values) {
    var result = {};
    if (!values.length) return result;

    values[0].forEach(function (header, i) {
      result[String(header).trim()] = i;
    });

    return result;
  }

  var li = getIndexes(leads);
  var ti = getIndexes(threads);

  var leadSamples = [];
  for (var i = 1; i < leads.length && leadSamples.length < 5; i++) {
    var row = leads[i];
    if (li.id === undefined || li.email === undefined) break;

    var id = String(row[li.id] || '').trim();
    var email = String(row[li.email] || '').trim();

    if (id || email) {
      leadSamples.push({
        id: id,
        name: li.name === undefined ? '' : String(row[li.name] || ''),
        email: email,
        agent: li.agent === undefined ? '' : String(row[li.agent] || '')
      });
    }
  }

  var threadSamples = [];
  for (var j = 1; j < threads.length && threadSamples.length < 10; j++) {
    var tr = threads[j];

    if (ti['Lead ID'] === undefined ||
        ti['Client Email'] === undefined) break;

    var threadId = String(tr[ti['Lead ID']] || '').trim();
    var threadEmail = String(tr[ti['Client Email']] || '').trim();

    if (threadId || threadEmail) {
      threadSamples.push({
        leadId: threadId,
        clientEmail: threadEmail,
        subject: ti.Subject === undefined ? '' : String(tr[ti.Subject] || ''),
        sentAt: ti['Sent At'] === undefined ? '' : String(tr[ti['Sent At']] || '')
      });
    }
  }

  Logger.log(JSON.stringify({
    mode: 'DIAGNOSTIC ONLY — NO CHANGES OR EMAILS',
    leadRowCount: Math.max(0, leads.length - 1),
    threadRowCount: Math.max(0, threads.length - 1),
    leadHeaders: Object.keys(li),
    threadHeaders: Object.keys(ti),
    leadSamples: leadSamples,
    threadSamples: threadSamples
  }, null, 2));

  return 'Diagnostic complete. No changes made and no emails sent.';
}



/**
 * READ-ONLY AUDIT
 * Compares real CRM leads with welcome-email records.
 * Does not send emails, modify sheets, or install triggers.
 */
function na_auditWelcomeRecords() {
  var ss = SpreadsheetApp.openById(
    '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
  );

  var leadsSheet = getLeadsSheet_();
  var threadsSheet = ss.getSheetByName('Client Email Threads');

  if (!leadsSheet || !threadsSheet) {
    throw new Error(
      'Required sheet missing: Gmerged_Leads or Client Email Threads.'
    );
  }

  if (leadsSheet.getLastRow() < 1 ||
      threadsSheet.getLastRow() < 1) {
    throw new Error('A required sheet has no header row.');
  }

  var leadsData = leadsSheet.getDataRange().getValues();
  var threadsData = threadsSheet.getDataRange().getValues();

  function headerMap(headers) {
    var map = {};
    headers.forEach(function (h, i) {
      map[String(h).trim().toLowerCase()] = i;
    });
    return map;
  }

  function requireHeaders(map, names, sheetName) {
    names.forEach(function (name) {
      if (map[name.toLowerCase()] === undefined) {
        throw new Error(
          'Missing header "' + name + '" in ' + sheetName
        );
      }
    });
  }

  function clean(value) {
    return String(value == null ? '' : value).trim();
  }

  function emailKey(value) {
    return clean(value).toLowerCase();
  }

  var lh = headerMap(leadsData[0]);
  var th = headerMap(threadsData[0]);

  requireHeaders(
    lh, ['id', 'email'], 'Gmerged_Leads'
  );
  requireHeaders(
    th,
    ['Lead ID', 'Client Email', 'Subject'],
    'Client Email Threads'
  );

  var welcomeSubject =
    (typeof CM_SUBJECT_ !== 'undefined' && CM_SUBJECT_)
      ? clean(CM_SUBJECT_).toLowerCase()
      : 'welcome to inner sparc realty corporation!';

  // Index real CRM leads by lead ID + normalized email.
  var crmKeys = {};
  var crmRows = 0;
  var validEmailRows = 0;

  for (var i = 1; i < leadsData.length; i++) {
    var lead = leadsData[i];
    var leadId = clean(lead[lh['id']]);
    var email = emailKey(lead[lh['email']]);

    if (!leadId) continue;
    crmRows++;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      continue;
    }

    validEmailRows++;
    var key = leadId + '|' + email;

    if (!crmKeys[key]) crmKeys[key] = 0;
    crmKeys[key]++;
  }

  // Count matching welcome records without changing anything.
  var welcomeCounts = {};
  var campaignRows = 0;
  var otherSubjectRows = 0;
  var welcomeRows = 0;
  var welcomeRowsForRealLeads = 0;
  var welcomeRowsForUnknownLeads = 0;

  for (var j = 1; j < threadsData.length; j++) {
    var thread = threadsData[j];
    var threadLeadId = clean(thread[th['lead id']]);
    var threadEmail = emailKey(thread[th['client email']]);
    var subject = clean(thread[th['subject']]).toLowerCase();

    if (threadLeadId.indexOf('CMP-') === 0) {
      campaignRows++;
      continue;
    }

    if (subject !== welcomeSubject) {
      if (threadLeadId || threadEmail || subject) {
        otherSubjectRows++;
      }
      continue;
    }

    welcomeRows++;

    var threadKey = threadLeadId + '|' + threadEmail;

    if (threadLeadId && threadEmail && crmKeys[threadKey]) {
      welcomeRowsForRealLeads++;

      if (!welcomeCounts[threadKey]) {
        welcomeCounts[threadKey] = 0;
      }
      welcomeCounts[threadKey]++;
    } else {
      welcomeRowsForUnknownLeads++;
    }
  }

  var matchedLeadKeys = 0;
  var duplicateWelcomeRecords = 0;
  var leadsWithoutWelcome = 0;

  Object.keys(crmKeys).forEach(function (key) {
    var count = welcomeCounts[key] || 0;

    if (count > 0) matchedLeadKeys++;
    else leadsWithoutWelcome += crmKeys[key];

    if (count > 1) {
      duplicateWelcomeRecords += count - 1;
    }
  });

  var summary = {
    auditMode: 'READ ONLY',
    crmLeadRowsWithId: crmRows,
    crmRowsWithValidEmail: validEmailRows,
    uniqueLeadIdEmailPairs: Object.keys(crmKeys).length,
    welcomeRecordsFound: welcomeRows,
    welcomeRecordsMatchingRealLeads: welcomeRowsForRealLeads,
    uniqueRealLeadsWithWelcomeRecord: matchedLeadKeys,
    leadsWithoutMatchingWelcomeRecord: leadsWithoutWelcome,
    welcomeRecordsNotMatchingRealLeads: welcomeRowsForUnknownLeads,
    duplicateWelcomeRecords: duplicateWelcomeRecords,
    campaignRowsExcludedFromNurtureAudit: campaignRows,
    otherSubjectRows: otherSubjectRows
  };

  Logger.log(
    'WELCOME AUDIT SUMMARY: ' + JSON.stringify(summary, null, 2)
  );

  return summary;
}

function na_checkTestLeadConnection() {
  var ss = SpreadsheetApp.openById(
    '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
  );

  var threads = ss.getSheetByName('Client Email Threads');
  var nurture = ss.getSheetByName('Nurture Automation');

  if (!threads || !nurture) {
    throw new Error('Client Email Threads or Nurture Automation sheet is missing.');
  }

  var data = threads.getDataRange().getValues();
  var headers = data[0].map(function (h) {
    return String(h).trim();
  });

  var idCol = headers.indexOf('Lead ID');
  var emailCol = headers.indexOf('Client Email');
  var subjectCol = headers.indexOf('Subject');
  var sentCol = headers.indexOf('Sent At');
  var replyCol = headers.indexOf('Last Client Reply At');

  if ([idCol, emailCol, subjectCol, sentCol].some(function (i) {
    return i < 0;
  })) {
    throw new Error('Required welcome-email tracking columns are missing.');
  }

  var matches = [];

  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    var subject = String(row[subjectCol] || '').trim();

    if (
      !/^CMP-/i.test(String(row[idCol] || '').trim()) &&
      subject.toLowerCase() ===
        'welcome to inner sparc realty corporation!'.toLowerCase()
    ) {
      matches.push({
        leadId: String(row[idCol] || ''),
        email: String(row[emailCol] || ''),
        sentAt: row[sentCol],
        lastClientReplyAt:
          replyCol >= 0 ? row[replyCol] : '',
        hasSentTimestamp: !!row[sentCol]
      });
    }
  }

  var result = {
    mode: 'READ ONLY — NO EMAILS SENT',
    welcomeRecords: matches,
    nurtureDataRows: Math.max(0, nurture.getLastRow() - 1),
    dryRun: NA_CONFIG.DRY_RUN,
    intervalDays: NA_CONFIG.INTERVAL_DAYS,
    maxEmails: NA_CONFIG.MAX_EMAILS
  };

  Logger.log(JSON.stringify(result, null, 2));
  return result;
}


/**
 * Enroll a lead after a verified welcome email.
 * Does not send emails. Respects DRY_RUN.
 */
function na_enrollAfterWelcome(leadId, clientEmail, welcomeSentAt) {
  var lock = LockService.getScriptLock();

  try {
    lock.waitLock(15000);

    leadId = String(leadId || '').trim();
    clientEmail = String(clientEmail || '').trim().toLowerCase();

    if (!leadId || /^CMP-/i.test(leadId)) {
      return { ok: false, reason: 'invalid-lead-id' };
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail)) {
      return { ok: false, reason: 'invalid-email' };
    }

    if (cm_marketingStopped_(clientEmail)) {
      return { ok: true, enrolled: false, reason: 'recipient-opted-out' };
    }

    if (!welcomeSentAt) {
      return { ok: false, reason: 'missing-welcome-timestamp' };
    }

    var sentDate = welcomeSentAt instanceof Date
      ? welcomeSentAt
      : new Date(welcomeSentAt);

    if (isNaN(sentDate.getTime())) {
      return { ok: false, reason: 'invalid-welcome-timestamp' };
    }

    var ss = SpreadsheetApp.openById(
      '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
    );

    var leadsSheet = getLeadsSheet_();
    var threadsSheet = ss.getSheetByName('Client Email Threads');
    var nurtureSheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);

    if (!leadsSheet || !threadsSheet || !nurtureSheet) {
      return { ok: false, reason: 'required-sheet-missing' };
    }

    // Confirm the lead still exists with this exact ID and email.
    var leads = leadsSheet.getDataRange().getValues();
    var leadHeaders = leads[0].map(function (h) {
      return String(h).trim().toLowerCase();
    });

    var idCol = leadHeaders.indexOf('id');
    var nameCol = leadHeaders.indexOf('name');
    var emailCol = leadHeaders.indexOf('email');
    var agentCol = leadHeaders.indexOf('agent');

    if (idCol < 0 || nameCol < 0 || emailCol < 0 || agentCol < 0) {
      return { ok: false, reason: 'lead-columns-missing' };
    }

    var lead = null;

    for (var i = 1; i < leads.length; i++) {
      if (
        String(leads[i][idCol] || '').trim() === leadId &&
        String(leads[i][emailCol] || '').trim().toLowerCase() === clientEmail
      ) {
        lead = {
          name: String(leads[i][nameCol] || '').trim(),
          agent: String(leads[i][agentCol] || '').trim()
        };
        break;
      }
    }

    if (!lead) {
      return { ok: false, reason: 'lead-not-found-or-email-changed' };
    }

    // Confirm a matching welcome-email record and its timestamp.
    var threadData = threadsSheet.getDataRange().getValues();
    var threadHeaders = threadData[0].map(function (h) {
      return String(h).trim();
    });

    var tId = threadHeaders.indexOf('Lead ID');
    var tEmail = threadHeaders.indexOf('Client Email');
    var tSubject = threadHeaders.indexOf('Subject');
    var tSent = threadHeaders.indexOf('Sent At');
    var tReply = threadHeaders.indexOf('Last Client Reply At');

    if ([tId, tEmail, tSubject, tSent].some(function (v) {
      return v < 0;
    })) {
      return { ok: false, reason: 'welcome-columns-missing' };
    }

    var verifiedSentAt = null;
    var alreadyReplied = false;

    for (var j = 1; j < threadData.length; j++) {
      var tr = threadData[j];

      if (
        String(tr[tId] || '').trim() === leadId &&
        String(tr[tEmail] || '').trim().toLowerCase() === clientEmail &&
        cm_isWelcomeSubject_(tr[tSubject]) &&
        tr[tSent]
      ) {
        var recordedDate = tr[tSent] instanceof Date
          ? tr[tSent]
          : new Date(tr[tSent]);

        if (!isNaN(recordedDate.getTime())) {
          verifiedSentAt = recordedDate;
          if (tReply >= 0 && tr[tReply]) alreadyReplied = true;
          break;
        }
      }
    }

    if (!verifiedSentAt) {
      return { ok: false, reason: 'welcome-record-not-found' };
    }

    if (alreadyReplied) {
      return { ok: true, enrolled: false, reason: 'client-already-replied' };
    }

    // Prevent duplicate enrollment for the same lead ID + email.
    var nurtureData = nurtureSheet.getDataRange().getValues();
    var nurtureHeaders = nurtureData[0].map(function (h) {
      return String(h).trim();
    });

    var keyCol = nurtureHeaders.indexOf('Enrollment Key');

    if (keyCol < 0) {
      return { ok: false, reason: 'enrollment-key-column-missing' };
    }

    var enrollmentKey = leadId + '|' + clientEmail;

    for (var k = 1; k < nurtureData.length; k++) {
      if (String(nurtureData[k][keyCol] || '').trim() === enrollmentKey) {
        return { ok: true, enrolled: false, reason: 'already-enrolled' };
      }
    }

    // Schedule the first nurture email three days after welcome.
    var nextSendAt = new Date(
      verifiedSentAt.getTime() + NA_CONFIG.INTERVAL_DAYS * 86400000
    );

    var record = [
      enrollmentKey,
      leadId,
      lead.name,
      clientEmail,
      na_agentEmail_(lead.agent),
      verifiedSentAt,
      1,
      nextSendAt,
      NA_CONFIG.DRY_RUN ? 'DRY RUN' : 'Active',
      '',
      '',
      '',
      'Enrollment created; no nurture email sent by this function.'
    ];

    nurtureSheet.appendRow(record);

    return {
      ok: true,
      enrolled: true,
      dryRun: NA_CONFIG.DRY_RUN,
      leadId: leadId,
      nextSendAt: nextSendAt.toISOString()
    };

  } catch (e) {
    return { ok: false, reason: 'error', error: e.message };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}



function na_checkSpecificTestLeads() {
  var ss = SpreadsheetApp.openById(
    '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU'
  );

  var leadsSheet = getLeadsSheet_();
  var threadsSheet = ss.getSheetByName('Client Email Threads');

  if (!leadsSheet || !threadsSheet) {
    throw new Error('Required source sheet is missing.');
  }

  var leads = leadsSheet.getDataRange().getValues();
  var threads = threadsSheet.getDataRange().getValues();

  function indexHeaders(rows) {
    var out = {};
    rows[0].forEach(function(h, i) {
      out[String(h).trim()] = i;
    });
    return out;
  }

  var li = indexHeaders(leads);
  var ti = indexHeaders(threads);
  var targetIds = ['L1504', 'L1543'];
  var expectedSubject =
    'welcome to inner sparc realty corporation!';
  var results = [];

  targetIds.forEach(function(id) {
    var leadMatches = [];
    var threadMatches = [];

    for (var i = 1; i < leads.length; i++) {
      var leadId = String(leads[i][li.id] || '').trim();
      if (leadId !== id) continue;

      var email = String(leads[i][li.email] || '')
        .trim().toLowerCase();

      leadMatches.push({
        rowNumber: i + 1,
        id: leadId,
        name: String(leads[i][li.name] || '').trim(),
        email: email,
        emailValid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        matchKey: leadId + '|' + email
      });
    }

    for (var j = 1; j < threads.length; j++) {
      var tr = threads[j];
      var threadLeadId = String(tr[ti['Lead ID']] || '').trim();
      if (threadLeadId !== id) continue;

      var threadEmail = String(tr[ti['Client Email']] || '')
        .trim().toLowerCase();
      var subject = String(tr[ti.Subject] || '').trim().toLowerCase();
      var sentAt = tr[ti['Sent At']];
      var validSentAt = !!sentAt &&
        (sentAt instanceof Date
          ? !isNaN(sentAt.getTime())
          : !isNaN(new Date(sentAt).getTime()));

      threadMatches.push({
        rowNumber: j + 1,
        leadId: threadLeadId,
        clientEmail: threadEmail,
        subject: String(tr[ti.Subject] || '').trim(),
        subjectMatches: subject === expectedSubject,
        sentAt: String(sentAt || ''),
        sentAtValid: validSentAt,
        emailValid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(threadEmail),
        matchKey: threadLeadId + '|' + threadEmail
      });
    }

    results.push({
      leadId: id,
      crmMatches: leadMatches,
      welcomeRecords: threadMatches,
      exactKeyMatch: leadMatches.some(function(lead) {
        return threadMatches.some(function(thread) {
          return lead.matchKey === thread.matchKey &&
            thread.subjectMatches &&
            thread.sentAtValid &&
            thread.emailValid;
        });
      })
    });
  });

  Logger.log(JSON.stringify({
    mode: 'READ ONLY — NO CHANGES OR EMAILS',
    results: results
  }, null, 2));
}


/**
 * SAFE TEST: Enroll Gerald (L1504) in dry-run mode.
 * Sends no emails and does not install any triggers.
 */
function na_testEnrollGeraldDryRun() {
  if (NA_CONFIG.DRY_RUN !== true) {
    throw new Error(
      'Safety check failed: NA_CONFIG.DRY_RUN must be true.'
    );
  }

  var result = na_enrollAfterWelcome(
    'L1504',
    'arevalo.innersparc@gmail.com',
    new Date('2026-10-27T11:56:21+08:00')
  );

  Logger.log(JSON.stringify(result, null, 2));

  return result;
}

// ============================================================
// PART 2 — REPLY CHECKER + DRY-RUN PROCESSOR (sends NO email)
// ============================================================
var NA_SS_ID_ = '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU';
var NA_LEADS_SHEET_ = 'GMerged_Leads';   // the tab main CRM reads and writes           
var NA_MESSAGES_SHEET_ = 'Client Email Messages';
var NA_ELIGIBLE_STATUSES_ = ['DRY RUN', 'Active'];
var NA_STATUS_REPLIED_ = 'PAUSED - REPLIED';
var NA_TZ_ = 'Asia/Manila';

function na_ss_() { return SpreadsheetApp.openById(NA_SS_ID_); }
function na_clean_(v) { return String(v == null ? '' : v).trim(); }
function na_validEmail_(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '')); }
function na_toDate_(v) {
  if (!v) return null;
  var d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function na_fmt_(d) {
  return d ? Utilities.formatDate(d, NA_TZ_, 'yyyy-MM-dd HH:mm') : '';
}
function na_headerIndex_(headerRow) {
  var m = {};
  headerRow.forEach(function (h, i) { m[String(h).trim()] = i; });
  return m;
}
function na_requireCols_(map, names, label) {
  names.forEach(function (n) {
    if (map[n] === undefined) throw new Error('Missing column "' + n + '" in ' + label);
  });
}

// Agent name -> real email using the CRM's existing helper. Returns '' if unknown.
function na_agentEmail_(agentValue) {
  var v = na_clean_(agentValue);
  if (!v || v.toLowerCase() === 'unassigned') return '';
  if (na_validEmail_(v)) return v.toLowerCase();
  var tries = [v, v.replace(/\s+/g, ' ')];
  for (var i = 0; i < tries.length; i++) {
    try {
      var e = getAgentAccountEmailByName_(tries[i]);
      if (na_validEmail_(e)) return String(e).toLowerCase();
    } catch (err) {}
  }
  return '';
}

// Email number (1-30) -> stage + template. Uses your existing ne_getTemplate_.
// The Warm block keeps its original slots. Savia and Alara use new Hot copy in positions 6–10.
function na_templateForNumber_(n, clientName, isSavia, isAlara, useOriginal) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 1 || n > NA_CONFIG.MAX_EMAILS) {
    throw new Error('Invalid email number: ' + n);
  }
  var stage = ['cold', 'warm', 'hot'][Math.floor((n - 1) / 10)];
  var index = (n - 1) % 10;
  if (!useOriginal && stage === 'warm') {
    if (index >= 5 && (isAlara || isSavia)) {
      return ne_getAmenityNurtureTemplate_(isAlara ? 'alara' : 'savia', index - 5, clientName);
    }
    if (isAlara) return ne_getAlaraTemplate_(stage, index, clientName);
  }
  return isSavia ? ne_getSaviaTemplate_(stage, index, clientName) : ne_getTemplate_(stage, index, clientName);
}

// Loads the existing reply-tracking sheets once (read-only).
function na_loadReplyData_() {
  var ss = na_ss_();
  var th = ss.getSheetByName(NA_CONFIG.THREADS_SHEET);
  var ms = ss.getSheetByName(NA_MESSAGES_SHEET_);
  if (!th || !ms) throw new Error('Client Email Threads or Client Email Messages sheet is missing.');
  var tv = th.getDataRange().getValues();
  var mv = ms.getDataRange().getValues();
  var out = {
    tIdx: na_headerIndex_(tv[0]), threads: tv.slice(1),
    mIdx: na_headerIndex_(mv[0]), messages: mv.slice(1)
  };
  na_requireCols_(out.tIdx, ['Lead ID', 'Client Email', 'Thread ID', 'Last Client Reply At'], 'Client Email Threads');
  na_requireCols_(out.mIdx, ['Thread ID', 'Direction', 'Timestamp'], 'Client Email Messages');
  return out;
}

// Earliest CLIENT message after the welcome, in this lead's own threads only
// (matched by Lead ID + email, so a shared inbox cannot pause another lead).
function na_findClientReply_(data, leadId, email, welcomeSentAt) {
  var t = data.tIdx, m = data.mIdx, threadIds = {}, fallback = null;
  data.threads.forEach(function (r) {
    if (na_clean_(r[t['Lead ID']]) !== leadId) return;
    if (na_clean_(r[t['Client Email']]).toLowerCase() !== email) return;
    var tid = na_clean_(r[t['Thread ID']]);
    if (tid) threadIds[tid] = true;
    var lr = na_toDate_(r[t['Last Client Reply At']]);
    if (lr && lr.getTime() > welcomeSentAt.getTime() && (!fallback || lr < fallback)) fallback = lr;
  });
  var earliest = null;
  data.messages.forEach(function (r) {
    if (!threadIds[na_clean_(r[m['Thread ID']])]) return;
    if (na_clean_(r[m['Direction']]) !== 'Client') return;   // Agent/Other never count
    var ts = na_toDate_(r[m['Timestamp']]);
    if (!ts || ts.getTime() <= welcomeSentAt.getTime()) return;
    if (!earliest || ts < earliest) earliest = ts;
  });
  var found = earliest || fallback;
  if (!found) return null;
  return { repliedAt: found, source: earliest ? 'Client Email Messages' : 'Client Email Threads' };
}

// STEP 2 — reply checker. writeChanges=false is a pure preview.
function na_checkReplies_(writeChanges) {
  // Gmail synchronization can be slow; do it before taking the project-wide
  // lock used by enrollment and sending. Share the reply processor's user lock.
  if (writeChanges) {
    var sync = cm_processReplies();
    if (sync && (sync.busy || sync.incomplete || sync.errors)) {
      return { busy: true, checked: 0, newlyReplied: 0,
        message: 'Reply sync did not finish cleanly. No nurture statuses changed; retry later.', replySync: sync };
    }
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    return { busy: true, checked: 0, newlyReplied: 0,
      message: 'Nurture processing is busy. No statuses changed; retry after the current run finishes.' };
  }
  try {
    var sheet = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
    var result = { mode: writeChanges ? 'WRITE (no emails sent)' : 'PREVIEW ONLY (nothing changed)',
      checked: 0, newlyReplied: 0, details: [] };
    if (!sheet || sheet.getLastRow() < 2) return result;
    var values = sheet.getDataRange().getValues();
    var h = na_headerIndex_(values[0]);
    na_requireCols_(h, ['Lead ID', 'Client Email', 'Welcome Sent At', 'Status', 'Reply Detected At', 'Notes'], 'Nurture Automation');
    var data = na_loadReplyData_();

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      if (NA_ELIGIBLE_STATUSES_.indexOf(na_clean_(row[h['Status']])) < 0) continue;
      result.checked++;
      var leadId = na_clean_(row[h['Lead ID']]);
      var email = na_clean_(row[h['Client Email']]).toLowerCase();
      var welcomeAt = na_toDate_(row[h['Welcome Sent At']]);
      if (!leadId || !na_validEmail_(email) || !welcomeAt) {
        result.details.push({ row: r + 1, leadId: leadId, result: 'skipped - incomplete row' });
        continue;
      }
      var existing = na_toDate_(row[h['Reply Detected At']]);
      var found = na_findClientReply_(data, leadId, email, welcomeAt);
      if (!found && !existing) {
        result.details.push({ row: r + 1, leadId: leadId, result: 'no client reply' });
        continue;
      }
      var repliedAt = existing || found.repliedAt;       // never overwrite an existing timestamp
      var source = existing ? 'existing timestamp' : found.source;
      result.newlyReplied++;
      result.details.push({ row: r + 1, leadId: leadId, result: 'REPLIED ' + na_fmt_(repliedAt), source: source });
      if (writeChanges) {
        if (!existing) sheet.getRange(r + 1, h['Reply Detected At'] + 1).setValue(repliedAt);
        sheet.getRange(r + 1, h['Status'] + 1).setValue(NA_STATUS_REPLIED_);
        var oldNotes = na_clean_(row[h['Notes']]);
        var note = 'Client reply detected ' + na_fmt_(repliedAt) + ' (' + source + '). Sequence paused.';
        sheet.getRange(r + 1, h['Notes'] + 1).setValue(oldNotes ? oldNotes + ' | ' + note : note);
      }
    }
    return result;
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function na_previewReplyCheck() {      // run this one first: changes nothing
  var r = na_checkReplies_(false);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}
function na_runReplyCheck() {          // pauses rows whose client replied
  var r = na_checkReplies_(true);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

// STEPS 3-4 — dry-run processor. READ-ONLY: writes nothing, sends nothing.
function na_processDue_(nowDate, onlyKey, allowLive) {
  if (NA_CONFIG.DRY_RUN !== true && allowLive !== true) {
    throw new Error('Safety check failed: live sending was not explicitly allowed.');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = na_ss_();
    var sheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);
    var leadsSheet = getLeadsSheet_();
    if (!sheet || !leadsSheet) throw new Error('Nurture Automation or ' + NA_LEADS_SHEET_ + ' sheet is missing.');
    var rows = sheet.getDataRange().getValues();
    var report = [], counts = {};
    if (rows.length < 2) return { summary: { note: 'No enrollments.' }, report: report };
    var h = na_headerIndex_(rows[0]);
    na_requireCols_(h, ['Enrollment Key', 'Lead ID', 'Client Name', 'Client Email', 'Agent Email',
      'Welcome Sent At', 'Next Email Number', 'Next Send At', 'Status', 'Reply Detected At'], 'Nurture Automation');

    // Current CRM leads, by id
    var lv = leadsSheet.getDataRange().getValues();
    var lh = {};
    lv[0].forEach(function (x, i) { lh[String(x).trim().toLowerCase()] = i; });
    na_requireCols_(lh, ['id', 'email', 'name', 'agent'], NA_LEADS_SHEET_);
    var leadsById = {};
    var srcCol = ne_leadSourceCol_(lh);
    for (var i = 1; i < lv.length; i++) {
      var id = na_clean_(lv[i][lh['id']]);
      if (!id) continue;
      (leadsById[id] = leadsById[id] || []).push({
        email: na_clean_(lv[i][lh['email']]).toLowerCase(),
        name: na_clean_(lv[i][lh['name']]),
        agent: na_clean_(lv[i][lh['agent']]),
        source: srcCol === undefined ? '' : na_clean_(lv[i][srcCol]),
        sourcePage: na_clean_(lv[i][lh['leadsourcepage']])
      });
    }

    var data = na_loadReplyData_();
    var seenKeys = {};

    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var key = na_clean_(row[h['Enrollment Key']]);
      if (onlyKey && key !== onlyKey) continue;
      var e = { row: r + 1, key: key, leadId: na_clean_(row[h['Lead ID']]),
        name: na_clean_(row[h['Client Name']]), recipient: na_clean_(row[h['Client Email']]).toLowerCase() };

      function finish(action, reason) {
        e.action = action; e.reason = reason;
        counts[action] = (counts[action] || 0) + 1;
        report.push(e);
      }

      if (!key) { finish('SKIP', 'blank enrollment key'); continue; }
      if (seenKeys[key]) { finish('SKIP', 'duplicate enrollment key'); continue; }
      seenKeys[key] = true;

      var status = na_clean_(row[h['Status']]);
      e.status = status;
      if (NA_ELIGIBLE_STATUSES_.indexOf(status) < 0) { finish('SKIP', 'status is "' + status + '"'); continue; }
      if (!na_validEmail_(e.recipient)) { finish('SKIP', 'invalid client email'); continue; }
      if (cm_marketingStopped_(e.recipient)) { finish('SKIP', 'recipient opted out of marketing'); continue; }

      var num = Number(row[h['Next Email Number']]);
      e.emailNumber = num;
      if (!Number.isInteger(num) || num < 1) { finish('SKIP', 'invalid next email number'); continue; }
      if (num > NA_CONFIG.MAX_EMAILS) { finish('SKIP', 'sequence complete (would mark COMPLETED)'); continue; }

      var nextAt = na_toDate_(row[h['Next Send At']]);
      if (!nextAt) { finish('SKIP', 'invalid Next Send At'); continue; }
      e.scheduledFor = na_fmt_(nextAt);
      e.due = nowDate.getTime() >= nextAt.getTime();

      // Lead must still exist with the same email
      var matches = leadsById[e.leadId] || [];
      var live = matches.filter(function (m) { return m.email === e.recipient; })[0];
      if (!matches.length) { finish('SKIP', 'lead no longer in CRM'); continue; }
      if (!live) { finish('SKIP', 'lead email changed in CRM'); continue; }

      // Reply check right before any proposed send
      var welcomeAt = na_toDate_(row[h['Welcome Sent At']]);
      var already = na_toDate_(row[h['Reply Detected At']]);
      var found = welcomeAt ? na_findClientReply_(data, e.leadId, e.recipient, welcomeAt) : null;
      e.replied = !!(already || found);
      if (e.replied) { finish('SKIP', 'client replied - would pause'); continue; }

      var assignedAgentName = na_clean_(live.agent);
      if (!assignedAgentName || assignedAgentName.toLowerCase() === 'unassigned') {
        finish('SKIP', 'assigned agent name missing'); continue;
      }

      var tpl = na_templateForNumber_(num, live.name, ne_isSaviaLead_(live.source),
        ne_isAlaraLead_(live.source) || ne_isAlaraLead_(live.sourcePage));
      e.stage = tpl.stage.toUpperCase();
      e.templateNumber = tpl.templateNumber;
      e.subject = tpl.subject;
      e.agentEmail = na_agentEmail_(live.agent) || '(no agent email found)';

      if (!e.due) { finish('NOT DUE YET', 'scheduled ' + e.scheduledFor); continue; }
      if (NA_CONFIG.DRY_RUN === true) {
        finish('WOULD SEND', 'no email sent - dry run');
        continue;
      }
      var sendResult = na_sendOne_(sheet, h, r + 1, row, live, tpl, num, nowDate);
      finish(sendResult.action, sendResult.reason);
    }
    return { summary: counts, simulatedNow: na_fmt_(nowDate), report: report };
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function na_runDryRunProcessor() {          // uses the real clock
  var r = na_processDue_(new Date(), '');
  Logger.log(JSON.stringify(r, null, 2));
  return r.summary;
}

// Test-only: pretends it is 3 days later for Gerald's row. Changes nothing in the sheet.
function na_simulateDueTestGerald() {
  var fakeNow = new Date(Date.now() + NA_CONFIG.INTERVAL_DAYS * 86400000);
  var r = na_processDue_(fakeNow, 'L1504|arevalo.innersparc@gmail.com');
  Logger.log(JSON.stringify(r, null, 2));
  return r.summary;
}

// Shows what each of the 30 emails would be. No sheets touched.
function na_previewTemplateMapping() {
  var lines = [];
  for (var n = 1; n <= NA_CONFIG.MAX_EMAILS; n++) {
    var t = na_templateForNumber_(n, 'Test');
    lines.push('#' + n + ' | Day ' + (n * NA_CONFIG.INTERVAL_DAYS) + ' | ' +
      t.stage.toUpperCase() + ' ' + t.templateNumber + ' | ' + t.subject);
  }
  Logger.log(lines.join('\n'));
  return lines.length + ' emails mapped. No emails sent.';
}

// ============================================================
// PART 3 — SEND BRANCH (never runs while DRY_RUN is true)
// ============================================================
var NA_LIVE_TEST_ALLOWLIST_ = []; // while testing live; [] = everyone
var NA_MAX_SENDS_PER_RUN_ = 20;
var NA_STATUS_SENDING_ = 'SENDING';
var NA_STATUS_COMPLETED_ = 'COMPLETED';
var NA_sendsThisRun_ = 0;

function na_appendNote_(oldNotes, note) {
  oldNotes = na_clean_(oldNotes);
  return oldNotes ? oldNotes + ' | ' + note : note;
}

// True if Gmail's Sent folder holds this subject to this person after sinceDate.
function na_sentExists_(email, subject, sinceDate) {
  var q = 'in:sent to:' + email + ' subject:"' + String(subject).replace(/["\\]/g, ' ') + '"';
  var minMs = sinceDate.getTime() - 60000;
  var threads = GmailApp.search(q, 0, 10);
  for (var i = 0; i < threads.length; i++) {
    var msgs = threads[i].getMessages();
    for (var j = 0; j < msgs.length; j++) {
      var m = msgs[j];
      if (m.getSubject() === subject &&
          String(m.getTo() || '').toLowerCase().indexOf(email) > -1 &&
          m.getDate().getTime() >= minMs) return true;
    }
  }
  return false;
}

function na_recordSent_(sheet, h, sheetRow, num, subject, sentAt, note, oldNotes) {
  var done = num >= NA_CONFIG.MAX_EMAILS;
  sheet.getRange(sheetRow, h['Last Nurture Sent At'] + 1).setValue(sentAt);
  sheet.getRange(sheetRow, h['Last Nurture Subject'] + 1).setValue(subject);
  sheet.getRange(sheetRow, h['Next Email Number'] + 1).setValue(num + 1);
  sheet.getRange(sheetRow, h['Next Send At'] + 1)
    .setValue(new Date(sentAt.getTime() + NA_CONFIG.INTERVAL_DAYS * 86400000));
  sheet.getRange(sheetRow, h['Status'] + 1).setValue(done ? NA_STATUS_COMPLETED_ : 'Active');
  sheet.getRange(sheetRow, h['Notes'] + 1).setValue(na_appendNote_(oldNotes, note));
  SpreadsheetApp.flush();
}

function na_sendOne_(sheet, h, sheetRow, row, live, tpl, num, nowDate) {
  if (NA_CONFIG.DRY_RUN === true) {
    throw new Error('Refusing to send: DRY_RUN is true.');
  }
  na_requireCols_(h, ['Last Nurture Sent At', 'Last Nurture Subject', 'Notes'], 'Nurture Automation');

  var email = na_clean_(row[h['Client Email']]).toLowerCase();
  // Check again at the send boundary, including direct/manual sends.
  try {
    if (cm_checkMarketingStopBeforeSend_(email)) {
      return { action: 'SKIP', reason: 'recipient opted out of marketing' };
    }
  } catch (replyError) {
    return { action: 'SKIP', reason: 'reply verification failed: ' + replyError.message };
  }
  var leadId = na_clean_(row[h['Lead ID']]);
  var prevStatus = na_clean_(row[h['Status']]);
  var oldNotes = na_clean_(row[h['Notes']]);
  var signatory = na_clean_(live.agent);
  if (!signatory || signatory.toLowerCase() === 'unassigned') {
    return { action: 'SKIP', reason: 'assigned agent name missing; refusing to send' };
  }

  if (NA_LIVE_TEST_ALLOWLIST_.length &&
      NA_LIVE_TEST_ALLOWLIST_.map(function (x) { return x.toLowerCase(); }).indexOf(email) < 0) {
    return { action: 'SKIP', reason: 'live test allowlist: recipient not allowed' };
  }
  if (NA_sendsThisRun_ >= NA_MAX_SENDS_PER_RUN_) {
    return { action: 'SKIP', reason: 'per-run send limit reached' };
  }
  if (MailApp.getRemainingDailyQuota() < 5) {
    return { action: 'SKIP', reason: 'low daily mail quota' };
  }

  // Claim the row before sending to reduce duplicate-send risk.
  var attemptAt = new Date();
  sheet.getRange(sheetRow, h['Status'] + 1).setValue(NA_STATUS_SENDING_);
  sheet.getRange(sheetRow, h['Notes'] + 1).setValue(
    na_appendNote_(oldNotes, 'SEND ATTEMPT email #' + num + ' at ' + na_fmt_(attemptAt) + ' [' + attemptAt.getTime() + '] subject=' + encodeURIComponent(tpl.subject)));
  SpreadsheetApp.flush();

  var html, plain;
  if (tpl.isSavia) {
    html = ne_buildSaviaHtml_(tpl);
    plain = ne_htmlToText_(tpl.greeting + '\n\n' + tpl.body + '\n\nTeam Savia Parkway');
  } else if (tpl.isAlara) {
    html = ne_buildAlaraHtml_(tpl);
    plain = ne_alaraPlain_(tpl);
  } else {
    var footerInfo = ne_agentFooterInfoForName_(live.agent);
    html = ne_buildBrandedHtml_(tpl, {
      signatory: signatory,
      footerImageUrl: footerInfo.url,
      agentFooterImage: footerInfo.isAgentSpecific
    });
    plain = ne_htmlToText_(tpl.greeting + '\n\n' + tpl.body +
      '\n\nWarm regards,\n' + signatory + '\n' + NE_SIGNOFF_MESSAGE);
  }

  try {
    ne_sendUtf8Email_(email, tpl.subject, plain, cm_mailOpts_({ htmlBody: html }));
  } catch (err) {
    if (na_sentExists_(email, tpl.subject, attemptAt)) {
      na_recordSent_(sheet, h, sheetRow, num, tpl.subject, attemptAt,
        'Email #' + num + ' sent (confirmed in Sent folder after an error).', oldNotes);
      NA_sendsThisRun_++;
      return { action: 'SENT', reason: 'email #' + num + ' confirmed sent after error' };
    }
    sheet.getRange(sheetRow, h['Status'] + 1).setValue(prevStatus);
    sheet.getRange(sheetRow, h['Notes'] + 1).setValue(
      na_appendNote_(oldNotes, 'Send failed (will retry): ' + err.message));
    return { action: 'FAILED', reason: String(err.message) };
  }

  var sentAt = new Date();
  NA_sendsThisRun_++;
  na_recordSent_(sheet, h, sheetRow, num, tpl.subject, sentAt,
    'Email #' + num + ' sent ' + na_fmt_(sentAt), oldNotes);

  try {
    cm_threadsSheet_().appendRow([leadId, live.name || email, email,
      na_agentEmail_(live.agent), '', tpl.subject, sentAt, '', 0]);
  } catch (logErr) {
    Logger.log('Nurture thread log failed for ' + leadId + ': ' + logErr);
  }
  return { action: 'SENT', reason: 'email #' + num + ' sent' };
}
// Use the claimed subject for new attempts and the old mapping for pre-change attempts.
function na_stuckSendSubjects_(num, notes, attemptAt) {
  var marker = '[' + attemptAt.getTime() + '] subject=';
  var position = notes.lastIndexOf(marker);
  if (position !== -1) {
    return [decodeURIComponent(notes.slice(position + marker.length).split(' | ')[0])];
  }
  return [
    na_templateForNumber_(num, 'x', false, false, true).subject,
    na_templateForNumber_(num, 'x', true, false, true).subject
  ];
}

// Read-only: lists rows stuck in SENDING and checks Gmail's Sent folder.
function na_reportStuckSends() {
  var sheet = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
  var v = sheet.getDataRange().getValues();
  var h = na_headerIndex_(v[0]);
  var out = [];
  for (var r = 1; r < v.length; r++) {
    if (na_clean_(v[r][h['Status']]) !== NA_STATUS_SENDING_) continue;
    var num = Number(v[r][h['Next Email Number']]);
    var email = na_clean_(v[r][h['Client Email']]).toLowerCase();
    var stamps = na_clean_(v[r][h['Notes']]).match(/\[(\d{13})\]/g) || [];
    var since = stamps.length ? new Date(Number(stamps[stamps.length - 1].replace(/\D/g, ''))) : new Date(0);
    var subjects = na_stuckSendSubjects_(num, na_clean_(v[r][h['Notes']]), since);
    var sentSubject = subjects.find(function (subject) { return na_sentExists_(email, subject, since); });
    out.push({ row: r + 1, leadId: na_clean_(v[r][h['Lead ID']]), emailNumber: num,
      subject: sentSubject || subjects[0], foundInSentFolder: !!sentSubject });
  }
  Logger.log(JSON.stringify(out.length ? out : 'No stuck rows.', null, 2));
  return out;
}

// If a run timed out after claiming a row, check Gmail and either record the send or release the row.
function na_recoverStuckSends_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
    if (!sheet || sheet.getLastRow() < 2) return 0;
    var v = sheet.getDataRange().getValues();
    var h = na_headerIndex_(v[0]);
    na_requireCols_(h, ['Lead ID', 'Client Name', 'Client Email', 'Agent Email',
      'Next Email Number', 'Status', 'Last Nurture Sent At', 'Last Nurture Subject', 'Next Send At', 'Notes'], 'Nurture Automation');
    var fixed = 0;
    for (var r = 1; r < v.length; r++) {
      if (na_clean_(v[r][h['Status']]) !== NA_STATUS_SENDING_) continue;
      var notes = na_clean_(v[r][h['Notes']]);
      var stamps = notes.match(/\[(\d{13})\]/g) || [];
      if (!stamps.length) continue;
      var attemptAt = new Date(Number(stamps[stamps.length - 1].replace(/\D/g, '')));
      if (Date.now() - attemptAt.getTime() < 15 * 60000) continue;   // give a running send time to finish
      var num = Number(v[r][h['Next Email Number']]);
      var email = na_clean_(v[r][h['Client Email']]).toLowerCase();
      var sentSubject = na_stuckSendSubjects_(num, notes, attemptAt).find(function (subject) {
        return na_sentExists_(email, subject, attemptAt);
      });
      if (sentSubject) {
        na_recordSent_(sheet, h, r + 1, num, sentSubject, attemptAt,
          'Email #' + num + ' recovered: found in Sent folder.', notes);
        try {
          cm_threadsSheet_().appendRow([na_clean_(v[r][h['Lead ID']]), na_clean_(v[r][h['Client Name']]) || email,
            email, na_clean_(v[r][h['Agent Email']]), '', sentSubject, attemptAt, '', 0]);
        } catch (logErr) { Logger.log('Recovery thread log failed: ' + logErr); }
      } else {
        sheet.getRange(r + 1, h['Status'] + 1).setValue('Active');
        sheet.getRange(r + 1, h['Notes'] + 1).setValue(
          na_appendNote_(notes, 'Recovered ' + na_fmt_(new Date()) + ': email #' + num + ' was not sent; will retry.'));
      }
      fixed++;
    }
    return fixed;
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// The one function the trigger calls.
function na_runNurture() {
  if (NA_CONFIG.DRY_RUN === true) {
    var d = na_processDue_(new Date(), '');
    Logger.log(JSON.stringify(d, null, 2));
    return d.summary;
  }
  na_recoverStuckSends_();                      // fix rows left in SENDING by a timeout
  na_applyStopRules_(true);                     // pause deleted / changed / closed / lost leads
  var replyCheck = na_checkReplies_(true);      // pause clients who replied
  if (replyCheck.busy) {
    Logger.log(JSON.stringify(replyCheck));
    return replyCheck;                         // do not send while reply checking is deferred
  }

  var hour = Number(Utilities.formatDate(new Date(), NA_TZ_, 'H'));
  if (hour < NA_CONFIG.SEND_START_HOUR || hour >= NA_CONFIG.SEND_END_HOUR) {
    Logger.log('Outside send window (' + hour + ':00 Manila). Nothing sent.');
    return { note: 'outside send window' };
  }

  NA_sendsThisRun_ = 0;
  var r = na_processDue_(new Date(), '', true);
  Logger.log(JSON.stringify(r, null, 2));
  return r.summary;
}

// ============================================================
// PART 4 — READ-ONLY ENROLLMENT AUDIT (changes nothing, sends nothing)
// ============================================================
function na_auditEnrollments() {
  var ss = na_ss_();
  var sheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);
  var leadsSheet = getLeadsSheet_();
  var threadsSheet = ss.getSheetByName(NA_CONFIG.THREADS_SHEET);
  if (!sheet || !leadsSheet || !threadsSheet) {
    throw new Error('A required sheet is missing (Nurture Automation, ' + NA_LEADS_SHEET_ + ', or Client Email Threads).');
  }

  var report = {
    mode: 'READ ONLY AUDIT - nothing changed, nothing sent',
    leadsSheetUsed: NA_LEADS_SHEET_,
    enrollmentRows: 0, cleanRows: 0, blockingIssues: 0, warnings: 0, rows: []
  };

  var nv = sheet.getDataRange().getValues();
  report.enrollmentRows = Math.max(0, nv.length - 1);
  if (nv.length < 2) { Logger.log(JSON.stringify(report, null, 2)); return report; }

  var h = na_headerIndex_(nv[0]);
  na_requireCols_(h, ['Enrollment Key', 'Lead ID', 'Client Email', 'Welcome Sent At',
    'Next Email Number', 'Next Send At', 'Status'], 'Nurture Automation');

  // Current CRM leads
  var lv = leadsSheet.getDataRange().getValues();
  var lh = {};
  lv[0].forEach(function (x, i) { lh[String(x).trim().toLowerCase()] = i; });
  na_requireCols_(lh, ['id', 'email', 'name', 'agent'], NA_LEADS_SHEET_);
  var byId = {}, idsByEmail = {};
  for (var i = 1; i < lv.length; i++) {
    var id = na_clean_(lv[i][lh['id']]);
    if (!id) continue;
    var em = na_clean_(lv[i][lh['email']]).toLowerCase();
    (byId[id] = byId[id] || []).push({ email: em, agent: na_clean_(lv[i][lh['agent']]) });
    if (em) (idsByEmail[em] = idsByEmail[em] || {})[id] = true;
  }

  // Recorded welcome emails
  var tv = threadsSheet.getDataRange().getValues();
  var th = na_headerIndex_(tv[0]);
  na_requireCols_(th, ['Lead ID', 'Client Email', 'Subject', 'Sent At'], 'Client Email Threads');
  var welcomeSubject = String((typeof CM_SUBJECT_ !== 'undefined' && CM_SUBJECT_) ? CM_SUBJECT_
    : 'Welcome to Inner SPARC Realty Corporation!').trim().toLowerCase();
  var welcome = {};
  for (var t = 1; t < tv.length; t++) {
    if (!cm_isWelcomeSubject_(tv[t][th['Subject']])) continue;
    if (!na_toDate_(tv[t][th['Sent At']])) continue;
    welcome[na_clean_(tv[t][th['Lead ID']]) + '|' + na_clean_(tv[t][th['Client Email']]).toLowerCase()] = true;
  }

  // How many times does each enrollment key appear?
  var keyCount = {};
  for (var k = 1; k < nv.length; k++) {
    var kk = na_clean_(nv[k][h['Enrollment Key']]);
    if (kk) keyCount[kk] = (keyCount[kk] || 0) + 1;
  }

  var knownStatuses = NA_ELIGIBLE_STATUSES_.concat([NA_STATUS_REPLIED_, 'COMPLETED', 'SENDING', 'NEEDS REVIEW',
    NA_STATUS_LEAD_MISSING_, NA_STATUS_EMAIL_CHANGED_, NA_STATUS_CLOSED_, NA_STATUS_LOST_]);

  for (var r = 1; r < nv.length; r++) {
    var row = nv[r];
    var key = na_clean_(row[h['Enrollment Key']]);
    var leadId = na_clean_(row[h['Lead ID']]);
    var email = na_clean_(row[h['Client Email']]).toLowerCase();
    var status = na_clean_(row[h['Status']]);
    if (status === NA_STATUS_LEAD_MISSING_ || status === NA_STATUS_EMAIL_CHANGED_) {
      report.alreadyPausedForLeadChange = (report.alreadyPausedForLeadChange || 0) + 1;
      continue;                      // already handled by the stop rules
    }
    var issues = [];
    function add(code, severity, detail) { issues.push({ code: code, severity: severity, detail: detail }); }

    if (!key) add('BLANK_KEY', 'BLOCKING', 'Enrollment Key is empty');
    else if (keyCount[key] > 1) add('DUPLICATE_KEY', 'BLOCKING', key + ' appears ' + keyCount[key] + ' times');
    if (key && key !== leadId + '|' + email) add('KEY_MISMATCH', 'BLOCKING', 'Key does not equal Lead ID|Client Email');
    if (!na_validEmail_(email)) add('INVALID_EMAIL', 'BLOCKING', 'Client Email is not valid');
    if (!na_toDate_(row[h['Welcome Sent At']])) add('BAD_WELCOME_DATE', 'BLOCKING', 'Welcome Sent At is not a date');
    if (knownStatuses.indexOf(status) < 0) add('UNKNOWN_STATUS', 'WARNING', 'Status "' + status + '"');
    if (status === 'SENDING') add('STUCK_SENDING', 'BLOCKING', 'Run na_reportStuckSends to check Gmail');
    if (status === 'NEEDS REVIEW') add('NEEDS_REVIEW', 'BLOCKING', 'Needs manual review');

    var num = Number(row[h['Next Email Number']]);
    if (!Number.isInteger(num) || num < 1 || num > NA_CONFIG.MAX_EMAILS + 1) {
      add('BAD_NEXT_NUMBER', 'BLOCKING', 'Next Email Number = ' + row[h['Next Email Number']]);
    }
    if (!na_toDate_(row[h['Next Send At']]) && status !== 'COMPLETED') {
      add('BAD_NEXT_SEND', 'BLOCKING', 'Next Send At is not a date');
    }

    // Lead checks
    var matches = byId[leadId] || [];
    if (!matches.length) {
      add('LEAD_MISSING', 'BLOCKING', 'Lead ' + leadId + ' is not in ' + NA_LEADS_SHEET_);
    } else {
      if (matches.length > 1) add('DUPLICATE_LEAD_ID', 'BLOCKING', matches.length + ' CRM rows share ID ' + leadId);
      var sameEmail = matches.filter(function (m) { return m.email === email; })[0];
      if (!sameEmail) {
        add('EMAIL_CHANGED', 'BLOCKING', 'CRM email is now "' + matches[0].email + '"');
      } else {
        var agentEmail = na_agentEmail_(sameEmail.agent);
        if (!sameEmail.agent || sameEmail.agent.toLowerCase() === 'unassigned') {
          add('AGENT_UNASSIGNED', 'WARNING', 'Lead has no assigned agent');
        } else if (!agentEmail) {
          add('AGENT_EMAIL_NOT_FOUND', 'WARNING', 'No Agent_Accounts email for "' + sameEmail.agent + '"');
        }
      }
    }

    // Shared inbox
    var others = Object.keys(idsByEmail[email] || {}).filter(function (x) { return x !== leadId; });
    if (others.length) add('SHARED_EMAIL', 'WARNING', 'Other CRM leads use this email: ' + others.join(', '));

    // Welcome record
    if (!welcome[leadId + '|' + email]) {
      add('NO_WELCOME_RECORD', 'BLOCKING', 'No welcome record in Client Email Threads for this Lead ID + email');
    }

    if (!issues.length) { report.cleanRows++; continue; }
    issues.forEach(function (x) {
      if (x.severity === 'BLOCKING') report.blockingIssues++; else report.warnings++;
    });
    report.rows.push({ row: r + 1, leadId: leadId, status: status, issues: issues });
  }

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

// READ-ONLY: shows which lead tab holds what. Changes nothing, sends nothing.
function na_inspectLeadTabs() {
  var ss = na_ss_();
  var info = { allTabs: ss.getSheets().map(function (s) { return s.getName(); }), tabs: [] };
  ['Gmerged_Leads', 'Merged_Leads', 'Leads'].forEach(function (n) {
    var s = ss.getSheetByName(n);
    if (!s) { info.tabs.push({ tab: n, exists: false }); return; }
    var lastRow = s.getLastRow();
    var item = { tab: n, exists: true, lastRow: lastRow,
      a2IsFormula: lastRow > 1 ? !!s.getRange('A2').getFormula() : false };
    if (lastRow > 1) {
      var ids = s.getRange(2, 1, lastRow - 1, 1).getValues();
      var count = 0, maxL = 0, hasL1504 = false;
      ids.forEach(function (r) {
        var id = String(r[0] || '').trim();
        if (!id) return;
        count++;
        if (id === 'L1504') hasL1504 = true;
        var m = /^L(\d+)$/.exec(id);
        if (m && Number(m[1]) > maxL) maxL = Number(m[1]);
      });
      item.rowsWithId = count;
      item.highestLId = maxL ? 'L' + maxL : '';
      item.hasL1504 = hasL1504;
    }
    info.tabs.push(item);
  });
  Logger.log(JSON.stringify(info, null, 2));
  return info;
}

// Test-only and read-only: pretends it is 3 days later for the NEWEST eligible enrollment row.
function na_simulateDueTestNewest() {
  var sheet = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
  var v = sheet.getDataRange().getValues();
  var h = na_headerIndex_(v[0]);
  var key = '';
  for (var r = v.length - 1; r >= 1; r--) {
    if (NA_ELIGIBLE_STATUSES_.indexOf(na_clean_(v[r][h['Status']])) > -1) {
      key = na_clean_(v[r][h['Enrollment Key']]);
      break;
    }
  }
  if (!key) { Logger.log('No eligible enrollment row found.'); return 'No eligible row.'; }
  var fakeNow = new Date(Date.now() + NA_CONFIG.INTERVAL_DAYS * 86400000 + 60000);
  var res = na_processDue_(fakeNow, key);
  Logger.log(JSON.stringify(res, null, 2));
  return res.summary;
}

// ============================================================
// PART 5 — STOP RULES (changes Status/Notes only; sends NO email)
// ============================================================
var NA_STATUS_LEAD_MISSING_ = 'PAUSED - LEAD MISSING';
var NA_STATUS_EMAIL_CHANGED_ = 'PAUSED - EMAIL CHANGED';
var NA_STATUS_CLOSED_ = 'PAUSED - CLOSED SALE';
var NA_STATUS_LOST_ = 'PAUSED - LOST SALE';
var NA_MIN_LEADS_SANITY_ = 100;   // refuse to pause anything if the leads tab looks empty

function na_applyStopRules_(writeChanges) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = na_ss_();
    var sheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);
    var leadsSheet = getLeadsSheet_();
    if (!sheet || !leadsSheet) throw new Error('Nurture Automation or ' + NA_LEADS_SHEET_ + ' sheet is missing.');
    var result = { mode: writeChanges ? 'WRITE (status only, no emails sent)' : 'PREVIEW ONLY (nothing changed)',
      checked: 0, toPause: 0, details: [] };
    var nv = sheet.getDataRange().getValues();
    if (nv.length < 2) return result;
    var h = na_headerIndex_(nv[0]);
    na_requireCols_(h, ['Lead ID', 'Client Email', 'Status', 'Notes'], 'Nurture Automation');

    var lv = leadsSheet.getDataRange().getValues();
    var lh = {};
    lv[0].forEach(function (x, i) { lh[String(x).trim().toLowerCase()] = i; });
    na_requireCols_(lh, ['id', 'email', 'stage'], NA_LEADS_SHEET_);
    var byId = {}, idCount = 0;
    for (var i = 1; i < lv.length; i++) {
      var id = na_clean_(lv[i][lh['id']]);
      if (!id) continue;
      idCount++;
      (byId[id] = byId[id] || []).push({
        email: na_clean_(lv[i][lh['email']]).toLowerCase(),
        stage: na_clean_(lv[i][lh['stage']])
      });
    }
    if (idCount < NA_MIN_LEADS_SANITY_) {
      throw new Error('Safety stop: ' + NA_LEADS_SHEET_ + ' has only ' + idCount + ' leads. Nothing was changed.');
    }

    for (var r = 1; r < nv.length; r++) {
      var status = na_clean_(nv[r][h['Status']]);
      if (NA_ELIGIBLE_STATUSES_.indexOf(status) < 0) continue;
      result.checked++;
      var leadId = na_clean_(nv[r][h['Lead ID']]);
      var email = na_clean_(nv[r][h['Client Email']]).toLowerCase();
      var matches = byId[leadId] || [];
      var newStatus = '', why = '';
      if (!matches.length) {
        newStatus = NA_STATUS_LEAD_MISSING_; why = 'lead no longer in CRM';
      } else {
        var same = matches.filter(function (m) { return m.email === email; })[0];
        if (!same) {
          newStatus = NA_STATUS_EMAIL_CHANGED_; why = 'CRM email is now "' + matches[0].email + '"';
        } else {
          var stage = getSalesFunnelStage_(same.stage);   // the CRM's own stage mapping
          if (stage === 'Closed Sales') { newStatus = NA_STATUS_CLOSED_; why = 'lead is Closed Sales'; }
          else if (stage === 'Lost Sales') { newStatus = NA_STATUS_LOST_; why = 'lead is Lost Sales'; }
        }
      }
      if (!newStatus) continue;
      result.toPause++;
      result.details.push({ row: r + 1, leadId: leadId, from: status, to: newStatus, why: why });
      if (writeChanges) {
        sheet.getRange(r + 1, h['Status'] + 1).setValue(newStatus);
        sheet.getRange(r + 1, h['Notes'] + 1).setValue(
          na_appendNote_(nv[r][h['Notes']], 'Paused ' + na_fmt_(new Date()) + ': ' + why + '.'));
      }
    }
    return result;
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

function na_previewStopRules() {      // run first: changes nothing
  var r = na_applyStopRules_(false);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}
function na_runStopRules() {          // applies the pauses (Status and Notes only)
  var r = na_applyStopRules_(true);
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}

// LIVE TEST: sends ONE real nurture email to one allowlisted address, for one row only.
function na_liveSendTestOne() {
  var KEY = 'L1545|g23-0658-293@gma.uphsl.edu.ph';
  var TEST_EMAIL = 'g23-0658-293@gma.uphsl.edu.ph';
  if (NA_CONFIG.DRY_RUN === true) {
    throw new Error('DRY_RUN is still true. Nothing was sent.');
  }
  if (NA_LIVE_TEST_ALLOWLIST_.length !== 1 ||
      String(NA_LIVE_TEST_ALLOWLIST_[0]).toLowerCase() !== TEST_EMAIL) {
    throw new Error('Allowlist must contain only ' + TEST_EMAIL + '. Nothing was sent.');
  }
  var sh = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
  var v = sh.getDataRange().getValues(), h = na_headerIndex_(v[0]);
  for (var r = 1; r < v.length; r++) {
    if (na_clean_(v[r][h['Enrollment Key']]) === KEY && na_clean_(v[r][h['Last Nurture Sent At']])) {
      throw new Error('This row already has a nurture email recorded. Nothing was sent.');
    }
  }
  var fakeNow = new Date(Date.now() + NA_CONFIG.INTERVAL_DAYS * 86400000 + 60000); // makes the row count as due
  var res = na_processDue_(fakeNow, KEY, true);
  Logger.log(JSON.stringify(res, null, 2));
  return res.summary;
}

function na_isNurtureSubject_(subject) {
  var s = String(subject || '').trim();
  if (NE_HOT_AMENITY_NURTURE_.savia.concat(NE_HOT_AMENITY_NURTURE_.alara, NE_ALARA_LIBRARY.warm)
      .some(function (row) { return row[0] === s; })) return true;
  return ['cold', 'warm', 'hot'].some(function (st) {
    return NE_EMAIL_LIBRARY[st].some(function (t) { return t.subject === s; }) ||
           NE_SAVIA_LIBRARY[st].some(function (t) { return t.subject === s; });
  });
}


/**
 * Install one hourly nurture trigger while dry-run mode is enabled.
 * Do not run this function until the user explicitly approves trigger installation.
 */
function na_installDryRunTrigger() {

  var existing = ScriptApp.getProjectTriggers().filter(function (trigger) {
    return trigger.getHandlerFunction() === 'na_runNurture';
  });

  if (existing.length > 0) {
    Logger.log('Nurture trigger already exists. No duplicate created.');
    return 'Existing nurture trigger found; no duplicate created.';
  }

  ScriptApp.newTrigger('na_runNurture')
    .timeBased()
    .everyHours(1)
    .create();

  Logger.log('Hourly nurture trigger installed in dry-run mode.');
  return 'Hourly dry-run nurture trigger installed.';
}
/**
 * Creates one visual preview draft for the known test lead.
 * It does not change the nurture sheet and does not send email.
 * Delete the draft from Gmail after reviewing it.
 */
function na_createVisualPreviewDraftForTestLead() {
  if (NA_CONFIG.DRY_RUN !== true) {
    throw new Error('Safety check failed: DRY_RUN must be true.');
  }

  var leadId = 'L1545';
  var clientEmail = 'g23-0658-293@gma.uphsl.edu.ph';
  var enrollmentKey = leadId + '|' + clientEmail;
  var ss = na_ss_();
  var nurtureSheet = ss.getSheetByName(NA_CONFIG.TRACKING_SHEET);
  var leadsSheet = getLeadsSheet_();
  if (!nurtureSheet || !leadsSheet) throw new Error('Required nurture or leads sheet is missing.');

  var nv = nurtureSheet.getDataRange().getValues();
  var nh = na_headerIndex_(nv[0]);
  na_requireCols_(nh, ['Enrollment Key', 'Next Email Number'], 'Nurture Automation');
  var nextNumber = null;
  for (var i = 1; i < nv.length; i++) {
    if (na_clean_(nv[i][nh['Enrollment Key']]) !== enrollmentKey) continue;
    if (nextNumber !== null) throw new Error('Duplicate test enrollment key found. No draft created.');
    nextNumber = Number(nv[i][nh['Next Email Number']]);
  }
  if (!Number.isInteger(nextNumber) || nextNumber < 1 || nextNumber > NA_CONFIG.MAX_EMAILS) {
    throw new Error('No valid next email number for the test enrollment. No draft created.');
  }

  var lv = leadsSheet.getDataRange().getValues();
  var lh = {};
  lv[0].forEach(function (header, index) { lh[String(header).trim().toLowerCase()] = index; });
  na_requireCols_(lh, ['id', 'email', 'name', 'agent'], NA_LEADS_SHEET_);
  var lead = null;
  for (var j = 1; j < lv.length; j++) {
    if (na_clean_(lv[j][lh['id']]) !== leadId) continue;
    if (na_clean_(lv[j][lh['email']]).toLowerCase() !== clientEmail) continue;
    if (lead) throw new Error('Multiple CRM rows match this Lead ID and email. No draft created.');
    lead = {
      name: na_clean_(lv[j][lh['name']]),
      agent: na_clean_(lv[j][lh['agent']])
    };
  }
  if (!lead) throw new Error('Test lead ID and email no longer match the CRM. No draft created.');
  if (!lead.agent || lead.agent.toLowerCase() === 'unassigned') {
    throw new Error('The test lead has no assigned agent. No draft created.');
  }

  var template = na_templateForNumber_(nextNumber, lead.name);
  var footerInfo = ne_agentFooterInfoForName_(lead.agent);
  var html = ne_buildBrandedHtml_(template, {
    signatory: lead.agent,
    footerImageUrl: footerInfo.url,
    agentFooterImage: footerInfo.isAgentSpecific
  });
  var plain = ne_htmlToText_(template.greeting + '\n\n' + template.body +
    '\n\nWarm regards,\n' + lead.agent + '\n' + NE_SIGNOFF_MESSAGE);

  var raw = ne_buildUtf8Message_(
    NE_TEST_EMAIL,
    '[PREVIEW ONLY - NOT SENT] ' + template.subject,
    plain,
    { htmlBody: html, name: NE_BRAND_NAME }
  );
  var draft = Gmail.Users.Drafts.create({ message: { raw: raw } }, 'me');

  var result = {
    mode: 'GMAIL DRAFT ONLY - NOT SENT',
    draftId: draft.id,
    leadId: leadId,
    clientName: lead.name,
    emailNumber: nextNumber,
    stage: template.stage,
    subject: template.subject,
    agentName: lead.agent,
    hasAgentSpecificFooterImage: footerInfo.isAgentSpecific,
    footerImageUrl: footerInfo.url
  };
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}



// ============================================================
// BUYER FOLLOW-UP AUTOMATION — separate from lead nurturing above
// ============================================================
var NA_BUYER_FOLLOWUP_SHEET_ = 'Buyer Follow-up Log';
var NA_BUYER_FOLLOWUP_HEADERS_ = ['Send Key', 'Project', 'Step', 'Subject', 'Attempted At', 'Status', 'Finished At'];
var NA_BUYER_OPEN_HEADERS_ = ['Tracking ID'];
var NA_BUYER_OPEN_SHEET_ = 'Buyer Follow-up Open Rates';

function na_buyerProject_(value) {
  var text = na_clean_(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\blandcaster\b/g, 'lancaster');
  var projects = [
    ['Savia Parkway', /\bsavia\b/],
    ['Alara Village', /\balara\b/],
    ['Viati Homes', /\bviati\b/],
    ['Lancaster New City', /\blancaster\b/]
  ].filter(function (project) { return project[1].test(text); });
  return projects.map(function (project) { return project[0]; });
}

function na_buyerFollowupCandidates_(source, startAt, now) {
  var buyers = new Map();
  var report = { sourceRows: 0, skipped: {} };
  function skip(reason) { report.skipped[reason] = (report.skipped[reason] || 0) + 1; }
  source.getSheets().forEach(function (sheet) {
    var tabProjects = na_buyerProject_(sheet.getName());
    var rows = sheet.getDataRange().getValues();
    var headers = rows[0].map(crm3LPMHeader_);
    function column(aliases) {
      return headers.findIndex(function (value) { return aliases.indexOf(value) !== -1; });
    }
    var emailCol = column(['email', 'emailaddress', 'clientemail']);
    var projectCol = column(['project', 'projectname', 'projectinterest', 'property', 'propertyinterest', 'landingsource', 'leadsourcepage']);
    if (!tabProjects.length && projectCol === -1) return;
    var dateCol = column(['timestamp', 'submittedat', 'inquirydate', 'createdat', 'datescraped', 'scrapedat', 'date']);
    if (emailCol === -1 || dateCol === -1) {
      skip('Missing email or date column in ' + sheet.getName());
      return;
    }
    var nameCol = column(['name', 'fullname', 'clientname', 'firstname']);
    var agentCol = column(['agentemail', 'assignedagentemail']);
    rows.slice(1).forEach(function (row) {
      report.sourceRows++;
      var email = na_clean_(row[emailCol]).toLowerCase();
      if (!cm_validEmail_(email)) { skip('Invalid email'); return; }
      var rawDate = row[dateCol];
      var received = typeof rawDate === 'string' || rawDate instanceof Date ? na_toDate_(rawDate) : null;
      if (!received || received < startAt || received > now) { skip('Missing or out-of-range inquiry date'); return; }
      var label = na_clean_(row[projectCol]);
      var rowProjects = label ? na_buyerProject_(label) : tabProjects;
      if (rowProjects.length !== 1 || tabProjects.some(function (p) { return p !== rowProjects[0]; })) {
        skip('Missing, ambiguous, or conflicting project'); return;
      }
      var project = rowProjects[0];
      var key = JSON.stringify([email, project]);
      if (buyers.has(key) && buyers.get(key).received <= received) return;
      var agentEmail = na_clean_(row[agentCol]).toLowerCase();
      buyers.set(key, { id: 'LPF-' + crm3LPMHash_(key), email: email, project: project, received: received,
        agentEmail: cm_validEmail_(agentEmail) ? agentEmail : '',
        name: na_clean_(row[nameCol]) });
    });
  });
  return { buyers: Array.from(buyers.values()), report: report };
}

var NA_BUYER_CONSOLIDATED_ID_ = 'NA_BUYER_FOLLOWUP_CONSOLIDATED_ID';
var NA_BUYER_LIVE_FLAG_ = 'NA_BUYER_FOLLOWUP_ENABLED_V31';
var NA_BUYER_SCHEDULE_ = 'NA_BUYER_FOLLOWUP_APPROVED_DAYS_V3';
var NA_BUYER_ENROLLMENT_PREFIX_ = 'NA_BUYER_ENROLLMENT_';

// Buyer follow-up setup. For an Excel source, paste the ID of a fresh native
// Google Sheets copy here once. An existing Batch 3 copy ID also works.
var NA_BUYER_SETUP_ = {
  SOURCE_ID: '1Tjg3C9OCl-z2UcDXB-VvRoiPPbTsPYT9BA_Hy2j3ToU',
  NATIVE_COPY_ID: '',
  DAYS: [3, 10, 17, 24, 31, 38, 45, 52, 59, 66],
  TEST_PROJECT: 'Savia Parkway',
  TEST_STEP: 1
};
var NA_BUYER_REVIEW_SHEET_ = 'Buyer Follow-up Approval';
var NA_BUYER_REVIEW_STAMP_ = 'NA_BUYER_FOLLOWUP_REVIEW_V31';
var NA_BUYER_TRIGGER_ID_ = 'NA_BUYER_FOLLOWUP_TRIGGER_V31';
var NA_BUYER_LEGACY_FLAG_ = 'NA_BUYER_FOLLOWUP_ENABLED_V3';
var NA_BUYER_REVIEW_HEADERS_ = ['Approve', 'Project', 'Source tab', 'Source row', 'Next follow-up', 'Review status', 'Review key', 'Lead Name', 'Email'];

function na_resolveBuyerFollowupSource_(props) {
  var original = DriveApp.getFileById(NA_BUYER_SETUP_.SOURCE_ID);
  var sheetsType = 'application/vnd.google-apps.spreadsheet';
  if (original.getMimeType() === sheetsType) return original.getId();
  if (original.getMimeType() !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    throw new Error('The Consolidated Leads source is neither a Google Sheet nor an Excel workbook.');
  }
  var copyId = na_clean_(NA_BUYER_SETUP_.NATIVE_COPY_ID || props.getProperty(NA_BUYER_CONSOLIDATED_ID_));
  if (!copyId || copyId === original.getId()) {
    throw new Error('Open Consolidated Leads in Google Sheets, choose File > Save as Google Sheets, and paste the new ID into NATIVE_COPY_ID. Reuse an existing current copy if available.');
  }
  var copy = DriveApp.getFileById(copyId);
  if (copy.getMimeType() !== sheetsType) throw new Error('NATIVE_COPY_ID must point to a native Google Sheet.');
  if (copy.getDateCreated().getTime() < original.getLastUpdated().getTime()) {
    throw new Error('The Excel source is newer than the converted copy. Save a fresh Google Sheets copy, update NATIVE_COPY_ID, and run setup again.');
  }
  return copyId;
}

function na_buyerProposedSchedule_() {
  var days = JSON.stringify(NA_BUYER_SETUP_.DAYS);
  return na_buyerSchedule_({ getProperty: function () { return days; } });
}

function na_checkBuyerEmailServices_() {
  if (typeof Gmail === 'undefined' || !Gmail.Users) throw new Error('Enable the Gmail advanced service in Apps Script.');
  Gmail.Users.getProfile('me');
  cm_replyMailbox_();
  return MailApp.getRemainingDailyQuota();
}

function na_validateBuyerFollowupTemplates_() {
  var projects = Object.keys(NE_HOT_AMENITY_FOLLOWUPS_);
  var count = 0;
  if (projects.length !== 3) throw new Error('Expected exactly three buyer follow-up projects.');
  projects.forEach(function (project) {
    var templates = ne_getActiveBuyerFollowupTemplates_(project);
    if (templates.length !== 10) throw new Error(project + ' must have 10 follow-up templates.');
    templates.forEach(function (template, i) {
      if (template.number !== i + 1 || !template.subject || !template.body ||
          !na_buildBuyerFollowupHtml_(project, 'Hi Preview Buyer,', template.body, template.number)) {
        throw new Error('Invalid follow-up template for ' + project + ', step ' + (i + 1) + '.');
      }
      count++;
    });
  });
  return count;
}

function na_buyerReviewSignature_(review, days) {
  return crm3LPMHash_(JSON.stringify([review.id, days, review.result.report.totalRecords, review.result.review.map(function (row) {
    return [row.key, row.project, row.tab, row.row, row.inquiryDate, row.assignedAgent, row.leadStatus,
      row.followupStatus, row.consent, row.optout, row.nextStep, row.state || row.reason];
  })]));
}

// Compare the prepared inputs at commit time without rescanning lead rows under the lock.
function na_buyerLockSnapshot_(props, sourceId) {
  var ids = [sourceId,
    sourceId ? NA_BUYER_SETUP_.SOURCE_ID : '', props.getProperty('NA_BUYER_FOLLOWUP_SOURCE_ID')];
  var snapshot = na_buyerLockVersion_(props, Array.from(new Set(ids.filter(Boolean))));
  snapshot.sourceId = sourceId;
  return snapshot;
}

function na_buyerLockVersion_(props, ids) {
  var values = props.getProperties();
  var relevant = [NA_BUYER_LIVE_FLAG_, NA_BUYER_LEGACY_FLAG_, NA_BUYER_TRIGGER_ID_,
    NA_BUYER_SCHEDULE_, NA_BUYER_CONSOLIDATED_ID_, NA_BUYER_REVIEW_STAMP_,
    'NA_BUYER_FOLLOWUP_SOURCE_ID', 'NA_BUYER_FOLLOWUP_START_AT', 'NA_BUYER_FOLLOWUP_TEST_EMAILS'];

  var settings = Object.keys(values).filter(function (key) {
    return relevant.indexOf(key) !== -1 || key.indexOf(NA_BUYER_ENROLLMENT_PREFIX_) === 0 ||
      key.indexOf('CM_MARKETING_STOP_') === 0;
  }).sort().map(function (key) {
    return [key, values[key]];
  });

  var revisions = ids.map(function (id) {
    var lastError;

    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        return DriveApp.getFileById(id)
          .getLastUpdated()
          .getTime();
      } catch (error) {
        lastError = error;

        if (!/timed out|timeout|temporarily unavailable|internal error/i.test(String(error))) {
          throw error;
        }

        if (attempt < 2) {
          Utilities.sleep(2000 * (attempt + 1));
        }
      }
    }

    throw lastError;
  });

  return { ids: ids, signature: JSON.stringify([settings, revisions]) };
}

function na_buyerApprovalSnapshot_(book) {
  var sheet = book.getSheetByName(NA_BUYER_REVIEW_SHEET_);
  var rowCount = sheet ? sheet.getLastRow() : 0;
  var rows = rowCount ? sheet.getRange(1, 1, rowCount, NA_BUYER_REVIEW_HEADERS_.length).getValues() : [];
  return { sheet: sheet, rows: rows, signature: JSON.stringify([sheet ? sheet.getSheetId() : null, rows]) };
}

function na_buyerLockResult_(operation, stale) {
  var result = stale
    ? { stale: true, message: 'Buyer follow-up data changed during ' + operation + '. Review the current data and rerun. No changes were committed.' }
    : { busy: true, message: 'The CRM is busy. Rerun ' + operation + ' after the running execution finishes. No changes were committed.' };
  console.log(JSON.stringify(result));
  return result;
}

function na_waitForBuyerReviewLock_(lock) {
  for (var attempt = 0; attempt < 3; attempt++) {
    if (lock.tryLock(30000)) return true;
  }
  return false;
}

function na_buyerCommitIsCurrent_(props, book, snapshot, state, approval) {
  if (snapshot.sourceId) {
    try {
      if (na_resolveBuyerFollowupSource_(props) !== snapshot.sourceId) return false;
    } catch (err) {
      return false;
    }
  }
  if (approval && na_buyerApprovalSnapshot_(book).signature !== approval.signature) return false;
  if (JSON.stringify(Array.from(na_buyerFollowupHistory_(book).history)) !==
      JSON.stringify(Array.from(state.history))) return false;
  return na_buyerLockVersion_(props, snapshot.ids).signature === snapshot.signature;
}

function na_setupBuyerFollowupAutomation() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true') throw new Error('Pause the new buyer follow-ups before refreshing their review.');

  // Read and validate before taking the CRM-wide lock. Activation rechecks the review.
  var sourceId = na_resolveBuyerFollowupSource_(props);
  var days = na_buyerProposedSchedule_();
  var templateCount = na_validateBuyerFollowupTemplates_();
  var quota = na_checkBuyerEmailServices_();
  ScriptApp.getProjectTriggers(); // Verify trigger access without creating a trigger.
  var book = SpreadsheetApp.openById(CRM3_LPM_BOOK_);
  // The review is a draft. Activation independently checks current CRM eligibility.
  var snapshot = na_buyerLockSnapshot_(props, sourceId);
  var approval = na_buyerApprovalSnapshot_(book);
  var state = na_buyerFollowupHistory_(book);
  var review = na_buyerConsolidatedReview_(props, state.history, na_buyerProtection_(true), new Date(), sourceId);
  if (!review.result.report.tabs.length) throw new Error('The source has no tab with a recognized email column.');
  var buyersByKey = new Map(review.result.buyers.map(function (buyer) { return [buyer.key, buyer]; }));
  var rows = review.result.review.map(function (row) {
    var eligible = review.approvable.has(row.key);
    var buyer = buyersByKey.get(row.key);
    return [false, row.project || '', crm3LPMCell_(row.tab), row.row, row.nextStep || '',
      row.state || row.reason, eligible ? row.key : '',
      crm3LPMCell_(buyer ? buyer.name : ''), crm3LPMCell_(buyer ? buyer.email : '')];
  });
  var stamp = na_buyerReviewSignature_(review, days);

  var lock = LockService.getScriptLock();
  if (!na_waitForBuyerReviewLock_(lock)) return na_buyerLockResult_('setup', false);
  try {
    if (props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true' ||
        !na_buyerCommitIsCurrent_(props, book, snapshot, state, approval)) return na_buyerLockResult_('setup', true);
    if (approval.sheet && state.log && props.getProperty(NA_BUYER_REVIEW_STAMP_) === stamp) {
      var displayRows = [NA_BUYER_REVIEW_HEADERS_.slice(7)].concat(rows.map(function (row) { return row.slice(7); }));
      approval.sheet.getRange(3, 8, displayRows.length, 2).setValues(displayRows);
      na_formatBuyerReviewContacts_(approval.sheet);
      var openRates = na_prepareBuyerOpenRates_(book, state.log);
      var unchanged = { reviewUrl: book.getUrl() + '#gid=' + approval.sheet.getSheetId(), templateCount: templateCount,
        openRatesUrl: book.getUrl() + '#gid=' + openRates.getSheetId(), proposedDays: days,
        remainingRecipientQuota: quota, recipients: review.result.report, live: false, reviewUnchanged: true };
      console.log(JSON.stringify(unchanged));
      return unchanged;
    }
    props.deleteProperty(NA_BUYER_REVIEW_STAMP_);
    var log = book.getSheetByName(NA_BUYER_FOLLOWUP_SHEET_) || book.insertSheet(NA_BUYER_FOLLOWUP_SHEET_);
    if (!log.getLastRow()) log.appendRow(NA_BUYER_FOLLOWUP_HEADERS_);
    var openRates = na_prepareBuyerOpenRates_(book, log);
    var sheet = book.getSheetByName(NA_BUYER_REVIEW_SHEET_) || book.insertSheet(NA_BUYER_REVIEW_SHEET_);
    sheet.getDataRange().clearDataValidations();
    sheet.clearContents();
    sheet.getRange(1, 1, 1, 4).setValues([['Sending days', days.join(', '), 'Approve schedule', false]]);
    sheet.getRange('D1').insertCheckboxes();
    sheet.getRange(2, 1).setValue('Check the lead name, email, and review status before approving enrollment.');
    sheet.getRange(3, 1, 1, NA_BUYER_REVIEW_HEADERS_.length).setValues([NA_BUYER_REVIEW_HEADERS_]);
    sheet.setFrozenRows(3);
    if (rows.length) {
      if (sheet.getMaxRows() < rows.length + 3) sheet.insertRowsAfter(sheet.getMaxRows(), rows.length + 3 - sheet.getMaxRows());
      sheet.getRange(4, 1, rows.length, NA_BUYER_REVIEW_HEADERS_.length).setValues(rows);
      sheet.getRange(4, 1, rows.length, 1).insertCheckboxes();
    }
    na_formatBuyerReviewContacts_(sheet);
    SpreadsheetApp.flush();
    props.setProperty(NA_BUYER_REVIEW_STAMP_, stamp);
    var summary = { reviewUrl: book.getUrl() + '#gid=' + sheet.getSheetId(), templateCount: templateCount,
      openRatesUrl: book.getUrl() + '#gid=' + openRates.getSheetId(), proposedDays: days,
      remainingRecipientQuota: quota, recipients: review.result.report, live: false };
    console.log(JSON.stringify(summary));
    return summary;
  } finally {
    lock.releaseLock();
  }
}

function na_formatBuyerReviewContacts_(sheet) {
  sheet.hideColumns(7);
  sheet.setColumnWidth(2, 164);
  sheet.setColumnWidth(6, 268);
  sheet.setColumnWidth(8, 185);
  sheet.setColumnWidth(9, 260);
  sheet.getRange(3, 8, 1, 2).setFontWeight('bold');
}

function na_startBuyerFollowupAutomation() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true') return { live: true, alreadyActive: true };
  var stamp = props.getProperty(NA_BUYER_REVIEW_STAMP_);
  if (!stamp) throw new Error('Run na_setupBuyerFollowupAutomation first.');
  var book = SpreadsheetApp.openById(CRM3_LPM_BOOK_);
  var sourceId = na_resolveBuyerFollowupSource_(props);
  var snapshot = na_buyerLockSnapshot_(props, sourceId);
  var approval = na_buyerApprovalSnapshot_(book);
  var days = na_buyerProposedSchedule_();
  if (!approval.rows.length || approval.rows[0][3] !== true || approval.rows[0][1] !== days.join(', ')) {
    throw new Error('Review the sending days and tick Approve schedule on the Buyer Follow-up Approval sheet.');
  }
  var now = new Date();
  var state = na_buyerFollowupHistory_(book);
  var review = na_buyerConsolidatedReview_(props, state.history, na_buyerProtection_(true), now, sourceId);
  if (stamp !== na_buyerReviewSignature_(review, days)) {
    throw new Error('The source, history, or eligibility changed. Run setup again and review the refreshed rows.');
  }
  var selected = new Set();
  approval.rows.slice(3).forEach(function (row) {
    if (row[0] !== true) return;
    var buyer = review.approvable.get(na_clean_(row[6]));
    if (!buyer || row[1] !== buyer.project || row[2] !== buyer.tab || Number(row[3]) !== buyer.row) {
      throw new Error('An approved row no longer matches an eligible recipient. Run setup and review again.');
    }
    selected.add(buyer.key);
  });
  var existing = review.result.buyers.filter(function (buyer) {
    var status = review.status[buyer.key];
    return !status.reason && status.enrollment && status.enrollment.approvedV31 && status.enrollment.sourceId === sourceId &&
      status.progress.next < 10;
  }).length;
  if (!selected.size && !existing) throw new Error('There are no approved eligible recipients. Review the source and tick the eligible rows to enroll.');
  na_validateBuyerFollowupTemplates_();
  na_checkBuyerEmailServices_();
  var lock = LockService.getScriptLock();
  if (!na_waitForBuyerReviewLock_(lock)) return na_buyerLockResult_('activation', false);
  try {
    if (props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true') return { live: true, alreadyActive: true };
    if (props.getProperty(NA_BUYER_REVIEW_STAMP_) !== stamp ||
        !na_buyerCommitIsCurrent_(props, book, snapshot, state, approval)) return na_buyerLockResult_('activation', true);
    var currentProtection = na_buyerProtection_(true);
    if (Array.from(selected).some(function (key) {
      return na_buyerBlockedReason_(review.approvable.get(key), review.status[key].progress, currentProtection);
    })) return na_buyerLockResult_('activation', true);
    var triggerId = na_ensureBuyerFollowupTrigger_();
    var updates = {};
    updates[NA_BUYER_TRIGGER_ID_] = triggerId;
    updates[NA_BUYER_SCHEDULE_] = JSON.stringify(days);
    selected.forEach(function (key) {
      var status = review.status[key];
      var entry = status.enrollment || { approvedAt: now.toISOString() };
      if (!status.enrollment) {
        var buyer = review.approvable.get(key);
        var scheduleFrom = buyer.received || (status.progress.first &&
          new Date(status.progress.first.getTime() - days[0] * 86400000));
        if (scheduleFrom) entry.scheduleFrom = scheduleFrom.toISOString();
      }
      entry.sourceId = sourceId;
      entry.approvedV31 = true;
      updates[NA_BUYER_ENROLLMENT_PREFIX_ + key] = JSON.stringify(entry);
    });
    props.setProperties(updates);
    props.setProperty(NA_BUYER_LIVE_FLAG_, 'true');
    props.deleteProperty(NA_BUYER_REVIEW_STAMP_);
    var summary = { live: true, approvedOrReconfirmed: selected.size, continuing: existing, sendingDays: days };
    console.log(JSON.stringify(summary));
    return summary;
  } finally {
    lock.releaseLock();
  }
}

function na_pauseBuyerFollowupAutomation() {
  return na_pauseBuyerFollowups();
}

function na_requireBuyerFollowupAdmin_() {
  var email = na_clean_(Session.getActiveUser().getEmail()).toLowerCase();
  if (!email) throw new Error('Run this function from Apps Script as a CRM administrator.');
  requireAdmin_(email);
}

function na_buyerReadConsolidated_(id) {
  try {
    return SpreadsheetApp.openById(id);
  } catch (err) {
    throw new Error('Open the Excel workbook in Google Sheets, choose File > Save as Google Sheets, and use the new native Sheet ID.');
  }
}

// Use the Project / Page Source value when present. A verified project tab can fill a blank value.
function na_consolidatedProject_(value) {
  var name = na_clean_(value).toLowerCase().replace(/\(\d+\)\s*$/, '').replace(/\s+/g, ' ').trim();
  if (/^savia(?: parkway)?(?: tanza(?: cavite)?)?(?: by (?:inner sparc|manny))?$/.test(name)) return 'Savia Parkway';
  if (/^alara(?: village)?$/.test(name)) return 'Alara Village';
  if (/^(?:lancaster|landcaster)(?: new city(?: cavite)?(?: official page)?)?$/.test(name)) return 'Lancaster New City';
  return '';
}

function na_consolidatedInquiryDate_(value, timezone) {
  if (value instanceof Date) return na_toDate_(value);
  var text = na_clean_(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return na_toDate_(text);
  if (/^\d{1,2}\/\d{1,2}\/\d{4}, \d{1,2}:\d{2}:\d{2} [AP]M$/i.test(text)) {
    return Utilities.parseDate(text, timezone, 'M/d/yyyy, h:mm:ss a');
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) return Utilities.parseDate(text, timezone, 'M/d/yyyy');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return Utilities.parseDate(text, timezone, 'yyyy-MM-dd');
  return null;
}

function na_buyerClosed_(status) {
  var stage = getSalesFunnelStage_(status);
  return stage === 'Closed Sales' || stage === 'Lost Sales' ||
    /^(?:closed|lost|disqualified|ineligible|archived|do not contact)\b/i.test(na_clean_(status));
}

function na_consolidatedCandidates_(source, now) {
  var report = { totalRecords: 0, invalidOrMissingEmail: 0, unmatchedProject: 0, duplicateEmails: 0,
    multipleProjectConflicts: 0, excluded: 0, exclusionReasons: {}, tabs: [] };
  var buyers = new Map(), projectsByEmail = new Map(), blocked = new Map(), review = [];
  var timezone = source.getSpreadsheetTimeZone();
  function exclude(email, reason) {
    blocked.set(email, reason);
  }
  source.getSheets().forEach(function (sheet) {
    var values = sheet.getDataRange().getValues();
    var columns = values[0].map(crm3LPMHeader_);
    function col(names) { return columns.findIndex(function (value) { return names.indexOf(value) !== -1; }); }
    var emailCol = col(['email', 'emailaddress', 'clientemail']);
    if (emailCol === -1) return;
    var projectCol = col(['projectpagesource', 'project', 'subdivision', 'projectname', 'projectinterest', 'leadsourcepage']);
    var nameCol = col(['leadname', 'clientname', 'fullname', 'name']);
    var dateCol = col(['firstcontactdate', 'inquirydate', 'timestamp', 'submittedat', 'createdat']);
    var agentCol = col(['assignedagent', 'agent', 'agentname']);
    var agentEmailCol = col(['assignedagentemail', 'agentemail']);
    var statusCol = col(['leadstatus', 'status', 'stage']);
    var followupCol = col(['followupstatus', 'buyerfollowupstatus', 'emailfollowupstatus', 'followup']);
    var consentCol = col(['consent', 'consentstatus', 'marketingconsent', 'emailconsent', 'emailoptin', 'optin']);
    var optoutCol = col(['optout', 'optoutstatus', 'emailoptout', 'unsubscribed', 'suppressed', 'donotcontact']);
    var tab = sheet.getName();
    var tabProject = na_consolidatedProject_(tab);
    var tabReport = { name: tab, records: 0 };
    report.tabs.push(tabReport);
    values.slice(1).forEach(function (row, index) {
      if (!row.some(function (value) { return na_clean_(value) !== ''; })) return;
      report.totalRecords++;
      tabReport.records++;
      var email = na_clean_(row[emailCol]).toLowerCase();
      var label = na_clean_(row[projectCol]);
      var project = label ? na_consolidatedProject_(label) : tabProject;
      if (!project || (tabProject && tabProject !== project)) report.unmatchedProject++;
      if (!cm_validEmail_(email)) { report.invalidOrMissingEmail++; return; }

      var projects = projectsByEmail.get(email) || new Set();
      projects.add(project && (!tabProject || tabProject === project) ? project : 'Unmatched project');
      projectsByEmail.set(email, projects);
      if (!project || (tabProject && tabProject !== project)) {
        review.push({ tab: tab, row: index + 2, reason: 'Unmatched or conflicting project' });
        return;
      }
      var status = na_clean_(row[statusCol]), followup = na_clean_(row[followupCol]);
      var consent = na_clean_(row[consentCol]), optout = na_clean_(row[optoutCol]);
      if (na_buyerClosed_(status)) exclude(email, 'Closed or ineligible source lead');
      if (consent && !/^(?:true|yes|1|granted|opted.in|consented|subscribed)$/i.test(consent)) {
        exclude(email, 'Consent denied or unclear');
      }
      if (optout && !/^(?:false|no|0|not opted out|active|subscribed)$/i.test(optout)) {
        exclude(email, 'Opt-out or suppression status');
      }
      if (/\b(?:stop|stopped|pause|paused|reply|replied|unsubscribed|opted out|completed)\b/i.test(followup)) {
        exclude(email, 'Source follow-up status blocks sending');
      }
      var key = crm3LPMHash_(JSON.stringify([email, project]));
      var received = null;
      try { received = na_consolidatedInquiryDate_(row[dateCol], timezone); } catch (err) {}
      var buyer = { id: 'LPF-' + key, key: key, email: email, project: project,
        received: received && received <= now ? received : null, name: na_clean_(row[nameCol]),
        agent: na_clean_(row[agentCol]), agentEmail: na_clean_(row[agentEmailCol]).toLowerCase(),
        leadStatus: status, followupStatus: followup, consent: consent, optout: optout, tab: tab, row: index + 2 };
      var previous = buyers.get(key);
      if (previous) {
        report.duplicateEmails++;
        if (previous.received && (!buyer.received || previous.received <= buyer.received)) {
          if (!previous.agent) previous.agent = buyer.agent;
          if (!previous.agentEmail) previous.agentEmail = buyer.agentEmail;
          if (!previous.followupStatus) previous.followupStatus = buyer.followupStatus;
          return;
        }
        if (!buyer.agent) buyer.agent = previous.agent;
        if (!buyer.agentEmail) buyer.agentEmail = previous.agentEmail;
        if (!buyer.followupStatus) buyer.followupStatus = previous.followupStatus;
      }
      buyers.set(key, buyer);
    });
  });
  projectsByEmail.forEach(function (projects, email) {
    if (projects.size > 1) {
      report.multipleProjectConflicts++;
      exclude(email, 'Multiple-project conflict');
    }
  });
  return { buyers: Array.from(buyers.values()), report: report, blocked: blocked, review: review };
}

function na_buyerFollowupHistory_(book) {
  var log = book.getSheetByName(NA_BUYER_FOLLOWUP_SHEET_);
  var history = new Map();
  if (log && log.getLastRow()) {
    var values = log.getRange(1, 1, log.getLastRow(), NA_BUYER_FOLLOWUP_HEADERS_.length).getValues();
    if (values[0].join('|') !== NA_BUYER_FOLLOWUP_HEADERS_.join('|')) {
      throw new Error('Buyer Follow-up Log headers changed.');
    }
    values.slice(1).forEach(function (row) {
      var key = na_clean_(row[0]);
      if (key) history.set(key, history.has(key) ? [] : row);
    });
  }
  return { log: log, history: history };
}

function na_prepareBuyerOpenRates_(book, log) {
  var headers = log.getRange(1, 8, 1, NA_BUYER_OPEN_HEADERS_.length);
  var existing = headers.getValues()[0];
  if (existing.every(function (value) { return !value; })) headers.setValues([NA_BUYER_OPEN_HEADERS_]);
  else if (existing.join('|') !== NA_BUYER_OPEN_HEADERS_.join('|')) throw new Error('Buyer follow-up tracking headers changed.');

  var sheet = book.getSheetByName(NA_BUYER_OPEN_SHEET_);
  if (sheet && sheet.getLastRow()) return sheet;
  sheet = sheet || book.insertSheet(NA_BUYER_OPEN_SHEET_);
  var logRef = "'" + NA_BUYER_FOLLOWUP_SHEET_ + "'!";
  var rows = [['Project', 'Step', 'Sent', 'Tracked sends', 'Unique opens', 'Open rate']];
  ['Savia Parkway', 'Alara Village', 'Lancaster New City', 'Viati Homes'].forEach(function (project) {
    ne_getActiveBuyerFollowupTemplates_(project).forEach(function (template, index) {
      var row = rows.length + 1;
      var match = logRef + '$B$2:$B,A' + row + ',' + logRef + '$C$2:$C,B' + row + ',' + logRef + '$F$2:$F,"SENT"';
      var tracked = match + ',' + logRef + '$H$2:$H,"<>"';
      var sendRef = "'" + EC_SHEET_LOG_ + "'!";
      var opened = '=IF(D' + row + '=0,0,SUM(ARRAYFORMULA(N(IFNA(VLOOKUP(FILTER(' +
        logRef + '$H$2:$H,' + logRef + '$B$2:$B=A' + row + ',' + logRef + '$C$2:$C=B' + row + ',' +
        logRef + '$F$2:$F="SENT",' + logRef + '$H$2:$H<>""),' + sendRef + '$G$2:$I,3,FALSE),0)>0))))';
      rows.push([project, index + 1, '=COUNTIFS(' + match + ')', '=COUNTIFS(' + tracked + ')',
        opened, '=IF(D' + row + '=0,"",E' + row + '/D' + row + ')']);
    });
  });
  sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sheet.getRange(1, 1, 1, 6).setBackground('#1d3c43').setFontColor('#ffffff').setFontWeight('bold');
  sheet.getRange(2, 6, rows.length - 1, 1).setNumberFormat('0.0%');
  sheet.getRange('H1').setValue('Open rate = unique detected opens / tracked sends. Image blocking and preloading affect counts.');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 6);
  return sheet;
}

function na_buyerProgress_(buyer, templates, history) {
  var first = null, last = null, next = 0;
  var sentKeys = [];
  for (var i = 0; i < templates.length; i++) {
    var key = crm3LPMHash_(JSON.stringify([buyer.email, buyer.project, i + 1]));
    var record = history.get(key);
    sentKeys.push(key);
    if (!record) continue;
    var sent = na_toDate_(record[6]);
    if (i !== next || record[5] !== 'SENT' || record[1] !== buyer.project || Number(record[2]) !== i + 1 ||
        !sent || (last && sent <= last)) return { uncertain: true };
    first = first || sent;
    last = sent;
    next++;
  }
  return { first: first, last: last, next: next, keys: sentKeys };
}

function na_buyerProtection_(needReplies) {
  var tracking = na_ss_().getSheetByName(NA_CONFIG.TRACKING_SHEET);
  if (!tracking) throw new Error('Nurture tracking sheet is unavailable. Buyer follow-ups are paused.');
  var rows = tracking.getDataRange().getValues();
  var h = na_headerIndex_(rows[0]);
  na_requireCols_(h, ['Client Email', 'Status'], NA_CONFIG.TRACKING_SHEET);
  var nurturing = new Set();
  rows.slice(1).forEach(function (row) {
    var status = na_clean_(row[h['Status']]);
    if (NA_ELIGIBLE_STATUSES_.indexOf(status) !== -1 || status === NA_STATUS_SENDING_ || status === 'NEEDS REVIEW') {
      nurturing.add(na_clean_(row[h['Client Email']]).toLowerCase());
    }
  });
  var leadSheet = getLeadsSheet_();
  if (!leadSheet) throw new Error('CRM leads sheet is unavailable.');
  var leads = leadSheet.getDataRange().getValues();
  var lh = leads[0].map(crm3LPMHeader_);
  var emailCol = lh.indexOf('email'), stageCol = lh.indexOf('stage'), agentCol = lh.indexOf('agent');
  if (emailCol === -1 || stageCol === -1) throw new Error('CRM email or stage column is unavailable.');
  var crm = new Map();
  leads.slice(1).forEach(function (row) {
    var email = na_clean_(row[emailCol]).toLowerCase();
    if (!cm_validEmail_(email)) return;
    var entry = crm.get(email) || {};
    entry.closed = entry.closed || na_buyerClosed_(row[stageCol]);
    entry.agent = entry.agent || na_clean_(row[agentCol]);
    crm.set(email, entry);
  });
  var replies = new Map(), tracked = new Map();
  if (needReplies) {
    var data = na_loadReplyData_();
    if (data.tIdx['Sent At'] === undefined) throw new Error('Reply tracking Sent At column is unavailable.');
    var threads = new Map();
    function record(email, date) {
      if (date && (!replies.has(email) || date > replies.get(email))) replies.set(email, date);
    }
    data.threads.forEach(function (row) {
      var email = na_clean_(row[data.tIdx['Client Email']]).toLowerCase();
      if (!cm_validEmail_(email)) return;
      var leadId = na_clean_(row[data.tIdx['Lead ID']]);
      var threadId = na_clean_(row[data.tIdx['Thread ID']]);
      var sent = na_toDate_(row[data.tIdx['Sent At']]);
      var leadKey = JSON.stringify([leadId, email]);
      if (leadId && sent && (!tracked.has(leadKey) || sent > tracked.get(leadKey))) tracked.set(leadKey, sent);
      if (threadId) {
        var addresses = threads.get(threadId) || new Set();
        addresses.add(email);
        threads.set(threadId, addresses);
      }
      record(email, na_toDate_(row[data.tIdx['Last Client Reply At']]));
    });
    data.messages.forEach(function (row) {
      if (na_clean_(row[data.mIdx['Direction']]) !== 'Client') return;
      var addresses = threads.get(na_clean_(row[data.mIdx['Thread ID']]));
      var date = na_toDate_(row[data.mIdx['Timestamp']]);
      if (addresses) addresses.forEach(function (email) { record(email, date); });
    });
  }
  return { nurturing: nurturing, crm: crm, replies: replies, tracked: tracked };
}

function na_buyerBlockedReason_(buyer, progress, protection) {
  if (cm_checkMarketingStopBeforeSend_(buyer.email)) return 'Marketing opt-out';
  if (protection.nurturing.has(buyer.email)) return 'Active or unresolved nurture enrollment';
  var crm = protection.crm.get(buyer.email);
  if (crm && crm.closed) return 'Closed or ineligible CRM lead';
  if (progress.uncertain) return 'Uncertain send history';
  var trackedAt = protection.tracked.get(JSON.stringify([buyer.id, buyer.email]));
  if (progress.last && (!trackedAt || trackedAt < progress.last)) return 'Prior send missing reply tracking';
  if (!progress.first && buyer.followupStatus) return 'Source follow-up status without matching send history';
  var reply = protection.replies.get(buyer.email);
  if (reply && reply > (progress.first || buyer.received || new Date(0))) return 'Client has replied';
  return '';
}

function na_buyerSchedule_(props) {
  var raw = props.getProperty(NA_BUYER_SCHEDULE_);
  if (!raw) return [3, 10];
  var days = JSON.parse(raw);
  if (!Array.isArray(days) || days.length !== 10 || days[0] !== 3 || days[1] !== 10 ||
      !days.every(function (day, i) { return Number.isInteger(day) && (i === 0 || day - days[i - 1] >= 7); })) {
    throw new Error('Approved buyer schedule must start with 3,10 and keep at least seven days between steps.');
  }
  return days;
}

function na_configureBuyerFollowupSource() {
  return na_setupBuyerFollowupAutomation();
}

function na_buyerLegacyCandidates_(props, consolidatedId, now) {
  var sourceId = na_clean_(props.getProperty('NA_BUYER_FOLLOWUP_SOURCE_ID'));
  var start = na_toDate_(props.getProperty('NA_BUYER_FOLLOWUP_START_AT'));
  if (!sourceId || !start || sourceId === consolidatedId) return [];
  return na_buyerFollowupCandidates_(SpreadsheetApp.openById(sourceId), start, now).buyers;
}

function na_buyerConsolidatedReview_(props, history, protection, now, sourceId) {
  var id = sourceId || na_resolveBuyerFollowupSource_(props);
  var result = na_consolidatedCandidates_(na_buyerReadConsolidated_(id), now);
  var report = result.report;
  report.eligible = { 'Savia Parkway': 0, 'Alara Village': 0, 'Lancaster New City': 0 };
  report.alreadyEnrolled = 0;
  report.estimatedScheduledEmails = 0;
  report.estimatedAfterScheduleApproval = 0;
  var days = na_buyerSchedule_(props);
  var approvable = new Map();
  var status = {};
  var legacy = na_buyerLegacyCandidates_(props, id, now);
  var legacyProjects = new Map();
  legacy.forEach(function (buyer) {
    var projects = legacyProjects.get(buyer.email) || new Set();
    projects.add(buyer.project);
    legacyProjects.set(buyer.email, projects);
  });
  result.buyers.forEach(function (buyer) {
    var templates = ne_getActiveBuyerFollowupTemplates_(buyer.project);
    var progress = na_buyerProgress_(buyer, templates, history);
    var recorded = props.getProperty(NA_BUYER_ENROLLMENT_PREFIX_ + buyer.key);
    var enrollment = recorded ? JSON.parse(recorded) : null;
    var reason = result.blocked.get(buyer.email) || na_buyerBlockedReason_(buyer, progress, protection);
    var otherProjects = legacyProjects.get(buyer.email);
    if ((otherProjects && (otherProjects.size > 1 || !otherProjects.has(buyer.project))) ||
        na_buyerOtherProjectHistory_(buyer, history, props)) {
      if (result.blocked.get(buyer.email) !== 'Multiple-project conflict') report.multipleProjectConflicts++;
      reason = 'Multiple-project conflict in existing records';
    }
    if (enrollment || progress.first) report.alreadyEnrolled++;
    if (enrollment && enrollment.stopped) reason = 'Stopped by administrator';
    var needsApproval = !enrollment || !enrollment.approvedV31 || enrollment.sourceId !== id;
    if (reason) {
      report.excluded++;
      report.exclusionReasons[reason] = (report.exclusionReasons[reason] || 0) + 1;
    } else if (progress.next < templates.length) {
      if (needsApproval) {
        report.eligible[buyer.project]++;
        approvable.set(buyer.key, buyer);
      }
      report.estimatedScheduledEmails += Math.max(0, days.length - progress.next);
      report.estimatedAfterScheduleApproval += templates.length - progress.next;
    }
    status[buyer.key] = { enrollment: enrollment, progress: progress, reason: reason };
    result.review.push({ key: buyer.key, tab: buyer.tab, row: buyer.row, project: buyer.project,
      inquiryDate: buyer.received ? na_fmt_(buyer.received) : '',
      assignedAgent: buyer.agent || (buyer.agentEmail ? '[email on source row]' : ''),
      leadStatus: buyer.leadStatus, followupStatus: buyer.followupStatus,
      consent: buyer.consent, optout: buyer.optout,
      nextStep: !progress.uncertain && progress.next < templates.length ? progress.next + 1 : null,
      state: reason || (progress.next >= templates.length ? 'Complete' : !needsApproval ? 'Enrolled' :
        enrollment || progress.first ? 'Eligible to resume' : !buyer.consent || !buyer.leadStatus ? 'Verify consent or lead status before approving' : 'Eligible for approval') });
  });
  return { result: result, approvable: approvable, status: status, id: id, legacy: legacy };
}

function na_previewConsolidatedBuyerRecipients() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  var book = SpreadsheetApp.openById(CRM3_LPM_BOOK_);
  var review = na_buyerConsolidatedReview_(props, na_buyerFollowupHistory_(book).history, na_buyerProtection_(true), new Date()).result;
  console.log(JSON.stringify(review.report));
  // Source coordinates allow private inspection of the original row without logging names or addresses.
  var page = Number(props.getProperty('NA_BUYER_FOLLOWUP_REVIEW_PAGE') || 1);
  if (!Number.isInteger(page) || page < 1) throw new Error('Review page must be a positive integer.');
  var records = review.review.slice((page - 1) * 25, page * 25).map(function (record) {
    return { key: record.key, tab: record.tab, row: record.row, project: record.project,
      nextStep: record.nextStep, state: record.state || record.reason };
  });
  console.log(JSON.stringify({ page: page, records: records, totalReviewRows: review.review.length }));
  return { summary: review.report, page: page, records: records };
}

// Copy selected preview keys into NA_BUYER_FOLLOWUP_SELECTION, separated by commas.
function na_approveBuyerFollowupEnrollment() {
  na_requireBuyerFollowupAdmin_();
  throw new Error('Approve eligible rows on Buyer Follow-up Approval, then run na_startBuyerFollowupAutomation.');
}

function na_stopBuyerFollowupEnrollment() {
  na_requireBuyerFollowupAdmin_();
  var lock = LockService.getScriptLock();
  if (!na_waitForBuyerReviewLock_(lock)) return na_buyerLockResult_('stopping the enrollment', false);
  try {
    var props = PropertiesService.getScriptProperties();
    var key = na_clean_(props.getProperty('NA_BUYER_FOLLOWUP_SELECTION'));
    if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('Set NA_BUYER_FOLLOWUP_SELECTION to one enrolled preview key.');
    var property = NA_BUYER_ENROLLMENT_PREFIX_ + key;
    var entry = JSON.parse(props.getProperty(property) || 'null');
    if (!entry) throw new Error('No managed enrollment matches that key.');
    entry.stopped = true;
    props.setProperty(property, JSON.stringify(entry));
    props.deleteProperty('NA_BUYER_FOLLOWUP_SELECTION');
    return { stopped: true };
  } finally {
    lock.releaseLock();
  }
}

function na_approveBuyerFollowupSchedule() {
  na_requireBuyerFollowupAdmin_();
  throw new Error('Review and approve the proposed days on Buyer Follow-up Approval.');
}

function na_previewBuyerFollowupTemplates() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  var days = na_buyerSchedule_(props);
  var proposed = na_buyerProposedSchedule_();
  var previews = [];
  Object.keys(NE_HOT_AMENITY_FOLLOWUPS_).forEach(function (project) {
    ne_getActiveBuyerFollowupTemplates_(project).forEach(function (template) {
      previews.push({ project: project, step: template.number, subject: template.subject,
        proposedDay: proposed[template.number - 1], approvedDay: days[template.number - 1] || null,
        html: na_buildBuyerFollowupHtml_(project, 'Hi [Client Name],', template.body, template.number) });
    });
  });
  console.log(JSON.stringify(previews.map(function (preview) {
    return { project: preview.project, step: preview.step, subject: preview.subject,
      proposedDay: preview.proposedDay, approvedDay: preview.approvedDay };
  })));
  return previews;
}

function na_previewBuyerFollowupHtml() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  var project = na_clean_(props.getProperty('NA_BUYER_FOLLOWUP_TEST_PROJECT') || NA_BUYER_SETUP_.TEST_PROJECT);
  var step = Number(props.getProperty('NA_BUYER_FOLLOWUP_TEST_STEP') || NA_BUYER_SETUP_.TEST_STEP);
  if (!Object.prototype.hasOwnProperty.call(NE_HOT_AMENITY_FOLLOWUPS_, project) ||
      !Number.isInteger(step) || step < 1 || step > 10) throw new Error('Set a supported preview project and step.');
  var template = ne_getActiveBuyerFollowupTemplates_(project)[step - 1];
  var html = na_buildBuyerFollowupHtml_(project, 'Hi Preview Buyer,', template.body, template.number);
  var file = DriveApp.createFile(project + ' - Follow-up ' + step + ' preview.html', html, 'text/html');
  console.log(file.getUrl());
  return { url: file.getUrl(), subject: template.subject };
}

function na_activateBuyerFollowups() {
  return na_startBuyerFollowupAutomation();
}

function na_pauseBuyerFollowups() {
  na_requireBuyerFollowupAdmin_();
  var lock = LockService.getScriptLock();
  if (!na_waitForBuyerReviewLock_(lock)) {
    return na_buyerLockResult_('pausing buyer follow-ups', false);
  }
  try {
    PropertiesService.getScriptProperties().deleteProperty(NA_BUYER_LIVE_FLAG_);
    console.log(JSON.stringify({ live: false }));
    return { live: false };
  } finally {
    lock.releaseLock();
  }
}

function na_buyerOtherProjectHistory_(buyer, history, props) {
  return Object.keys(NE_HOT_AMENITY_FOLLOWUPS_).concat('Viati Homes').some(function (project) {
    if (project === buyer.project) return false;
    var enrollmentKey = crm3LPMHash_(JSON.stringify([buyer.email, project]));
    if (props.getProperty(NA_BUYER_ENROLLMENT_PREFIX_ + enrollmentKey)) return true;
    var templates = ne_getActiveBuyerFollowupTemplates_(project);
    return templates.some(function (template, i) {
      return history.has(crm3LPMHash_(JSON.stringify([buyer.email, project, i + 1])));
    });
  });
}

function na_buyerFollowupRun_(live, triggerId) {
  var props = PropertiesService.getScriptProperties();
  if (live && props.getProperty(NA_BUYER_LIVE_FLAG_) !== 'true' &&
      props.getProperty(NA_BUYER_LEGACY_FLAG_) !== 'true') return { enabled: false };
  var managedEnabled = !live || (props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true' &&
    Boolean(triggerId) && triggerId === props.getProperty(NA_BUYER_TRIGGER_ID_));
  var viatiEnabled = props.getProperty(NA_BUYER_LEGACY_FLAG_) === 'true';
  if (!managedEnabled && !viatiEnabled) return { enabled: false };
  var now = new Date();
  var hour = Number(Utilities.formatDate(now, NA_TZ_, 'H'));
  var insideWindow = hour >= NA_CONFIG.SEND_START_HOUR && hour < NA_CONFIG.SEND_END_HOUR;
  if (live && !insideWindow && !viatiEnabled) return { note: 'Outside the Manila sending window' };
  var book = SpreadsheetApp.openById(CRM3_LPM_BOOK_);
  var sourceId = '', sourceError;
  if (managedEnabled && (!live || insideWindow)) {
    try {
      sourceId = na_resolveBuyerFollowupSource_(props);
    } catch (err) {
      if (!viatiEnabled || !live) throw err;
      sourceError = err.message;
    }
  }
  var snapshot = live ? na_buyerLockSnapshot_(props, sourceId) : null;
  var days = managedEnabled ? na_buyerSchedule_(props) : [3, 10];
  var allowlist = na_clean_(props.getProperty('NA_BUYER_FOLLOWUP_TEST_EMAILS')).toLowerCase().split(/[\s,]+/).filter(Boolean);
  var state = na_buyerFollowupHistory_(book);
  var log = state.log, history = state.history;
  var protection = na_buyerProtection_(true);
  var report = { mode: live ? 'live' : 'preview', due: [], sent: 0, uncertain: 0, pausedForReply: 0,
    failedThisRun: 0, skipped: {} };
  var buyers = [];
  var represented = new Map();
  function recordProject(buyer) {
    var projects = represented.get(buyer.email) || new Set();
    projects.add(buyer.project);
    represented.set(buyer.email, projects);
  }
  var managed;
  if (sourceError) report.sourceError = sourceError;
  if (sourceId) {
    try {
      managed = na_buyerConsolidatedReview_(props, history, protection, now, sourceId);
    } catch (err) {
      if (!viatiEnabled || !live) throw err;
      report.sourceError = err.message;
    }
  }
  if (managed) {
    managed.result.buyers.forEach(function (buyer) {
      recordProject(buyer);
      var review = managed.status[buyer.key];
      var enrollment = review.enrollment;
      if (!enrollment || !enrollment.approvedV31 || enrollment.sourceId !== managed.id || review.reason) return;
      var approvedAt = na_toDate_(enrollment.approvedAt);
      if (!approvedAt || approvedAt > now) return;
      buyer.anchor = na_toDate_(enrollment.scheduleFrom) || approvedAt;
      buyers.push(buyer);
    });
  }
  if (viatiEnabled) {
    var legacy = managed ? managed.legacy : na_buyerLegacyCandidates_(props, '', now);
    legacy.forEach(function (buyer) {
      recordProject(buyer);
      if (buyer.project !== 'Viati Homes') return;
      if (managed && managed.result.blocked.has(buyer.email)) return;
      buyer.anchor = buyer.received;
      buyers.push(buyer);
    });
  }

  var considered = new Set();
  var queue = [];
  for (var buyer of buyers) {
    if (considered.has(buyer.email)) continue;
    considered.add(buyer.email);
    var templates = ne_getActiveBuyerFollowupTemplates_(buyer.project);
    var progress = na_buyerProgress_(buyer, templates, history);
    var reason = represented.get(buyer.email).size > 1 || na_buyerOtherProjectHistory_(buyer, history, props)
      ? 'Multiple-project conflict' : na_buyerBlockedReason_(buyer, progress, protection);
    if (reason) {
      if (reason === 'Client has replied') report.pausedForReply++;
      if (reason === 'Uncertain send history' || reason === 'Prior send missing reply tracking') report.uncertain++;
      report.skipped[reason] = (report.skipped[reason] || 0) + 1;
      continue;
    }
    if (progress.next >= templates.length || progress.next >= days.length) continue;
    var tpl = templates[progress.next];
    var day = tpl.number ? days[progress.next] : tpl.days;
    var due = buyer.anchor.getTime() + day * 86400000;
    if (progress.last) due = Math.max(due, progress.last.getTime() + 7 * 86400000);
    if (now.getTime() < due) continue;
    var crm = protection.crm.get(buyer.email);
    var replyTo = cm_validEmail_(buyer.agentEmail) ? buyer.agentEmail :
      na_agentEmail_(buyer.agent || (crm && crm.agent)) || cm_owner_();
    if (!na_validEmail_(replyTo)) {
      report.skipped['Missing assigned agent email'] = (report.skipped['Missing assigned agent email'] || 0) + 1;
      continue;
    }

    var step = progress.next + 1, key = progress.keys[progress.next];
    if (report.due.length < 100) report.due.push({ leadId: buyer.id, project: buyer.project, step: step, subject: tpl.subject });
    if (!live || (allowlist.length && allowlist.indexOf(buyer.email) < 0)) continue;
    var greeting = buyer.name ? 'Hi ' + buyer.name + ',' : 'Kumusta po!';
    queue.push({ buyer: buyer, tpl: tpl, step: step, key: key, progress: progress, replyTo: replyTo, greeting: greeting,
      html: na_buildBuyerFollowupHtml_(buyer.project, greeting, tpl.body, tpl.number) });
  }
  if (!queue.length) return report;

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return na_buyerLockResult_('the send run', false);
  try {
    var managedStillEnabled = props.getProperty(NA_BUYER_LIVE_FLAG_) === 'true' &&
      Boolean(triggerId) && triggerId === props.getProperty(NA_BUYER_TRIGGER_ID_);
    var viatiStillEnabled = props.getProperty(NA_BUYER_LEGACY_FLAG_) === 'true';
    if (managedEnabled !== managedStillEnabled || viatiEnabled !== viatiStillEnabled ||
        !na_buyerCommitIsCurrent_(props, book, snapshot, state)) return na_buyerLockResult_('the send run', true);
    var currentProtection = na_buyerProtection_(true);
    var openLog = EC_TRACKING_URL_ ? ec_sheet_(EC_SHEET_LOG_, EC_LOG_HEADERS_, true) : null;
    // Keep the quota check, durable claim, delivery, and final log update serialized.
    for (var item of queue) {
      if (report.sent + report.failedThisRun >= 10 || MailApp.getRemainingDailyQuota() < 5) break;
      var buyer = item.buyer, tpl = item.tpl, step = item.step, key = item.key;
      var sendHour = Number(Utilities.formatDate(new Date(), NA_TZ_, 'H'));
      if (buyer.project !== 'Viati Homes' &&
          (sendHour < NA_CONFIG.SEND_START_HOUR || sendHour >= NA_CONFIG.SEND_END_HOUR)) continue;
      if (na_buyerBlockedReason_(buyer, item.progress, currentProtection)) continue;
      if (!log) log = book.insertSheet(NA_BUYER_FOLLOWUP_SHEET_);
      if (!log.getLastRow()) log.appendRow(NA_BUYER_FOLLOWUP_HEADERS_);
      na_prepareBuyerOpenRates_(book, log);
      var trackingId = openLog ? 'bf-' + Utilities.getUuid() : '';
      var attemptedAt = new Date();
      if (openLog) openLog.appendRow([attemptedAt, 'Buyer follow-up', '', '', 'Tracking', '', trackingId, '', 0, '']);
      log.appendRow([key, buyer.project, step, tpl.subject, attemptedAt, 'SENDING', '', trackingId]);
      var logRow = log.getLastRow();
      SpreadsheetApp.flush();
      var greeting = item.greeting;
      var sentMessage;
      try {
        sentMessage = ne_sendUtf8Email_(buyer.email, tpl.subject, greeting + '\n\n' + tpl.body +
          '\n\n' + na_buyerFollowupSignoff_(buyer.project) + '\n\nKung ayaw na ninyong makatanggap ng follow-up, mag-reply lang ng STOP.',
          cm_mailOpts_({ htmlBody: trackingId ? item.html.replace(/<\/body>/i, ec_pixel_(trackingId) + '</body>') : item.html }));
      } catch (error) {
        log.getRange(logRow, 6).setValue('REVIEW');
        report.failedThisRun++;
        report.uncertain++;
        continue;
      }
      var sentAt = new Date();
      log.getRange(logRow, 6, 1, 2).setValues([['SENT', sentAt]]);
      report.sent++;
      try {
        cm_threadsSheet_().appendRow([buyer.id, crm3LPMCell_(buyer.name), buyer.email, item.replyTo, sentMessage && sentMessage.threadId || '', tpl.subject, sentAt, '', 0]);
      } catch (threadError) {
        report.threadLogErrors = (report.threadLogErrors || 0) + 1;
        console.log('Buyer follow-up thread log failed for lead ' + buyer.id);
      }
    }
    return report;
  } finally {
    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  }
}

function na_previewBuyerFollowups() {
  na_requireBuyerFollowupAdmin_();
  var report = na_buyerFollowupRun_(false);
  console.log(JSON.stringify(report));
  return report;
}

function na_buyerFollowupTimer_(event) {
  console.log(JSON.stringify(na_buyerFollowupRun_(true, event && event.triggerUid)));
}

function na_runBuyerFollowupsNow() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty(NA_BUYER_LIVE_FLAG_) !== 'true') throw new Error('Start the approved buyer follow-up automation first.');
  var report = na_buyerFollowupRun_(true, props.getProperty(NA_BUYER_TRIGGER_ID_));
  console.log(JSON.stringify(report));
  return report;
}

function na_ensureBuyerFollowupTrigger_() {
  var existing = ScriptApp.getProjectTriggers().find(function (trigger) {
    return trigger.getHandlerFunction() === 'na_buyerFollowupTimer_' &&
      trigger.getEventType() === ScriptApp.EventType.CLOCK;
  });
  var trigger = existing || ScriptApp.newTrigger('na_buyerFollowupTimer_').timeBased().everyHours(1).create();
  return trigger.getUniqueId();
}

function na_installBuyerFollowupTrigger() {
  na_requireBuyerFollowupAdmin_();
  throw new Error('Run na_startBuyerFollowupAutomation to install or reuse the trigger after approval.');
}

function stopBouncedBuyerFollowup() {
  na_requireBuyerFollowupAdmin_();
  PropertiesService.getScriptProperties()
    .setProperty('NA_BUYER_FOLLOWUP_SELECTION', 'd8ab61e465c4937ac24f7832342f25a6c9356fb54027695ec2f84c011fcdf52d');
  console.log(na_stopBuyerFollowupEnrollment());
}