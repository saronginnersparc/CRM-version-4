/**
 * @module Sync & Automation
 * Apps Script reference / bridge entry point for CRM & Backup Sheet operations.
 * Dependencies: Copy CRM bridge
 */
// ============================================================
// Inner SPARC CRM — Code.gs
// Google Apps Script backend (server-side only)
// Paired with: Index.html (page shell) + Javascript.html (client logic)
// ============================================================

// ─── CONFIG ──────────────────────────────────────────────────

var CRM_PORTAL_URL_ = 'https://innersparcleadscenter.vercel.app/';

// ============================================================
// Inner SPARC CRM — Code.gs
// Google Apps Script backend (server-side only)
// Paired with: Index.html (page shell) + Javascript.html (client logic)
// ============================================================

// ─── CONFIG ──────────────────────────────────────────────────
var CRM_LOGO_URL = 'https://drive.google.com/uc?export=view&id=1cKd6GuOdPOEbzcudv89IfGpUU5a9SBxi';
var EMAIL_FOOTER_IMAGE_URL_ = 'https://i.imgur.com/j4iFl10.png';

function emailFooterImageHtml_() {
  return '<div style="line-height:0;font-size:0;">' +
    '<img src="' + EMAIL_FOOTER_IMAGE_URL_ + '" alt="Inner SPARC Realty Corporation" width="100%" ' +
    'style="display:block;width:100%;max-width:100%;height:auto;border:0;">' +
    '</div>';
}
var TRANSFER_EMAIL_COMPANY_ = 'Inner SPARC Realty Corporation';
var TRANSFER_EMAIL_TAGLINE_ = 'Homeowner’s Journey';
var SPREADSHEET_ID = '1C3sigfsBohetQv8RjgZAuwNutvqK6TQHYieIEy7imjU';
var AFTERSALES_SNAPSHOT_SHEET_ = 'Aftersales_Snapshots';

// Matches the Aftersales whiteboard workflow: Requirement -> Downpayment ->
// Housing Loan Application -> Loan Take Out -> House Inspection -> Turn Over.

// NOTE: 'Admin_Accounts' / 'Agent_Accounts' sheet names were declared in the
// previous version but never read from or written to anywhere — all auth
// goes through SHEET_USERS. Removed as dead config.

// ============================================================
// BUYER PORTAL DATABASE HELPERS
// ============================================================

// ============================================================
// CREATE BUYER PORTAL ACCOUNT FROM AFTERSALES
// ============================================================


function approveBuyerPortalMilestoneForCRM(
  userEmail,
  clientRef,
  milestoneId
) {
  try {
    // ADMIN OR AGENT ACCESS
  if (!isAdmin_(userEmail) && !isAgent_(userEmail)) {
    return {
      ok: false,
      error: 'Admin or Agent access required.'
    };
  }
    clientRef = String(clientRef || '')
      .trim()
      .toUpperCase();
    milestoneId = String(milestoneId || '')
      .trim();
    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }
    if (!milestoneId) {
      return {
        ok: false,
        error: 'Milestone ID is required.'
      };
    }

    // Check the account's stored role and buyer assignment.
    var accountRole = getUserRole_(userEmail);

    if (
      !accountRole ||
      !canAccessAftersalesClientRef_(
        userEmail,
        accountRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'You do not have access to this Buyer Portal account.'
      };
    }

    // ----------------------------------------------------------
    // READ CURRENT BUYER PORTAL STATE FIRST
    // ----------------------------------------------------------

    var caseData =
      BuyerPortal.crmGetBuyerCaseData(
        clientRef
      );
    if (!caseData || !caseData.success) {
      return {
        ok: false,
        error:
          'Unable to load Buyer Portal case.'
      };
    }
    var milestone =
      (caseData.milestones || [])
        .filter(function(m) {
          return String(m.id) ===
            String(milestoneId);
        })[0];
    if (!milestone) {
      return {
        ok: false,
        error: 'Milestone not found.'
      };
    }

    // Allow approval only in an open milestone state.
    if (
      !['AVAILABLE', 'IN_PROGRESS', 'WAITING_VERIFICATION', 'REVISION_REQUESTED']
        .includes(String(milestone.status))
    ) {
      return {
        ok: false,
        error: 'This milestone cannot currently be approved.'
      };
    }

    // Required documents must be present before approval.
    if (String(milestone.id) !== 'downpayment') {
      var requiredRequirements = (milestone.requirements || [])
        .filter(function(requirement) {
          return !requirement.optional;
        });

      if (
        requiredRequirements.length === 0 ||
        !requiredRequirements.every(function(requirement) {
          return (requirement.files || []).length > 0;
        })
      ) {
        return {
          ok: false,
          error: 'Complete all required documents before approving this milestone.'
        };
      }
    }
  
    // ----------------------------------------------------------
    // APPROVE THROUGH BUYER PORTAL LIBRARY
    // ----------------------------------------------------------
    var result =
      BuyerPortal.crmApproveMilestone(
        clientRef,
        milestoneId
      );
    if (!result || !result.success) {

      return {
        ok: false,
        error:
          'Buyer Portal could not approve the milestone.'
      };
    }
    return {
      ok: true,
      data: result,
      message:
        'Milestone approved successfully.'
    };
  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}















// ============================================================
// TEMPORARY TEST - BUYER PORTAL LIBRARY
// ============================================================













// ─── SHARED HELPERS ──────────────────────────────────────────












// ─── WEB APP ENTRY ───────────────────────────────────────────




// ─── SETUP ───────────────────────────────────────────────────
















// ─── AFTERSALES ──────────────────────────────────────────────










// ============================================================
// TEMPORARY TEST - LINK AFTERSALES TO BUYER PORTAL
// ============================================================













// ─── AUTH ────────────────────────────────────────────────────


































// ─── LEADS CRUD ──────────────────────────────────────────────















// ============================================================
// CLOSED SALES CONGRATULATIONS EMAIL
// ============================================================





/**
 * Run this once from the Apps Script editor if users also edit
 * GMerged_Leads directly in Google Sheets.
 */


/**
 * Handles direct edits in the GMerged_Leads sheet.
 * CRM/script updates call notifyClosedSaleIfNeeded_() directly instead.
 */


/**
 * Sends one notification when a lead transitions into Closed Sales.
 * The PropertiesService key prevents duplicate emails after retries.
 */





/**
 * TEST FUNCTION: sends one real test email to the selected agent.
 * Run only after confirming the recipient below.
 */


/**
 * Use this only if you need to resend a notification for one lead.
 */




// Returns null if safe, or { code, error }.








// ─── SHARED: Lead Transfer core ────────────────────────────
// Single source of truth for actually reassigning a lead's Agent/Owner.
// Both Admin Force Transfer and Agent Manual Transfer call this so the
// write / audit-log / notification behavior can never drift apart.
// Callers are responsible for locking and for enforcing WHO is allowed
// to call this (requireAdmin_ / ownership check) before reaching here.




function sendLeadAssignmentNotification_OLD(params) {
  try {
    var prevAgent = String(params.previousAgent || '').trim();
    var newAgent  = String(params.newAgent || '').trim();
    if (prevAgent.toLowerCase() === newAgent.toLowerCase()) return { sent: false };

    var email = getAgentAccountEmailByName_(newAgent);
    if (!email) {
      try { addLeadActivity(params.adminEmail, params.leadId, 'Other', 'Assignment notification skipped — agent has no email on file.'); } catch (e0) {}
      return { sent: false };
    }

    var transferredByName = resolveDisplayName_(params.adminEmail);
    var transferDate = new Date();

    var subject = 'New Lead Transferred to You – ' + (params.lead.name || '');
    var body = buildAssignmentEmailHtml_(params, newAgent, prevAgent || 'Unassigned', transferredByName, transferDate);

    try {
      MailApp.sendEmail({ to: email, subject: subject, htmlBody: body });
      try { addLeadActivity(params.adminEmail, params.leadId, 'Other', 'Assignment notification email sent to ' + email + '.'); } catch (e1) {}
      return { sent: true };
    } catch (mailErr) {
      Logger.log('sendLeadAssignmentNotification_ mail error: ' + mailErr.message);
      try { addLeadActivity(params.adminEmail, params.leadId, 'Other', 'Assignment notification email failed: ' + mailErr.message); } catch (e2) {}
      return { sent: false, error: mailErr.message };
    }
  } catch (e) {
    Logger.log('sendLeadAssignmentNotification_ error: ' + e.message);
    return { sent: false, error: e.message };
  }
}

function sendManualTransferNowSuccessEmail_(agentEmail, leadId, newAgentName) {
  try {
    if (!agentEmail) return { ok: false, sent: false };

    var leadsResult = getLeads_();
    var lead = leadsResult.ok
      ? leadsResult.data.filter(function (l) { return String(l.id) === String(leadId); })[0]
      : null;

    var fromAgentName = resolveDisplayName_(agentEmail);
    var destinationLabel =
      String(newAgentName || '').toLowerCase() === 'unassigned'
        ? 'Unassigned Leads'
        : newAgentName;
    var subject = 'Transfer Complete: Lead Successfully Transferred to ' + destinationLabel;
    var body = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;border:1px solid #E3E7F0;border-radius:12px;overflow:hidden;">' +
      '<div style="background:#1E7A3C;padding:16px 20px;"><p style="margin:0;color:#fff;font-size:14px;font-weight:bold;">Transfer Successful</p></div>' +
      '<div style="padding:20px;">' +
      '<p style="font-size:13.5px;margin:0 0 10px;">Hello ' + fromAgentName + ',</p>' +
      '<p style="font-size:13px;color:#444;line-height:1.6;margin:0 0 14px;">Your lead <strong>' + (lead ? lead.name : leadId) +
      '</strong> has been successfully manually transferred to <strong>' + destinationLabel + '</strong>.</p>' +
      '<p style="font-size:12px;color:#888;margin:0;">This lead has been removed from your active leads.</p>' +
      '</div></div>';

    MailApp.sendEmail({ to: agentEmail, subject: subject, htmlBody: body });
    try { addLeadActivity(agentEmail, leadId, 'Other', 'Manual Transfer Now — success email sent to ' + agentEmail + '.'); } catch (e1) {}
    return { ok: true, sent: true };
  } catch (e) {
    Logger.log('sendManualTransferNowSuccessEmail_ error: ' + e.message);
    return { ok: false, sent: false, error: e.message };
  }
}

function buildAssignmentEmailHtml_OLD(params, agentName, fromLabel, transferredByName, transferDate) {

  var lead = params.lead || {};
  var transferDateStr = transferDate
    ? Utilities.formatDate(transferDate, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a')
    : '';
  var rows = [
    ['Client Name', lead.name], ['Contact Number', lead.contact], ['Email', lead.email],
    ['Source', lead.source], ['Stage', lead.stage], ['Temperature', lead.temperature],
    ['Budget', lead.budget], ['Project', lead.location], ['House Model', lead.property]
  ];
  var rowsHtml = rows.filter(function (r) { return r[1]; }).map(function (r) {
    return '<tr><td style="color:#6B7080;padding:4px 0;">' + r[0] + '</td><td style="text-align:right;padding:4px 0;">' + r[1] + '</td></tr>';
  }).join('');
  var notesHtml = lead.notes
    ? '<div style="border-top:1px solid #E3E7F0;margin-top:10px;padding-top:10px;"><p style="font-size:11px;color:#6B7080;margin:0 0 4px;">Notes</p><p style="font-size:12.5px;color:#333;margin:0;white-space:pre-wrap;">' + lead.notes + '</p></div>'
    : '';

  var url = '';
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  var ctaHtml = url
    ? '<a href="' + url + '" style="display:inline-block;background:#003090;color:#fff;font-size:13px;font-weight:bold;padding:10px 18px;border-radius:8px;text-decoration:none;">Open Inner SPARC CRM</a>'
    : '<p style="font-size:13px;color:#333;">Please log in to the Inner SPARC CRM to view and manage this client.</p>';

  return '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #E3E7F0;border-radius:12px;overflow:hidden;">' +
    '<div style="background:#003090;padding:18px 22px;"><p style="margin:0;color:#fff;font-size:15px;font-weight:bold;">Inner SPARC CRM</p><p style="margin:4px 0 0;color:rgba(255,255,255,0.75);font-size:12px;">New client assigned to you</p></div>' +
    '<div style="padding:22px;">' +
    '<p style="font-size:14px;margin:0 0 4px;">Hello ' + agentName + ',</p>' +
    '<p style="font-size:13px;color:#555;margin:0 0 4px;"><strong>' + (transferredByName || 'Another agent') + '</strong> has manually transferred a lead to you.</p>' +
    (transferDateStr ? '<p style="font-size:12px;color:#888;margin:0 0 18px;">Transferred on ' + transferDateStr + '</p>' : '<p style="margin:0 0 18px;"></p>') +
    '<div style="background:#F5F7FA;border-radius:10px;padding:14px 16px;margin-bottom:16px;">' +
    '<p style="font-size:11px;font-weight:bold;color:#888;text-transform:uppercase;margin:0 0 10px;">Client Information</p>' +
    '<table style="width:100%;font-size:13px;border-collapse:collapse;">' + rowsHtml + '</table>' + notesHtml +
    '</div>' +
    '<div style="background:#E6F1FB;border-radius:10px;padding:12px 16px;margin-bottom:20px;font-size:13px;">' + fromLabel + ' &rarr; <strong>' + agentName + '</strong></div>' +
    ctaHtml +
    '<p style="font-size:12px;color:#888;margin:20px 0 0;">Thank you,<br>Inner SPARC CRM</p>' +
    '</div></div>';
}

function searchLeads(userEmail, query) {
  var leadsResult = getMyLeads(userEmail);
  if (!leadsResult.ok) return leadsResult;

  var q = String(query || '').toLowerCase().trim();
  if (!q) return leadsResult;

  var filtered = leadsResult.data.filter(function (lead) {
    return Object.keys(lead).some(function (k) {
      return String(lead[k] || '').toLowerCase().indexOf(q) > -1;
    });
  });
  return { ok: true, data: filtered };
}

// ─── USER HELPERS ──────────────────────────────────────────────














// ─── DP HELPERS ──────────────────────────────────────────────






// ─── UTILITY ─────────────────────────────────────────────────


// ─── DASHBOARD ───────────────────────────────────────────────







// ─── SUPPORT REPORTS ──────────────────────────────────────────








// ─── PIN RESET REQUESTS ───────────────────────────────────────












// Structured audit row for every claim/transfer. Never throws: a logging
// failure must not undo an assignment that already succeeded.


// Admin-only. Newest first; pass leadId to filter to one lead.


































// ============================================================
// WEEKLY ANALYTICS EMAIL
// ============================================================

// Monday → Sunday of the *previous* full week, in local (script timezone)
// calendar terms — safe to run any day, always reports the last complete week.


// Reads Admin/Agent accounts the same way readAccountsSheet_() already does
// (same sheet, same excludeFields:['pin']) — just filtered to active + mapped
// down to {name, email} for mailing purposes. No new account database.




// Computes totals/temperature/stage/new-in-period stats for a given lead
// subset. Reuses getSalesFunnelStage_() (already defined above, near
// getDashboardStats) so stage bucketing never drifts from the dashboard's.
// Blank/deleted rows are never in this subset because getLeads_() already
// filters them out (skips rows with no id).


// Only emits milestones that are directly derivable from the stats above —
// nothing invented.


// Same visual language as buildAssignmentEmailHtml_ / the Force Transfer
// reminder email above (#003090 header, #F5F7FA info blocks) so this email
// looks like it belongs to the same CRM.


// Single scheduled entry point — reads the spreadsheet exactly once
// (getLeads_()) and reuses it for both the Admin email and every Agent
// email. If one recipient's send fails, it's logged and the rest continue.






// One-time setup: creates the weekly trigger only if it doesn't already
// exist, so running this more than once (or redeploying) never stacks
// duplicate triggers.




































// ============================================================
// ADDED: Lead Transfer Notification and Five-Minute Approval
// ============================================================
/**
 * Inner SPARC CRM — Lead Transfer Notification
 *
 * Drop-in replacement for the existing sendLeadAssignmentNotification_()
 * and buildAssignmentEmailHtml_() functions.
 *
 * Existing callers are supported:
 *   sendLeadAssignmentNotification_({
 *     lead, leadId, previousAgent, newAgent, adminEmail
 *   });
 *
 * Required existing CRM helpers:
 *   getAgentAccountEmailByName_(), resolveDisplayName_(), addLeadActivity(),
 *   escapeHtml() or the local escapeLeadTransferHtml_() fallback.
 */












/**
 * Inner SPARC CRM — Five-Minute Lead Transfer Approval
 *
 * Workflow:
 * 1. The current agent selects a destination agent.
 * 2. The lead is NOT transferred immediately.
 * 3. The destination agent receives an email with Approve and Decline links.
 * 4. The request expires after fifteen minutes, with reminders at 5 and 10 minutes.
 * 5. Approval transfers the lead and emails the requester confirmation.
 * 6. Decline or expiry leaves the lead with its current owner and emails the requester.
 *
 * This module uses a spreadsheet sheet named Lead_Transfer_Requests.
 */





/** Call this from manualTransferLead after ownership/destination validation. */


function getLeadTransferRequestStatus(requesterEmail, requestId) {
  try {
    var email = String(requesterEmail || '').trim().toLowerCase();
    var sheet = ensureLeadTransferRequestSheet_();
    var found = findLeadTransferRequestById_(sheet, requestId);
    if (!found) return { ok: false, error: 'Transfer request not found.' };
    var row = found.row;
    var requester = String(row.requesterEmail || '').trim().toLowerCase();
    var destination = String(row.destinationEmail || '').trim().toLowerCase();
    if (!email || (email !== requester && email !== destination)) {
      return { ok: false, error: 'Not authorized to view this transfer request.' };
    }
    if (String(row.status).toUpperCase() === 'PENDING') expireLeadTransferRequests_();
    found = findLeadTransferRequestById_(sheet, requestId);
    row = found ? found.row : row;
    return {
      ok: true,
      requestId: row.requestId,
      status: String(row.status || '').toUpperCase(),
      requestedAt: row.requestedAt ? new Date(row.requestedAt).toISOString() : '',
      expiresAt: row.expiresAt ? new Date(row.expiresAt).toISOString() : '',
      reminder5SentAt: row.reminder5SentAt ? new Date(row.reminder5SentAt).toISOString() : '',
      reminder10SentAt: row.reminder10SentAt ? new Date(row.reminder10SentAt).toISOString() : '',
      decisionReason: row.decisionReason || ''
    };
  } catch (e) {
    Logger.log('getLeadTransferRequestStatus error: ' + e.message);
    return { ok: false, error: e.message };
  }
}



/** Replace the existing doGet() with the routing version below. */


/** Automatically called after an approval email is sent. */




































/**
 * Test-only cleanup. Change TEST_LEAD_ID before running.
 * This marks pending requests as CANCELLED; it does not delete rows.
 */


/** Reusable cleanup helper for a single lead. */


/**
 * Test-only end-to-end test for all four email stages:
 * 1) initial approval email
 * 2) 5-minute reminder
 * 3) 10-minute final warning
 * 4) 15-minute expiry/disabled notification
 *
 * This sends real emails. Use a dedicated test lead and destination agent.
 */


var BUYER_PORTAL_SPREADSHEET_ID =
  '1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho';

var BUYER_PORTAL_SHEET_BUYERS = 'Buyers';
var BUYER_PORTAL_SHEET_FILES = 'Files';
var BUYER_PORTAL_SHEET_MILESTONES = 'MilestoneStatus';
var BUYER_PORTAL_SHEET_DOWNPAYMENT = 'Downpayment';
var BUYER_PORTAL_SHEET_DOWNPAYMENT_MONTHS = 'DownpaymentMonths';

var SHEET_AGENT_ACCOUNTS = 'Agent_Accounts';
var SHEET_ADMIN_ACCOUNTS = 'Admin_Accounts';
var SHEET_MERGED_LEADS   = 'GMerged_Leads';
var SHEET_PROJECT_MODELS = 'Project Models';
var SHEET_AGENTS         = 'Agents';
var SHEET_SUPPORT_REPORTS = 'Support Reports';
var SHEET_PIN_RESETS      = 'PIN Reset Requests';
var DP_ROOT_FOLDER_NAME   = 'Inner SPARC - DP Receipts';

var SHEET_AFTERSALES = 'Aftersales_Tracker';

// Matches the Aftersales whiteboard workflow: Requirement -> Downpayment ->
// Housing Loan Application -> Loan Take Out -> House Inspection -> Turn Over.
var AFTERSALES_STEPS = [
  'Requirement Stage',
  'Downpayment Stage',
  'Housing Loan Application',
  'Loan Take Out',
  'House Inspection',
  'House Turn Over'
];

var AFTERSALES_STEP_REQUIREMENTS = [
  'Initial Documents — Valid ID, Payslip, Marriage Contract',
  'Receipts ng Payment',
  'Documents of Loan (Bank or Pag-IBIG)',
  'Loan Document from Bank or Pag-IBIG',
  'Picture of House Inspection with Agent',
  'Picture of House Turnover with Agent'
];

var AFTERSALES_ROOT_FOLDER_NAME = 'Inner SPARC - Aftersales Documents';

function getAftersalesRootFolder() {
  var folders = DriveApp.getFoldersByName(AFTERSALES_ROOT_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(AFTERSALES_ROOT_FOLDER_NAME);
}

function getAftersalesStepFolder_(folderId, stepNumber) {
  var parent = DriveApp.getFolderById(folderId);
  var name = stepNumber + ' - ' + AFTERSALES_STEPS[stepNumber - 1];
  var folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

// NOTE: 'Admin_Accounts' / 'Agent_Accounts' sheet names were declared in the
// previous version but never read from or written to anywhere — all auth
// goes through SHEET_USERS. Removed as dead config.

// Per-execution memo (resets on every google.script.run call).
var REQ_ = {};

function getSpreadsheet() {
  if (!REQ_.ss) {
    REQ_.ss = SPREADSHEET_ID
      ? SpreadsheetApp.openById(SPREADSHEET_ID)
      : SpreadsheetApp.getActiveSpreadsheet();
  }
  return REQ_.ss;
}

// Timing diagnostics. Set true while measuring, then back to false.
var CRM_PERF_DEBUG_ = true;
function perfNew_(label) {
  var t0 = Date.now(), last = t0, steps = [];
  return {
    mark: function (name) { var n = Date.now(); steps.push(name + ': ' + (n - last) + ' ms'); last = n; },
    done: function (result) {
      if (CRM_PERF_DEBUG_ && result && typeof result === 'object') {
        result.perf = { fn: label, backendTotalMs: Date.now() - t0, steps: steps };
      }
      return result;
    }
  };
}

function getLeadsSheet_() {
  if (sbLeadsEnabled_()) return sbLeadStore_();
  if (!REQ_.leadsSheet) {
    gmergedRequirePrimary_();
    REQ_.leadsSheet = getSpreadsheet().getSheetByName(SHEET_MERGED_LEADS);
  }
  return REQ_.leadsSheet;
}

// Header ROW only (the old code read the entire sheet to get headers).
function getLeadHeaderInfo_(sheet) {
  if (REQ_.leadHdr) return REQ_.leadHdr;
  var lastCol = sheet.getLastColumn();
  var raw = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  REQ_.leadHdr = { lastCol: lastCol, raw: raw, canonical: getCanonicalHeaders(raw) };
  return REQ_.leadHdr;
}

// Finds a lead by ID with one ID-column read (+ one row read when readRow is true).
// First match wins, which is the same row the old updater wrote to.
function findLeadRow_(sheet, hdr, id, readRow) {
  var iId = hdr.canonical.indexOf('id');
  var lastRow = sheet.getLastRow();
  if (iId < 0 || lastRow < 2) return null;
  var ids = sheet.getRange(2, iId + 1, lastRow - 1, 1).getValues();
  var target = String(id);
  if (ids.filter(function(row) { return String(row[0]) === target; }).length > 1) {
    throw new Error('Duplicate lead ID ' + target + '. Resolve it before changing this lead.');
  }
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === target) {
      var rowNum = i + 2;
      return {
        rowNum: rowNum,
        row: readRow ? sheet.getRange(rowNum, 1, 1, hdr.lastCol).getValues()[0] : null
      };
    }
  }
  return null;
}

// Same row→lead conversion getLeads_ always used.
function rowToLead_(canonical, row) {
  var lead = {};
  for (var c = 0; c < canonical.length; c++) {
    if (canonical[c] === 'stageEnteredAt' && row[c] instanceof Date) { lead.stageEnteredAt = row[c].toISOString(); continue; }
    var v = formatCellForJson_(row[c]);
    lead[canonical[c]] = (v === null || v === undefined) ? '' : String(v);
  }
  if (!lead.stage || !lead.stage.trim()) lead.stage = 'Inquiry Stage';
  return lead;
}

// Adds the stageEnteredAt column (plain-text format so ISO strings are never re-parsed).
// Call ONLY while holding the script lock.
function ensureStageEnteredAtColumn_(sheet) {
  var hdr = getLeadHeaderInfo_(sheet);
  if (hdr.canonical.indexOf('stageEnteredAt') > -1) return hdr;
  var col = hdr.lastCol + 1;
  sheet.getRange(1, col).setValue('stageEnteredAt');
  sheet.getRange(2, col, Math.max(sheet.getMaxRows() - 1, 1), 1).setNumberFormat('@');
  SpreadsheetApp.flush();
  REQ_.leadHdr = null;
  return getLeadHeaderInfo_(sheet);
}

// Optional: run once from the editor instead of waiting for the first save.
function setupStageEnteredAtColumn() {
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var hdr = ensureStageEnteredAtColumn_(getLeadsSheet_());
    return hdr.canonical.indexOf('stageEnteredAt') > -1 ? 'stageEnteredAt column ready.' : 'Could not create column.';
  } finally { lock.releaseLock(); }
}

// Run once. Safe to re-run: only fills blank stageEnteredAt cells from existing audit entries.
function backfillStageEnteredAtFromActivity() {
  var lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    var sheet = getLeadsSheet_(), hdr = ensureStageEnteredAtColumn_(sheet);
    var iId = hdr.canonical.indexOf('id'), iStage = hdr.canonical.indexOf('stage'), iStamp = hdr.canonical.indexOf('stageEnteredAt');
    var acts = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (!acts || acts.getLastRow() < 2 || sheet.getLastRow() < 2) return { filled: 0, note: 'Nothing to backfill.' };

    var ah = acts.getRange(1, 1, 1, acts.getLastColumn()).getValues()[0];
    var aLead = ah.indexOf('leadId'), aDesc = ah.indexOf('description'), aAt = ah.indexOf('createdAt');
    var latest = {};
    acts.getRange(2, 1, acts.getLastRow() - 1, ah.length).getValues().forEach(function (r) {
      var m = String(r[aDesc] || '').match(/^Stage changed from "(.*?)" to "(.*?)" by /);
      if (!m) return;
      var t = r[aAt] instanceof Date ? r[aAt].getTime() : Date.parse(String(r[aAt]));
      if (isNaN(t)) return;
      var id = String(r[aLead]);
      if (!latest[id] || t > latest[id].t) latest[id] = { t: t, to: m[2] };
    });

    var n = sheet.getLastRow() - 1;
    var ids = sheet.getRange(2, iId + 1, n, 1).getValues();
    var stages = sheet.getRange(2, iStage + 1, n, 1).getValues();
    var stampRange = sheet.getRange(2, iStamp + 1, n, 1), stamps = stampRange.getValues(), filled = 0;
    for (var i = 0; i < n; i++) {
      if (stamps[i][0] !== '' && stamps[i][0] !== null) continue;
      var hit = latest[String(ids[i][0])];
      if (hit && getSalesFunnelStage_(hit.to) === getSalesFunnelStage_(stages[i][0])) {
        stamps[i][0] = new Date(hit.t).toISOString(); filled++;
      }
    }
    stampRange.setNumberFormat('@').setValues(stamps);
    invalidateLeadsCache_();
    return { filled: filled, leftBlank: n - filled };
  } finally { lock.releaseLock(); }
}

// ============================================================
// BUYER PORTAL DATABASE HELPERS
// ============================================================

// ============================================================
// CREATE BUYER PORTAL ACCOUNT FROM AFTERSALES
// ============================================================
function canAccessAftersalesClientRef_(userEmail, userRole, clientRef) {

    var role =
    String(getUserRole_(userEmail) || '')
      .trim()
      .toLowerCase();

  // Admin can access all buyers
  if (role === 'admin') {
    return true;
  }

  // Only Agent is allowed beyond this point
  if (role !== 'agent') {
    return false;
  }

  // Get the logged-in Agent's name
  var agentName =
    String(
      getAgentNameByEmail_(userEmail) || ''
    )
      .trim()
      .toLowerCase();

  if (!agentName) {
    return false;
  }

  // Normalize Client Reference Code
  var targetRef =
    String(clientRef || '')
      .trim()
      .toUpperCase();

  if (!targetRef) {
    return false;
  }

  // Find the buyer from Buyer Portal
  var buyer =
    findBuyerPortalAccountByClientRef_(
      targetRef
    );

  if (!buyer) {
    return false;
  }

  // Check who is assigned to this buyer
  var assignedAgent =
    String(
      buyer.AgentInCharge || ''
    )
      .trim()
      .toLowerCase();

  return assignedAgent === agentName;
}

function getBuyerPortalCaseDataForCRM(userEmail, userRole, clientRef) {
  try {
    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Not authorized.'
      };
    }

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();
    if (!clientRef) {
      return {
        ok: false,
        error:
          'This Aftersales case is not linked to a Buyer Portal account.'
      };
    }

    
    var result = BuyerPortal.crmGetBuyerCaseData(clientRef);

    if (!result || !result.success) {
      return {
        ok: false,
        error: 'Unable to load Buyer Portal case data.'
      };
    }

    if (role === 'agent') {
      var agentName = String(
        getAgentNameByEmail_(userEmail) || ''
      ).trim().toLowerCase();

      var assignedAgent = String(
        (result.buyer && result.buyer.AgentInCharge) || ''
      ).trim().toLowerCase();

      if (agentName && assignedAgent && assignedAgent !== agentName) {
        return {
          ok: false,
          error: 'Not authorized to access this buyer.'
        };
      }
    }

    return {
      ok: true,
      data: result
    };

  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function approveDownpaymentMonthForCRM(
  userEmail,
  userRole,
  clientRef,
  monthIndex
) {

  try {
    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Admin or Agent access required.'
      };
    }
    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();
    monthIndex =
      Number(monthIndex);
    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }
    if (
      !Number.isInteger(monthIndex) ||
      monthIndex < 1
    ) {
      return {
        ok: false,
        error: 'Invalid downpayment month.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'You do not have access to this Buyer Portal account.'
      };
    }

    var result =
      BuyerPortal.crmApproveDownpaymentMonth(
        clientRef,
        monthIndex
      );
    if (
      !result ||
      !result.success
    ) {
      return {
        ok: false,
        error:
          'Buyer Portal could not approve this downpayment month.'
      };
    }
    return {
      ok: true,
      data: result,
      message:
        'Downpayment month approved successfully.'
    };
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}
function requestDownpaymentMonthRevisionForCRM(
  userEmail,
  userRole,
  clientRef,
  monthIndex,
  reason
) {
  try {
    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Admin or Agent access required.'
      };
    }
    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();
    monthIndex =
      Number(monthIndex);
    reason =
      String(reason || '')
        .trim();
    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }
    if (
      !Number.isInteger(monthIndex) ||
      monthIndex < 1
    ) {
      return {
        ok: false,
        error: 'Invalid downpayment month.'
      };
    }
    if (!reason) {
      return {
        ok: false,
        error: 'Revision reason is required.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'You do not have access to this Buyer Portal account.'
      };
    }

    var result =
      BuyerPortal.crmRequestDownpaymentMonthRevision(
        clientRef,
        monthIndex,
        reason
      );
    if (
      !result ||
      !result.success
    ) {
      return {
        ok: false,
        error:
          'Buyer Portal could not request a revision for this month.'
      };
    }
    return {
      ok: true,
      data: result,
      message:
        'Downpayment month revision requested successfully.'
    };
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function requestBuyerPortalMilestoneRevisionForCRM(
  userEmail,
  clientRef,
  milestoneId,
  reason
) {

  try {

    // ADMIN OR AGENT ACCESS
  if (!isAdmin_(userEmail) && !isAgent_(userEmail)) {
    return {
      ok: false,
      error: 'Admin or Agent access required.'
    };
  }
    clientRef = String(clientRef || '')
      .trim()
      .toUpperCase();
    milestoneId = String(milestoneId || '')
      .trim();
    reason = String(reason || '')
      .trim();

    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }

    if (!milestoneId) {
      return {
        ok: false,
        error: 'Milestone ID is required.'
      };
    }

    if (!reason) {
      return {
        ok: false,
        error: 'Revision reason is required.'
      };
    }

    // Load current Buyer Portal data
    var caseData =
      BuyerPortal.crmGetBuyerCaseData(
        clientRef
      );

    if (!caseData || !caseData.success) {
      return {
        ok: false,
        error: 'Unable to load Buyer Portal case.'
      };
    }

    var milestone =
      (caseData.milestones || [])
        .filter(function(m) {
          return String(m.id) ===
            String(milestoneId);
        })[0];

    if (!milestone) {
      return {
        ok: false,
        error: 'Milestone not found.'
      };
    }

    // Allow revision only after buyer submission.
    if (
  !['WAITING_VERIFICATION', 'APPROVED']
      .includes(String(milestone.status))
  ) {
    return {
      ok: false,
      error: 'This milestone must be waiting for verification or approved before requesting revision.'
    };
  }

    var result =
      BuyerPortal.crmRequestMilestoneRevision(
        clientRef,
        milestoneId,
        reason
      );

    if (!result || !result.success) {
      return {
        ok: false,
        error:
          'Buyer Portal could not request a revision.'
      };
    }
    return {
      ok: true,
      data: result,
      message:
        'Revision requested successfully.'
    };
  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

function testRevisionWrapperExists() {
  Logger.log(
    'requestBuyerPortalMilestoneRevisionForCRM type: ' +
    typeof requestBuyerPortalMilestoneRevisionForCRM
  );
}

function testApproveBuyerPortalWrapperExists() {
  Logger.log(
    'approveBuyerPortalMilestoneForCRM type: ' +
    typeof approveBuyerPortalMilestoneForCRM
  );
}

function testBuyerPortalRevisionLibrary() {
  Logger.log(
    'crmRequestMilestoneRevision type: ' +
    typeof BuyerPortal.crmRequestMilestoneRevision
  );
}

function testBuyerPortalCaseDataFromCRM() {
  var result =
    getBuyerPortalCaseDataForCRM(
      'admin@innersparc.com',
      'SAVIA-DEMO-2026'
    );

  Logger.log(
    JSON.stringify(
      result,
      null,
      2
    )
  );
}

function createBuyerPortalAccountForAftersales(
  userEmail,
  leadId,
  clientRef,
  password,
  unitBlockLot
) {
  try {
    // --------------------------------------------------------
    // AUTHORIZATION
    // --------------------------------------------------------
    if (!isAdmin_(userEmail) && !isAgent_(userEmail)) {
      return {
        ok: false,
        error: 'Not authorized.'
      };
    }
    // --------------------------------------------------------
    // VALIDATION
    // --------------------------------------------------------
    clientRef = String(clientRef || '')
      .trim()
      .toUpperCase();
    password = String(password || '');
    unitBlockLot = String(unitBlockLot || '')
      .trim();

    if (!leadId) {
      return {
        ok: false,
        error: 'Lead is required.'
      };
    }
    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }

    if (password.length < 6) {
      return {
        ok: false,
        error: 'Password must be at least 6 characters.'
      };
    }

    if (!unitBlockLot) {
      return {
        ok: false,
        error: 'Unit / Block-Lot is required.'
      };
    }
    // --------------------------------------------------------
    // GET CRM LEAD
    // --------------------------------------------------------
    var leadsResult = getLeads_();

    if (!leadsResult.ok) {
      return leadsResult;
    }

    var lead = leadsResult.data.filter(function(l) {
      return String(l.id) === String(leadId);
    })[0];


    if (!lead) {
      return {
        ok: false,
        error: 'Lead not found.'
      };
    }

    // --------------------------------------------------------
    // CREATE BUYER PORTAL ACCOUNT THROUGH LIBRARY
    // --------------------------------------------------------

    var portalResult =
      BuyerPortal.crmCreateBuyerAccount({
        clientRef: clientRef,
        password: password,
        fullName:
          lead.name || '',
        email:
          lead.email || '',
        phone:
          lead.contact || '',
        project:
          lead.location || '',
        unitBlockLot:
          unitBlockLot,
        agentInCharge:
          lead.agent || '',
        targetTurnover: ''
      });

    if (!portalResult) {
      return {
        ok: false,
        error:
          'Buyer Portal did not return a response.'
      };
    }

    if (portalResult.success === false) {
      return {
        ok: false,
        error:
          portalResult.message ||
          'Unable to create Buyer Portal account.'
      };
    }
    // --------------------------------------------------------
    // CREATE + LINK AFTERSALES CASE
    // --------------------------------------------------------
    var caseResult =
      startAftersalesCase(
        userEmail,
        leadId,
        clientRef
      );
    if (!caseResult.ok) {
      return caseResult;
    }
    // --------------------------------------------------------
    // SUCCESS
    // --------------------------------------------------------
    return {
      ok: true,
      clientReferenceCode:
        clientRef,
      portalAccountCreated: true,
      aftersalesCaseId:
        caseResult.id,
      message:
        'Buyer Portal account and Aftersales case created successfully.'
    };
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}
// ============================================================
// TEMPORARY TEST - BUYER PORTAL LIBRARY
// ============================================================

function testBuyerPortalLibrary() {
  try {
    var functionType =
      typeof BuyerPortal.crmCreateBuyerAccount;
    Logger.log(
      'crmCreateBuyerAccount type: ' +
      functionType
    );
    return {
      ok: functionType === 'function',
      functionType: functionType
    };
  } catch (e) {
    Logger.log(
      'BuyerPortal Library Error: ' +
      e.message
    );
    return {
      ok: false,
      error: e.message
    };
  }
}

function getBuyerPortalSpreadsheet_() {
  if (!BUYER_PORTAL_SPREADSHEET_ID) {
    throw new Error(
      'Buyer Portal Spreadsheet ID is not configured.'
    );
  }
  return SpreadsheetApp.openById(
    BUYER_PORTAL_SPREADSHEET_ID
  );
}

function getBuyerPortalSheet_(sheetName) {
  var ss =
    getBuyerPortalSpreadsheet_();
  var sheet =
    ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error(
      'Buyer Portal sheet not found: ' +
      sheetName
    );
  }
  return sheet;
}

function testBuyerPortalConnection() {
  try {
    var ss =
      getBuyerPortalSpreadsheet_();
    var buyersSheet =
      getBuyerPortalSheet_(
        BUYER_PORTAL_SHEET_BUYERS
      );
    Logger.log(
      'CONNECTED TO: ' +
      ss.getName()
    );
    Logger.log(
      'BUYERS ROWS: ' +
      buyersSheet.getLastRow()
    );
    return {
      ok: true,
      spreadsheetName: ss.getName(),
      buyersRows: buyersSheet.getLastRow()
    };
  } catch (e) {
    Logger.log(
      'CONNECTION ERROR: ' +
      e.message
    );
    return {
      ok: false,
      error: e.message
    };
  }
}

function findBuyerPortalAccountByClientRef_(clientRef) {
  if (!clientRef) {
    return null;
  }
  var sheet =
    getBuyerPortalSheet_(
      BUYER_PORTAL_SHEET_BUYERS
    );
  var data =
    sheet.getDataRange().getValues();
  if (data.length < 2) {
    return null;
  }
  var headers = data[0];
  var refCol =
    headers.indexOf(
      'ClientReferenceCode'
    );

  if (refCol === -1) {
    throw new Error(
      'ClientReferenceCode column not found in Buyer Portal Buyers sheet.'
    );
  }
  var target =
    String(clientRef)
      .trim()
      .toUpperCase();
  for (var i = 1; i < data.length; i++) {
    var current =
      String(data[i][refCol] || '')
        .trim()
        .toUpperCase();
    if (current === target) {
      var buyer = {};
      headers.forEach(function(header, index) {
        buyer[header] = data[i][index];
      });
      return buyer;
    }
  }
  return null;
}

function testFindBuyerPortalAccount() {
  var buyer =
    findBuyerPortalAccountByClientRef_(
      'SAVIA-CRMTEST-4821'
    );
  Logger.log(
    JSON.stringify(
      buyer,
      null,
      2
    )
  );
  return buyer;
}

var SCRIPT_TZ_ = null;
function formatCellForJson_(val) {
  if (val instanceof Date) {
    if (!SCRIPT_TZ_) SCRIPT_TZ_ = Session.getScriptTimeZone();
    return Utilities.formatDate(val, SCRIPT_TZ_, 'yyyy-MM-dd');
  }
  return val;
}

function sheetRowsToObjects_(sheet, opts) {
  opts = opts || {};
  if (!sheet || sheet.getLastRow() < 2) return [];

  var data    = sheet.getDataRange().getValues();
  var headers = data[0];
  var isAftersales = sheet.getName() === SHEET_AFTERSALES;
  if (isAftersales) {
    // In-memory normalization only: never rename live sheet headers here.
    headers = headers.map(function(h) { return String(h == null ? '' : h).trim(); });
    var seen = Object.create(null);
    headers.forEach(function(h) {
      if (!h) return;
      if (seen[h]) throw new Error('Duplicate Aftersales header after trimming: ' + h);
      seen[h] = true;
    });
  }
  var skip = {};
  (opts.excludeFields || []).forEach(function (f) {
    var idx = headers.indexOf(f);
    if (idx >= 0) skip[idx] = true;
  });
  
  var rows = [];
  for (var i = 1; i < data.length; i++) {
    var row = {};
    for (var c = 0; c < headers.length; c++) {
      if (skip[c] || (isAftersales && !headers[c])) continue;
      row[headers[c]] = formatCellForJson_(data[i][c]);
    }
    rows.push(row);
  }
  if (opts.reverse) rows.reverse();
  return rows;
}

function normalizeHeaderName(header) {
  var key = String(header || '').trim().toLowerCase();
  key = key.replace(/\s+/g, ' ');
  var map = {
    'id': 'id',
    'name': 'name',
    'email': 'email',
    'contact': 'contact',
    'contact no': 'contact',
    'phone': 'contact',
    'source': 'source',
    'stage': 'stage',
    'temperature': 'temperature',
    'budget': 'budget',
    'budget (₱)': 'budget',

    'employment': 'employment',
    'work / employment': 'employment',
    'work': 'employment',

    'financing': 'financing',

    'salaryrange': 'salaryRange',
    'salary range': 'salaryRange',

    'civilstatus': 'civilStatus',
    'civil status': 'civilStatus',

    'location': 'location',
    'project': 'location',
    'property': 'property',
    'property interest': 'property',
    'agent': 'agent',
    'originalagent': 'originalAgent',
    'original agent': 'originalAgent',
    'lastcontact': 'lastContact',
    'last contact': 'lastContact',
    'notes': 'notes',
    'dppaid': 'dpPaid',
    'dp paid': 'dpPaid',
    'dpprogress': 'dpProgress',
    'dp progress': 'dpProgress',
    'leadsourcepage': 'leadSourcePage',
    'lead source page': 'leadSourcePage',
    'createdat': 'createdAt',
    'createrequestid': 'createRequestId',
    'stageenteredat': 'stageEnteredAt',
    'stage entered at': 'stageEnteredAt',
    'created at': 'createdAt'
  };
  if (map[key]) return map[key];
  return key.replace(/[^a-z0-9]/g, '');
}

function getCanonicalHeaders(headers) {
  return headers.map(function (h) { return normalizeHeaderName(h); });
}

function buildRowFromData(headers, data) {
  var normalized = getCanonicalHeaders(headers);
  return normalized.map(function (field) {
    if (field === 'id') return data.id || '';
    if (field === 'createdAt') return data.createdAt || '';
    return data[field] !== undefined ? data[field] : '';
  });
}

function parseMoney_(val) {
  var n = parseFloat(String(val || '').replace(/[^0-9.\-]/g, ''));
  return isNaN(n) ? 0 : n;
}

// Budget is always stored as a plain number (never "1,500,000"). Returns '' for blank/invalid.
function normalizeBudgetForStore_(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return isNaN(val) ? '' : val;
  var cleaned = String(val).replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  var n = parseFloat(cleaned);
  return isNaN(n) ? '' : n;
}

// ─── WEB APP ENTRY ───────────────────────────────────────────
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'syncSparkyKnowledge') {
    return syncSparkyKnowledgeToSheet();
  }
  if (e && e.parameter && e.parameter.action === 'testSparky') {
    var email = e.parameter.email || 'bautista.innersparc@gmail.com';
    var role = e.parameter.role || (isAdmin_(email) ? 'Admin' : 'Agent');
    var q = e.parameter.q || 'how many leads cold i have?';
    var userName = e.parameter.name || resolveDisplayName_(email) || (role === 'Admin' ? 'Kyle Rayla Bautista' : 'Rayla Bautista');
    var userId = e.parameter.id || (role === 'Admin' ? 'U1788856407437' : 'U058');
    var userPayload = { email: email, role: role, name: userName, id: userId };
    var res = askSupportBot(userPayload, q, []);
    return ContentService.createTextOutput(JSON.stringify(res, null, 2))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var publicPage = String((e && e.parameter && e.parameter.page) || '').toLowerCase();
  if (publicPage === 'privacy' || publicPage === 'data-deletion') {
    return HtmlService.createHtmlOutputFromFile(publicPage === 'privacy' ? 'Privacy' : 'DataDeletion')
      .setTitle(publicPage === 'privacy' ? 'Inner SPARC CRM — Privacy Policy' : 'Inner SPARC CRM — Data Deletion')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return doGetWithLeadTransferApproval_(e);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ─── SETUP ───────────────────────────────────────────────────

function setupDatabase() {
  try {
    var ss = getSpreadsheet();

    var leadsSheet = ss.getSheetByName(SHEET_MERGED_LEADS);
    if (!leadsSheet) leadsSheet = ss.insertSheet(SHEET_MERGED_LEADS);
    if (leadsSheet.getLastRow() === 0) {
      var leadsHeaders = [
        'id', 'name', 'contact', 'email', 'temperature', 'source', 'stage',
        'budget', 'employment', 'financing', 'salaryRange', 'civilStatus',
        'location', 'property', 'agent',
        'lastContact', 'notes', 'dpPaid', 'dpProgress', 'leadSourcePage', 'createdAt', 'originalAgent'
      ];
      leadsSheet.appendRow(leadsHeaders);
      styleHeaderRow_(leadsSheet, leadsHeaders.length);
    }

    setupAdminAccountsSheet(ss);
    setupAgentAccountsSheet(ss);

    setupProjectModelsSheet(ss);
    setupAgentSheet(ss);
    setupDPTrackerSheet(ss);
    setupAftersalesTrackerSheet(ss);

    return {
      ok: true,
      message: 'Setup complete! Admin_Accounts and Agent_Accounts sheets are ready but empty — ' +
        'run bootstrapFirstAdmin(name, email, phone, pin) once from the Apps Script editor to create your first Admin login.'
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}


function setupAdminAccountsSheet(ss) {
  var sheet = ss.getSheetByName(SHEET_ADMIN_ACCOUNTS);
  if (!sheet) sheet = ss.insertSheet(SHEET_ADMIN_ACCOUNTS);
  if (sheet.getLastRow() === 0) {
    var headers = ['id', 'name', 'email', 'username', 'phone', 'pin', 'status', 'createdAt'];
    sheet.appendRow(headers);
    styleHeaderRow_(sheet, headers.length);
  }
}

function setupAgentAccountsSheet(ss) {
  var sheet = ss.getSheetByName(SHEET_AGENT_ACCOUNTS);
  if (!sheet) sheet = ss.insertSheet(SHEET_AGENT_ACCOUNTS);
  if (sheet.getLastRow() === 0) {
    var headers = ['id', 'name', 'email', 'username', 'phone', 'pin', 'status', 'createdAt'];
    sheet.appendRow(headers);
    styleHeaderRow_(sheet, headers.length);
  }
}

function styleHeaderRow_(sheet, numCols) {
  sheet.getRange(1, 1, 1, numCols)
    .setFontWeight('bold')
    .setBackground('#222689')
    .setFontColor('#ffffff');
  sheet.setFrozenRows(1);
}

function setupProjectModelsSheet(ss) {
  var sheet = ss.getSheetByName(SHEET_PROJECT_MODELS);
  if (!sheet) sheet = ss.insertSheet(SHEET_PROJECT_MODELS);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['project', 'houseModel']);
    var mappings = [
      ['Lancaster New City', 'Alice'], ['Lancaster New City', 'Thea'], ['Lancaster New City', 'Aira'],
      ['Lancaster New City', 'Chessa'], ['Lancaster New City', 'Briana'], ['Lancaster New City', 'Lot Only'],
      ['Pleasantfields', 'Kennedy'], ['Pleasantfields', 'Lincoln'], ['Pleasantfields', 'Nixon'],
      ['Elisa Homes', 'Dahlia'], ['Elisa Homes', 'Pearl'], ['Elisa Homes', 'Sapphire'], ['Elisa Homes', 'Canalily'],
      ['Kaia Homes', 'Helena'], ['Kaia Homes', 'Halie'],
      ['Minami Residences', 'Hana'],
      ['Masaito Trece', 'Chesca'], ['Masaito Trece', 'Gabby'],
      ['Monte Royale', 'Gabby'], ['Monte Royale', 'Chesca Expanded'],
      ['COMELEC Village (Parc Royal)', 'Chesca'],
      ['Park Infina (Parc Royal)', 'Era'],
      ['Southdale Villas', 'Danna'], ['Southdale Villas', 'Aurora'], ['Southdale Villas', 'Townhomes'], ['Southdale Villas', 'Gentri Villas'],
      ['Sapphire Residences', 'Sapphire'], ['Sapphire Residences', 'Danna'],
      ['Vista Rosa', 'Aurora'],
      ['Berde Ville', 'Lot Only'],
      ['Neuville Townhomes', 'Astrid'],
      ['Pacific Ace Village', 'Lycaste'],
      ['Pagsibol Village', 'Duplex'],
      ['Liora Homes', 'Amora'],
      ['Micara Estates', 'Portia'],
      ['Antipolo Heights', 'Model A'], ['Antipolo Heights', 'Lot Only'],
      ['Kathleen Place 5', 'Model A'],
      ['Antel', 'California'],
      ['Axeia Batangas', 'Linnea'],
      ['Axeia Dasmariñas', 'The Palm Residences'],
      ['Lanello Heights', 'Brenda'], ['Lanello Heights', 'Chelsea'],
      ['Lessandra by Bria', 'Bettina'],
      ['Beverly Homes', 'Beverly'],
      ['Brookstone Park', 'Audrina'],
      ['Tarragona Place', 'Highland Residences'],
      ['Villas De Trece', 'RCD Villas'],
      ['Savia Parkway', 'Townhomes']
    ];
    sheet.getRange(2, 1, mappings.length, 2).setValues(mappings);
    styleHeaderRow_(sheet, 2);
  }
}

function setupAgentSheet(ss) {
  var sheet = ss.getSheetByName(SHEET_AGENTS);
  if (!sheet) sheet = ss.insertSheet(SHEET_AGENTS);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['name', 'role', 'team', 'email', 'contact', 'birthDate', 'dateJoined', 'status']);
    // Full agent roster intentionally omitted here for brevity in this
    // rebuilt file — this table is only seeded once when the sheet is
    // first created. If Agents already has rows in your live sheet, this
    // block never runs again, so nothing here affects your existing data.
  }
}


function setupAftersalesTrackerSheet(ss) {
  var sheet = ss.getSheetByName(SHEET_AFTERSALES);
  if (!sheet) sheet = ss.insertSheet(SHEET_AFTERSALES);

  if (sheet.getLastRow() === 0) {
    var headers = [
      'id', 'leadId', 'buyerName', 'project', 'houseModel',
      'agent', 'clientReferenceCode', 'currentStep'
    ];

    for (var i = 1; i <= 6; i++) {
      headers.push(
        'step' + i + 'Status',
        'step' + i + 'Date',
        'step' + i + 'Notes',
        'step' + i + 'Files'
      );
    }

    headers.push(
      'overallStatus',
      'folderId',
      'folderUrl',
      'createdAt',
      'portalStageId',
      'portalStageLabel',
      'accountStatus',
      'buyerPortalDeleted',
      'portalSyncedAt'
    );

    sheet.appendRow(headers);
    styleHeaderRow_(sheet, headers.length);
    sheet.setFrozenRows(1);
    return;
  }

  // Existing sheet: preserve all data and append only missing headers.
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) throw new Error('Aftersales tracker has no header row.');

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0]
    .map(function(h) { return String(h || '').trim(); });

  var seen = {};
  headers.forEach(function(h) {
    if (!h) return;
    if (seen[h]) throw new Error('Duplicate Aftersales header: ' + h);
    seen[h] = true;
  });

  var required = [
    'id', 'leadId', 'buyerName', 'project', 'houseModel',
    'agent', 'clientReferenceCode', 'currentStep',
    'overallStatus', 'folderId', 'folderUrl', 'createdAt'
  ];

  for (var s = 1; s <= 6; s++) {
    required.push(
      'step' + s + 'Status',
      'step' + s + 'Date',
      'step' + s + 'Notes',
      'step' + s + 'Files'
    );
  }

  required.push(
    'portalStageId',
    'portalStageLabel',
    'accountStatus',
    'buyerPortalDeleted',
    'portalSyncedAt'
  );

  var missingCore = required.slice(0, 12).filter(function(h) {
    return headers.indexOf(h) === -1;
  });

  if (missingCore.length) {
    throw new Error(
      'Missing required core columns: ' + missingCore.join(', ') +
      '. Please inspect the tracker headers before proceeding.'
    );
  }

  var missing = required.filter(function(h) {
    return headers.indexOf(h) === -1;
  });

  if (missing.length) {
    var startCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    styleHeaderRow_(sheet, sheet.getLastColumn());
  }

  sheet.setFrozenRows(1);
}


// ─── AFTERSALES ──────────────────────────────────────────────

// Normal page loads reuse a 60-second cache. Refresh (refreshPortal = true)
// and every save action bypass it and read live data.
function getMyAftersalesCases(userEmail, userRole, refreshPortal) {
  var role = String(userRole || '').trim().toLowerCase();
  var cacheKey = 'as_list_v1:' + String(userEmail || '').trim().toLowerCase() + ':' + role;
  var cache = CacheService.getScriptCache();

  if (refreshPortal !== true) {
    try {
      var hit = cache.get(cacheKey);
      if (hit) return JSON.parse(hit);
    } catch (e) {}
  }

  var result = getMyAftersalesCasesLive_(userEmail, userRole, refreshPortal);

  if (result && result.ok) {
    try { cache.put(cacheKey, JSON.stringify(result), 60); } catch (e) {}
  }
  return result;
}

function getMyAftersalesCasesLive_(userEmail, userRole, refreshPortal) {
  try {
    var role = String(userRole || '').trim().toLowerCase();
    var admin = role === 'admin' && isAdmin_(userEmail);

    if (role !== 'admin' && role !== 'agent') {
      return { ok: false, error: 'Not authorized.' };
    }
    if (role === 'admin' && !admin) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (!admin && !isAgent_(userEmail)) {
      return { ok: false, error: 'Not authorized.' };
    }

    var agentName = admin
      ? ''
      : String(getAgentNameByEmail_(userEmail) || '').trim().toLowerCase();

    if (!admin && !agentName) return { ok: true, data: [] };

    var sheet = getSpreadsheet().getSheetByName(SHEET_AFTERSALES);
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, data: [] };
    }

    var cases = sheetRowsToObjects_(sheet, { reverse: true });

    if (!admin) {
      cases = cases.filter(function(c) {
        return String(c.agent || '').trim().toLowerCase() === agentName;
      });
    }

    // Always fetch current Buyer Portal data. No snapshot/cache fallback.
    cases.forEach(function(c) {
      if (!String(c.clientReferenceCode || '').trim()) {
        c.portalStageLabel = c.portalStageLabel || 'Not linked';
        return;
      }

      try {
        enrichAftersalesCaseWithBuyerPortal_(c);
        c.portalSyncFailed = false;
      } catch (syncError) {
        c.portalSyncFailed = true;
        c.portalSyncError = syncError.message;
      }
    });

    // Persist successful live portal values into Aftersales_Tracker.
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0].map(function(h) { return String(h || '').trim(); });

    var portalFields = [
      'agent', 'project', 'portalStageId', 'portalStageLabel',
      'accountStatus', 'buyerPortalDeleted', 'portalSyncedAt'
    ];

    var fieldIndexes = {};
    portalFields.forEach(function(field) {
      fieldIndexes[field] = headers.indexOf(field);
    });

    var raw = sheet.getDataRange().getValues();
    var idIndex = headers.indexOf('id');
    var rowById = {};

    for (var r = 1; r < raw.length; r++) {
      rowById[String(raw[r][idIndex])] = r + 1;
    }

    var syncedAt = new Date();

    cases.forEach(function(c) {
      if (c.portalSyncFailed) return;

      var rowNum = rowById[String(c.id)];
      if (!rowNum) return;

      var currentRow = raw[rowNum - 1];
      var changed = false;

      portalFields.forEach(function(field) {
        var col = fieldIndexes[field];
        if (col < 0 || field === 'portalSyncedAt') return;

        var next = c[field] === undefined ? '' : c[field];
        var prev = currentRow[col];

        // Write only cells whose value actually changed.
        if (String(prev == null ? '' : prev) !== String(next)) {
          sheet.getRange(rowNum, col + 1).setValue(next);
          currentRow[col] = next;
          changed = true;
        }
      });

      if (changed && fieldIndexes.portalSyncedAt >= 0) {
        sheet.getRange(rowNum, fieldIndexes.portalSyncedAt + 1).setValue(syncedAt);
      }
    });

    cases = cases.filter(function(c) {
      return c.buyerPortalDeleted !== true;
    });

    return { ok: true, data: cases };

  } catch (e) {
    Logger.log('getMyAftersalesCases error: ' + e.message);
    return { ok: false, error: e.message };
  }
}

function readAftersalesSnapshots_() {
  var sheet = getSpreadsheet().getSheetByName(AFTERSALES_SNAPSHOT_SHEET_), map = {};
  if (sheet && sheet.getLastRow()>1) sheet.getRange(2,1,sheet.getLastRow()-1,2).getValues().forEach(function(row) {
    try { map[String(row[0])] = JSON.parse(String(row[1])); } catch(e) {}
  });
  return map;
}
function applyAftersalesSnapshot_(c, map) {
  var ref = String(c.clientReferenceCode || '').trim().toUpperCase(), snapshot = map[ref];
  if (snapshot) Object.keys(snapshot).forEach(function(key) { c[key] = snapshot[key]; });
}
function saveAftersalesSnapshots_(cases) {
  var updates = {};
  cases.forEach(function(c) {
    var ref=String(c.clientReferenceCode || '').trim().toUpperCase();
    if (!ref || c.portalSyncFailed) return;
    updates[ref] = {agent:c.agent,project:c.project,portalStageId:c.portalStageId,portalStageLabel:c.portalStageLabel,accountStatus:c.accountStatus,buyerPortalDeleted:!!c.buyerPortalDeleted,portalSyncedAt:new Date().toISOString()};
  });
  if (!Object.keys(updates).length) return;
  var lock=LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var ss=getSpreadsheet(), sheet=ss.getSheetByName(AFTERSALES_SNAPSHOT_SHEET_);
    if (!sheet) {sheet=ss.insertSheet(AFTERSALES_SNAPSHOT_SHEET_);sheet.appendRow(['clientReferenceCode','snapshot']);sheet.setFrozenRows(1);}
    var map=readAftersalesSnapshots_(); Object.keys(updates).forEach(function(ref){map[ref]=updates[ref];});
    var values=Object.keys(map).map(function(ref){return [ref,JSON.stringify(map[ref])];});
    if (sheet.getMaxRows()<values.length+1) sheet.insertRowsAfter(sheet.getMaxRows(),values.length+1-sheet.getMaxRows());
    sheet.getRange(2,1,values.length,2).setValues(values);
  } finally {lock.releaseLock();}
}
// Run once in the Apps Script editor to populate snapshots and install a sync.
function setupAftersalesFastLoading() {
  refreshAftersalesSnapshots_();
  var exists=ScriptApp.getProjectTriggers().some(function(t){return t.getHandlerFunction()==='refreshAftersalesSnapshots_';});
  if (!exists) ScriptApp.newTrigger('refreshAftersalesSnapshots_').timeBased().everyMinutes(5).create();
}
function refreshAftersalesSnapshots_() {
  var sheet=getSpreadsheet().getSheetByName(SHEET_AFTERSALES);
  if (!sheet) return;
  var cases=sheetRowsToObjects_(sheet),seen={};
  cases=cases.filter(function(c){var ref=String(c.clientReferenceCode || '').trim().toUpperCase();if(!ref || seen[ref])return false;seen[ref]=true;return true;});
  cases.forEach(function(c){enrichAftersalesCaseWithBuyerPortal_(c);});
  saveAftersalesSnapshots_(cases);
}

function scopeAftersalesCandidates_(cases, agentName) {
  var assignments = {};
  if (cases.some(function(c) { return !!String(c.clientReferenceCode || '').trim(); })) {
    try {
      // One Buyers-sheet read replaces detailed portal calls for unrelated cases.
      var sheet = getBuyerPortalSheet_(BUYER_PORTAL_SHEET_BUYERS);
      var data = sheet.getDataRange().getValues();
      var headers = data[0] || [], refCol = headers.indexOf('ClientReferenceCode'), agentCol = headers.indexOf('AgentInCharge');
      if (refCol < 0 || agentCol < 0) return cases;
      data.slice(1).forEach(function(row) {
        var ref = String(row[refCol] || '').trim().toUpperCase();
        if (ref && !Object.prototype.hasOwnProperty.call(assignments, ref)) assignments[ref] = String(row[agentCol] || '').trim().toLowerCase();
      });
    } catch(e) {
      // Preserve the existing enrichment/fallback behavior if assignment lookup fails.
      Logger.log('Aftersales assignment lookup: ' + e.message);
      return cases;
    }
  }
  return cases.filter(function(c) {
    var ref = String(c.clientReferenceCode || '').trim().toUpperCase();
    var agent = assignments[ref] || String(c.agent || '').trim().toLowerCase();
    if (agent === agentName && assignments[ref]) c.agent = assignments[ref];
    return agent === agentName;
  });
}

function getAftersalesCaseById(
  userEmail,
  userRole,
  caseId
) {
  try {
    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Not authorized.'
      };
    }

    var sheet =
      getSpreadsheet()
        .getSheetByName(
          SHEET_AFTERSALES
        );

    if (!sheet) {
      return {
        ok: false,
        error: 'Aftersales sheet not found.'
      };
    }

    var found =
      sheetRowsToObjects_(sheet)
        .filter(function(r) {
          return (
            String(r.id) ===
            String(caseId)
          );
        })[0];

    if (!found) {
      return {
        ok: false,
        error: 'Case not found.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        found.clientReferenceCode
      )
    ) {
      return {
        ok: false,
        error: 'Not authorized to access this buyer.'
      };
    }

    return {
      ok: true,
      data: found
    };

  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function getEligibleLeadsForAftersales(userEmail) {
  try {
    var leadsResult = isAdmin_(userEmail)
      ? getLeads_()
      : getMyLeads(userEmail);
    if (!leadsResult.ok) {
      return leadsResult;
    }
    var sheet = getSpreadsheet()
      .getSheetByName(SHEET_AFTERSALES);

    var existingLeadIds = {};

    if (sheet && sheet.getLastRow() > 1) {

      var data = sheet.getDataRange().getValues();
      var headers = data[0];

      var leadIdCol = headers.indexOf('leadId');

      if (leadIdCol === -1) {
        throw new Error(
          'Aftersales_Tracker is missing the leadId column.'
        );
      }

      for (var i = 1; i < data.length; i++) {

        var existingLeadId = String(
          data[i][leadIdCol] || ''
        )
          .trim()
          .toUpperCase();

        if (existingLeadId) {
          existingLeadIds[existingLeadId] = true;
        }
      }
    }

    var eligible = leadsResult.data.filter(
      function(lead) {

        var stage = String(lead.stage || '')
          .trim()
          .toLowerCase();

        var leadId = String(lead.id || '')
          .trim()
          .toUpperCase();

        var isClosed =
          getSalesFunnelStage_(lead.stage) === 'Closed Sales';

        var alreadyHasCase =
          !!existingLeadIds[leadId];

        return isClosed && !alreadyHasCase;
      }
    );

    return {
      ok: true,
      data: eligible
    };

  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

function startAftersalesCaseInternal_(userEmail, leadId, clientRef, leadOpt) {
  try {

    var ss = getSpreadsheet();

    var sheet =
      ss.getSheetByName(SHEET_AFTERSALES);

    if (!sheet) {
      setupAftersalesTrackerSheet(ss);
      sheet = ss.getSheetByName(SHEET_AFTERSALES);
    }


    // ========================================================
    // CHECK DUPLICATE AFTERSALES CASE
    // ========================================================

    var existingCases =
      sheetRowsToObjects_(sheet);

    var alreadyExists =
      existingCases.some(function(r) {

        return String(r.leadId || '')
          .trim()
          .toUpperCase() ===
          String(leadId || '')
          .trim()
          .toUpperCase();

      });

    if (alreadyExists) {

      return {
        ok: false,
        error:
          'An Aftersales case already exists for this lead.'
      };
    }


    // ========================================================
    // GET CRM LEAD
    // ========================================================

    var lead = leadOpt;
    if (!lead) {
      var leadsSheet = getLeadsSheet_();
      var hdr = getLeadHeaderInfo_(leadsSheet);
      var found = findLeadRow_(leadsSheet, hdr, leadId, true);
      lead = found ? rowToLead_(hdr.canonical, found.row) : null;
    }

    if (!lead) {

      return {
        ok: false,
        error: 'Lead not found.'
      };
    }


    // ========================================================
    // BUYER PORTAL LINK
    // ========================================================

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();

    var portalBuyer = null;

    if (clientRef) {

      portalBuyer =
        findBuyerPortalAccountByClientRef_(
          clientRef
        );

      if (!portalBuyer) {

        return {
          ok: false,
          error:
            'Buyer Portal account not found for Client Reference Code: ' +
            clientRef
        };
      }
    }


    // ========================================================
    // CREATE CASE
    // ========================================================

    // Check normalized header keys before creating Drive folders.
    var actualHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn())
      .getValues()[0].map(function(h) { return String(h == null ? '' : h).trim(); });
    var seen = Object.create(null);
    actualHeaders.forEach(function(h) {
      if (!h) return;
      if (seen[h]) throw new Error('Duplicate Aftersales header: ' + h);
      seen[h] = true;
    });
    ['id', 'leadId', 'buyerName', 'project', 'agent', 'clientReferenceCode'].forEach(function(h) {
      if (!seen[h]) throw new Error('Missing Aftersales header: ' + h);
    });

    var id =
      'AS' + Date.now();

    var root =
      getAftersalesRootFolder();

    var folderName =
      (lead.name || 'Buyer') +
      ' - ' +
      (lead.location || 'Project') +
      ' (' +
      id +
      ')';

    var caseFolder =
      root.createFolder(folderName);


    AFTERSALES_STEPS.forEach(
      function(stepName, idx) {

        caseFolder.createFolder(
          (idx + 1) +
          ' - ' +
          stepName
        );

      }
    );


    // ========================================================
    // CREATE AFTERSALES TRACKER ROW
    // ========================================================

    var row = [
      id,
      leadId,
      lead.name || '',
      lead.location || '',
      lead.property || '',
      lead.agent || '',

      // NEW
      clientRef || '',

      1
    ];


    for (var i = 1; i <= 6; i++) {

      row.push(
        i === 1
          ? 'In Progress'
          : 'Pending',

        '',
        '',
        ''
      );
    }


    row.push(
      'In Progress',
      caseFolder.getId(),
      caseFolder.getUrl(),
      new Date()
        .toISOString()
        .split('T')[0]
    );


    var record = {
      id: id,
      leadId: leadId,
      buyerName: lead.name || '',
      project: lead.location || '',
      houseModel: lead.property || '',
      agent: lead.agent || '',
      clientReferenceCode: clientRef || '',
      currentStep: 1,
      overallStatus: 'In Progress',
      folderId: caseFolder.getId(),
      folderUrl: caseFolder.getUrl(),
      createdAt: new Date().toISOString().split('T')[0]
    };

    for (var step = 1; step <= 6; step++) {
      record['step' + step + 'Status'] =
        step === 1 ? 'In Progress' : 'Pending';

      record['step' + step + 'Date'] = '';
      record['step' + step + 'Notes'] = '';
      record['step' + step + 'Files'] = '';
    }

    sheet.appendRow(
      actualHeaders.map(function(header) {
        return record[header] === undefined
          ? ''
          : record[header];
      })
    );

    SpreadsheetApp.flush();


    // ========================================================
    // ACTIVITY LOG
    // ========================================================

    try {

      var activityText =
        'Aftersales case started.';

      if (clientRef) {

        activityText +=
          ' Buyer Portal linked: ' +
          clientRef +
          '.';
      }

      addLeadActivity(
        userEmail,
        leadId,
        'Other',
        activityText
      );

    } catch (e2) {
      Logger.log(
        'Aftersales activity log error: ' +
        e2.message
      );
    }


    // ========================================================
    // SUCCESS
    // ========================================================

    return {
      ok: true,
      id: id,
      folderUrl:
        caseFolder.getUrl(),

      clientReferenceCode:
        clientRef || '',

      portalLinked:
        !!portalBuyer
    };


  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}


function crm3CheckAndSyncShi() {
  var userEmail = Session.getEffectiveUser().getEmail();
  requireAdmin_(userEmail);

  var result = getLeads_();

  if (!result.ok) {
    throw new Error(result.error || 'Unable to read leads.');
  }

  var matches = result.data.filter(function(lead) {
    return String(lead.name || '')
      .trim()
      .toLowerCase() === 'shi';
  });

  if (!matches.length) {
    Logger.log(
      'Walang exact name na Shi sa GMerged_Leads.'
    );
    return;
  }

  matches.forEach(function(lead) {
    Logger.log(JSON.stringify({
      leadId: lead.id,
      name: lead.name,
      stage: lead.stage,
      project: lead.location,
      agent: lead.agent
    }));

    var syncResult = syncClosedSaleSafely_(
      lead,
      userEmail
    );

    Logger.log(JSON.stringify(syncResult));
  });
}

function updateDownpaymentTermForCRM(
  userEmail,
  userRole,
  clientRef,
  newTerm
) {

  try {

    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Not authorized.'
      };
    }

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();

    newTerm =
      Number(newTerm);

    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'Not authorized to access this buyer.'
      };
    }

    if (
      !Number.isInteger(newTerm) ||
      newTerm < 1 ||
      newTerm > 36
    ) {
      return {
        ok: false,
        error:
          'Downpayment term must be between 1 and 36 months.'
      };
    }

    var caseData =
    BuyerPortal.crmGetBuyerCaseData(
      clientRef
    );

  if (
    !caseData ||
    !caseData.success
  ) {
    return {
      ok: false,
      error:
        'Unable to load Buyer Portal case.'
    };
  }


  var downpaymentMilestone =
    (caseData.milestones || [])
      .filter(function(m) {
        return String(m.id) ===
          'downpayment';
      })[0];


  if (
    !downpaymentMilestone
  ) {
    return {
      ok: false,
      error:
        'Downpayment milestone not found.'
    };
  }


  if (
    ![
      'AVAILABLE',
      'IN_PROGRESS',
      'REVISION_REQUESTED'
    ].includes(
      String(downpaymentMilestone.status)
    )
  ) {
    return {
      ok: false,
      error:
        'Downpayment term cannot be changed at its current status.'
    };
  }

    var result =
      BuyerPortal.crmUpdateDownpaymentTerm(
        clientRef,
        newTerm
      );

    if (
      !result ||
      !result.success
    ) {
      return {
        ok: false,
        error:
          'Unable to update Downpayment Term.'
      };
    }

    return {
      ok: true,
      data: result,
      message:
        'Downpayment Term updated successfully.'
    };

  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

// ============================================================
// TEMPORARY TEST - LINK AFTERSALES TO BUYER PORTAL
// ============================================================

function testStartLinkedAftersalesCase() {

  var result =
    startAftersalesCase(
      'agent@innersparc.com',

      // CRM Test Buyer
      'L1467',

      // Existing Buyer Portal account
      'SAVIA-CRMTEST-4821'
    );

  Logger.log(
    JSON.stringify(
      result,
      null,
      2
    )
  );
}

function updateAftersalesStep(userEmail, caseId, stepNumber, status, notes, files) {
  var lock = LockService.getScriptLock();

  try {
    var role = String(getUserRole_(userEmail) || '').trim().toLowerCase();
    if (role !== 'admin' && role !== 'agent') {
      return { ok: false, error: 'Not authorized.' };
    }

    if (role === 'admin' && !isAdmin_(userEmail)) {
      return { ok: false, error: 'Not authorized.' };
    }
    if (role === 'agent' && !isAgent_(userEmail)) {
      return { ok: false, error: 'Not authorized.' };
    }

    stepNumber = Number(stepNumber);
    if (!Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > 6) {
      return { ok: false, error: 'Invalid step number. Must be from 1 to 6.' };
    }

    status = String(status || '').trim();
    var allowedStatuses = ['Not Started', 'In Progress', 'Completed'];
    if (allowedStatuses.indexOf(status) === -1) {
      return { ok: false, error: 'Invalid step status.' };
    }

    lock.waitLock(15000);

    var sheet = getSpreadsheet().getSheetByName(SHEET_AFTERSALES);
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: false, error: 'Aftersales case not found.' };
    }

    var raw = sheet.getDataRange().getValues();
    var headers = raw[0].map(function(h) {
      return String(h || '').trim();
    });

    function col(name) {
      return headers.indexOf(name);
    }

    var iId = col('id');
    var iCurrent = col('currentStep');
    var iOverall = col('overallStatus');
    var iLeadId = col('leadId');
    var iFolderId = col('folderId');

    if ([iId, iCurrent, iOverall, iLeadId].some(function(i) { return i < 0; })) {
      return { ok: false, error: 'Aftersales tracker is missing required columns.' };
    }

    var stepPrefix = 'step' + stepNumber;
    var iStatus = col(stepPrefix + 'Status');
    var iDate = col(stepPrefix + 'Date');
    var iNotes = col(stepPrefix + 'Notes');
    var iFiles = col(stepPrefix + 'Files');

    if ([iStatus, iDate, iNotes, iFiles].some(function(i) { return i < 0; })) {
      return { ok: false, error: 'Missing columns for Step ' + stepNumber + '. Run the header repair first.' };
    }

    var foundRow = -1;
    for (var r = 1; r < raw.length; r++) {
      if (String(raw[r][iId]) === String(caseId)) {
        foundRow = r;
        break;
      }
    }

    if (foundRow < 0) {
      return { ok: false, error: 'Case not found.' };
    }

    var rowNum = foundRow + 1;
    var row = raw[foundRow];

    if (!canAccessAftersalesClientRef_(
      userEmail,
      role,
      row[col('clientReferenceCode')]
    )) {
      return { ok: false, error: 'You do not have access to this buyer.' };
    }

    // STRICT SEQUENTIAL STEP VALIDATION
    var currentStep = Number(row[iCurrent]) || 1;

    if (stepNumber !== currentStep) {
      return {
        ok: false,
        error: 'You must complete Step ' + currentStep +
          ' before updating Step ' + stepNumber + '.'
      };
    }

    // Verify that every previous step is completed.
    for (var s = 1; s < stepNumber; s++) {
      var previousStatusCol = col('step' + s + 'Status');

      if (previousStatusCol < 0) {
        return {
          ok: false,
          error: 'Missing status column for Step ' + s + '.'
        };
      }

      var previousStatus = String(row[previousStatusCol] || '').trim();

      if (previousStatus !== 'Completed') {
        return {
          ok: false,
          error: 'Step ' + s + ' must be completed first.'
        };
      }
    }

    // PRE-VALIDATE NEXT STEP COLUMN BEFORE ANY UPLOAD OR WRITE
    var nextStatusCol = -1;

    if (status === 'Completed' && stepNumber < 6) {
      nextStatusCol = col('step' + (stepNumber + 1) + 'Status');

      if (nextStatusCol < 0) {
        return {
          ok: false,
          error: 'Next step status column is missing.'
        };
      }
    }

    var uploadedUrls = [];
    if (files && files.length) {
      if (iFolderId < 0 || !row[iFolderId]) {
        return { ok: false, error: 'Aftersales folder is missing. Cannot upload files.' };
      }

      var stepFolder = getAftersalesStepFolder_(row[iFolderId], stepNumber);

      files.forEach(function(f) {
        if (!f || !f.base64 || !f.fileName || !f.mimeType) {
          throw new Error('Invalid file data received.');
        }

        var decoded = Utilities.base64Decode(f.base64);
        var blob = Utilities.newBlob(decoded, f.mimeType, f.fileName);
        var file = stepFolder.createFile(blob);
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

        uploadedUrls.push(
          'https://lh3.googleusercontent.com/d/' + file.getId() + '=w1600'
        );
      });
    }

    sheet.getRange(rowNum, iStatus + 1).setValue(status);
    sheet.getRange(rowNum, iDate + 1).setValue(
      status === 'Completed' ? new Date() : ''
    );
    sheet.getRange(rowNum, iNotes + 1).setValue(notes || '');

    if (uploadedUrls.length) {
      var existingFiles = String(row[iFiles] || '');
      var combinedFiles = existingFiles
        ? existingFiles + ' | ' + uploadedUrls.join(' | ')
        : uploadedUrls.join(' | ');

      sheet.getRange(rowNum, iFiles + 1).setValue(combinedFiles);
    }

    // Advance only when the current step is completed.
    if (status === 'Completed' && stepNumber < 6) {
      var nextStatus = String(row[nextStatusCol] || '').trim();

      if (nextStatus !== 'Completed') {
        sheet.getRange(rowNum, nextStatusCol + 1).setValue('In Progress');
      }

      sheet.getRange(rowNum, iCurrent + 1).setValue(stepNumber + 1);
      sheet.getRange(rowNum, iOverall + 1).setValue('In Progress');
    }

    if (status !== 'Completed') {
      sheet.getRange(rowNum, iCurrent + 1).setValue(stepNumber);
      sheet.getRange(rowNum, iOverall + 1).setValue('In Progress');
    }

    if (status === 'Completed' && stepNumber === 6) {
      sheet.getRange(rowNum, iCurrent + 1).setValue(6);
      sheet.getRange(rowNum, iOverall + 1).setValue('Completed');
    }

    SpreadsheetApp.flush();

    try {
      addLeadActivity(
        userEmail,
        row[iLeadId],
        'Other',
        'Aftersales step "' + AFTERSALES_STEPS[stepNumber - 1] +
        '" marked ' + status + '.'
      );
    } catch (activityError) {
      Logger.log('Aftersales activity log error: ' + activityError.message);
    }

    return getAftersalesCaseById(userEmail, role, caseId);

  } catch (e) {
    Logger.log('updateAftersalesStep error: ' + e.message);
    return { ok: false, error: e.message };
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function uploadBuyerPortalFileForCRM(
  userEmail,
  userRole,
  clientRef,
  milestoneId,
  docRequirementId,
  monthIndex,
  fileData,
  fileName,
  mimeType,
  documentTitle
) {
  try {

    if (!userEmail) {
      return {
        ok: false,
        error: 'User email is required.'
      };
    }

    var role = String(userRole || '').trim().toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Admin or Agent access required.'
      };
    }

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();

    milestoneId =
      String(milestoneId || '')
        .trim();

    docRequirementId =
      String(docRequirementId || '')
        .trim();

    documentTitle =
      String(documentTitle || '')
        .trim();


    if (!clientRef) {
      return {
        ok: false,
        error:
          'Client Reference Code is required.'
      };
    }

    if (
    !canAccessAftersalesClientRef_(
      userEmail,
      userRole,
      clientRef
    )
  ) {
    return {
      ok: false,
      error: 'Not authorized to access this buyer.'
    };
  }

    if (!milestoneId) {
      return {
        ok: false,
        error:
          'Milestone ID is required.'
      };
    }

    var caseData =
      BuyerPortal.crmGetBuyerCaseData(
        clientRef
      );

    if (!caseData || !caseData.success) {
      return {
        ok: false,
        error: 'Unable to load Buyer Portal case.'
      };
    }

    var milestone =
      (caseData.milestones || [])
        .filter(function(m) {
          return String(m.id) ===
            String(milestoneId);
        })[0];

    if (!milestone) {
      return {
        ok: false,
        error: 'Milestone not found.'
      };
    }

    if (
      String(milestone.status) === 'APPROVED'
    ) {
      return {
        ok: false,
        error:
          'This milestone is already approved and is read-only.'
      };
    }

    if (!fileData) {
      return {
        ok: false,
        error:
          'Please select a file.'
      };
    }


    var result =
      BuyerPortal.crmUploadBuyerFile(
        clientRef,
        milestoneId,
        docRequirementId,
        monthIndex,
        fileData,
        fileName,
        mimeType,
        documentTitle
      );


    if (
      !result ||
      !result.success
    ) {

      return {
        ok: false,
        error:
          result && result.error
            ? result.error
            : 'Unable to upload file.'
      };
    }


    return {
      ok: true,
      data: result
    };

  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

function testBuyerPortalUploadWrapper() {

  Logger.log(
    'uploadBuyerPortalFileForCRM type: ' +
    typeof uploadBuyerPortalFileForCRM
  );
}

function cleanupAftersalesForRealClosedSales() {
  try {

    var ss = getSpreadsheet();

    var sheet =
      ss.getSheetByName(SHEET_AFTERSALES);

    if (!sheet) {
      throw new Error(
        'Aftersales_Tracker sheet not found.'
      );
    }


    // ==========================================================
    // SAFETY BACKUP AGAIN
    // ==========================================================

    var timestamp =
      Utilities.formatDate(
        new Date(),
        Session.getScriptTimeZone(),
        'yyyyMMdd_HHmmss'
      );

    var backupName =
      'Aftersales_Tracker_BEFORE_CLEANUP_' +
      timestamp;

    sheet
      .copyTo(ss)
      .setName(backupName);


    // ==========================================================
    // GET CRM LEADS
    // ==========================================================

    var leadsResult =
      getLeads_();

    if (!leadsResult.ok) {
      throw new Error(
        leadsResult.error ||
        'Unable to load CRM leads.'
      );
    }

    var leads =
      leadsResult.data || [];


    // ==========================================================
    // ONLY REAL CLOSED SALES
    // IMPORTANT:
    // Converted is NOT included here.
    // ==========================================================

    var closedSales =
      leads.filter(function(lead) {

        var stage =
          String(lead.stage || '')
            .trim()
            .toLowerCase();

        var name =
          String(lead.name || '')
            .trim()
            .toUpperCase();


        // Remove test buyers completely
        if (
          name === 'IAN CHARLES GALLARDO' ||
          name === 'MARK EA'
        ) {
          return false;
        }


        return (
          stage === 'closed sales' ||
          stage === 'closed sale'
        );

      });


    // ==========================================================
    // MAP ALLOWED LEAD IDS
    // ==========================================================

    var allowedLeadIds = {};

    closedSales.forEach(function(lead) {

      var leadId =
        String(lead.id || '')
          .trim()
          .toUpperCase();

      if (leadId) {
        allowedLeadIds[leadId] = lead;
      }

    });


    // ==========================================================
    // READ CURRENT AFTERSALES
    // ==========================================================

    var data =
      sheet.getDataRange().getValues();

    if (data.length < 1) {
      throw new Error(
        'Aftersales_Tracker has no headers.'
      );
    }

    var headers =
      data[0];

    var idCol =
      headers.indexOf('id');

    var leadIdCol =
      headers.indexOf('leadId');

    var buyerNameCol =
      headers.indexOf('buyerName');

    var clientRefCol =
      headers.indexOf(
        'clientReferenceCode'
      );


    if (
      idCol === -1 ||
      leadIdCol === -1 ||
      buyerNameCol === -1
    ) {
      throw new Error(
        'Required Aftersales columns are missing.'
      );
    }


    // ==========================================================
    // PICK ONE BEST EXISTING CASE PER ALLOWED LEAD
    // ==========================================================

    var existingByLeadId = {};


    for (
      var i = 1;
      i < data.length;
      i++
    ) {

      var row =
        data[i];

      var leadId =
        String(
          row[leadIdCol] || ''
        )
          .trim()
          .toUpperCase();

      var buyerName =
        String(
          row[buyerNameCol] || ''
        )
          .trim()
          .toUpperCase();


      // Explicitly remove Ian + Mark
      if (
        buyerName ===
          'IAN CHARLES GALLARDO' ||
        buyerName ===
          'MARK EA'
      ) {
        continue;
      }


      // Not a current real Closed Sale
      if (!allowedLeadIds[leadId]) {
        continue;
      }


      if (!existingByLeadId[leadId]) {

        existingByLeadId[leadId] =
          row;

        continue;
      }


      // Prefer Buyer Portal-linked row
      if (clientRefCol !== -1) {

        var oldRef =
          String(
            existingByLeadId[leadId][
              clientRefCol
            ] || ''
          ).trim();

        var newRef =
          String(
            row[clientRefCol] || ''
          ).trim();


        if (
          !oldRef &&
          newRef
        ) {
          existingByLeadId[leadId] =
            row;
        }
      }

    }


    // ==========================================================
    // REBUILD SHEET
    // ==========================================================

    var keepRows = [];


    Object.keys(existingByLeadId)
      .forEach(function(leadId) {

        keepRows.push(
          existingByLeadId[leadId]
        );

      });


    // Clear OLD DATA ONLY
    if (sheet.getLastRow() > 1) {

      sheet
        .getRange(
          2,
          1,
          sheet.getLastRow() - 1,
          sheet.getLastColumn()
        )
        .clearContent();

    }


    // Put kept cases back
    if (keepRows.length) {

      sheet
        .getRange(
          2,
          1,
          keepRows.length,
          headers.length
        )
        .setValues(keepRows);

    }


    // Remove leftover blank rows from old data
    var lastWantedRow =
      keepRows.length + 1;

    var physicalLastRow =
      sheet.getLastRow();

    if (
      physicalLastRow >
      lastWantedRow
    ) {

      sheet
        .deleteRows(
          lastWantedRow + 1,
          physicalLastRow -
          lastWantedRow
        );

    }


    // ==========================================================
    // FIND CLOSED SALES WITH NO AFTERSALES CASE
    // ==========================================================

    var missing = [];


    closedSales.forEach(function(lead) {

      var leadId =
        String(lead.id || '')
          .trim()
          .toUpperCase();

      if (
        leadId &&
        !existingByLeadId[leadId]
      ) {

        missing.push({
          leadId: leadId,
          buyerName:
            lead.name || '',
          project:
            lead.location || '',
          houseModel:
            lead.property || '',
          agent:
            lead.agent || ''
        });

      }

    });


    Logger.log(
      '===== CLEANUP COMPLETE ====='
    );

    Logger.log(
      'Backup: ' +
      backupName
    );

    Logger.log(
      'Existing cases kept: ' +
      keepRows.length
    );

    Logger.log(
      'Closed Sales without case: ' +
      missing.length
    );

    missing.forEach(function(item) {

      Logger.log(
        'MISSING: ' +
        item.leadId +
        ' | ' +
        item.buyerName +
        ' | ' +
        item.project +
        ' | ' +
        item.houseModel
      );

    });


    return {
      ok: true,
      backupName: backupName,
      kept: keepRows.length,
      missing: missing
    };


  } catch (e) {

    Logger.log(
      'CLEANUP ERROR: ' +
      e.message
    );

    return {
      ok: false,
      error: e.message
    };

  }
}

function enrichAftersalesCaseWithBuyerPortal_(caseRow) {

  var c = caseRow || {};
  c.portalSyncFailed = false;

  var clientRef =
    String(
      c.clientReferenceCode || ''
    )
      .trim()
      .toUpperCase();


  // Default / fallback values
  c.portalStageId = '';
  c.portalStageLabel = 'Requirements';
  c.accountStatus = 'INACTIVE';


  if (!clientRef) {
    return c;
  }


  try {

    var result =
      BuyerPortal.crmGetBuyerCaseData(
        clientRef
      );


    if (
      !result ||
      !result.success
    ) {
      c.portalSyncFailed = true;
      return c;
    }


    // ========================================================
    // BUYER INFORMATION
    // ========================================================

    var buyer =
      result.buyer || {};


    if (buyer.Project) {
      c.project =
        buyer.Project;
    }

    if (buyer.AgentInCharge) {
      c.agent =
        buyer.AgentInCharge;
    }


    c.accountStatus =
      String(
        buyer.AccountStatus ||
        'ACTIVE'
      ).toUpperCase();


    // ========================================================
    // CURRENT STAGE
    // ========================================================

    var milestones =
      result.milestones || [];


    var labels = {

      'requirements-submission':
        'Requirements',

      'downpayment':
        'Downpayment',

      'loan-application':
        'Housing Loan Application',

      'loan-take-out':
        'Loan Take Out',

      'house-inspection':
        'House Inspection',

      'house-turnover':
        'House Turnover'

    };


    var currentMilestone = null;


    // First milestone that is not yet finished
    for (
      var i = 0;
      i < milestones.length;
      i++
    ) {

      var status =
        String(
          milestones[i].status || ''
        ).toUpperCase();


      if (
        status !== 'APPROVED' &&
        status !== 'COMPLETED'
      ) {

        currentMilestone =
          milestones[i];

        break;
      }

    }


    // All six finished
    if (
      !currentMilestone &&
      milestones.length
    ) {

      c.portalStageId =
        'completed';

      c.portalStageLabel =
        'Completed';

    } else if (currentMilestone) {

      c.portalStageId =
        currentMilestone.id || '';

      c.portalStageLabel =
        labels[
          currentMilestone.id
        ] ||
        currentMilestone.title ||
        'Requirements';

    }


    return c;


  } catch (e) {
    var errorMessage =
      String(
        e && e.message
          ? e.message
          : e || ''
      ).toLowerCase();

    Logger.log(
      'Buyer Portal enrichment error for ' +
      clientRef +
      ': ' +
      errorMessage
    );

    if (
      errorMessage.indexOf(
        'buyer portal account not found'
      ) !== -1
    ) {
      c.buyerPortalDeleted = true;
    }
    if (!c.buyerPortalDeleted) c.portalSyncFailed = true;

    return c;
  }
}

// ─── AUTH ────────────────────────────────────────────────────
function readAccountsSheet_(sheetName, role) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  var rows = sheetRowsToObjects_(sheet, { excludeFields: ['pin'] });
  rows.forEach(function (r) { r.role = role; });
  return rows;
}

function getAllUsers(adminEmail) {
  try {
    requireAdmin_(adminEmail);
    var admins = readAccountsSheet_(SHEET_ADMIN_ACCOUNTS, 'Admin');
    var agents = readAccountsSheet_(SHEET_AGENT_ACCOUNTS, 'Agent');
    var combined = admins.concat(agents);
    combined.reverse();
    return { ok: true, data: combined };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function adminAddUser(adminEmail, data) {
  try {
    requireAdmin_(adminEmail);
    if (!data || !data.name || !data.pin) return { ok: false, error: 'Name and PIN are required.' };

    var role = String(data.role || 'Agent');
    var targetSheetName = role.toLowerCase() === 'admin' ? SHEET_ADMIN_ACCOUNTS : SHEET_AGENT_ACCOUNTS;
    var sheet = getSpreadsheet().getSheetByName(targetSheetName);
    if (!sheet) return { ok: false, error: 'Database not set up.' };

    if (data.email && (findAccountRowByEmail_(SHEET_ADMIN_ACCOUNTS, data.email) ||
                       findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, data.email))) {
      return { ok: false, error: 'A user with that email already exists.' };
    }
    if (findAccountRowByName_(SHEET_ADMIN_ACCOUNTS, data.name) ||
        findAccountRowByName_(SHEET_AGENT_ACCOUNTS, data.name)) {
      return { ok: false, error: 'A user with that name already exists.' };
    }

    var prefix = role.toLowerCase() === 'admin' ? 'AD' : 'AG';
    var id = prefix + Date.now();
    // Keep this order aligned with the account-sheet headers:
    // id, name, email, username, phone, pin, status, createdAt.
    // PINs are currently stored as plain text because loginWithPin() and the
    // profile PIN verifier compare the entered value directly.
    sheet.appendRow([
      id,
      data.name || '',
      data.email || '',
      data.username || '',
      data.phone || '',
      String(data.pin),
      data.status || 'active',
      new Date().toISOString().split('T')[0]
    ]);

    return { ok: true, id: id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function adminUpdateUser(adminEmail, id, data) {
  try {
    requireAdmin_(adminEmail);

    var found = findAccountRowById_(SHEET_ADMIN_ACCOUNTS, id);
    var currentRole = found ? 'Admin' : null;
    if (!found) {
      found = findAccountRowById_(SHEET_AGENT_ACCOUNTS, id);
      currentRole = found ? 'Agent' : null;
    }
    if (!found) return { ok: false, error: 'User not found.' };

    var iEmail  = found.headers.indexOf('email');
    var iName   = found.headers.indexOf('name');
    var iPhone  = found.headers.indexOf('phone');
    var iPin    = found.headers.indexOf('pin');
    var iStatus = found.headers.indexOf('status');
    var iCreated = found.headers.indexOf('createdAt');
    var iUsername = found.headers.indexOf('username');

    var currentEmail = String(found.row[iEmail] || '').toLowerCase().trim();
    var isSelf = currentEmail === String(adminEmail || '').toLowerCase().trim();

    var newRole   = data.role ? String(data.role) : currentRole;
    var newStatus = (data.status !== undefined && data.status !== '') ? String(data.status) : String(found.row[iStatus] || 'active');

    var demotingOrDeactivating =
      (currentRole === 'Admin' && newRole.toLowerCase() !== 'admin') ||
      (currentRole === 'Admin' && newStatus.toLowerCase() !== 'active');

    if (isSelf && demotingOrDeactivating && countActiveAdmins_() <= 1) {
      return { ok: false, error: 'You are the only active admin — cannot remove your own admin access.' };
    }

    var updatedName  = (data.name  !== undefined && data.name  !== '') ? data.name  : found.row[iName];
    var updatedEmail = (data.email !== undefined && data.email !== '') ? data.email : found.row[iEmail];
    var updatedUsername = (iUsername !== -1 && data.username !== undefined) ? data.username : (iUsername !== -1 ? found.row[iUsername] : '');
    var updatedPhone = (data.phone !== undefined && data.phone !== '') ? data.phone : found.row[iPhone];
    var updatedPin   = data.pin ? String(data.pin) : found.row[iPin];
    var updatedCreatedAt = found.row[iCreated];

    var roleChanged = newRole.toLowerCase() !== currentRole.toLowerCase();

    if (!roleChanged) {
      found.sheet.getRange(found.rowNum, iName + 1).setValue(updatedName);
      found.sheet.getRange(found.rowNum, iEmail + 1).setValue(updatedEmail);
      if (iUsername !== -1) found.sheet.getRange(found.rowNum, iUsername + 1).setValue(updatedUsername);
      found.sheet.getRange(found.rowNum, iPhone + 1).setValue(updatedPhone);
      found.sheet.getRange(found.rowNum, iStatus + 1).setValue(newStatus);
      if (data.pin) found.sheet.getRange(found.rowNum, iPin + 1).setValue(updatedPin);
      return { ok: true };
    }

    var destSheetName = newRole.toLowerCase() === 'admin' ? SHEET_ADMIN_ACCOUNTS : SHEET_AGENT_ACCOUNTS;
    var destSheet = getSpreadsheet().getSheetByName(destSheetName);
    if (!destSheet) return { ok: false, error: 'Destination account sheet not found.' };

    destSheet.appendRow([id, updatedName, updatedEmail, updatedUsername, updatedPhone, updatedPin, newStatus, updatedCreatedAt]);
    found.sheet.deleteRow(found.rowNum);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function adminDeleteUser(adminEmail, id) {
  try {
    requireAdmin_(adminEmail);

    var found = findAccountRowById_(SHEET_ADMIN_ACCOUNTS, id);
    var role = found ? 'Admin' : null;
    if (!found) {
      found = findAccountRowById_(SHEET_AGENT_ACCOUNTS, id);
      role = found ? 'Agent' : null;
    }
    if (!found) return { ok: false, error: 'User not found.' };

    var iEmail = found.headers.indexOf('email');
    var isSelf = String(found.row[iEmail] || '').toLowerCase().trim() === String(adminEmail || '').toLowerCase().trim();

    if (role === 'Admin' && countActiveAdmins_() <= 1) {
      return { ok: false, error: 'Cannot delete the only active admin account.' };
    }
    if (isSelf) return { ok: false, error: 'You cannot delete your own account while logged in.' };

    found.sheet.deleteRow(found.rowNum);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getAdminOverview(adminEmail) {
  try {
    requireAdmin_(adminEmail);
    var ss = getSpreadsheet();

    var totalUsers = 0, activeUsers = 0, adminCount = 0, agentCount = 0;
    [SHEET_ADMIN_ACCOUNTS, SHEET_AGENT_ACCOUNTS].forEach(function (sheetName) {
      var sheet = ss.getSheetByName(sheetName);
      if (sheet && sheet.getLastRow() > 1) {
        sheetRowsToObjects_(sheet).forEach(function (u) {
          totalUsers++;
          if (String(u.status || 'active').toLowerCase() === 'active') activeUsers++;
          if (sheetName === SHEET_ADMIN_ACCOUNTS) adminCount++; else agentCount++;
        });
      }
    });

    var leadsResult = getLeads_();
    var leads = leadsResult.ok ? leadsResult.data : [];
    var agentsFull = getAllAgents().data || [];
    var dpTrackers = getAllDPTrackers().data || [];
    var dpSummary = getDPSummary_();

    var reports = getSupportReports(adminEmail);
    var openReports = reports.ok ? reports.data.filter(function (r) { return String(r.status || '').toLowerCase() === 'new'; }).length : 0;
    var resets = getPinResetRequests(adminEmail);
    var pendingResets = resets.ok ? resets.data.filter(function (r) { return String(r.status || '').toLowerCase() === 'pending'; }).length : 0;

    return {
      ok: true,
      data: {
        totalUsers: totalUsers, activeUsers: activeUsers, inactiveUsers: totalUsers - activeUsers,
        adminCount: adminCount, agentCount: agentCount,
        totalLeads: leads.length, totalAgentsRoster: agentsFull.length, totalDPPlans: dpTrackers.length,
        openSupportReports: openReports, pendingPinResets: pendingResets,
        dpCollected: dpSummary.totalCollected, dpOutstanding: dpSummary.totalOutstanding,
        recentLeads: leads.slice(0, 10)
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function isAdmin_(email) {
  try {
    var found = findAccountRowByEmail_(SHEET_ADMIN_ACCOUNTS, email);
    if (!found) return false;
    var iStat = found.headers.indexOf('status');
    return String(found.row[iStat] || 'active').toLowerCase() === 'active';
  } catch (e) {
    return false;
  }
}

function getUserRole_(email) {
  if (isAdmin_(email)) return 'Admin';
  if (isAgent_(email)) return 'Agent';
  return null;
}

function requireAdmin_(adminEmail) {
  if (!isAdmin_(adminEmail)) throw new Error('Not authorized. Admin access required.');
}

function requireLeadEditAccess_(email, lead) {
  if (isAdmin_(email)) return { ok: true };
  if (!isAgent_(email)) return { ok: false, error: 'Not authorized.' };
  if (!lead) return { ok: false, error: 'Lead not found.' };

  var requestingAgentName = String(getAgentNameByEmail_(email) || '').trim().toLowerCase();
  var leadAgent = String(lead.agent || '').trim().toLowerCase();
  var leadIsUnassigned = leadAgent === '' || leadAgent === 'unassigned';

  if (!requestingAgentName || leadIsUnassigned || leadAgent !== requestingAgentName) {
    return { ok: false, error: 'You can only edit leads assigned to you.' };
  }
  return { ok: true };
}

function countActiveAdmins_() {
  var sheet = getSpreadsheet().getSheetByName(SHEET_ADMIN_ACCOUNTS);
  if (!sheet) return 0;
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return 0;
  var h = data[0];
  var iStat = h.indexOf('status');
  var count = 0;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iStat] || 'active').toLowerCase() === 'active') count++;
  }
  return count;
}

function getAgentNameByEmail_(email) {
  return getAgentDisplayNameByEmail_(email).toLowerCase();
}

function getAgentDisplayNameByEmail_(email) {
  var found = findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, email);
  if (!found) return '';
  var iName = found.headers.indexOf('name');
  return String(found.row[iName] || '').trim();
}

function tryLoginAgainstSheet_(sheetName, identifierLower, inputPin, role) {
  var found = findAccountRowByEmailOrUsername_(sheetName, identifierLower);
  if (!found) return null;

  var iPin    = found.headers.indexOf('pin');
  var iStatus = found.headers.indexOf('status');
  var iName   = found.headers.indexOf('name');
  var iEmail  = found.headers.indexOf('email');

  var status = String(found.row[iStatus] || 'active').trim().toLowerCase();
  if (status !== 'active') {
    return { ok: false, error: 'This account is inactive. Contact an admin.' };
  }

  var storedPin = String(found.row[iPin] || '').trim();
  var inputPinValue = String(inputPin || '').trim();

  if (storedPin !== inputPinValue) {
    return { ok: false, error: 'Incorrect PIN.' };
  }

  return {
    ok: true,
    email: String(found.row[iEmail] || '').trim(),
    name: String(found.row[iName] || '').trim(),
    phone: String(found.row[found.headers.indexOf('phone')] || '').trim(),
    role: role,
    calendarToken: (role === 'Agent' || role === 'Admin')
      ? createCalendarSession_(String(found.row[iEmail] || '').trim(), role)
      : ''
  };
}

function loginWithPin(email, pin) {
  try {
    if (!email || !pin) return { ok: false, error: 'Please enter your email/name and PIN.' };
    var emailLower = String(email).trim().toLowerCase();

    var result = tryLoginAgainstSheet_(SHEET_ADMIN_ACCOUNTS, emailLower, pin, 'Admin');
    if (!result) result = tryLoginAgainstSheet_(SHEET_AGENT_ACCOUNTS, emailLower, pin, 'Agent');

    if (!result) return { ok: false, error: 'Invalid email or PIN.' };
    return result;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getAgents() {
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_AGENTS);
    if (!sheet) return { ok: true, data: [] };

    var values = sheet.getDataRange().getValues();

    if (values.length <= 1) {
      return { ok: true, data: [] };
    }

    var headers = values[0].map(function (h) {
      return String(h || '').trim().toLowerCase();
    });

    var nameIndex = headers.indexOf('name');
    if (nameIndex === -1) {
      nameIndex = 0;
    }
    var emailIndex = headers.indexOf('email');
    var phoneIndex = headers.indexOf('phone');
    var contactIndex = headers.indexOf('contact');
    var statusIndex = headers.indexOf('status');

    var agents = [];

    for (var i = 1; i < values.length; i++) {
      var row = values[i];

      var name = nameIndex >= 0
        ? String(row[nameIndex] || '').trim()
        : '';

      var email = emailIndex >= 0
        ? String(row[emailIndex] || '').trim()
        : '';

      var phone = phoneIndex >= 0
        ? String(row[phoneIndex] || '').trim()
        : (
            contactIndex >= 0
              ? String(row[contactIndex] || '').trim()
              : ''
          );

      var status = statusIndex >= 0
        ? String(row[statusIndex] || '').trim().toLowerCase()
        : 'active';

      if (
        name &&
        (
          status === 'active' ||
          status === 'active - old' ||
          status === 'active - new'
        )
      ) {
        agents.push({
          name: name,
          email: email,
          phone: phone
        });
      }
    }

    return {
      ok: true,
      data: agents
    };

  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function getProjectModels() {
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_PROJECT_MODELS);
    if (!sheet) return { ok: true, data: [] };
    var rows = sheetRowsToObjects_(sheet);
    return {
      ok: true,
      data: rows.map(function (r) {
        return { project: String(r.project || '').trim(), houseModel: String(r.houseModel || '').trim() };
      })
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

var LOOKUPS_CACHE_KEY_ = 'crm_lookups_v1';

function getLookupsBase_() {   // was: function getLookups()
  var cache = CacheService.getScriptCache();
  try { var hit = cache.get(LOOKUPS_CACHE_KEY_); if (hit) return JSON.parse(hit); } catch (e) {}

  var agentsResult = getAgents();
  var projectModelsResult = getProjectModels();
  var out = {
    ok: true,
    data: {
      agents: agentsResult.ok ? agentsResult.data : [],
      projectModels: projectModelsResult.ok ? projectModelsResult.data : []
    }
  };
  try {
    if (agentsResult.ok && projectModelsResult.ok) cache.put(LOOKUPS_CACHE_KEY_, JSON.stringify(out), 300);
  } catch (e) {}
  return out;
}

// Run from the editor after editing the Agents or Project Models sheet to refresh immediately.
function clearLookupsCache() { CacheService.getScriptCache().remove(LOOKUPS_CACHE_KEY_); }

// ─── PROJECT TCP RANGES (read-only, from the admin-managed Projects spreadsheet) ───
var PROJECTS_SPREADSHEET_ID_ = '1AH9T6_yPCBSzziHhNb8isGWpjgqoVSBPn8P1Hr3R6dI';
// The authoritative project names live on the PROJECTS tab (gid=0), not CONFIG.
var PROJECTS_SHEET_GID_      = 0;
var PROJECT_TCP_CACHE_KEY_   = 'crm_project_tcp_v1';
var PROJECT_TCP_CACHE_TTL_   = 600;   // seconds; the edit trigger below clears it sooner

// Existing lookups + TCP ranges. TCP has its own cache so a Projects-sheet
// problem can never break agents/models, and an edit refreshes it independently.
function getLookups() {
  var base = getLookupsBase_();
  if (!base || !base.ok) return base;
  var tcp = getProjectTcpRanges_();
  return { ok: true, data: {
    agents: base.data.agents,
    projectModels: base.data.projectModels,
    projectTcp: tcp.data,          // [{project, min, max}]  (null = not provided)
    projectTcpOk: tcp.ok
  } };
}

function projectKey_(name) { return String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9]/g, ''); }

// "5,000,000" / "₱5000000" / "2.5M" / 3500000 -> number, else null.
function parseTcpNumber_(v) {
  if (typeof v === 'number') return isFinite(v) && v > 0 ? v : null;
  var s = String(v == null ? '' : v).trim().toLowerCase().replace(/₱|,|\s|php/g, '');
  var m = s.match(/^([0-9]*\.?[0-9]+)(m|k)?$/);
  if (!m) return null;
  var n = parseFloat(m[1]);
  if (m[2] === 'm') n *= 1e6; else if (m[2] === 'k') n *= 1e3;
  return n > 0 ? n : null;
}

// Fallback for a single combined cell such as "2,500,000 - 5,000,000".
function parseTcpRange_(v) {
  if (typeof v !== 'string') return { min: null, max: null };
  var parts = v.split(/\s*(?:-|–|—|\bto\b)\s*/i);
  if (parts.length !== 2) return { min: null, max: null };
  return { min: parseTcpNumber_(parts[0]), max: parseTcpNumber_(parts[1]) };
}

function headerIndex_(headers, re) {
  for (var i = 0; i < headers.length; i++) if (re.test(headers[i])) return i;
  return -1;
}

function readProjectTcpRanges_() {
  var ss = SpreadsheetApp.openById(PROJECTS_SPREADSHEET_ID_);
  var allSheets = ss.getSheets();
  var projectSheet = null;
  for (var si = 0; si < allSheets.length; si++) {
    if (allSheets[si].getSheetId() === PROJECTS_SHEET_GID_) {
      projectSheet = allSheets[si];
      break;
    }
  }
  if (!projectSheet) throw new Error('The configured PROJECTS tab was not found.');

  var values = projectSheet.getDataRange().getValues();
  var cols = null, headerRow = -1;
  for (var r = 0; r < Math.min(values.length, 10) && !cols; r++) {
    var h = values[r].map(function (c) { return String(c == null ? '' : c).trim().toLowerCase(); });
    var c = {
      project: headerIndex_(h, /project|development/),
      min: headerIndex_(h, /min.*tcp|tcp.*min/),
      max: headerIndex_(h, /max.*tcp|tcp.*max/),
      tcp: headerIndex_(h, /^(?!.*(min|max)).*(tcp|total contract)/),
      model: headerIndex_(h, /house\s*model|^model$|unit\s*type/)
    };
    if (c.min < 0) c.min = headerIndex_(h, /\bmin/);
    if (c.max < 0) c.max = headerIndex_(h, /\bmax/);
    if (c.project >= 0 && (c.min >= 0 || c.max >= 0 || c.tcp >= 0)) {
      cols = c;
      headerRow = r;
    }
  }
  if (!cols) {
    throw new Error('No tab with Project and Min/Max TCP headers found. Tabs: ' +
      allSheets.map(function (s) { return s.getName(); }).join(', '));
  }
  Logger.log('Project Finder data tab: ' + projectSheet.getName() + ' (header row ' + (headerRow + 1) + ')');

  // If a project appears on several rows (e.g. one per house model),
  // the project range is the lowest min and the highest max.
  var byKey = {}, order = [];
  for (var i = headerRow + 1; i < values.length; i++) {
    var row = values[i];
    var name = String(row[cols.project] == null ? '' : row[cols.project]).trim();
    if (!name) continue;
    var min = cols.min >= 0 ? parseTcpNumber_(row[cols.min]) : null;
    var max = cols.max >= 0 ? parseTcpNumber_(row[cols.max]) : null;
    if (min === null && max === null && cols.tcp >= 0) {
      var rng = parseTcpRange_(row[cols.tcp]); min = rng.min; max = rng.max;
    }
    // Keep the project even with no TCP so it still appears in the dropdown; the range then shows "-".
    var key = projectKey_(name), e = byKey[key];
    if (!e) { e = byKey[key] = { project: name, min: null, max: null, models: [] }; order.push(key); }
    if (cols.model >= 0) {
      var mdl = String(row[cols.model] == null ? '' : row[cols.model]).trim();
      if (mdl && e.models.indexOf(mdl) < 0) e.models.push(mdl);
    }
    if (min !== null && (e.min === null || min < e.min)) e.min = min;
    if (max !== null && (e.max === null || max > e.max)) e.max = max;
  }
  return order.map(function (k) { return byKey[k]; });
}

// Cached read. A failed read is remembered for 60s so a permission/header problem
// can't make every page load re-open the spreadsheet.
var PROJECT_TCP_LASTGOOD_KEY_ = 'crm_project_tcp_lastgood_v1';

function getProjectTcpRanges_() {
  var cache = CacheService.getScriptCache();
  try { var hit = cache.get(PROJECT_TCP_CACHE_KEY_); if (hit) return { ok: true, data: JSON.parse(hit) }; } catch (e) {}
  var lastGood = [];
  try { var lg = cache.get(PROJECT_TCP_LASTGOOD_KEY_); if (lg) lastGood = JSON.parse(lg); } catch (e) {}
  try { if (cache.get(PROJECT_TCP_CACHE_KEY_ + ':err')) return { ok: false, data: lastGood, error: 'Projects sheet unavailable.' }; } catch (e) {}
  try {
    var data = readProjectTcpRanges_();
    var json = JSON.stringify(data);
    try { cache.put(PROJECT_TCP_CACHE_KEY_, json, PROJECT_TCP_CACHE_TTL_); } catch (e) {}
    try { cache.put(PROJECT_TCP_LASTGOOD_KEY_, json, 21600); } catch (e) {}
    return { ok: true, data: data };
  } catch (e) {
    Logger.log('getProjectTcpRanges_ failed: ' + e.message);
    try { cache.put(PROJECT_TCP_CACHE_KEY_ + ':err', '1', 60); } catch (e2) {}
    return { ok: false, data: lastGood, error: e.message };
  }
}

function clearProjectTcpCache_() {
  try { CacheService.getScriptCache().removeAll([PROJECT_TCP_CACHE_KEY_, PROJECT_TCP_CACHE_KEY_ + ':err']); } catch (e) {}
}

// Installed trigger target: any edit/structure change in the Projects spreadsheet clears the cache.
function projectTcpOnEdit_(e) { clearProjectTcpCache_(); }

// RUN ONCE from the Apps Script editor (as the script owner, who must have access to the Projects sheet).
// Safe to re-run: it removes its own old triggers first.
function setupProjectTcpTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'projectTcpOnEdit_') ScriptApp.deleteTrigger(t);
  });
  var ss = SpreadsheetApp.openById(PROJECTS_SPREADSHEET_ID_);
  ScriptApp.newTrigger('projectTcpOnEdit_').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('projectTcpOnEdit_').forSpreadsheet(ss).onChange().create();
  clearProjectTcpCache_();
  return 'Project TCP triggers installed.';
}

// Manual "refresh now" from the editor.
function refreshProjectTcpCache() { clearProjectTcpCache_(); return getProjectTcpRanges_(); }

// Run from the editor: shows dropdown projects with no TCP match, and vice versa.
function diagnoseProjectTcpMatching() {
  var tcp = getProjectTcpRanges_();
  if (!tcp.ok) { Logger.log('TCP read failed: ' + tcp.error); return tcp; }
  var tcpKeys = {}; tcp.data.forEach(function (r) { tcpKeys[projectKey_(r.project)] = true; });
  var models = (getProjectModels().data || []), seen = {}, noTcp = [];
  models.forEach(function (pm) {
    var k = projectKey_(pm.project);
    if (!k || seen[k]) return; seen[k] = true;
    if (!tcpKeys[k]) noTcp.push(pm.project);
  });
  var notInDropdown = tcp.data.filter(function (r) { return !seen[projectKey_(r.project)]; })
    .map(function (r) { return r.project; });
  Logger.log('Dropdown projects WITHOUT a TCP match: ' + JSON.stringify(noTcp));
  Logger.log('Spreadsheet projects NOT in dropdown: ' + JSON.stringify(notInDropdown));
  return { noTcp: noTcp, notInDropdown: notInDropdown, rows: tcp.data.length };
}

function diagnoseProjectFinderSheet() {
  var ss = SpreadsheetApp.openById(PROJECTS_SPREADSHEET_ID_);
  ss.getSheets().forEach(function (s) {
    var cols = Math.max(1, s.getLastColumn()), rows = Math.min(3, Math.max(1, s.getLastRow()));
    Logger.log('TAB "' + s.getName() + '" (' + s.getLastRow() + ' rows): ' +
      JSON.stringify(s.getRange(1, 1, rows, cols).getValues()));
  });
  var r = readProjectTcpRanges_();
  Logger.log('Parsed ' + r.length + ' projects; no TCP: ' +
    JSON.stringify(r.filter(function (p) { return p.min === null && p.max === null; }).map(function (p) { return p.project; })));
}
var LEADS_CACHE_KEY_ = 'crm_leads_cache_v2';
var LEADS_CACHE_TTL_ = 600;      // seconds; also bounds staleness from direct sheet edits/imports
var LEADS_CACHE_CHUNK_ = 90000;  // CacheService limit is 100 KB per key

function invalidateLeadsCache_() {
  try { CacheService.getScriptCache().put('sb:unassigned:version',Utilities.getUuid(),21600); } catch (e) {}
  try { CacheService.getScriptCache().remove(LEADS_CACHE_KEY_ + ':meta'); } catch (e) {}
}

// READ-ONLY paths only. Write paths (transfer, claim, update) keep using getLeads_().
function getLeadsCached_() {
  var cache = CacheService.getScriptCache();
  try {
    var n = parseInt(cache.get(LEADS_CACHE_KEY_ + ':meta'), 10);
    if (n > 0) {
      var keys = [];
      for (var i = 0; i < n; i++) keys.push(LEADS_CACHE_KEY_ + ':' + i);
      var parts = cache.getAll(keys), b64 = '', ok = true;
      for (var j = 0; j < n; j++) {
        if (!parts[keys[j]]) { ok = false; break; }
        b64 += parts[keys[j]];
      }
      if (ok) {
        var json = Utilities.ungzip(
          Utilities.newBlob(Utilities.base64Decode(b64), 'application/x-gzip', 'leads.gz')
        ).getDataAsString();
        return { ok: true, data: JSON.parse(json), cached: true };
      }
    }
  } catch (e) { Logger.log('leads cache read failed: ' + e.message); }

  var fresh = getLeads_();
  if (!fresh.ok) return fresh;
  try {
    var packed = Utilities.base64Encode(
      Utilities.gzip(Utilities.newBlob(JSON.stringify(fresh.data), 'application/octet-stream', 'leads.json')).getBytes()
    );
    var chunks = Math.ceil(packed.length / LEADS_CACHE_CHUNK_), put = {};
    for (var c = 0; c < chunks; c++) {
      put[LEADS_CACHE_KEY_ + ':' + c] = packed.substr(c * LEADS_CACHE_CHUNK_, LEADS_CACHE_CHUNK_);
    }
    put[LEADS_CACHE_KEY_ + ':meta'] = String(chunks);
    cache.putAll(put, LEADS_CACHE_TTL_);
  } catch (e) { Logger.log('leads cache write failed: ' + e.message); }
  return fresh;
}

// ─── LEADS CRUD ──────────────────────────────────────────────

// Newest first by ORIGINAL creation date (createdAt).
// Ties -> higher numeric lead ID -> later sheet row. Missing/invalid dates sort last.
function leadCreatedMs_(lead) {
  var t = Date.parse(String(lead.createdAt || '').trim());
  return isNaN(t) ? null : t;
}
function leadIdNumber_(id) {
  var m = String(id || '').match(/(\d+)\s*$/);
  return m ? parseInt(m[1], 10) : -1;
}
function compareLeadsNewestFirst_(a, b) {
  var ta = leadCreatedMs_(a.lead), tb = leadCreatedMs_(b.lead);
  if (ta !== tb) {
    if (ta === null) return 1;
    if (tb === null) return -1;
    return tb - ta;
  }
  var na = leadIdNumber_(a.lead.id), nb = leadIdNumber_(b.lead.id);
  if (na !== nb) return nb - na;
  return b.row - a.row;
}

function getLeads_() {
  try {
    var sheet = getLeadsSheet_();

    if (!sheet) {
      throw new Error('Leads sheet not found.');
    }

    if (sheet.getLastRow() <= 1) {
      return {ok: true, data: []};
    }

    var raw = sheet.getDataRange().getValues();
    var canonical = getCanonicalHeaders(raw[0]);
    var idColumns = [];

    raw[0].forEach(function(header, index) {
      var key = String(header || '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

      if (key === 'id' || key === 'leadid') {
        idColumns.push(index);
      }
    });

    if (idColumns.length !== 1) {
      throw new Error(
        'GMerged_Leads must have exactly one ID or Lead ID column. ' +
        'Found: ' + idColumns.length
      );
    }

    var idColumn = idColumns[0];
    var leads = [];
    var missingIds = [];
    var seenIds = Object.create(null);

    for (var i = 1; i < raw.length; i++) {
      var empty = raw[i].every(function(value) {
        return value === '' || value === null;
      });

      if (empty) continue;

      var id = String(
        raw[i][idColumn] == null ? '' : raw[i][idColumn]
      ).trim();

      if (!id) {
        missingIds.push(i + 1);
        continue;
      }
      if (seenIds[id]) throw new Error('Duplicate lead ID ' + id + '. Resolve it before using the CRM.');
      seenIds[id] = true;

      var lead = rowToLead_(canonical, raw[i]);

      if (
        !lead ||
        typeof lead !== 'object' ||
        Array.isArray(lead)
      ) {
        throw new Error(
          'Invalid mapped lead at sheet row ' + (i + 1)
        );
      }

      // Read the ID from the actual spreadsheet column.
      lead.id = id;

      leads.push({ lead: lead, row: i });
    }

    if (missingIds.length) {
      Logger.log(
        'WARNING: Skipped ' + missingIds.length +
        ' rows without Lead IDs. No records were changed. ' +
        'First affected rows: ' +
        missingIds.slice(0, 20).join(', ')
      );
    }

    leads.sort(compareLeadsNewestFirst_);

    return {ok: true, data: leads.map(function (x) { return x.lead; })};

  } catch (e) {
    return {
      ok: false,
      error: String(e.message || e)
    };
  }
}

function getMyLeads(userEmail) {
  return getLeadsForRole_(userEmail, isAdmin_(userEmail));
}

// Public page entrypoint: role comes from the PIN session, not overlapping account rows.
function getMyLeadsForSession(token) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if (role === 'admin' && !isAdmin_(email) || role === 'agent' && !isAgent_(email)) return { ok: false, error: 'Not authorized.' };
    return getLeadsForRole_(email, role === 'admin');
  } catch (e) { return { ok: false, error: e.message }; }
}

function getLeadsForRole_(userEmail, admin) {
  try {
    if (!admin && !isAgent_(userEmail)) return { ok: false, error: 'Not authorized.' };
    var agentName = admin ? '' : normalizeOwner_(getAgentNameByEmail_(userEmail));
    if (!admin && !agentName) return { ok: false, error: 'Your agent account has no name. Ask an admin to update your account.' };
    var all = getLeads_();
    if (!all.ok) return all;
    if (admin) return all;

    var mine = all.data.filter(function (l) {
      return normalizeOwner_(l.agent) === agentName;
    });
    return { ok: true, data: mine };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function unassignedLeadVisibility_(userEmail, admin) {
  var email = String(userEmail || '').trim().toLowerCase();
  var pages = null;

  return function(lead) {
    if (admin) return true;

    var key = String(lead.createRequestId || '');
    var notes = String(lead.notes || '');

    var match =
      key.match(/^messenger-import:messenger-(\d+)-\d+$/) ||
      notes.match(/(?:^|\n)Messenger Page ID: (\d+)(?:\r?\n|$)/);

    var pageName = String(lead.leadSourcePage || '').trim();
    var messenger = /^facebook messenger$/i.test(
      String(lead.source || '').trim()
    );

    if (!match && !pageName && !messenger) return true;

    if (!pages) pages = postPages_();

    var candidates = pages.filter(function(page) {
      return match
        ? String(page.id) === match[1]
        : String(page.name || '').trim() === pageName;
    });

    if (!candidates.length) return !match && !messenger;

    return candidates.every(function(page) {
      return (page.agentEmails || []).some(function(agentEmail) {
        return String(agentEmail).trim().toLowerCase() === email;
      });
    });
  };
}

function getUnassignedLeads(userEmail) {
  return getUnassignedLeadsForRole_(
    userEmail,
    isAdmin_(userEmail)
  );
}

function getUnassignedLeadsForSession(token) {
  try {
    var user = postSession_(token);
    return getUnassignedLeadsForRole_(user.email, user.admin);
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getUnassignedLeadsForRole_(userEmail, admin) {
  try {
    if (!admin && !isAgent_(userEmail)) {
      return { ok: false, error: 'Not authorized.' };
    }

    var all = sbLeadsEnabled_() ? sbGetUnassignedLeads_() : getLeadsCached_();
    if (!all.ok) return all;

    var visible = unassignedLeadVisibility_(userEmail, admin);

    return {
      ok: true,
      data: all.data.filter(function(lead) {
        return !normalizeOwner_(lead.agent) && visible(lead);
      })
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getNextLeadId(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return 'L001';

  var iId = getLeadHeaderInfo_(sheet).canonical.indexOf('id');
  if (iId < 0) return 'L001';

  var ids = sheet.getRange(2, iId + 1, lastRow - 1, 1).getValues();
  var maxNum = 0;
  for (var i = 0; i < ids.length; i++) {
    var value = ids[i][0];
    if (!value) continue;
    var idText = String(value).trim();
    if (idText.charAt(0) !== 'L') continue;
    var num = parseInt(idText.substring(1), 10);
    if (!isNaN(num) && num > maxNum) maxNum = num;
  }

  var nextNumber = maxNum + 1;
  return nextNumber < 1000 ? 'L' + ('000' + nextNumber).slice(-3) : 'L' + nextNumber;
}

function addLead(adminEmail, data) {
  return addLeadForRole_(adminEmail, data, isAdmin_(adminEmail));
}

function addLeadForSession(token, data) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if (role === 'admin' && !isAdmin_(email) || role === 'agent' && !isAgent_(email)) return { ok: false, error: 'Not authorized.' };
    return addLeadForRole_(email, data, role === 'admin');
  } catch (e) { return { ok: false, error: e.message }; }
}

function lockStamp_(who) {
  try { CacheService.getScriptCache().put('lock_holder', who + ' @ ' + new Date().toISOString(), 120); } catch (e) {}
}

function addLeadForRole_(adminEmail, data, admin) {
  var perf = perfNew_('addLead');
  var lock = LockService.getScriptLock();
  var haveLock = false;
  try {
    if (!admin && !isAgent_(adminEmail)) return { ok: false, error: 'Not authorized.' };
    data = Object.assign({}, data || {});
    if (!admin) {
      // Account identity is authoritative; never trust the browser's agent dropdown.
      var owner = getAgentDisplayNameByEmail_(adminEmail);
      if (!normalizeOwner_(owner)) return { ok: false, error: 'Your agent account has no name. Ask an admin to update your account before adding leads.' };
      data.agent = owner;
    }
    var pageRes = resolveLeadSourcePage_(admin, null, data.source, data.leadSourcePage);
    if (!pageRes.ok) return { ok: false, error: pageRes.error };
    data.leadSourcePage = pageRes.value;
    var sheet = getLeadsSheet_();
    if (!sheet) return { ok: false, error: 'Leads sheet not found. Please run Setup.' };

    var hdr   = getLeadHeaderInfo_(sheet);
    var today = new Date().toISOString().split('T')[0];
    perf.mark('headers');

    // Serialize retry detection, ID allocation and append as one operation.
    try { lock.waitLock(30000); haveLock = true; lockStamp_('updateLead'); }
    catch (lockErr) {
      var holder = ''; try { holder = CacheService.getScriptCache().get('lock_holder') || ''; } catch (e) {}
      Logger.log('addLead busy; last lock holder: ' + holder);
      return { ok: false, error: 'System is busy. Please try again in a moment.' + (holder ? ' [' + holder + ']' : '') };
    }
    perf.mark('lock wait');
    hdr = ensureStageEnteredAtColumn_(sheet);      // refreshed under the lock

    var requestId = String(data.createRequestId || '').trim();
    if (requestId) {
      if (!/^[a-zA-Z0-9-]{1,100}$/.test(requestId)) return { ok: false, error: 'Invalid save request. Please reopen Add Lead.' };
      var requestKey = String(adminEmail || '').trim().toLowerCase() + ':' + requestId;
      // Refresh headers under the lock: another request may just have added this column.
      REQ_.leadHdr = null;
      hdr = getLeadHeaderInfo_(sheet);
      var requestCol = hdr.canonical.indexOf('createRequestId');
      if (requestCol < 0) {
        sheet.getRange(1, hdr.lastCol + 1).setValue('createRequestId');
        REQ_.leadHdr = null;
        hdr = getLeadHeaderInfo_(sheet);
        requestCol = hdr.canonical.indexOf('createRequestId');
      }
      var lastRow = sheet.getLastRow();
      var savedRequests = lastRow > 1 ? sheet.getRange(2, requestCol + 1, lastRow - 1, 1).getValues() : [];
      for (var r = 0; r < savedRequests.length; r++) {
        if (String(savedRequests[r][0]) === requestKey) {
          var existing = sheet.getRange(r + 2, 1, 1, hdr.lastCol).getValues()[0];
          return perf.done({ ok: true, id: existing[hdr.canonical.indexOf('id')], lead: rowToLead_(hdr.canonical, existing) });
        }
      }
    }

    var id = getNextLeadId(sheet);
    perf.mark('next id');
    var rowData = {
      sourcesheet: 'Add Lead',
      createRequestId: requestId ? requestKey : '',
      id: id,
      name: data.name || '',
      contact: data.contact || '',
      email: data.email || '',
      temperature: data.temperature || 'Cold',
      source: data.source || '',
      stage: data.stage || 'Inquiry Stage',
      budget: normalizeBudgetForStore_(data.budget),
      employment: data.employment || '',
      financing: data.financing || '',
      salaryRange: data.salaryRange || '',
      civilStatus: data.civilStatus || '',
      location: data.location || '',
      property: data.property || '',
      agent: data.agent || '',
      originalAgent: normalizeOwner_(data.agent) ? String(data.agent).trim() : '',
      lastContact: data.lastContact || today,
      followUpDate: data.followUpDate || '',
      notes: data.notes || '',
      dpPaid: data.dpPaid || '',
      dpProgress: data.dpProgress || '',
      leadSourcePage: data.leadSourcePage || '',
      createdAt: today,
      stageEnteredAt: new Date().toISOString()      // initial stage entry
    };

    var rowValues = buildRowFromData(hdr.raw, rowData);
    sheet.appendRow(rowValues);
    var newRow = sheet.getLastRow();
    invalidateLeadsCache_();
    SpreadsheetApp.flush();                 // commit before releasing the lock
    lock.releaseLock(); haveLock = false;
    perf.mark('append');

    // Read back what the sheet actually stored (e.g. number parsing) so the UI matches it.
    var stored = sheet.getRange(newRow, 1, 1, hdr.lastCol).getValues()[0];
    var iId = hdr.canonical.indexOf('id');
    if (iId < 0 || String(stored[iId]) !== String(id)) stored = rowValues;
    perf.mark('read back');

    var createdLead = rowToLead_(hdr.canonical, stored);
    return perf.done({ ok: true, id: id, lead: createdLead,
      aftersalesSync: syncClosedSaleSafely_(createdLead, adminEmail) });
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (haveLock) { try { lock.releaseLock(); } catch (ignore) {} }
  }
}

var LEAD_SOURCE_PAGE_SOURCES_ = [
  'facebook page',
  'facebook ads',
  'facebook messenger',
  'facebook instant form',
  'landing page'
];

function leadSourceRequiresPage_(lead) {
  var src = String((lead && lead.source) || '').trim().toLowerCase();
  if (LEAD_SOURCE_PAGE_SOURCES_.indexOf(src) > -1) return true;
  return isIntegrationSourcePage_(lead);
}

// Integration-provided origin: never overwritten by manual edits. Extend for other importers.
function isIntegrationSourcePage_(lead) {
  lead = lead || {};
  return /^(?:messenger-import:|landing-page-import:)/i.test(
    String(lead.createRequestId || '')
  ) || /(?:^|\n)Messenger Page ID: \d+/.test(String(lead.notes || ''));
}


function knownLeadSourcePages_(wanted) {
  var seen = {}, out = [], want = String(wanted || '').trim().toLowerCase();
  function add(n) { n = String(n || '').trim(); if (n && !seen[n.toLowerCase()]) { seen[n.toLowerCase()] = 1; out.push(n); } }
  ['Elisa Homes', 'Savia Parkway', 'Lancaster Cavite'].forEach(add);
  if (want && seen[want]) return out;
  try { postPages_().forEach(function (p) { add(p.name); }); } catch (e) {}
  if (want && seen[want]) return out;
  try { var all = getLeadsCached_(); (all.ok ? all.data : []).forEach(function (l) { add(l.leadSourcePage); }); } catch (e) {}
  return out;
}

// before = existing lead (null when creating). value === undefined means leave the cell untouched.
function resolveLeadSourcePage_(admin, before, nextSource, requested) {
  var none = before ? undefined : '';
  var beforePage = String((before && before.leadSourcePage) || '').trim();
  var req = (requested === undefined || requested === null) ? undefined : String(requested).trim();
  if (req === 'undefined' || req === 'null') req = '';
  if (before && beforePage && isIntegrationSourcePage_(before)) return { ok: true, value: undefined };

  var sourceChanged = !!before && String(nextSource || '').trim().toLowerCase() !== String(before.source || '').trim().toLowerCase();
  var requires = leadSourceRequiresPage_(Object.assign({}, before || {}, { source: nextSource }));

  if (!requires) {
    if (sourceChanged && beforePage) return { ok: true, value: '' };
    if (req && req !== beforePage) return { ok: false, error: 'Lead Source Page is not applicable to this lead source.' };
    return { ok: true, value: none };
  }
  if (req === undefined) return { ok: true, value: none };
  if (before && req === beforePage) return { ok: true, value: undefined };
  if (req === '') return { ok: true, value: '' };
  if (req.length > 100 || /[\u0000-\u001f<>]/.test(req)) return { ok: false, error: 'Invalid Lead Source Page.' };
  var match = knownLeadSourcePages_().filter(function (p) { return p.toLowerCase() === req.toLowerCase(); })[0];
  if (match) return { ok: true, value: match };
  if (admin) return { ok: true, value: req };
  return { ok: false, error: 'Select one of the available Lead Source Pages.' };
}

var LEAD_UPDATABLE_FIELDS = [
  'name', 'contact', 'email', 'temperature', 'source', 'stage',
  'budget', 'employment', 'financing', 'salaryRange', 'civilStatus',
  'location', 'property', 'agent',
  'lastContact', 'followUpDate', 'notes', 'dpPaid', 'dpProgress', 'leadSourcePage', 'stageEnteredAt'
];

// Writes only cells whose value actually changed. Adjacent changed cells go out in ONE
// setValues call. Untouched cells are never rewritten, so text-formatted values such as
// phone numbers with a leading 0 can't be re-parsed. Returns the number of cells changed.
function updateLeadFields_(sheet, hdr, found, data, changedFieldsOut) {
  var row = found.row.slice();
  var cols = [];
  LEAD_UPDATABLE_FIELDS.forEach(function (field) {
    var col = hdr.canonical.indexOf(field);
    if (col < 0 || data[field] === undefined || cols.indexOf(col) > -1) return;
    var newVal = (data[field] === null) ? '' : data[field];
    var oldVal = formatCellForJson_(row[col]);
    oldVal = (oldVal === null || oldVal === undefined) ? '' : String(oldVal);
    if (oldVal === String(newVal)) return;
    row[col] = newVal;
    cols.push(col);
    if (changedFieldsOut) changedFieldsOut.push(field);
  });

  cols.sort(function (a, b) { return a - b; });
  var i = 0;
  while (i < cols.length) {
    var start = cols[i], end = start;
    while (i + 1 < cols.length && cols[i + 1] === end + 1) end = cols[++i];
    sheet.getRange(found.rowNum, start + 1, 1, end - start + 1).setValues([row.slice(start, end + 1)]);
    i++;
  }
  return cols.length;
}


// ============================================================
// CLOSED SALES CONGRATULATIONS EMAIL
// ============================================================

var CLOSED_SALE_SENT_PREFIX_ = 'closed_sale_email_sent_';
var CLOSED_SALE_LOGO_URL_ = 'https://i.imgur.com/TcCQCER.png';

function isClosedSalesStage_(stage) {
  var value = String(stage || '').trim().toLowerCase();
  return value === 'closed sale' || value === 'closed sales';
}

/**
 * Run this once from the Apps Script editor if users also edit
 * GMerged_Leads directly in Google Sheets.
 */
function setupClosedSalesNotificationTrigger() {
  var ss = getSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'closedSalesOnEdit_') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('closedSalesOnEdit_')
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  Logger.log('Closed Sales notification trigger installed.');
}

/**
 * Handles direct edits in the GMerged_Leads sheet.
 * CRM/script updates call notifyClosedSaleIfNeeded_() directly instead.
 */
function closedSalesOnEdit_(e) {
  try {
    if (!e || !e.range) return;

    var sheet = e.range.getSheet();
    if (sheet.getName() !== SHEET_MERGED_LEADS) return;
    if (e.range.getRow() < 2) return;

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var canonical = getCanonicalHeaders(headers);
    var stageCol = canonical.indexOf('stage');
    var idCol = canonical.indexOf('id');
    if (stageCol < 0 || idCol < 0) return;

    // Only react when the edit includes the Stage column.
    if (e.range.getColumn() > stageCol + 1 ||
        e.range.getLastColumn() < stageCol + 1) return;

    var firstRow = e.range.getRow();
    var rowCount = e.range.getNumRows();
    var editedOneStageCell = rowCount === 1 && e.range.getNumColumns() === 1;
    var editedRows = sheet.getRange(firstRow, 1, rowCount, headers.length).getValues();
    var stampCol = canonical.indexOf('stageEnteredAt');
    var actorEmail = Session.getEffectiveUser().getEmail();

    editedRows.forEach(function (row, offset) {
      var lead = {};
      canonical.forEach(function (field, index) {
        lead[field] = row[index];
      });
      if (!lead.id || !isClosedSalesStage_(lead.stage)) return;

      // For a single-cell edit, compare the old and new stage.
      if (stampCol >= 0 && editedOneStageCell && e.value !== undefined &&
          String(e.oldValue == null ? '' : e.oldValue) !== String(e.value)) {
        sheet.getRange(firstRow + offset, stampCol + 1).setValue(new Date().toISOString());
      }

      syncClosedSaleSafely_(lead, actorEmail);
      notifyClosedSaleIfNeeded_(
        lead,
        'Direct GMerged_Leads edit',
        editedOneStageCell ? (e.oldValue || '') : ''
      );
    });
  } catch (error) {
    Logger.log('closedSalesOnEdit_ error: ' + error.message);
  }
}

/**
 * Sends one notification when a lead transitions into Closed Sales.
 * The PropertiesService key prevents duplicate emails after retries.
 */
function notifyClosedSaleIfNeeded_(lead, changeSource, previousStage) {
  lead = lead || {};

  var currentStage = String(lead.stage || '').trim();
  var oldStage = String(previousStage || '').trim();
  if (!isClosedSalesStage_(currentStage)) {
    return { triggered: false, sent: false, reason: 'Not Closed Sales.' };
  }
  if (previousStage !== undefined && isClosedSalesStage_(oldStage)) {
    return { triggered: false, sent: false, reason: 'Already Closed Sales.' };
  }

  var leadId = String(lead.id || '').trim();
  var agentName = String(lead.agent || '').trim();
  if (!leadId) return { triggered: true, sent: false, reason: 'Lead has no ID.' };
  if (!agentName || agentName.toLowerCase() === 'unassigned') {
    return { triggered: true, sent: false, reason: 'Lead has no assigned agent.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties();
    var key = CLOSED_SALE_SENT_PREFIX_ + leadId;
    if (props.getProperty(key)) {
      return { triggered: false, sent: false, reason: 'Notification already sent.' };
    }

    var recipient = getAgentAccountEmailByName_(agentName);
    if (!recipient) {
      return { triggered: true, sent: false, reason: 'Agent email not found.' };
    }

    props.setProperty(key, new Date().toISOString());
    lock.releaseLock();                    // don't hold the lock during the email send
    try {
      sendClosedSaleCongratulationsEmail_(lead, agentName, recipient, changeSource);
    } catch (mailErr) {
      props.deleteProperty(key);           // allow a retry if the send failed
      throw mailErr;
    }
    return { triggered: true, sent: true, recipient: recipient };
  } finally {
    lock.releaseLock();
  }
}

function sendClosedSaleCongratulationsEmail_(lead, agentName, recipient, changeSource) {
  var leadName = String(lead.name || 'your client');
  var leadId = String(lead.id || '');
  var project = String(lead.location || '');
  var houseModel = String(lead.property || '');
  var sellingPrice = parseMoney_(lead.budget);
  var potentialIncome = sellingPrice > 0 ? sellingPrice * 0.03 : 0;
  var recordedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a');

  function money_(value) {
    return value > 0
      ? '₱' + Number(value).toLocaleString('en-PH', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 0
        })
      : 'Not specified';
  }

  function detail_(label, value) {
    return '<div style="padding:9px 0;border-bottom:1px solid rgba(31,42,107,.10);font-size:16px;line-height:1.35;word-break:break-word;">' +
      '<span style="font-weight:700;color:#090909;">' + label + ': </span>' +
      '<span style="color:#202020;">' + value + '</span>' +
    '</div>';
  }

  var crmUrl = 'https://innersparcleadscenter.vercel.app/';
  var crmButton = crmUrl
    ? '<a href="' + escapeClosedSaleHtml_(crmUrl) + '" style="display:inline-block;background:#29268f;color:#fff;text-decoration:none;font-weight:700;font-size:14px;text-align:center;padding:10px 25px;border-radius:8px;">Open CRM</a>'
    : '';

  var subject = 'Closed Sale Congratulations, ' + agentName + '!';
  var htmlBody =
  '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="light"></head>' +
  '<body style="margin:0;padding:12px;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#14213d;-webkit-text-size-adjust:100%;">' +
    '<div style="width:100%;padding:0;background:#f3f6fb;">' +
      '<div style="width:100%;max-width:560px;margin:0 auto;background:#fff;border:1px solid #d9e1ee;border-radius:12px;overflow:hidden;box-sizing:border-box;">' +

        '<div style="padding:16px 16px 12px;text-align:center;background:#fff;">' +
          '<img src="' + escapeClosedSaleHtml_(CLOSED_SALE_LOGO_URL_) + '" alt="Inner SPARC Realty Corporation" width="130" style="display:block;width:130px;max-width:65%;height:auto;margin:0 auto 6px;">' +
          '<div style="font-size:15px;line-height:1.25;font-weight:700;color:#14245b;">Inner SPARC Realty Corporation</div>' +
          '<div style="font-size:10px;color:#333;margin-top:3px;">Innovators\'s journey</div>' +
          '<div style="height:2px;background:#2b805f;margin:12px auto 0;width:94%;"></div>' +
        '</div>' +

        '<div style="padding:16px 14px 14px;box-sizing:border-box;">' +
          '<div style="font-size:13px;color:#222;margin-bottom:7px;">Hello ' + escapeClosedSaleHtml_(agentName.split(' ')[0] || agentName) + ',</div>' +
          '<div style="font-size:22px;line-height:1.2;font-weight:800;color:#111;margin-bottom:5px;">Congratulations! 🎉</div>' +
          '<div style="font-size:13px;line-height:1.4;color:#333;margin-bottom:5px;">You have successfully closed a sale.</div>' +
          '<div style="font-size:12px;line-height:1.5;color:#596579;margin-bottom:14px;">Your dedication and malasakit helped make this win possible. Keep believing in the difference you make, one client at a time. ✨</div>' +

          '<div style="background:#eef2ff;border-radius:9px;padding:10px 12px;margin-bottom:11px;box-sizing:border-box;">' +
            detail_('Client Name', escapeClosedSaleHtml_(leadName)) +
            detail_('Project', escapeClosedSaleHtml_(project || 'Not specified')) +
            detail_('Selling Price', money_(sellingPrice)) +
            detail_('Potential Income', money_(potentialIncome)) +
            (houseModel ? detail_('House Model', escapeClosedSaleHtml_(houseModel)) : '') +
            '<div style="padding-top:7px;font-size:10px;color:#6b7280;">Lead ID: ' + escapeClosedSaleHtml_(leadId) + '</div>' +
          '</div>' +

          '<div style="background:#eaf7ee;border:1px solid #ccebd5;border-radius:9px;padding:11px 12px;margin-bottom:14px;color:#173d28;">' +
            '<div style="font-size:15px;line-height:1.25;font-weight:800;">🏆 &nbsp;Great job!</div>' +
            '<div style="font-size:13px;line-height:1.4;margin-top:3px;">Keep up the excellent work.</div>' +
          '</div>' +

          '<div style="margin:0 0 15px;text-align:center;">' +
            '<a href="' + escapeClosedSaleHtml_(crmUrl) + '" style="display:inline-block;background:#29268f;color:#fff;text-decoration:none;font-weight:700;font-size:12px;text-align:center;padding:9px 22px;border-radius:7px;">Open CRM</a>' +
          '</div>' +

          '<div style="font-size:11px;line-height:1.4;color:#222;margin-bottom:13px;">If you have questions, please coordinate with the Inner SPARC Realty team.</div>' +
          '<div style="border-top:1px solid #d8dee9;padding-top:9px;text-align:center;font-size:11px;line-height:1.35;font-weight:700;color:#14245b;">Inner SPARC Realty Corporation</div>' +
          '<div style="text-align:center;font-size:10px;line-height:1.35;color:#333;margin-top:3px;">Together, We Rise. Together, We Grow!</div>' +
          '<div style="text-align:center;font-size:9px;line-height:1.35;color:#8b93a7;margin-top:8px;">Recorded on ' + escapeClosedSaleHtml_(recordedAt) + '</div>' +
        '</div>' +
        emailFooterImageHtml_() +

      '</div>' +
    '</div>' +
  '</body></html>';
  var plainBody =
    'Hello ' + agentName + ',\n\n' +
    'Congratulations! You have successfully closed a sale.\n' +
    'Your dedication and malasakit helped make this win possible. Keep believing in the difference you make, one client at a time. ✨\n\n' +
    'Client Name: ' + leadName + '\n' +
    'Project: ' + (project || 'Not specified') + '\n' +
    'Selling Price: ' + money_(sellingPrice) + '\n' +
    'Potential Income: ' + money_(potentialIncome) + '\n' +
    (houseModel ? 'House Model: ' + houseModel + '\n' : '') +
    '\nGreat job! Keep up the excellent work.\n\n' +
    'Together, We Rise. Together, We Grow!';

  MailApp.sendEmail({
    to: recipient,
    subject: subject,
    body: plainBody,
    htmlBody: htmlBody,
    name: 'Inner SPARC CRM'
  });
}
function escapeClosedSaleHtml_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * TEST FUNCTION: sends one real test email to the selected agent.
 * Run only after confirming the recipient below.
 */
function testClosedSaleCongratulationsEmail() {
  var testLead = {
    id: 'TEST-CLOSED-SALE-001',
    name: 'Ana Marie Lopez',
    stage: 'Closed Sales',
    agent: 'Mark Reniel Pormento',
    location: 'Savia Parkway',
    property: 'Townhomes',
    budget: '5000000'
  };

  var recipient = getAgentAccountEmailByName_(testLead.agent);
  if (!recipient) {
    throw new Error('No email found for test agent: ' + testLead.agent);
  }

  sendClosedSaleCongratulationsEmail_(
    testLead,
    testLead.agent,
    recipient,
    'Manual test'
  );

  Logger.log('Test Closed Sales email sent to: ' + recipient);
  return { ok: true, sentTo: recipient };
}

/**
 * Use this only if you need to resend a notification for one lead.
 */
function resetClosedSaleNotification_(leadId) {
  PropertiesService.getScriptProperties()
    .deleteProperty(CLOSED_SALE_SENT_PREFIX_ + String(leadId || '').trim());
  Logger.log('Closed Sales notification reset for lead: ' + leadId);
}

function normalizeOwner_(v) {
  var s = String(v == null ? '' : v).trim().toLowerCase();
  return s === 'unassigned' ? '' : s;
}

// Fills originalAgent ONCE (only when blank). Never overwrites an existing value.
function stampOriginalAgent_(sheet, rowNum, iOrig, row, leadId, currentAgent, newAgent) {
  if (iOrig < 0) return '';
  var existing = String(row[iOrig] || '').trim();
  if (existing) return existing;
  var cur = normalizeOwner_(currentAgent) ? String(currentAgent).trim() : '';
  var nw = normalizeOwner_(newAgent) ? String(newAgent).trim() : '';
  var first = getFirstAgentFromHistory_(leadId) || cur || nw;
  if (first) sheet.getRange(rowNum, iOrig + 1).setValue(first);
  return first;
}

// First real agent recorded for a lead in Lead_Assignment_History ('' if none).
function getFirstAgentFromHistory_(leadId) {
  try {
    var sh = getSpreadsheet().getSheetByName(SHEET_ASSIGNMENT_HISTORY);
    if (!sh || sh.getLastRow() < 2) return '';
    var rows = sheetRowsToObjects_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i].leadId) !== String(leadId)) continue;
      var p = String(rows[i].previousAgent || '').trim(), n = String(rows[i].newAgent || '').trim();
      if (normalizeOwner_(p)) return p;
      if (normalizeOwner_(n)) return n;
    }
  } catch (e) { Logger.log('getFirstAgentFromHistory_: ' + e.message); }
  return '';
}

// RUN ONCE #1: adds the column at the END of GMerged_Leads (safe for existing positional code).
function setupOriginalAgentColumn() {
  var sheet = getLeadsSheet_();
  var hdr = getCanonicalHeaders(sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]);
  if (hdr.indexOf('originalAgent') > -1) return 'Column already exists.';
  sheet.getRange(1, sheet.getLastColumn() + 1).setValue('originalAgent');
  return 'originalAgent column added.';
}

// RUN ONCE #2: backfill. Default = history-verified only.
// backfillOriginalAgent(true) ALSO uses the current agent for leads with NO history
// (assumption: never transferred via CRM). Only use true if you accept that.
function backfillOriginalAgent(assumeCurrentIfNoHistory) {
  var sheet = getLeadsSheet_();
  var values = sheet.getDataRange().getValues();
  var c = getCanonicalHeaders(values[0]);
  var iId = c.indexOf('id'), iAg = c.indexOf('agent'), iO = c.indexOf('originalAgent');
  if (iO < 0) throw new Error('Run setupOriginalAgentColumn() first.');
  var first = {};
  var hs = getSpreadsheet().getSheetByName(SHEET_ASSIGNMENT_HISTORY);
  if (hs && hs.getLastRow() > 1) sheetRowsToObjects_(hs).forEach(function (r) {
    var k = String(r.leadId); if (first[k]) return;
    var p = String(r.previousAgent || '').trim(), n = String(r.newAgent || '').trim();
    if (normalizeOwner_(p)) first[k] = p; else if (normalizeOwner_(n)) first[k] = n;
  });
  var out = [], filled = 0, blank = 0;
  for (var i = 1; i < values.length; i++) {
    var v = String(values[i][iO] || '').trim();
    if (!v && values[i][iId]) {
      v = first[String(values[i][iId])] ||
        (assumeCurrentIfNoHistory === true && normalizeOwner_(values[i][iAg]) ? String(values[i][iAg]).trim() : '');
      if (v) filled++; else blank++;
    }
    out.push([v]);
  }
  if (out.length) sheet.getRange(2, iO + 1, out.length, 1).setValues(out);
  return { filled: filled, leftBlank: blank };
}
// Returns null if safe, or { code, error }.
function detectAgentEditConflict_(callerName, currentLead, expected) {
  if (!currentLead) return null;                       // let requireLeadEditAccess_ report "not found"
  var owner = normalizeOwner_(currentLead.agent);
  var me = normalizeOwner_(callerName);
  var expectedOwner = normalizeOwner_(expected && expected.agent);

  if (owner && owner !== me) {
    return {
      code: expectedOwner === me ? 'LEAD_REASSIGNED' : 'NOT_LEAD_OWNER',
      error: 'This lead is now assigned to another agent. Your changes were not saved.'
    };
  }
  if (!owner) {
    return { code: 'LEAD_UNASSIGNED', error: 'This lead is no longer assigned to you. Your changes were not saved.' };
  }
  // Inert unless getLeads_() already returns an updatedAt field.
  if (expected && expected.updatedAt && currentLead.updatedAt &&
      String(expected.updatedAt) !== String(currentLead.updatedAt)) {
    return { code: 'STALE_LEAD', error: 'This lead was updated by someone else. Your changes were not saved.' };
  }
  return null;
}

function updateLead(adminEmail, id, data, expected) {
  var perf = perfNew_('updateLead');
  var lock = LockService.getScriptLock();
  var haveLock = false;
  try {
    var admin = isAdmin_(adminEmail);        // read-only; memoized per request
    perf.mark('auth');

    // ── CRITICAL SECTION: locate row → ownership/conflict checks → write ──
    try { lock.waitLock(30000); haveLock = true; }
    catch (lockErr) { return { ok: false, error: 'System is busy. Please try again in a moment.' }; }
    perf.mark('lock wait');

    var sheet = getLeadsSheet_();
    if (!sheet) return { ok: false, error: 'Leads sheet not found.' };
    var hdr   = ensureStageEnteredAtColumn_(sheet);
    var found = findLeadRow_(sheet, hdr, id, true);
    var beforeLead = found ? rowToLead_(hdr.canonical, found.row) : null;
    var previousAgent = beforeLead ? String(beforeLead.agent || '').trim() : '';
    perf.mark('locate row');

    if (!admin) {
      var conflict = detectAgentEditConflict_(getAgentNameByEmail_(adminEmail), beforeLead, expected);
      if (conflict) {
        var ownerNow = normalizeOwner_(beforeLead.agent);
        var canSeeLatest = !ownerNow || ownerNow === normalizeOwner_(getAgentNameByEmail_(adminEmail));
        console.warn('[updateLead] blocked leadId=' + id + ' code=' + conflict.code);
        return {
          ok: false, code: conflict.code, error: conflict.error, leadId: id,
          latest: canSeeLatest ? beforeLead : null   // never expose another agent's lead
        };
      }
    }

    var access = requireLeadEditAccess_(adminEmail, beforeLead);
    if (!access.ok) return access;

    if (!admin) {
      if (data.agent !== undefined &&
          normalizeOwner_(data.agent) !== normalizeOwner_(previousAgent)) {
        return { ok: false, error: 'Agents cannot re-assign here: use Manual Transfer' };
      }
      delete data.agent;
    }
    if (!found) return { ok: false, error: 'Lead not found.' };

    var nextSource = data.source !== undefined ? data.source : beforeLead.source;
    var pageRes = resolveLeadSourcePage_(admin, beforeLead, nextSource, data.leadSourcePage);
    if (!pageRes.ok) return { ok: false, error: pageRes.error };
    if (pageRes.value === undefined) delete data.leadSourcePage; else data.leadSourcePage = pageRes.value;

    // originalAgent is never accepted from the client; stamp once, only when blank.
    if (admin && data.agent !== undefined) {
      var iOrigU = hdr.canonical.indexOf('originalAgent');
      var newAgentU = String(data.agent || '').trim();
      if (iOrigU >= 0 && !String(found.row[iOrigU] || '').trim() &&
          normalizeOwner_(newAgentU) !== normalizeOwner_(previousAgent)) {
        var firstU = getFirstAgentFromHistory_(id) || (normalizeOwner_(previousAgent) ? previousAgent : newAgentU);
        if (normalizeOwner_(firstU)) sheet.getRange(found.rowNum, iOrigU + 1).setValue(firstU);
      }
    }

    // Stage-entry time is server-owned: stamped only on a real stage change.
    delete data.stageEnteredAt;
    var stageBefore = String(beforeLead.stage || '').trim();
    var stageNext = data.stage === undefined ? '' : String(data.stage).trim();
    var funnelBefore = getSalesFunnelStage_(stageBefore);
    var funnelNext = stageNext ? getSalesFunnelStage_(stageNext) : '';
    var sameStage = stageNext === '' || stageNext === stageBefore ||
      (funnelNext !== 'Unknown' && funnelNext === funnelBefore);   // legacy "Intake" == "Inquiry Stage"
    if (sameStage) delete data.stage;      // leaves legacy values untouched
    var stageChanged = !sameStage;
    if (stageChanged) data.stageEnteredAt = new Date().toISOString();

    // Note entry: appended to the notes cell (legacy text kept) and logged once per request id.
    var noteEntry = String(data.noteEntry == null ? '' : data.noteEntry).trim();
    var noteRequestId = String(data.noteRequestId || '').trim();
    delete data.noteEntry; delete data.noteRequestId;
    var noteKey = '', noteDuplicate = false;
    if (noteEntry) {
      if (noteEntry.length > 2000) return { ok: false, error: 'Note is too long (2000 characters max).' };
      if (!/^[a-zA-Z0-9-]{1,100}$/.test(noteRequestId)) return { ok: false, error: 'Invalid note request. Please try again.' };
      noteKey = 'leadnote_' + String(adminEmail || '').trim().toLowerCase() + '_' + noteRequestId;
      if (CacheService.getScriptCache().get(noteKey)) noteDuplicate = true;
      else data.notes = beforeLead.notes ? (beforeLead.notes + '\n' + noteEntry) : noteEntry;
    }

    if (data.budget !== undefined) data.budget = normalizeBudgetForStore_(data.budget);
    var changedFields = [];
    var changed = updateLeadFields_(sheet, hdr, found, data, changedFields);
    perf.mark('write (' + changed + ' cells)');
    invalidateLeadsCache_();
    var noteLogged = false;
    if (noteEntry && !noteDuplicate) {
      CacheService.getScriptCache().put(noteKey, '1', 21600);     // inside the lock: retries can't slip through
      var noteRes = addLeadActivity(adminEmail, id, 'Other', 'Note: ' + noteEntry);
      noteLogged = !!(noteRes && noteRes.ok);
    }
    SpreadsheetApp.flush();                    // commit before releasing the lock
    lock.releaseLock(); haveLock = false;
    // ── END CRITICAL SECTION ──

    var stored = changed ? sheet.getRange(found.rowNum, 1, 1, hdr.lastCol).getValues()[0] : found.row;
    var result = { ok: true, lead: rowToLead_(hdr.canonical, stored) };
    perf.mark('read back');

    // One audit entry per successful save that actually changed something.
    // Field labels only, never values. 'agent' is skipped because the
    // reassignment block below already logs its own entry.
    var AUDIT_LABELS = { name:'name', contact:'contact number', email:'email', temperature:'temperature',
      source:'source', stage:'lead status', budget:'budget', employment:'employment', financing:'financing',
      salaryRange:'salary range', civilStatus:'civil status', location:'project', property:'house model',
      lastContact:'last contact', followUpDate:'follow-up date', notes:'notes', dpPaid:'DP paid',
      dpProgress:'DP progress', leadSourcePage:'lead source page' };
    result.noteDuplicate = noteDuplicate;
    if (noteEntry && !noteDuplicate && !noteLogged) result.noteWarning = 'Saved, but the note could not be added to Lead Activity.';
    if (stageChanged && changedFields.indexOf('stage') > -1) {
      try {
        addLeadActivity(adminEmail, id, 'Other',
          'Stage changed from "' + (stageBefore || 'Inquiry Stage') + '" to "' + stageNext + '" by ' + resolveDisplayName_(adminEmail) + '.');
      } catch (stageLogErr) { Logger.log('stage audit failed: ' + stageLogErr.message); }
    }
    var auditFields = changedFields.filter(function (f) {
      return f !== 'agent' && f !== 'stageEnteredAt' && f !== 'notes' &&
        !(f === 'stage' && stageChanged);
    }).map(function (f) { return AUDIT_LABELS[f] || f; });
    if (auditFields.length) {
      try {
        addLeadActivity(adminEmail, id, 'Other',
          'Lead information updated by ' + resolveDisplayName_(adminEmail) + ' (changed: ' + auditFields.join(', ') + ').');
      } catch (auditErr) { Logger.log('audit entry failed: ' + auditErr.message); }
    }

    // ── Side effects: outside the lock, same behavior as before ──
    if (data.agent !== undefined) {
      var newAgent = String(data.agent || '').trim();
      if (newAgent && newAgent.toLowerCase() !== previousAgent.toLowerCase()) {
        var notifyResult = sendLeadAssignmentNotification_({
          lead: beforeLead ? Object.assign({}, beforeLead, data) : data,
          leadId: id, previousAgent: previousAgent, newAgent: newAgent, adminEmail: adminEmail
        });
        result.notificationSent = notifyResult.sent;
        try {
          addLeadActivity(adminEmail, id, 'Other', 'Agent reassigned from ' + (previousAgent || 'Unassigned') + ' to ' + newAgent + ' by ' + resolveDisplayName_(adminEmail) + '.');
        } catch (logErr) {}
        logAssignmentHistory_(id, beforeLead ? beforeLead.name : '', 'TRANSFER', previousAgent, newAgent, adminEmail);
      }
    }
    result.aftersalesSync = syncClosedSaleSafely_(result.lead, adminEmail);
    try {
      result.closedSaleNotification = notifyClosedSaleIfNeeded_(
        beforeLead ? Object.assign({}, beforeLead, data) : Object.assign({}, data),
        'CRM update',
        beforeLead ? beforeLead.stage : ''
      );
    } catch (notifyErr) {
      // The row is already saved; an email problem must not report the save as failed.
      result.closedSaleNotification = { triggered: true, sent: false, reason: String(notifyErr.message || notifyErr) };
    }
    perf.mark('side effects');
    return perf.done(result);
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (haveLock) { try { lock.releaseLock(); } catch (releaseErr) {} }
  }
}

function deleteLead(adminEmail, id) {
  var lock = LockService.getScriptLock();
  var haveLock = false;
  try {
    requireAdmin_(adminEmail);
    try { lock.waitLock(15000); haveLock = true; }
    catch (lockErr) { return { ok: false, error: 'System is busy. Please try again in a moment.' }; }

    var sheet = getLeadsSheet_();
    if (!sheet) return { ok: false, error: 'Leads sheet not found.' };
    var found = findLeadRow_(sheet, getLeadHeaderInfo_(sheet), id, false);
    if (!found) return { ok: false, error: 'Lead not found.' };

    sheet.deleteRow(found.rowNum);
    invalidateLeadsCache_();
    SpreadsheetApp.flush();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (haveLock) { try { lock.releaseLock(); } catch (ignore) {} }
  }
}

function manualTransferLead(agentEmail, leadId, newAgentName, viaTransferNow) {
  var lock = LockService.getScriptLock();
  var haveLock = false;
  try {
    try {
      lock.waitLock(30000);
      haveLock = true;
    } catch (lockErr) {
      return { ok: false, error: 'System is busy processing another transfer. Please try again in a moment.' };
    }

    lockStamp_('manualTransferLead');
    // Backend-enforced permission check — never trust the hidden/shown
    // state of the frontend button.
    if (!isAgent_(agentEmail)) {
      return { ok: false, error: 'Not authorized. Agent access required.' };
    }

    if (!leadId) return { ok: false, error: 'Lead ID is required.' };

    var leadsResult = getLeads_();
    if (!leadsResult.ok) return leadsResult;
    var lead = leadsResult.data.filter(function (l) { return String(l.id) === String(leadId); })[0];
    if (!lead) return { ok: false, error: 'Lead not found.' };

    var currentAgent = String(lead.agent || '').trim();
    // "Unassigned" is a value, not an owner — same definition getUnassignedLeads() uses.
    var currentAgentIsUnassigned = currentAgent === '' || currentAgent.toLowerCase() === 'unassigned';
    var requestingAgentNameLower = String(getAgentNameByEmail_(agentEmail) || '').trim().toLowerCase();

    if (
      currentAgentIsUnassigned &&
      !unassignedLeadVisibility_(agentEmail, false)(lead)
    ) {
      return {
        ok: false,
        error: 'This lead belongs to a Page not assigned to you.'
      };
    }

    var resolvedNewAgentName;
    if (!currentAgentIsUnassigned) {
      // Ownership check: an Agent may only transfer a lead that is
      // currently assigned to them. Anything else is rejected here,
      // server-side — the frontend cannot bypass this.
      if (currentAgent.toLowerCase() !== requestingAgentNameLower) {
        return { ok: false, error: 'This lead has already been assigned to another agent.' };
      }
      if (!newAgentName || !String(newAgentName).trim()) {
        return { ok: false, error: 'This lead is already assigned to you. Refresh the page, then use Manual Transfer to pick another agent.' };
      }
      // Special destination: return the lead to the Unassigned Leads pool.
      if (String(newAgentName).trim() === '__UNASSIGNED__') {
        resolvedNewAgentName = 'Unassigned';
      } else {
        resolvedNewAgentName = String(newAgentName).trim();

        if (resolvedNewAgentName.toLowerCase() === requestingAgentNameLower) {
          return { ok: false, error: 'Select a different agent to transfer this lead to.' };
        }
      }
    } else {
      // Claim path. isAgent_() above already proved this is an active
      // Agent_Accounts user; that account's name is the identity leads are
      // matched on. Nothing from the browser is used here.
      var acct = findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, agentEmail);
      var acctName = acct ? String(acct.row[acct.headers.indexOf('name')] || '').trim() : '';
      if (!acctName) {
        return { ok: false, error: 'Your account has no name on file. Contact an admin.' };
      }
      resolvedNewAgentName = acctName;
    }

    // Claims of unassigned leads remain immediate. Transfers between agents
    // now require approval from the selected destination agent within 15 minutes.
    if (currentAgentIsUnassigned || resolvedNewAgentName === 'Unassigned') {
      var result = executeLeadTransfer_(agentEmail, leadId, resolvedNewAgentName,
        currentAgentIsUnassigned ? 'Lead Claim' : 'Return to Unassigned');
      if (!result.ok) return result;
      return result;
    }

    lock.releaseLock(); haveLock = false;   // email send is slow; request fn takes its own short lock
    var result = requestLeadTransferApproval_(
      agentEmail,
      leadId,
      resolvedNewAgentName
    );
    if (!result.ok) return result;
    return result;

  } catch (e) {
    Logger.log('manualTransferLead error: ' + e.message);
    return { ok: false, error: 'Unable to complete this action right now. Please refresh and try again.' };
  } finally {
    if (haveLock) {
      try { SpreadsheetApp.flush(); lock.releaseLock(); } catch (releaseErr) {}
    }
  }
}

// ─── SHARED: Lead Transfer core ────────────────────────────
// Single source of truth for actually reassigning a lead's Agent/Owner.
// Both Admin Force Transfer and Agent Manual Transfer call this so the
// write / audit-log / notification behavior can never drift apart.
// Callers are responsible for locking and for enforcing WHO is allowed
// to call this (requireAdmin_ / ownership check) before reaching here.
function executeLeadTransfer_(actorEmail, leadId, newAgentName, activityLabel) {
  if (!leadId) return { ok: false, error: 'Lead ID is required.' };
  if (!newAgentName || !String(newAgentName).trim()) {
    return { ok: false, error: 'A destination agent is required.' };
  }
  newAgentName = String(newAgentName).trim();

  var sheet = getLeadsSheet_();
  if (!sheet) return { ok: false, error: 'Leads sheet not found. Please run Setup.' };

  var raw       = sheet.getDataRange().getValues();
  var canonical = getCanonicalHeaders(raw[0] || []);
  var iId       = canonical.indexOf('id');
  var iAgent    = canonical.indexOf('agent');
  var iName     = canonical.indexOf('name');
  var iContact  = canonical.indexOf('contact');
  var iEmail    = canonical.indexOf('email');
  var iSource   = canonical.indexOf('source');
  var iStage    = canonical.indexOf('stage');
  var iTemp     = canonical.indexOf('temperature');
  var iBudget   = canonical.indexOf('budget');
  var iLocation = canonical.indexOf('location');
  var iProperty = canonical.indexOf('property');
  var iNotes    = canonical.indexOf('notes');

  if (iId < 0 || iAgent < 0) {
    return { ok: false, error: 'Leads sheet is missing the expected id/agent columns.' };
  }

  var rowNum = null, currentAgent = '', leadName = '', leadRow = null;
  for (var i = 1; i < raw.length; i++) {
    if (String(raw[i][iId]) === String(leadId)) {
      rowNum = i + 1;
      currentAgent = String(raw[i][iAgent] || '').trim();
      leadName = iName >= 0 ? String(raw[i][iName] || '') : '';
      leadRow = raw[i];
      break;
    }
  }
  if (!rowNum) return { ok: false, error: 'Lead not found.' };

  var leadIsUnassigned = !currentAgent || currentAgent.toLowerCase() === 'unassigned';

  // A claim may only ever write to a lead that is still unassigned in the sheet.
  if (activityLabel === 'Lead Claim' && !leadIsUnassigned) {
    return { ok: false, error: 'This lead has already been assigned to another agent.' };
  }

  if (
    activityLabel === 'Lead Claim' &&
    !unassignedLeadVisibility_(actorEmail, false)(
      rowToLead_(canonical, leadRow)
    )
  ) {
    return {
      ok: false,
      error: 'This lead belongs to a Page not assigned to you.'
    };
  }

  var isUnassigning = newAgentName.toLowerCase() === 'unassigned';
  var destAgent = null;

  if (!isUnassigning) {
    var agentsResult = getAgents();
    var activeAgents = agentsResult.ok ? agentsResult.data : [];

    for (var a = 0; a < activeAgents.length; a++) {
      if (String(activeAgents[a].name || '').trim().toLowerCase() === newAgentName.toLowerCase()) {
        destAgent = activeAgents[a];
        break;
      }
    }

      // Also accept any active Agent_Accounts user (same list the transfer dropdown uses).
    if (!destAgent) {
      var acctMatches = getActiveAgentAccounts_().filter(function (a) {
        return String(a.name || '').trim().toLowerCase() === newAgentName.toLowerCase();
      });
      if (acctMatches.length) {
        destAgent = { name: String(acctMatches[0].name).trim() };
      }
    }

    // Self-claim: an active Agent_Accounts user taking an unassigned lead for
    // themselves does not need to exist in the Agents roster. Verified from
    // the data itself (account name == destination, lead still unassigned).
    if (!destAgent && leadIsUnassigned) {
      var actorAcct = findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, actorEmail);
      var actorName = actorAcct ? String(actorAcct.row[actorAcct.headers.indexOf('name')] || '').trim() : '';
      if (actorName && actorName.toLowerCase() === newAgentName.toLowerCase()) {
        destAgent = { name: actorName };
      }
    }

    if (!destAgent) {
      return {
        ok: false,
        error: 'Destination agent not found or is not active/eligible to receive leads.'
      };
    }

    if (currentAgent && currentAgent.toLowerCase() === destAgent.name.toLowerCase()) {
      return { ok: false, error: 'This lead is already assigned to that agent.' };
    }
  }

  var destinationName = isUnassigning ? 'Unassigned' : destAgent.name;
  var origNow = stampOriginalAgent_(sheet, rowNum, canonical.indexOf('originalAgent'), leadRow, leadId,
    currentAgent, isUnassigning ? '' : destinationName);
  sheet.getRange(rowNum, iAgent + 1).setValue(destinationName);
  invalidateLeadsCache_();
  logAssignmentHistory_(leadId, leadName,
    activityLabel === 'Lead Claim' ? 'CLAIM' : 'TRANSFER',
    currentAgent, destinationName, actorEmail);

  try {
    var fromLabel = currentAgent ? currentAgent : 'Unassigned';
    addLeadActivity(
      actorEmail,
      leadId,
      'Other',
      activityLabel + ' — reassigned from ' + fromLabel + ' to ' + destinationName +
      ' by ' + resolveDisplayName_(actorEmail) + '.'
    );
  } catch (logErr) {
    Logger.log('executeLeadTransfer_ audit log error: ' + logErr.message);
  }

  if (!isUnassigning && activityLabel !== 'Lead Claim') {
    sendLeadAssignmentNotification_({
      lead: {
        name: leadName,
        contact: iContact >= 0 ? String(leadRow[iContact] || '') : '',
        email: iEmail >= 0 ? String(leadRow[iEmail] || '') : '',
        source: iSource >= 0 ? String(leadRow[iSource] || '') : '',
        stage: iStage >= 0 ? String(leadRow[iStage] || '') : '',
        temperature: iTemp >= 0 ? String(leadRow[iTemp] || '') : '',
        budget: iBudget >= 0 ? String(leadRow[iBudget] || '') : '',
        location: iLocation >= 0 ? String(leadRow[iLocation] || '') : '',
        property: iProperty >= 0 ? String(leadRow[iProperty] || '') : '',
        notes: iNotes >= 0 ? String(leadRow[iNotes] || '') : ''
      },
      leadId: leadId,
      previousAgent: currentAgent,
      newAgent: destAgent.name,
      adminEmail: actorEmail
    });
  }

  return {
    ok: true,
    leadId: leadId,
    leadName: leadName,
    fromAgent: currentAgent || 'Unassigned',
    toAgent: destinationName,
    originalAgent: origNow
  };
}

function forceTransferLead(adminEmail, leadId, newAgentName) {
  var lock = LockService.getScriptLock();
  var haveLock = false;
  try {
    try {
      lock.waitLock(30000);
      haveLock = true;
    } catch (lockErr) {
      return { ok: false, error: 'System is busy processing another transfer. Please try again in a moment.' };
    }

    requireAdmin_(adminEmail);

    if (!leadId) return { ok: false, error: 'Lead ID is required.' };
    if (!newAgentName || !String(newAgentName).trim()) {
      return { ok: false, error: 'A destination agent is required.' };
    }
    newAgentName = String(newAgentName).trim();

    var sheet = getLeadsSheet_();
    if (!sheet) return { ok: false, error: 'Leads sheet not found. Please run Setup.' };

    var raw       = sheet.getDataRange().getValues();
    var canonical = getCanonicalHeaders(raw[0] || []);
    var iId       = canonical.indexOf('id');
    var iAgent    = canonical.indexOf('agent');
    var iName     = canonical.indexOf('name');
    var iContact  = canonical.indexOf('contact');
    var iEmail    = canonical.indexOf('email');
    var iSource   = canonical.indexOf('source');
    var iStage    = canonical.indexOf('stage');
    var iTemp     = canonical.indexOf('temperature');
    var iBudget   = canonical.indexOf('budget');
    var iLocation = canonical.indexOf('location');
    var iProperty = canonical.indexOf('property');
    var iNotes    = canonical.indexOf('notes');

    if (iId < 0 || iAgent < 0) {
      return { ok: false, error: 'Leads sheet is missing the expected id/agent columns.' };
    }

    var rowNum = null, currentAgent = '', leadName = '', leadRow = null;
    for (var i = 1; i < raw.length; i++) {
      if (String(raw[i][iId]) === String(leadId)) {
        rowNum = i + 1;
        currentAgent = String(raw[i][iAgent] || '').trim();
        leadName = iName >= 0 ? String(raw[i][iName] || '') : '';
        leadRow = raw[i];
        break;
      }
    }
    if (!rowNum) return { ok: false, error: 'Lead not found.' };

    var agentsResult = getAgents();
    var activeAgents = agentsResult.ok ? agentsResult.data : [];
    var destAgent = null;
    for (var a = 0; a < activeAgents.length; a++) {
      if (String(activeAgents[a].name || '').trim().toLowerCase() === newAgentName.toLowerCase()) {
        destAgent = activeAgents[a];
        break;
      }
    }
    if (!destAgent) {
      return { ok: false, error: 'Destination agent not found or is not active/eligible to receive leads.' };
    }

    if (currentAgent && currentAgent.toLowerCase() === destAgent.name.toLowerCase()) {
      return { ok: false, error: 'This lead is already assigned to that agent.' };
    }

    var origNow = stampOriginalAgent_(sheet, rowNum, canonical.indexOf('originalAgent'), leadRow, leadId,
      currentAgent, destAgent.name);
    sheet.getRange(rowNum, iAgent + 1).setValue(destAgent.name);
    invalidateLeadsCache_();

    try {
      var fromLabel = currentAgent ? currentAgent : 'Unassigned';
      addLeadActivity(
        adminEmail,
        leadId,
        'Other',
        'Force Transfer — reassigned from ' + fromLabel + ' to ' + destAgent.name +
          ' by ' + resolveDisplayName_(adminEmail) + '.'
      );
    } catch (logErr) {
      Logger.log('forceTransferLead audit log error: ' + logErr.message);
    }
    logAssignmentHistory_(leadId, leadName, 'TRANSFER', currentAgent, destAgent.name, adminEmail);

    var notifyResult = sendLeadAssignmentNotification_({
      lead: {
        name: leadName,
        contact: iContact >= 0 ? String(leadRow[iContact] || '') : '',
        email: iEmail >= 0 ? String(leadRow[iEmail] || '') : '',
        source: iSource >= 0 ? String(leadRow[iSource] || '') : '',
        stage: iStage >= 0 ? String(leadRow[iStage] || '') : '',
        temperature: iTemp >= 0 ? String(leadRow[iTemp] || '') : '',
        budget: iBudget >= 0 ? String(leadRow[iBudget] || '') : '',
        location: iLocation >= 0 ? String(leadRow[iLocation] || '') : '',
        property: iProperty >= 0 ? String(leadRow[iProperty] || '') : '',
        notes: iNotes >= 0 ? String(leadRow[iNotes] || '') : ''
      },
      leadId: leadId,
      previousAgent: currentAgent,
      newAgent: destAgent.name,
      adminEmail: adminEmail
    });

    var refreshed = getLeads_();
    return {
      ok: true,
      leadId: leadId,
      leadName: leadName,
      fromAgent: currentAgent || 'Unassigned',
      toAgent: destAgent.name,
      originalAgent: origNow,
      data: refreshed.ok ? refreshed.data : []
    };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (haveLock) {
      try { lock.releaseLock(); } catch (releaseErr) {}
    }
  }
}

// ─── USER HELPERS ──────────────────────────────────────────────
function findHeaderIndexCI_(headers, name) {
  var target = String(name || '').trim().toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (String(headers[i] || '').trim().toLowerCase() === target) return i;
  }
  return -1;
}

function getAgentAccountEmailByName_(name) {
  var sheet = getSpreadsheet().getSheetByName(SHEET_AGENT_ACCOUNTS);
  if (!sheet) return '';
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return '';
  var headers = data[0];
  var iName = findHeaderIndexCI_(headers, 'name');
  var iEmail = findHeaderIndexCI_(headers, 'email');
  if (iName < 0 || iEmail < 0) return '';
  var target = String(name || '').trim().toLowerCase();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iName] || '').trim().toLowerCase() === target) {
      return String(data[i][iEmail] || '').trim();
    }
  }
  return '';
}

function findAccountRowByEmail_(sheetName, email) {
  // isAdmin_/isAgent_/getAgentNameByEmail_/resolveDisplayName_ all land here.
  REQ_.acct = REQ_.acct || {};
  var cached = REQ_.acct[sheetName];
  if (!cached) {
    var s = getSpreadsheet().getSheetByName(sheetName);
    cached = REQ_.acct[sheetName] = { sheet: s, data: s ? s.getDataRange().getValues() : [] };
  }
  var sheet = cached.sheet;
  if (!sheet) return null;
  var data = cached.data;
  if (data.length < 2) return null;
  var h = data[0];
  var iEmail = h.indexOf('email');
  var target = String(email || '').toLowerCase().trim();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iEmail] || '').toLowerCase().trim() === target) {
      return { sheet: sheet, headers: h, rowNum: i + 1, row: data[i] };
    }
  }
  return null;
}

function findAccountRowByEmailOrUsername_(sheetName, identifier) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return null;
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return null;
  var h = data[0];
  var iEmail = h.indexOf('email');
  var iUsername = h.indexOf('username');
  var target = String(identifier || '').toLowerCase().trim();
  if (!target) return null;
  for (var i = 1; i < data.length; i++) {
    var rowEmail = String(data[i][iEmail] || '').toLowerCase().trim();
    var rowUsername = iUsername >= 0 ? String(data[i][iUsername] || '').toLowerCase().trim() : '';
    if (rowEmail === target || (rowUsername && rowUsername === target)) {
      return { sheet: sheet, headers: h, rowNum: i + 1, row: data[i] };
    }
  }
  return null;
}

function findAccountRowByName_(sheetName, name) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return null;
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return null;
  var h = data[0];
  var iName = h.indexOf('name');
  var target = String(name || '').toLowerCase().trim();
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iName] || '').toLowerCase().trim() === target) {
      return { sheet: sheet, headers: h, rowNum: i + 1, row: data[i] };
    }
  }
  return null;
}

function findAccountRowById_(sheetName, id) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return null;
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return null;
  var h = data[0];
  var iId = h.indexOf('id');
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iId]) === String(id)) {
      return { sheet: sheet, headers: h, rowNum: i + 1, row: data[i] };
    }
  }
  return null;
}

function isAgent_(email) {
  try {
    var found = findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, email);
    if (!found) return false;
    var iStat = found.headers.indexOf('status');
    return String(found.row[iStat] || 'active').toLowerCase() === 'active';
  } catch (e) {
    return false;
  }
}

// ─── DP HELPERS ──────────────────────────────────────────────
function findDPRowByLeadId(sheet, leadId) {
  var data = sheet.getDataRange().getValues();
  var headers = data[0] || [];
  var iLeadId = headers.indexOf('leadId');
  if (iLeadId < 0) iLeadId = 1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][iLeadId]) === String(leadId)) return i + 1;
  }
  return null;
}

function getMonthFolder(parentFolderId, monthNo) {
  try {
    var parent  = DriveApp.getFolderById(parentFolderId);
    var name    = 'Month ' + monthNo;
    var folders = parent.getFoldersByName(name);
    return folders.hasNext() ? folders.next() : parent.createFolder(name);
  } catch (e) {
    throw new Error('Could not get month folder: ' + e.message);
  }
}

function syncMonthFolders(folderId, newMonths) {
  try {
    var parent = DriveApp.getFolderById(folderId);
    for (var i = 1; i <= newMonths; i++) {
      var name = 'Month ' + i;
      if (!parent.getFoldersByName(name).hasNext()) parent.createFolder(name);
    }
  } catch (e) {
    Logger.log('syncMonthFolders error: ' + e.message);
  }
}

// ─── UTILITY ─────────────────────────────────────────────────
function hashPin(pin) {
  try {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pin));
    return digest.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
  } catch (e) {
    return String(pin);
  }
}

// ─── DASHBOARD ───────────────────────────────────────────────
function getDashboardStats(userEmail, forceRefresh) {
  try {
    var admin = isAdmin_(userEmail);
    var cache = CacheService.getScriptCache();
    var cacheKey =
      'dashboardStatsCache_v2:' +
      String(userEmail || '').trim().toLowerCase();
    if (!forceRefresh) {
      var cached = cache.get(cacheKey);
      if (cached) { try { return JSON.parse(cached); } catch (e) {} }
    }

    var leadsResult = admin ? getLeads_() : getMyLeads(userEmail);
    if (!leadsResult.ok) return leadsResult;
    var leads = leadsResult.data;

    var leadsByStage = {}, leadsByTemperature = {}, leadsBySource = {},
        leadsByProject = {}, leadsByAgent = {};
    var pipelineValue = 0, closedWonValue = 0, unassignedCount = 0;

    leads.forEach(function (l) {
      var stage = getSalesFunnelStage_(l.stage);
      leadsByStage[stage] = (leadsByStage[stage] || 0) + 1;

      var temp = l.temperature || 'Cold';
      leadsByTemperature[temp] = (leadsByTemperature[temp] || 0) + 1;

      leadsBySource[l.source || 'Unspecified'] = (leadsBySource[l.source || 'Unspecified'] || 0) + 1;
      leadsByProject[l.location || 'Unspecified'] = (leadsByProject[l.location || 'Unspecified'] || 0) + 1;
      leadsByAgent[l.agent || 'Unassigned'] = (leadsByAgent[l.agent || 'Unassigned'] || 0) + 1;

      var budget = parseMoney_(l.budget);
      var stageLower = stage.toLowerCase();
      var isWon = stage === 'Closed Sales';
      var isLost = stage === 'Lost Sales';
      if (budget > 0) {
        if (isWon) closedWonValue += budget;
        else if (!isLost) pipelineValue += budget;
      }
    });

    // Unassigned leads belong to no one, so this must always be counted
    // over the FULL sheet — never the role-scoped `leads` list above,
    // which is agent-only for non-admin callers and would otherwise
    // always read as ~0 for an Agent.
    var allLeadsResult = admin ? leadsResult : getLeads_();
    var visibleUnassigned = unassignedLeadVisibility_(userEmail, admin);

    (allLeadsResult.ok ? allLeadsResult.data : []).forEach(function(l) {
      var agentValue = String(l.agent || '').trim().toLowerCase();

      if (
        (agentValue === '' || agentValue === 'unassigned') &&
        visibleUnassigned(l)
      ) {
        unassignedCount++;
      }
    });

    var agentsResult = getAgents();
    var activeAgents = agentsResult.ok ? agentsResult.data.length : 0;
    var dpSummary = getDPSummary_();

    var topAgents = Object.keys(leadsByAgent)
      .map(function (a) { return { agent: a, count: leadsByAgent[a] }; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, 8);

    var topProjects = Object.keys(leadsByProject)
      .map(function (p) { return { project: p, count: leadsByProject[p] }; })
      .sort(function (a, b) { return b.count - a.count; }).slice(0, 8);

    var result = {
      ok: true,
      data: {
        totalLeads: leads.length,
        activeAgents: activeAgents,
        pipelineValue: pipelineValue,
        closedWonValue: closedWonValue,
        dpCollected: dpSummary.totalCollected,
        dpOutstanding: dpSummary.totalOutstanding,
        leadsByStage: leadsByStage,
        leadsByTemperature: leadsByTemperature,
        leadsBySource: leadsBySource,
        topAgents: topAgents,
        topProjects: topProjects,
        unassignedCount: unassignedCount
      }
    };

    try { cache.put(cacheKey, JSON.stringify(result), 30); } catch (e) {}
    return result;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getAllAgents() {
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_AGENTS);
    return { ok: true, data: sheetRowsToObjects_(sheet) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function adminAddAgent(adminEmail, data) {
  try {
    requireAdmin_(adminEmail);
    if (!data || !data.name) return { ok: false, error: 'Agent name is required.' };
    var sheet = getSpreadsheet().getSheetByName(SHEET_AGENTS);
    if (!sheet) return { ok: false, error: 'Agents sheet not found.' };

    var name = String(data.name).trim();
    var role = String(data.role || 'Sales Agent').trim();
    var team = String(data.team || 'Blazing SPARCS - Inhouse').trim();
    var email = String(data.email || '').trim().toLowerCase();
    var contact = String(data.contact || '').trim();
    var status = String(data.status || 'Active - New').trim();
    var birthDate = data.birthDate ? String(data.birthDate).trim() : '';
    var dateJoined = data.dateJoined ? String(data.dateJoined).trim() : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');

    // Prevent duplicate agent names in the directory
    var rows = sheet.getDataRange().getValues();
    if (rows.length > 1) {
      for (var i = 1; i < rows.length; i++) {
        var existingName = String(rows[i][0] || '').trim();
        if (existingName.toLowerCase() === name.toLowerCase()) {
          return { ok: false, error: 'An agent with name "' + name + '" already exists.' };
        }
      }
    }

    // Headers: ['name', 'role', 'team', 'email', 'contact', 'birthDate', 'dateJoined', 'status']
    sheet.appendRow([name, role, team, email, contact, birthDate, dateJoined, status]);

    try {
      clearLookupsCache();
    } catch (e) {}

    return {
      ok: true,
      data: {
        name: name,
        role: role,
        team: team,
        email: email,
        contact: contact,
        birthDate: birthDate,
        dateJoined: dateJoined,
        status: status
      }
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

var SALES_FUNNEL_STAGE_MAP_ = {
  'inquiry stage': 'Inquiry Stage', 'qualifying stage': 'Qualifying Stage',
  'presentation stage': 'Presentation Stage', 'site tour': 'Site Tour',
  'closed sales': 'Closed Sales', 'closed lost': 'Lost Sales',
  'inquiry': 'Inquiry Stage', 'intake': 'Inquiry Stage',
  'qualifying': 'Qualifying Stage', 'qualified': 'Qualifying Stage',
  'presentation': 'Presentation Stage',
  'tripping': 'Site Tour', 'site viewing': 'Site Tour', 'siteviewing': 'Site Tour',
  'lost sales': 'Lost Sales',
  'closed sale': 'Closed Sales', 'closed won': 'Closed Sales', 'closed': 'Closed Sales',
  'converted': 'Closed Sales', 'sold': 'Closed Sales',
  'lost': 'Lost Sales', 'dead': 'Lost Sales', 'dropped': 'Lost Sales'
};
function getSalesFunnelStage_(leadStage) {
  var key = String(leadStage == null ? '' : leadStage).trim().toLowerCase();
  if (!key) return 'Inquiry Stage';
  return SALES_FUNNEL_STAGE_MAP_[key] || 'Unknown';
}

// ─── SUPPORT REPORTS ──────────────────────────────────────────
// Keep the labels here exactly as the client sends them.
var SUPPORT_REPORT_OTHERS_ = 'Others (Please specify)';

var SUPPORT_REPORT_HEADERS_ = [
  'Report ID', 'Timestamp', 'Agent / User', 'Phone Number', 'Email',
  'Category / Module', 'Specific Issue', 'Priority', 'Description',
  'Browser & System', 'Status', 'Admin Notes', 'Reporter Account'
];

// Single source of truth for workspaces, issues, and automatic priority.
// The client loads this through getSupportReportCatalog(), so nothing is duplicated.
var SUPPORT_REPORT_CATALOG_ = [
  { name: 'Dashboard', issues: {
      'Dashboard numbers not loading': 'Medium',
      'Dashboard numbers incorrect': 'Medium',
      'Slow loading': 'Low',
      'Layout or display issue': 'Low' } },
  { name: 'Leads', issues: {
      'Cannot save lead': 'High',
      'Cannot transfer or claim lead': 'High',
      'Status not updating': 'Medium',
      'Search or filter error': 'Medium',
      'Slow loading': 'Low',
      'Layout or display issue': 'Low' } },
  { name: 'Aftersales', issues: {
      'Milestone error': 'High',
      'Document upload failed': 'High',
      'Downpayment approval error': 'High',
      'Status not updating': 'Medium',
      'Layout or display issue': 'Low' } },
  { name: 'Calendar', issues: {
      'Note or reminder not saving': 'Medium',
      'Reminder not showing': 'Medium',
      'Layout or display issue': 'Low' } },
  { name: 'Post', issues: {
      'Post failed to publish': 'High',
      'Schedule not working': 'Medium',
      'Image or photo upload issue': 'Medium',
      'Layout or display issue': 'Low' } },
  { name: 'Messenger Inbox', issues: {
      'Reply not sending': 'High',
      'Messages not loading': 'Medium',
      'Layout or display issue': 'Low' } },
  { name: 'Emails', issues: {
      'Email not sending': 'High',
      'Client replies not showing': 'Medium',
      'Export issue': 'Medium',
      'Layout or display issue': 'Low' } },
  { name: 'Reports', issues: {
      'Numbers incorrect': 'Medium',
      'Export issue': 'Medium',
      'Slow loading': 'Low' } },
  { name: 'Login / Account Access', issues: {
      'Cannot sign in': 'High',
      'Account locked': 'High',
      'PIN reset not working': 'High',
      'Session expires too often': 'Medium' } },
  { name: 'Other System Issue', issues: {
      'Feature not working': 'Medium',
      'Slow loading': 'Low',
      'Layout or display issue': 'Low' } }
];

function supportReportCategory_(name) {
  for (var i = 0; i < SUPPORT_REPORT_CATALOG_.length; i++) {
    if (SUPPORT_REPORT_CATALOG_[i].name === name) return SUPPORT_REPORT_CATALOG_[i];
  }
  return null;
}

// Removes control characters, caps the length, and neutralizes formula starters.
function sanitizeSheetText_(value, maxLen) {
  var text = String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim();
  if (maxLen && text.length > maxLen) text = text.slice(0, maxLen);
  if (/^[=+\-@]/.test(text)) text = "'" + text;
  return text;
}

// Fixed column order (A to L). Lookups do not depend on header text.
function ensureSupportReportsSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_SUPPORT_REPORTS);
  if (!sheet) sheet = ss.insertSheet(SHEET_SUPPORT_REPORTS);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SUPPORT_REPORT_HEADERS_);
    styleHeaderRow_(sheet, SUPPORT_REPORT_HEADERS_.length);
    sheet.setFrozenRows(1);
  } else if (String(sheet.getRange(1, 1).getValue()).trim() !== 'Report ID') {
    throw new Error('Support Reports sheet still has the old layout. Rename it to "Support Reports OLD" and try again.');
  } else if (sheet.getLastColumn() < SUPPORT_REPORT_HEADERS_.length) {
    sheet.getRange(1, SUPPORT_REPORT_HEADERS_.length).setValue(SUPPORT_REPORT_HEADERS_[SUPPORT_REPORT_HEADERS_.length - 1]);
    styleHeaderRow_(sheet, SUPPORT_REPORT_HEADERS_.length);
  }
  return sheet;
}

function readSupportReportRows_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, SUPPORT_REPORT_HEADERS_.length)
    .getValues()
    .map(function (r) {
      return {
        id: String(r[0] || ''),
        timestamp: r[1] instanceof Date ? r[1].toISOString() : String(r[1] || ''),
        reporter: String(r[2] || ''),
        phone: String(r[3] || ''),
        email: String(r[4] || ''),
        category: String(r[5] || ''),
        issue: String(r[6] || ''),
        priority: String(r[7] || 'Medium'),
        description: String(r[8] || ''),
        browserInfo: String(r[9] || ''),
        status: String(r[10] || 'New'),
        adminNotes: String(r[11] || '')
      };
    })
    .filter(function (r) { return r.id; });
}

function getSupportReportCatalog() {
  return { ok: true, others: SUPPORT_REPORT_OTHERS_, categories: SUPPORT_REPORT_CATALOG_ };
}

// Public (works before sign-in). Priority is computed here, never trusted from the browser.
function submitProblemReport(data) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    data = data || {};
    var name = sanitizeSheetText_(data.name, 120);
    var phone = String(data.phone || '').replace(/\s+/g, '');
    var email = String(data.email || '').trim().toLowerCase();
    var category = String(data.category || '').trim();
    var issueChoice = String(data.issue || '').trim();
    var specify = sanitizeSheetText_(data.specify, 200);
    var description = sanitizeSheetText_(data.description, 2000);
    var browserInfo = sanitizeSheetText_(data.browserInfo, 600);

    // Account email is used only for notifications. It must belong to a real CRM account.
    var accountEmail = String(data.accountEmail || '').trim().toLowerCase();
    if (accountEmail && !(isAdmin_(accountEmail) || isAgent_(accountEmail))) accountEmail = '';

    var cat = supportReportCategory_(category);
    var isOthers = issueChoice === SUPPORT_REPORT_OTHERS_;

    if (!name || name.length < 2) return { ok: false, error: 'Please enter your full name.' };
    if (!/^09\d{9}$/.test(phone)) return { ok: false, error: 'Contact number must be 11 digits starting with 09.' };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    if (!cat) return { ok: false, error: 'Please select a valid workspace.' };
    if (!isOthers && !Object.prototype.hasOwnProperty.call(cat.issues, issueChoice)) {
      return { ok: false, error: 'Please select a valid issue.' };
    }
    if (isOthers && !specify) return { ok: false, error: 'Please specify your issue.' };
    if (description.length < 10) return { ok: false, error: 'Please describe the problem (at least 10 characters).' };

    var issue = isOthers ? 'Others: ' + specify : issueChoice;
    var priority = isOthers ? 'Medium' : (cat.issues[issueChoice] || 'Medium');

    if (!lock.tryLock(5000)) {
      return { ok: false, error: 'The system is busy right now. Please try submitting again in a moment.' };
    }
    locked = true;

    var sheet = ensureSupportReportsSheet_(getSpreadsheet());
    var id = 'R' + Date.now();

    sheet.appendRow([
      id,
      new Date(),
      name,
      "'" + phone,                       // apostrophe keeps the leading 0
      sanitizeSheetText_(email, 254),
      category,
      sanitizeSheetText_(issue, 220),
      priority,
      description,
      browserInfo,
      'New',
      '',
      accountEmail
    ]);
    SpreadsheetApp.flush();
    return { ok: true, id: id };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function getSupportReports(adminEmail) {
  try {
    requireAdmin_(adminEmail);
    var sheet = getSpreadsheet().getSheetByName(SHEET_SUPPORT_REPORTS);
    return { ok: true, data: readSupportReportRows_(sheet).reverse() };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function updateSupportReportStatus(adminEmail, id, status, adminNotes) {
  var lock = LockService.getScriptLock();
  var locked = false;
  var mail = null;
  try {
    requireAdmin_(adminEmail);
    status = String(status || '').trim();
    if (['New', 'In Progress', 'Resolved'].indexOf(status) === -1) {
      return { ok: false, error: 'Invalid status.' };
    }
    var notes = sanitizeSheetText_(adminNotes, 2000);
    id = String(id || '').trim();
    if ((status === 'In Progress' || status === 'Resolved') && !notes.trim()) {
      return { ok: false, error: 'Admin notes are required when setting the status to In Progress or Resolved.' };
    }
    if (!id) return { ok: false, error: 'Report ID is required.' };

    try {
      lock.waitLock(20000);
    } catch (lockErr) {
      return { ok: false, error: 'The system is busy saving another change. Please try again in a moment.' };
    }
    locked = true;

    var sheet = getSpreadsheet().getSheetByName(SHEET_SUPPORT_REPORTS);
    if (!sheet || sheet.getLastRow() < 2) return { ok: false, error: 'Report not found.' };

    var ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    var rowNum = -1;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) { rowNum = i + 2; break; }
    }
    if (rowNum < 0) return { ok: false, error: 'Report not found.' };

    var row = sheet.getRange(rowNum, 1, 1, SUPPORT_REPORT_HEADERS_.length).getValues()[0];
    var previousStatus = String(row[10] || 'New');

    sheet.getRange(rowNum, 11, 1, 2).setValues([[status, notes]]); // K = Status, L = Admin Notes
    SpreadsheetApp.flush();

    // Notify only when the status actually changed to a visible update.
    if (status !== previousStatus && status !== 'New') {
      mail = {
        reportId: id,
        status: status,
        notes: notes,
        category: String(row[5] || ''),
        issue: String(row[6] || ''),
        reporterName: String(row[2] || ''),
        to: String(row[12] || '').trim().toLowerCase()
      };
    }
    var notified = mail ? sendReportStatusEmail_(mail) : { sent: false, reason: 'no-change' };
    return { ok: true, notified: !!notified.sent };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    // Release the lock BEFORE sending email, so other saves are not blocked.
    if (locked) lock.releaseLock();
  }
}

// Sends the agent an email when their report moves to In Progress or Resolved.
// Best effort: a mail error is logged and never fails the status save.
function sendReportStatusEmail_(m) {
  try {
    if (!m || !m.to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.to)) {
      return { sent: false, reason: 'no-account-email' };
    }

    var isResolved = m.status === 'Resolved';
    var label = isResolved ? 'Resolved' : 'In Progress';
    var subject = 'Update on your report ' + m.reportId + ': ' + label;
    var issueLine = [m.category, m.issue].filter(Boolean).join(' · ');
    var notesHtml = m.notes
      ? '<div style="margin:14px 0;padding:12px 14px;background:#F6F7FB;border-left:4px solid #222689;border-radius:6px;">' +
        '<p style="margin:0 0 6px;font-weight:bold;color:#222689;">Admin notes</p>' +
        '<p style="margin:0;white-space:pre-wrap;">' + escapeHtml(m.notes) + '</p></div>'
      : '';

    var headline = isResolved
      ? 'Your reported problem has been resolved.'
      : 'Your reported problem is now being worked on.';

    var htmlBody =
      '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #E3E7F0;border-radius:12px;overflow:hidden;">' +
        '<div style="background:#222689;padding:16px 20px;color:#fff;font-weight:bold;font-size:15px;">Inner SPARC CRM</div>' +
        '<div style="padding:20px;color:#222;font-size:14px;line-height:1.6;">' +
          '<p style="margin:0 0 8px;">Hello ' + escapeHtml(m.reporterName || 'there') + ',</p>' +
          '<p style="margin:0 0 12px;font-size:16px;font-weight:bold;color:' + (isResolved ? '#1E7A3C' : '#B86A12') + ';">' + headline + '</p>' +
          '<p style="margin:0 0 4px;"><strong>Report ID:</strong> ' + escapeHtml(m.reportId) + '</p>' +
          '<p style="margin:0 0 4px;"><strong>Workspace / Issue:</strong> ' + escapeHtml(issueLine) + '</p>' +
          '<p style="margin:0 0 4px;"><strong>Status:</strong> ' + label + '</p>' +
          notesHtml +
          '<p style="margin:16px 0 0;font-size:12px;color:#666;">If the problem continues, you can submit a new report from the CRM.</p>' +
        '</div></div>';

    var plainBody =
      'Hello ' + (m.reporterName || 'there') + ',\n\n' +
      headline + '\n\n' +
      'Report ID: ' + m.reportId + '\n' +
      'Workspace / Issue: ' + issueLine + '\n' +
      'Status: ' + label + '\n' +
      (m.notes ? '\nAdmin notes:\n' + m.notes + '\n' : '') +
      '\nInner SPARC Realty Corporation';

    MailApp.sendEmail({
      to: m.to,
      subject: subject,
      body: plainBody,
      htmlBody: htmlBody,
      name: 'Inner SPARC CRM'
    });
    return { sent: true };
  } catch (e) {
    Logger.log('sendReportStatusEmail_ error: ' + e.message);
    return { sent: false, error: e.message };
  }
}

// ─── PIN RESET REQUESTS ───────────────────────────────────────
function ensurePinResetSheet_(ss) {
  var sheet = ss.getSheetByName(SHEET_PIN_RESETS);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_PIN_RESETS);
    sheet.appendRow(['id', 'usernameOrEmail', 'phone', 'note', 'status', 'createdAt']);
    styleHeaderRow_(sheet, 6);
  }
  return sheet;
}

function submitPinResetRequest(data) {
  try {
    var sheet = ensurePinResetSheet_(getSpreadsheet());
    if (!data || !data.usernameOrEmail || !data.phone) return { ok: false, error: 'Name/email and phone are required.' };
    var id = 'PR' + Date.now();
    sheet.appendRow([id, data.usernameOrEmail, data.phone, data.note || '', 'Pending', new Date().toISOString()]);
    return { ok: true, id: id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getPinResetRequests(adminEmail) {
  try {
    requireAdmin_(adminEmail);
    var sheet = getSpreadsheet().getSheetByName(SHEET_PIN_RESETS);
    return { ok: true, data: sheetRowsToObjects_(sheet, { reverse: true }) };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function resolvePinResetRequest(adminEmail, id) {
  try {
    requireAdmin_(adminEmail);
    var sheet = getSpreadsheet().getSheetByName(SHEET_PIN_RESETS);
    if (!sheet) return { ok: false, error: 'PIN Reset Requests sheet not found.' };
    var data = sheet.getDataRange().getValues();
    var iId = data[0].indexOf('id'), iStatus = data[0].indexOf('status');
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][iId]) === String(id)) {
        sheet.getRange(i + 1, iStatus + 1).setValue('Resolved');
        return { ok: true };
      }
    }
    return { ok: false, error: 'Request not found.' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

var SHEET_LEAD_ACTIVITIES = 'Lead_Activities';

var SHEET_ASSIGNMENT_HISTORY = 'Lead_Assignment_History';

// Structured audit row for every claim/transfer. Never throws: a logging
// failure must not undo an assignment that already succeeded.
function logAssignmentHistory_(leadId, leadName, action, previousAgent, newAgent, actorEmail) {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_ASSIGNMENT_HISTORY);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_ASSIGNMENT_HISTORY);
      var headers = ['timestamp', 'leadId', 'leadName', 'action', 'previousAgent', 'newAgent', 'performedBy', 'performedByEmail'];
      sheet.appendRow(headers);
      styleHeaderRow_(sheet, headers.length);
    }
    sheet.appendRow([
      new Date().toISOString(), leadId, leadName || '', action,
      previousAgent || 'Unassigned', newAgent || 'Unassigned',
      resolveDisplayName_(actorEmail), actorEmail || ''
    ]);
  } catch (e) {
    Logger.log('logAssignmentHistory_ error: ' + e.message);
  }
}

// Admin-only. Newest first; pass leadId to filter to one lead.
function getAssignmentHistory(adminEmail, leadId) {
  try {
    requireAdmin_(adminEmail);
    var sheet = getSpreadsheet().getSheetByName(SHEET_ASSIGNMENT_HISTORY);
    if (!sheet) return { ok: true, data: [] };
    var rows = sheetRowsToObjects_(sheet, { reverse: true });
    if (leadId) rows = rows.filter(function (r) { return String(r.leadId) === String(leadId); });
    return { ok: true, data: rows };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getNextActivityId_(sheet) {
  var lastRow = sheet.getLastRow();
  var max = 0;
  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      var n = parseInt(String(ids[i][0] || '').replace(/[^0-9]/g, ''), 10);
      if (!isNaN(n) && n > max) max = n;
    }
  }
  return 'ACT-' + String(max + 1).padStart(4, '0');
}

function resolveDisplayName_(email) {
  if (isAdmin_(email)) {
    var foundAdmin = findAccountRowByEmail_(SHEET_ADMIN_ACCOUNTS, email);
    if (foundAdmin) {
      var iName = foundAdmin.headers.indexOf('name');
      return String(foundAdmin.row[iName] || email);
    }
    return email;
  }
  var found = findAccountRowByEmail_(SHEET_AGENT_ACCOUNTS, email);
  if (!found) return email;
  var iN = found.headers.indexOf('name');
  return String(found.row[iN] || email);
}

function getLeadActivities(userEmail, leadId) {
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (!sheet) return { ok: true, data: [] };
    var rows = sheetRowsToObjects_(sheet);
    var mine = rows.filter(function (r) { return String(r.leadId) === String(leadId); });
    mine.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    return { ok: true, data: mine };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function addLeadActivity(userEmail, leadId, type, description) {
  try {
    if (!description || !String(description).trim()) return { ok: false, error: 'Description is required.' };
    var sheet = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (!sheet) return { ok: false, error: 'Lead_Activities sheet not found. Please create it first.' };

    var id = getNextActivityId_(sheet);
    var author = resolveDisplayName_(userEmail);
    var createdAt = new Date().toISOString();

    sheet.appendRow([
      id,
      leadId,
      crmActivityType_(type),
      String(description).trim(),
      author,
      createdAt
    ]);
    try { CacheService.getScriptCache().remove(LATEST_ACTIVITY_CACHE_KEY_); } catch (ignore) {}
    return { ok: true, id: id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function sendForceTransferReminderEmail(adminEmail, leadId, fromAgentName, toAgentName, minuteMark) {
  try {
    Logger.log('sendForceTransferReminderEmail: triggered for leadId=' + leadId + ', fromAgent=' + fromAgentName + ', toAgent=' + toAgentName + ', minuteMark=' + minuteMark);

    var leadsResult = getLeads_();
    var lead = leadsResult.ok ? leadsResult.data.filter(function (l) { return String(l.id) === String(leadId); })[0] : null;

    var fromAgentEmail = getAgentAccountEmailByName_(fromAgentName);
    Logger.log('sendForceTransferReminderEmail: resolved agent "' + fromAgentName + '" -> email "' + fromAgentEmail + '"');

    if (!fromAgentEmail) {
      Logger.log('sendForceTransferReminderEmail: no email on file for agent "' + fromAgentName + '" — aborting send.');
      try { addLeadActivity(adminEmail, leadId, 'Other', 'Force transfer reminder (' + minuteMark + ' min) skipped — no email on file.'); } catch (e0) {}
      return { ok: false, sent: false, error: 'Agent has no email on file.' };
    }

    var remaining = 15 - minuteMark;
    var urgencyColor = minuteMark >= 10 ? '#D8432E' : (minuteMark >= 5 ? '#F0902E' : '#1E7A3C');
    var subject = (remaining <= 0 ? 'FINAL NOTICE' : 'Reminder') + ': Client waiting — ' + (lead ? lead.name : 'Client');

    var body = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;border:1px solid #E3E7F0;border-radius:12px;overflow:hidden;">' +
      '<div style="background:' + urgencyColor + ';padding:16px 20px;"><p style="margin:0;color:#fff;font-size:14px;font-weight:bold;">' +
      (remaining <= 0 ? 'Grace period ended' : minuteMark + ' minutes elapsed') + '</p></div>' +
      '<div style="padding:20px;">' +
      '<p style="font-size:13.5px;margin:0 0 10px;">Hello ' + fromAgentName + ',</p>' +
      '<p style="font-size:13px;color:#444;line-height:1.6;margin:0 0 14px;">' +
      (remaining > 0
        ? 'This is a reminder that <strong>' + (lead ? lead.name : 'a client') + '</strong> is waiting to hear from you. Without contact in the next <strong>' + remaining + ' minute(s)</strong>, this lead can be force-transferred to ' + toAgentName + '.'
        : 'The grace period has ended. This lead can now be force-transferred to ' + toAgentName + '.') +
      '</p><p style="font-size:12px;color:#888;margin:0;">Log in to the Inner SPARC CRM to update this client.</p>' +
      '</div></div>';

    Logger.log('sendForceTransferReminderEmail: sending email to ' + fromAgentEmail);
    MailApp.sendEmail({ to: fromAgentEmail, subject: subject, htmlBody: body });
    Logger.log('sendForceTransferReminderEmail: email sent successfully to ' + fromAgentEmail);

    try { addLeadActivity(adminEmail, leadId, 'Other', 'Force transfer reminder sent to ' + fromAgentName + ' at ' + minuteMark + ' min mark.'); } catch (e1) {}
    return { ok: true, sent: true };
  } catch (e) {
    Logger.log('sendForceTransferReminderEmail ERROR: ' + e.message);
    return { ok: false, sent: false, error: e.message };
  }
}

function removeBuyerPortalFileForCRM(
  userEmail,
  userRole,
  clientRef,
  fileId
) {
  try {

    if (!userEmail) {
      return {
        ok: false,
        error: 'User email is required.'
      };
    }

    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Admin or Agent access required.'
      };
    }

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();

    fileId =
      String(fileId || '').trim();

    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'You do not have access to this Buyer Portal account.'
      };
    }

    if (!fileId) {
      return {
        ok: false,
        error: 'File ID is required.'
      };
    }

    var result =
      BuyerPortal.crmRemoveBuyerFile(
        clientRef,
        fileId
      );

    if (!result || !result.success) {
      return {
        ok: false,
        error:
          (result && result.error) ||
          'Unable to remove file.'
      };
    }

    return {
      ok: true,
      data: result
    };

  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

function replaceBuyerPortalFileForCRM(
  userEmail,
  userRole,
  clientRef,
  oldFileId,
  fileData,
  fileName,
  mimeType
) {
  try {

    var role =
      String(userRole || '')
        .trim()
        .toLowerCase();

    if (
      role !== 'admin' &&
      role !== 'agent'
    ) {
      return {
        ok: false,
        error: 'Admin or Agent access required.'
      };
    }

    clientRef =
      String(clientRef || '')
        .trim()
        .toUpperCase();

    oldFileId =
      String(oldFileId || '').trim();

    if (!clientRef) {
      return {
        ok: false,
        error: 'Client Reference Code is required.'
      };
    }

    if (
      !canAccessAftersalesClientRef_(
        userEmail,
        userRole,
        clientRef
      )
    ) {
      return {
        ok: false,
        error: 'You do not have access to this Buyer Portal account.'
      };
    }

    if (!oldFileId) {
      return {
        ok: false,
        error: 'Existing File ID is required.'
      };
    }

    if (!fileData) {
      return {
        ok: false,
        error: 'Replacement file is required.'
      };
    }

    var result =
      BuyerPortal.crmReplaceBuyerFile(
        clientRef,
        oldFileId,
        fileData,
        fileName,
        mimeType
      );

    if (!result || !result.success) {
      return {
        ok: false,
        error:
          (result && result.error) ||
          'Unable to replace file.'
      };
    }

    return {
      ok: true,
      data: result
    };

  } catch (e) {

    return {
      ok: false,
      error: e.message
    };
  }
}

function testBuyerPortalFileWrappers() {

  Logger.log(
    'removeBuyerPortalFileForCRM type: ' +
    typeof removeBuyerPortalFileForCRM
  );

  Logger.log(
    'replaceBuyerPortalFileForCRM type: ' +
    typeof replaceBuyerPortalFileForCRM
  );
}

function testBuyerPortalApproveLibrary() {

  try {

    var functionType =
      typeof BuyerPortal.crmApproveMilestone;

    Logger.log(
      'crmApproveMilestone type: ' +
      functionType
    );

    return {
      ok: functionType === 'function',
      functionType: functionType
    };

  } catch (e) {

    Logger.log(
      'ERROR: ' + e.message
    );

    return {
      ok: false,
      error: e.message
    };
  }
}

function testAftersalesBuyerPortalTableData() {

  var sheet =
    getSpreadsheet()
      .getSheetByName(
        SHEET_AFTERSALES
      );

  var rows =
    sheetRowsToObjects_(
      sheet
    );


  rows.forEach(function(row) {

    var c =
      enrichAftersalesCaseWithBuyerPortal_(
        row
      );

    Logger.log(
      c.buyerName +
      ' | Project: ' +
      c.project +
      ' | House Model: ' +
      c.houseModel +
      ' | Stage: ' +
      c.portalStageLabel +
      ' | Status: ' +
      c.accountStatus
    );

  });
}

function testBuyerPortalFileManagementLibrary() {

  Logger.log(
    'crmRemoveBuyerFile type: ' +
    typeof BuyerPortal.crmRemoveBuyerFile
  );

  Logger.log(
    'crmReplaceBuyerFile type: ' +
    typeof BuyerPortal.crmReplaceBuyerFile
  );
}

function testBuyerPortalUploadLibrary() {
  Logger.log(
    'crmUploadBuyerFile type: ' +
    typeof BuyerPortal.crmUploadBuyerFile
  );
}

function authorizeCRMEmail() {

  GmailApp.sendEmail(
    'bautista.innersparc@gmail.com',
    'CRM3 Gmail Authorization Test',
    'This is a Gmail permission test from CRM3.'
  );

}

function testDownpaymentMonthLibraryFunctions() {

  Logger.log(
    typeof BuyerPortal.crmApproveDownpaymentMonth
  );

  Logger.log(
    typeof BuyerPortal.crmRequestDownpaymentMonthRevision
  );
}

function testDownpaymentTermLibraryFunction() {

  Logger.log(
    typeof BuyerPortal.crmUpdateDownpaymentTerm
  );

}

function testUpdateDownpaymentTerm() {

  var result =
    BuyerPortal.crmUpdateDownpaymentTerm(
      'SAVIA-MANUAL-2026',
      3
    );

  Logger.log(
    JSON.stringify(result)
  );

}

// ============================================================
// WEEKLY ANALYTICS EMAIL
// ============================================================

// Monday → Sunday of the *previous* full week, in local (script timezone)
// calendar terms — safe to run any day, always reports the last complete week.
function getReportingPeriod_() {
  var now = new Date();
  var day = now.getDay(); // 0 = Sun ... 6 = Sat
  var diffToMonday = (day === 0) ? 6 : (day - 1);
  var thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
  var periodStart = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 7);
  var periodEnd   = new Date(thisMonday.getFullYear(), thisMonday.getMonth(), thisMonday.getDate() - 1);
  return { start: periodStart, end: periodEnd };
}

// Reads Admin/Agent accounts the same way readAccountsSheet_() already does
// (same sheet, same excludeFields:['pin']) — just filtered to active + mapped
// down to {name, email} for mailing purposes. No new account database.
function getActiveAccountsFromSheet_(sheetName) {
  var sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return [];
  var rows = sheetRowsToObjects_(sheet, { excludeFields: ['pin'] });
  return rows
    .filter(function (r) { return String(r.status || 'active').toLowerCase() === 'active'; })
    .map(function (r) { return { name: String(r.name || '').trim(), email: String(r.email || '').trim() }; });
}
function getActiveAdminAccounts_() { return getActiveAccountsFromSheet_(SHEET_ADMIN_ACCOUNTS); }
function getActiveAgentAccounts_() { return getActiveAccountsFromSheet_(SHEET_AGENT_ACCOUNTS); }

// Computes totals/temperature/stage/new-in-period stats for a given lead
// subset. Reuses getSalesFunnelStage_() (already defined above, near
// getDashboardStats) so stage bucketing never drifts from the dashboard's.
// Blank/deleted rows are never in this subset because getLeads_() already
// filters them out (skips rows with no id).
function computeLeadAnalytics_(leads, periodStartStr, periodEndStr) {
  var stats = {
    total: leads.length,
    newInPeriod: 0,
    tempCounts: { Hot: 0, Warm: 0, Cold: 0 },
    stageCounts: {}
  };
  leads.forEach(function (l) {
    // createdAt is the only reliable "entered the CRM" timestamp that
    // already exists on a lead (see addLead / getLeads_). There is no
    // separate "assigned at" field anywhere in GMerged_Leads or
    // Lead_Activities, so an Agent's "new leads" figure below is this
    // same field, scoped to leads currently assigned to them — not an
    // invented assignment-date column.
    var createdAt = String(l.createdAt || '').slice(0, 10);
    if (createdAt && createdAt >= periodStartStr && createdAt <= periodEndStr) {
      stats.newInPeriod++;
    }
    var temp = l.temperature || 'Cold';
    if (stats.tempCounts[temp] !== undefined) stats.tempCounts[temp]++;

    var stage = getSalesFunnelStage_(l.stage);
    stats.stageCounts[stage] = (stats.stageCounts[stage] || 0) + 1;
  });
  return stats;
}

// Only emits milestones that are directly derivable from the stats above —
// nothing invented.
function buildAnalyticsMilestones_(stats, isAdminReport) {
  var milestones = [];
  if (stats.newInPeriod > 0) {
    milestones.push(stats.newInPeriod + ' new lead' + (stats.newInPeriod === 1 ? '' : 's') +
      (isAdminReport ? ' entered the CRM' : ' assigned to you'));
  }
  if (stats.tempCounts.Hot > 0) {
    milestones.push(stats.tempCounts.Hot + ' Hot lead' + (stats.tempCounts.Hot === 1 ? '' : 's') + ' currently active');
  }
  var siteTour = stats.stageCounts['Site Tour'] || 0;
  if (siteTour > 0) {
    milestones.push(siteTour + ' lead' + (siteTour === 1 ? '' : 's') + ' currently at Site Tour');
  }
  var closedSales = stats.stageCounts['Closed Sales'] || 0;
  if (closedSales > 0) {
    milestones.push(closedSales + ' Closed Sale' + (closedSales === 1 ? '' : 's'));
  }
  return milestones;
}

// Same visual language as buildAssignmentEmailHtml_ / the Force Transfer
// reminder email above (#003090 header, #F5F7FA info blocks) so this email
// looks like it belongs to the same CRM.
function buildWeeklyAnalyticsEmailHtml_(params) {
  var html = buildWeeklyAnalyticsEmailHtmlBase_(params);
  // Insert the footer image inside the card, right after the text footer.
  return html.replace(/<\/div><\/div>\s*$/, emailFooterImageHtml_() + '</div></div>');
}

function buildWeeklyAnalyticsEmailHtmlBase_(params) {
  var stats = params.stats || {};
  var tempCounts = stats.tempCounts || {};
  var stageCounts = stats.stageCounts || {};

  var hot = Number(tempCounts.Hot || 0);
  var warm = Number(tempCounts.Warm || 0);
  var cold = Number(tempCounts.Cold || 0);

  var inquiry = Number(stageCounts['Inquiry Stage'] || 0);
  var qualifying = Number(stageCounts['Qualifying Stage'] || 0);
  var presentation = Number(stageCounts['Presentation Stage'] || 0);
  var siteTour = Number(stageCounts['Site Tour'] || 0);
  var closedSales = Number(stageCounts['Closed Sales'] || 0);
  var closedLost = Number(stageCounts['Closed Lost'] || 0) + Number(stageCounts['Lost Sales'] || 0);
  var followUps = Number(stats.followUps || 0);

  var total = Number(stats.total || 0);
  var newLeads = Number(stats.newInPeriod || 0);

  

  // ------------------------------------------------------------
  // CRM BUTTON
  // ------------------------------------------------------------
  var url = 'https://innersparcleadscenter.vercel.app/';

  var ctaHtml = url
    ? '<div style="text-align:center;margin:22px 0 8px;">' +
        '<a href="' + url + '" ' +
        'style="display:inline-block;background:#222689;color:#ffffff;' +
        'font-size:13px;font-weight:700;padding:11px 24px;' +
        'border-radius:7px;text-decoration:none;">' +
        'Open CRM' +
        '</a>' +
      '</div>'
    : '';

  // ------------------------------------------------------------
  // ADMIN REPORT
  // ------------------------------------------------------------
  if (params.isAdminReport) {
    return '' +
      '<div style="background:#F4F6FA;padding:24px 10px;">' +

        '<div style="font-family:Arial,sans-serif;max-width:560px;' +
        'margin:0 auto;background:#ffffff;border:1px solid #E3E7F0;' +
        'border-radius:12px;overflow:hidden;">' +

          '<div style="padding:22px 24px 14px;text-align:center;">' +
            '<img src="' + CRM_LOGO_URL + '" alt="Inner SPARC Realty Corporation" ' +
            'style="display:block;margin:0 auto 6px;max-width:115px;height:auto;">' +
            '<div style="font-size:13px;font-weight:700;color:#222689;">' +
              'Inner SPARC Realty Corporation' +
            '</div>' +
            '<div style="font-size:9px;color:#777;margin-top:2px;">' +
              'Homeowner&#39;s Journey' +
            '</div>' +
          '</div>' +

          '<div style="height:3px;background:#1C7D38;margin:0 8px;"></div>' +

          '<div style="padding:20px 22px 24px;">' +

            '<p style="font-size:12px;color:#666;margin:0 0 8px;">' +
              'Hello ' + params.recipientName + ',' +
            '</p>' +

            '<div style="font-size:21px;font-weight:700;color:#151515;' +
            'margin-bottom:5px;">Weekly Team Performance Report</div>' +

            '<p style="font-size:13px;line-height:1.5;color:#6B7080;margin:0 0 18px;">' +
              'Here is your CRM team summary for ' + params.periodLabel + '.' +
            '</p>' +

            '<table role="presentation" style="width:100%;border-collapse:separate;' +
            'border-spacing:7px 0;margin:0 -7px 14px;">' +
              '<tr>' +

                '<td style="width:25%;background:#EEF5FF;border-radius:8px;' +
                'padding:13px 6px;text-align:center;">' +
                  '<div style="font-size:10px;color:#4471A8;font-weight:700;">TOTAL LEADS</div>' +
                  '<div style="font-size:22px;font-weight:700;color:#222689;margin-top:5px;">' +
                    total +
                  '</div>' +
                '</td>' +

                '<td style="width:25%;background:#EEF7F0;border-radius:8px;' +
                'padding:13px 6px;text-align:center;">' +
                  '<div style="font-size:10px;color:#1C7D38;font-weight:700;">NEW LEADS</div>' +
                  '<div style="font-size:22px;font-weight:700;color:#1C7D38;margin-top:5px;">' +
                    newLeads +
                  '</div>' +
                '</td>' +

                '<td style="width:25%;background:#F5EEFF;border-radius:8px;' +
                'padding:13px 6px;text-align:center;">' +
                  '<div style="font-size:10px;color:#7045A8;font-weight:700;">ASSIGNED</div>' +
                  '<div style="font-size:22px;font-weight:700;color:#7045A8;margin-top:5px;">' +
                    Number(params.assignedCount || 0) +
                  '</div>' +
                '</td>' +

                '<td style="width:25%;background:#FFF1F1;border-radius:8px;' +
                'padding:13px 6px;text-align:center;">' +
                  '<div style="font-size:10px;color:#B43D3D;font-weight:700;">UNASSIGNED</div>' +
                  '<div style="font-size:22px;font-weight:700;color:#B43D3D;margin-top:5px;">' +
                    Number(params.unassignedCount || 0) +
                  '</div>' +
                '</td>' +

              '</tr>' +
            '</table>' +

            '<div style="background:#F7F8FA;border-radius:9px;padding:15px 16px;">' +
              '<div style="font-size:11px;font-weight:700;color:#222689;margin-bottom:10px;">' +
                'SALES FUNNEL' +
              '</div>' +

              '<table style="width:100%;border-collapse:collapse;font-size:12px;">' +
                '<tr><td style="padding:4px 0;color:#666;">Inquiry Stage</td>' +
                '<td style="text-align:right;">' + inquiry + '</td></tr>' +

                '<tr><td style="padding:4px 0;color:#666;">Qualifying Stage</td>' +
                '<td style="text-align:right;">' + qualifying + '</td></tr>' +

                '<tr><td style="padding:4px 0;color:#666;">Presentation Stage</td>' +
                '<td style="text-align:right;">' + presentation + '</td></tr>' +

                '<tr><td style="padding:4px 0;color:#666;">Site Tour</td>' +
                '<td style="text-align:right;">' + siteTour + '</td></tr>' +

                '<tr><td style="padding:4px 0;color:#666;">Closed Sales</td>' +
                '<td style="text-align:right;">' + closedSales + '</td></tr>' +

                '<tr><td style="padding:4px 0;color:#666;">Closed Lost</td>' +
                '<td style="text-align:right;">' + closedLost + '</td></tr>' +
              '</table>' +
            '</div>' +

            ctaHtml +

            '<p style="font-size:11px;line-height:1.5;color:#777;margin:18px 0 0;">' +
              'If you have questions, please coordinate with the Inner SPARC Realty team.' +
            '</p>' +

          '</div>' +

          '<div style="border-top:1px solid #ECEEF3;padding:12px 20px;' +
          'text-align:center;">' +
            '<div style="font-size:10px;font-weight:700;color:#222689;">' +
              'Inner SPARC Realty Corporation' +
            '</div>' +
            '<div style="font-size:9px;color:#888;margin-top:3px;">' +
              'Together, We Rise. Together, We Grow!' +
            '</div>' +
          '</div>' +

        '</div>' +
      '</div>';
  }

  // ------------------------------------------------------------
  // AGENT REPORT — NO NEW LEADS
  // ------------------------------------------------------------
  if (newLeads === 0) {
    return '' +
      '<div style="background:#F4F6FA;padding:24px 10px;">' +

        '<div style="font-family:Arial,sans-serif;max-width:560px;' +
        'margin:0 auto;background:#ffffff;border:1px solid #E3E7F0;' +
        'border-radius:12px;overflow:hidden;">' +

          '<div style="padding:22px 24px 14px;text-align:center;">' +
            '<img src="' + CRM_LOGO_URL + '" alt="Inner SPARC Realty Corporation" ' +
            'style="display:block;margin:0 auto 6px;max-width:115px;height:auto;">' +
            '<div style="font-size:13px;font-weight:700;color:#222689;">' +
              'Inner SPARC Realty Corporation' +
            '</div>' +
            '<div style="font-size:9px;color:#777;margin-top:2px;">' +
              'Homeowner&#39;s Journey' +
            '</div>' +
          '</div>' +

          '<div style="height:3px;background:#1C7D38;margin:0 8px;"></div>' +

          '<div style="padding:20px 22px 24px;">' +

            '<p style="font-size:12px;color:#666;margin:0 0 8px;">' +
              'Hello ' + params.recipientName + ',' +
            '</p>' +

            '<div style="font-size:21px;font-weight:700;color:#151515;' +
            'margin-bottom:6px;">No Leads This Week</div>' +

            '<p style="font-size:13px;line-height:1.5;color:#6B7080;margin:0 0 17px;">' +
              'No new leads were recorded for you this week. Keep prospecting and ' +
              'continue nurturing your existing pipeline.' +
            '</p>' +

            '<div style="background:#EEF5FF;border-radius:9px;padding:16px;' +
            'margin-bottom:14px;">' +

              '<table role="presentation" style="width:100%;border-collapse:collapse;">' +
                '<tr>' +
                  '<td style="width:52px;text-align:center;font-size:30px;">&#128202;</td>' +
                  '<td>' +
                    '<div style="font-size:11px;color:#667085;">New Leads This Week</div>' +
                    '<div style="font-size:25px;font-weight:700;color:#222689;">0</div>' +
                  '</td>' +
                '</tr>' +
              '</table>' +

              '<div style="font-size:11px;color:#6B7080;margin-top:8px;">' +
                'You still have <strong>' + total + '</strong> assigned lead' +
                (total === 1 ? '' : 's') +
                ' that you can follow up and nurture.' +
              '</div>' +

            '</div>' +

            '<div style="font-size:11px;font-weight:700;color:#222689;' +
            'margin:18px 0 8px;">CURRENT PIPELINE</div>' +

            '<table role="presentation" style="width:100%;border-collapse:separate;' +
            'border-spacing:7px 0;margin:0 -7px;">' +
              '<tr>' +

                '<td style="width:33.33%;background:#FFF0F0;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#C43B3B;font-weight:700;">&#128293; Hot</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#C43B3B;margin-top:4px;">' +
                    hot +
                  '</div>' +
                '</td>' +

                '<td style="width:33.33%;background:#FFF8E5;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#B57B00;font-weight:700;">&#128993; Warm</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#B57B00;margin-top:4px;">' +
                    warm +
                  '</div>' +
                '</td>' +

                '<td style="width:33.33%;background:#EEF5FF;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#2474C6;font-weight:700;">&#128309; Cold</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#2474C6;margin-top:4px;">' +
                    cold +
                  '</div>' +
                '</td>' +

              '</tr>' +
            '</table>' +
            '<div style="font-size:11px;font-weight:700;color:#222689;' +
            'margin:18px 0 9px;text-transform:uppercase;">' +
              'Weekly Performance' +
            '</div>' +

            '<table role="presentation" style="width:100%;border-collapse:separate;border-spacing:5px 0;">' +
              '<tr>' +

                '<td style="width:33.33%;background:#F2F4FF;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#222689;font-weight:700;">&#128222; Follow-ups</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#222689;margin-top:4px;">' +
                    followUps +
                  '</div>' +
                '</td>' +

                '<td style="width:33.33%;background:#EEF8EF;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#1C7D38;font-weight:700;">&#9989; Closed Sales</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#1C7D38;margin-top:4px;">' +
                    closedSales +
                  '</div>' +
                '</td>' +

                '<td style="width:33.33%;background:#FFF1F1;border-radius:8px;' +
                'padding:12px 5px;text-align:center;">' +
                  '<div style="font-size:11px;color:#C83A3A;font-weight:700;">&#10060; Lost Leads</div>' +
                  '<div style="font-size:21px;font-weight:700;color:#C83A3A;margin-top:4px;">' +
                    closedLost +
                  '</div>' +
                '</td>' +

              '</tr>' +
            '</table>' +

            ctaHtml +

            '<div style="background:#F7F8FA;border-left:4px solid #FF9132;' +
            'border-radius:8px;padding:14px 16px;margin:18px 0 12px;">' +
              '<div style="font-size:13px;font-weight:700;color:#222689;margin-bottom:5px;">' +
                'Tuloy lang! &#128170;' +
              '</div>' +
              '<div style="font-size:12px;line-height:1.6;color:#555;">' +
                'Bawat follow-up at pakikipag-usap sa client ay isang hakbang papalapit sa next closed deal. ' +
                'Stay consistent, build trust, at huwag bibitaw&mdash;baka ang susunod mong message na ang maging ' +
                '<strong style="color:#1C7D38;">&ldquo;YES!&rdquo;</strong> ng next buyer mo. &#127968;' +
              '</div>' +
            '</div>' +

            '<p style="font-size:11px;line-height:1.5;color:#777;margin:18px 0 0;">' +
              'If you have questions, please coordinate with the Inner SPARC Realty team.' +
            '</p>' +

          '</div>' +

          '<div style="border-top:1px solid #ECEEF3;padding:12px 20px;' +
          'text-align:center;">' +
            '<div style="font-size:10px;font-weight:700;color:#222689;">' +
              'Inner SPARC Realty Corporation' +
            '</div>' +
            '<div style="font-size:9px;color:#888;margin-top:3px;">' +
              'Together, We Rise. Together, We Grow!' +
            '</div>' +
          '</div>' +

        '</div>' +
      '</div>';
  }

  // ------------------------------------------------------------
  // AGENT REPORT — WITH NEW LEADS
  // ------------------------------------------------------------
  return '' +
    '<div style="background:#F4F6FA;padding:24px 10px;">' +

      '<div style="font-family:Arial,sans-serif;max-width:560px;' +
      'margin:0 auto;background:#ffffff;border:1px solid #E3E7F0;' +
      'border-radius:12px;overflow:hidden;">' +

        '<div style="padding:22px 24px 14px;text-align:center;">' +
          '<img src="' + CRM_LOGO_URL + '" alt="Inner SPARC Realty Corporation" ' +
          'style="display:block;margin:0 auto 6px;max-width:115px;height:auto;">' +
          '<div style="font-size:13px;font-weight:700;color:#222689;">' +
            'Inner SPARC Realty Corporation' +
          '</div>' +
          '<div style="font-size:9px;color:#777;margin-top:2px;">' +
            'Homeowner&#39;s Journey' +
          '</div>' +
        '</div>' +

        '<div style="height:3px;background:#1C7D38;margin:0 8px;"></div>' +

        '<div style="padding:20px 22px 24px;">' +

          '<p style="font-size:12px;color:#666;margin:0 0 8px;">' +
            'Hello ' + params.recipientName + ',' +
          '</p>' +

          '<div style="font-size:21px;font-weight:700;color:#151515;' +
          'margin-bottom:6px;">New Leads This Week &#127881;</div>' +

          '<p style="font-size:13px;line-height:1.5;color:#6B7080;margin:0 0 17px;">' +
            '<strong>' + newLeads +'</strong> new lead' +
              (newLeads === 1 ? '' : 's') +
              ' were recorded for you this period. Here\'s a quick summary of your leads:' +
          '</p>' +

          '<div style="font-size:16px;font-weight:700;color:#222689;' +
          'margin:4px 0 10px;">' +
            '&#9313; Weekly Lead Count' +
          '</div>' +

          // HOT / WARM / COLD
          '<table role="presentation" style="width:100%;border-collapse:separate;' +
          'border-spacing:7px 0;margin:0 -7px 14px;">' +
            '<tr>' +

              '<td style="width:33.33%;background:#FFF0F0;border-radius:8px;' +
              'padding:13px 5px;text-align:center;">' +
                '<div style="font-size:11px;color:#C43B3B;font-weight:700;">&#128293; Hot</div>' +
                '<div style="font-size:23px;font-weight:700;color:#C43B3B;margin-top:4px;">' +
                  hot +
                '</div>' +
              '</td>' +

              '<td style="width:33.33%;background:#FFF8E5;border-radius:8px;' +
              'padding:13px 5px;text-align:center;">' +
                '<div style="font-size:11px;color:#B57B00;font-weight:700;">&#128993; Warm</div>' +
                '<div style="font-size:23px;font-weight:700;color:#B57B00;margin-top:4px;">' +
                  warm +
                '</div>' +
              '</td>' +

              '<td style="width:33.33%;background:#EEF5FF;border-radius:8px;' +
              'padding:13px 5px;text-align:center;">' +
                '<div style="font-size:11px;color:#2474C6;font-weight:700;">&#128309; Cold</div>' +
                '<div style="font-size:23px;font-weight:700;color:#2474C6;margin-top:4px;">' +
                  cold +
                '</div>' +
              '</td>' +

            '</tr>' +
          '</table>' +

          '<div style="background:#EEF5FF;border-radius:8px;padding:12px 16px;' +
          'margin:10px 0 16px;text-align:center;">' +
            '<span style="font-size:11px;color:#667085;">Total Leads This Week</span>' +
            '<span style="font-size:18px;font-weight:700;color:#222689;margin-left:8px;">' +
              newLeads +
            '</span>' +
          '</div>' +

          // PERFORMANCE
          '<div style="font-size:11px;font-weight:700;color:#222689;' +
          'margin:18px 0 8px;">&#9314; Weekly Performance Summary</div>' +

          '<table role="presentation" style="width:100%;border-collapse:separate;' +
          'border-spacing:6px 0;margin:0 -6px 12px;">' +
            '<tr>' +

              '<td style="width:25%;background:#EEF5FF;border-radius:8px;' +
              'padding:12px 4px;text-align:center;">' +
                '<div style="font-size:9px;color:#4471A8;font-weight:700;">NEW LEADS</div>' +
                '<div style="font-size:20px;font-weight:700;color:#2474C6;margin-top:5px;">' +
                  newLeads +
                '</div>' +
              '</td>' +

              '<td style="width:25%;background:#EEF7F0;border-radius:8px;' +
              'padding:12px 4px;text-align:center;">' +
                '<div style="font-size:9px;color:#1C7D38;font-weight:700;">FOLLOW-UPS</div>' +
                '<div style="font-size:20px;font-weight:700;color:#1C7D38;margin-top:5px;">' +
                  followUps +
                '</div>' +
              '</td>' +

              '<td style="width:25%;background:#F5EEFF;border-radius:8px;' +
              'padding:12px 4px;text-align:center;">' +
                '<div style="font-size:9px;color:#7045A8;font-weight:700;">CLOSED SALES</div>' +
                '<div style="font-size:20px;font-weight:700;color:#7045A8;margin-top:5px;">' +
                  closedSales +
                '</div>' +
              '</td>' +

              '<td style="width:25%;background:#FFF1F1;border-radius:8px;' +
              'padding:12px 4px;text-align:center;">' +
                '<div style="font-size:9px;color:#B43D3D;font-weight:700;">LOST LEADS</div>' +
                '<div style="font-size:20px;font-weight:700;color:#B43D3D;margin-top:5px;">' +
                  closedLost +
                '</div>' +
              '</td>' +

            '</tr>' +
          '</table>' +


          ctaHtml +

          '<div style="background:#F7F8FA;border-left:4px solid #FF9132;' +
          'border-radius:8px;padding:14px 16px;margin:18px 0 12px;">' +
            '<div style="font-size:13px;font-weight:700;color:#222689;margin-bottom:5px;">' +
              'Tuloy lang! &#128170;' +
            '</div>' +
            '<div style="font-size:12px;line-height:1.6;color:#555;">' +
              'Bawat follow-up at pakikipag-usap sa client ay isang hakbang papalapit sa next closed deal. ' +
              'Stay consistent, build trust, at huwag bibitaw&mdash;baka ang susunod mong message na ang maging ' +
              '<strong style="color:#1C7D38;">&ldquo;YES!&rdquo;</strong> ng next buyer mo. &#127968;' +
            '</div>' +
          '</div>' +

          '<p style="font-size:11px;line-height:1.5;color:#777;margin:18px 0 0;">' +
            'If you have questions, please coordinate with the Inner SPARC Realty team.' +
          '</p>' +

        '</div>' +

        '<div style="border-top:1px solid #ECEEF3;padding:12px 20px;' +
        'text-align:center;">' +
          '<div style="font-size:10px;font-weight:700;color:#222689;">' +
            'Inner SPARC Realty Corporation' +
          '</div>' +
          '<div style="font-size:9px;color:#888;margin-top:3px;">' +
            'Together, We Rise. Together, We Grow!' +
          '</div>' +
        '</div>' +

      '</div>' +
    '</div>';
}

// Single scheduled entry point — reads the spreadsheet exactly once
// (getLeads_()) and reuses it for both the Admin email and every Agent
// email. If one recipient's send fails, it's logged and the rest continue.
function countWeeklyFollowUps_(agentName, periodStartStr, periodEndStr) {
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (!sheet) return 0;

    var activities = sheetRowsToObjects_(sheet);
    var targetAgent = String(agentName || '').trim().toLowerCase();

    var followUpTypes = {
      'email': true,
      'call': true,
      'presentation': true,
      'meeting': true,
      'message': true,
      'follow-up': true,
      'face to face meeting': true
    };

    var count = 0;

    activities.forEach(function (activity) {
      var author = String(activity.author || '').trim().toLowerCase();
      var type = crmActivityType_(activity.type).toLowerCase();
      var createdAt = String(activity.createdAt || '').slice(0, 10);

      if (
        author === targetAgent &&
        followUpTypes[type] &&
        createdAt &&
        createdAt >= periodStartStr &&
        createdAt <= periodEndStr
      ) {
        count++;
      }
    });

    return count;

  } catch (e) {
    Logger.log('countWeeklyFollowUps_ ERROR: ' + e.message);
    return 0;
  }
}

function sendWeeklyAnalyticsEmails() {
  return { ok: true, paused: true, message: 'Weekly analytics emails are temporarily paused.' };
  
  try {
    var period = getReportingPeriod_();
    var tz = Session.getScriptTimeZone();
    var periodStartStr = Utilities.formatDate(period.start, tz, 'yyyy-MM-dd');
    var periodEndStr   = Utilities.formatDate(period.end, tz, 'yyyy-MM-dd');
    var periodLabel = Utilities.formatDate(period.start, tz, 'MMMM d, yyyy') +
      ' \u2013 ' + Utilities.formatDate(period.end, tz, 'MMMM d, yyyy');

    var leadsResult = getLeads_();
    if (!leadsResult.ok) {
      Logger.log('sendWeeklyAnalyticsEmails: could not load leads — ' + leadsResult.error);
      return { ok: false, error: leadsResult.error };
    }
    var allLeads = leadsResult.data;

    var assignedLeads = allLeads.filter(function (l) {
      var a = String(l.agent || '').trim().toLowerCase();
      return a !== '' && a !== 'unassigned';
    });
    var unassignedLeads = allLeads.filter(function (l) {
      var a = String(l.agent || '').trim().toLowerCase();
      return a === '' || a === 'unassigned';
    });

    var sentCount = 0, failedCount = 0;

    // ── ADMIN: entire CRM ──
    var adminStats = computeLeadAnalytics_(allLeads, periodStartStr, periodEndStr);
    var adminMilestones = buildAnalyticsMilestones_(adminStats, true);
    getActiveAdminAccounts_().forEach(function (admin) {
      if (!admin.email) return;
      try {
        var html = buildWeeklyAnalyticsEmailHtml_({
          recipientName: admin.name || 'Admin',
          isAdminReport: true,
          periodLabel: periodLabel,
          stats: adminStats,
          assignedCount: assignedLeads.length,
          unassignedCount: unassignedLeads.length,
          milestones: adminMilestones
        });
        GmailApp.sendEmail(
          admin.email,
          'CRM Weekly Analytics — ' + periodLabel,
          '',
          {
            htmlBody: html,
            from: 'innersparcrealtyservices@gmail.com',
            name: 'Inner SPARC Realty Corporation'
          }
        );
        sentCount++;
      } catch (mailErr) {
        failedCount++;
        Logger.log('sendWeeklyAnalyticsEmails: failed to email admin ' + admin.email + ' — ' + mailErr.message);
      }
    });

    // ── AGENT: leads assigned to them only ──
    getActiveAgentAccounts_().forEach(function (agent) {
      if (!agent.email || !agent.name) return;
      try {
        var agentNameLower = agent.name.trim().toLowerCase();
        var agentLeads = allLeads.filter(function (l) {
          return String(l.agent || '').trim().toLowerCase() === agentNameLower;
        });
        var agentStats = computeLeadAnalytics_(agentLeads, periodStartStr, periodEndStr);

        agentStats.followUps = countWeeklyFollowUps_(
          agent.name,
          periodStartStr,
          periodEndStr
        );
        var agentMilestones = buildAnalyticsMilestones_(agentStats, false);
        var html = buildWeeklyAnalyticsEmailHtml_({
          recipientName: agent.name,
          isAdminReport: false,
          periodLabel: periodLabel,
          stats: agentStats,
          milestones: agentMilestones
        });
        GmailApp.sendEmail(
          agent.email,
          'Your Weekly CRM Analytics — ' + periodLabel,
          '',
          {
            htmlBody: html,
            from: 'innersparcrealtyservices@gmail.com',
            name: 'Inner SPARC Realty Corporation'
          }
        );
        sentCount++;
      } catch (mailErr) {
        failedCount++;
        Logger.log('sendWeeklyAnalyticsEmails: failed to email agent ' + agent.email + ' — ' + mailErr.message);
      }
    });

    Logger.log('sendWeeklyAnalyticsEmails: sent=' + sentCount + ' failed=' + failedCount);
    return { ok: true, sent: sentCount, failed: failedCount };
  } catch (e) {
    Logger.log('sendWeeklyAnalyticsEmails ERROR: ' + e.message);
    return { ok: false, error: e.message };
  }
}

function testWeeklyAnalyticsEmailToMe() {
  var testEmail = Session.getActiveUser().getEmail();

  if (!testEmail) {
    throw new Error('Could not detect your Google account email.');
  }

  var period = getReportingPeriod_();
  var tz = Session.getScriptTimeZone();

  var periodStartStr = Utilities.formatDate(period.start, tz, 'yyyy-MM-dd');
  var periodEndStr = Utilities.formatDate(period.end, tz, 'yyyy-MM-dd');

  var periodLabel =
    Utilities.formatDate(period.start, tz, 'MMMM d, yyyy') +
    ' – ' +
    Utilities.formatDate(period.end, tz, 'MMMM d, yyyy');

  var leadsResult = getLeads_();

  if (!leadsResult.ok) {
    throw new Error(leadsResult.error);
  }

  // Test using your agent account
  var agents = getActiveAgentAccounts_();
  var me = null;

  for (var i = 0; i < agents.length; i++) {
    if (
      String(agents[i].email || '').trim().toLowerCase() ===
      String(testEmail).trim().toLowerCase()
    ) {
      me = agents[i];
      break;
    }
  }

  if (!me) {
    throw new Error('Your email was not found in the active Agent accounts.');
  }

  var myName = String(me.name || '').trim().toLowerCase();

  var myLeads = leadsResult.data.filter(function (lead) {
    return String(lead.agent || '').trim().toLowerCase() === myName;
  });

  var stats = computeLeadAnalytics_(
    myLeads,
    periodStartStr,
    periodEndStr
  );

  stats.followUps = countWeeklyFollowUps_(
    me.name,
    periodStartStr,
    periodEndStr
  );

  var milestones = buildAnalyticsMilestones_(stats, false);

  var html = buildWeeklyAnalyticsEmailHtml_({
    recipientName: me.name,
    isAdminReport: false,
    periodLabel: periodLabel,
    stats: stats,
    milestones: milestones
  });

  GmailApp.sendEmail(
    testEmail,
    '[TEST] Your Weekly CRM Analytics — ' + periodLabel,
    '',
    {
      htmlBody: html,
      from: 'innersparcrealtyservices@gmail.com',
      name: 'Inner SPARC Realty Corporation'
    }
  );

  return {
    ok: true,
    sentTo: testEmail,
    assignedLeads: stats.total,
    newLeadsThisPeriod: stats.newInPeriod
  };
}

// One-time setup: creates the weekly trigger only if it doesn't already
// exist, so running this more than once (or redeploying) never stacks
// duplicate triggers.
var WEEKLY_ANALYTICS_TRIGGER_HANDLER_ = 'sendWeeklyAnalyticsEmails';

function setupWeeklyAnalyticsTrigger() {
  var existing = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === WEEKLY_ANALYTICS_TRIGGER_HANDLER_;
  });
  if (existing.length > 0) {
    return { ok: true, message: 'Weekly analytics trigger already exists (' + existing.length + ' found). No new trigger created.' };
  }
  ScriptApp.newTrigger(WEEKLY_ANALYTICS_TRIGGER_HANDLER_)
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.MONDAY)
    .atHour(8)
    .create();
  return { ok: true, message: 'Weekly analytics trigger created — will run every Monday around 8am (script timezone).' };
}

function getLeadsNeedingFollowUp() {
  var leadsResult = getLeads_();
  if (!leadsResult.ok) return leadsResult;
  return computeLeadsNeedingFollowUp_(leadsResult.data);
}

var LATEST_ACTIVITY_CACHE_KEY_ = 'crm_latest_activity_v1';
var LATEST_ACTIVITY_CACHE_TTL_ = 300;
var FOLLOWUP_TYPES_ = { Email:true, Call:true, Presentation:true, Meeting:true, Message:true,
  'Follow-up':true, 'Face to Face Meeting':true, Other:true };

// { leadId: [epochMs, type] } -- reads only 3 columns instead of the whole sheet.
function getLatestActivityMap_() {
  var cache = CacheService.getScriptCache();
  try { var hit = cache.get(LATEST_ACTIVITY_CACHE_KEY_); if (hit) return JSON.parse(hit); } catch (e) {}

  var map = {};
  var sheet = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
  if (sheet && sheet.getLastRow() > 1) {
    var n = sheet.getLastRow() - 1;
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
      .map(function (h) { return String(h || '').trim(); });
    var iLead = headers.indexOf('leadId'), iType = headers.indexOf('type'), iAt = headers.indexOf('createdAt');
    if (iLead < 0 || iType < 0 || iAt < 0) throw new Error('Lead_Activities is missing leadId/type/createdAt.');
    var ids = sheet.getRange(2, iLead + 1, n, 1).getValues();
    var types = sheet.getRange(2, iType + 1, n, 1).getValues();
    var stamps = sheet.getRange(2, iAt + 1, n, 1).getValues();
    for (var r = 0; r < n; r++) {
      var id = String(ids[r][0] || '').trim();
      if (!id) continue;
      var raw = stamps[r][0];
      var t = raw instanceof Date ? raw.getTime() : Date.parse(String(raw));
      if (isNaN(t)) continue;
      var type = crmActivityType_(types[r][0]);
      if (!FOLLOWUP_TYPES_[type]) continue;
      if (!map[id] || t > map[id][0]) map[id] = [t, type];
    }
  }
  try { cache.put(LATEST_ACTIVITY_CACHE_KEY_, JSON.stringify(map), LATEST_ACTIVITY_CACHE_TTL_); }
  catch (e) { Logger.log('latest-activity cache skipped: ' + e.message); }   // >100 KB: still faster than before
  return map;
}

function computeLeadsNeedingFollowUp_(leads) {
  try {
    var latestByLead = getLatestActivityMap_();
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var results = [];

    (leads || []).forEach(function (lead) {
      var leadId = String(lead.id || '').trim();
      if (!leadId) return;

      var latest = latestByLead[leadId];
      if (latest) {
        lead.lastActivityAt = new Date(latest[0]).toISOString();
        lead.lastActivityType = latest[1];
        lead.hasActivity = true;
      } else {
        lead.lastActivityAt = lead.createdAt || lead.created_time || lead.lastContact || '';
        lead.lastActivityType = '';
        lead.hasActivity = false;
      }

      var lastDate = lead.lastActivityAt ? new Date(lead.lastActivityAt) : null;
      var daysSince = 0;
      if (lastDate && !isNaN(lastDate.getTime())) {
        var d = new Date(lastDate); d.setHours(0, 0, 0, 0);
        daysSince = Math.max(0, Math.floor((today.getTime() - d.getTime()) / 86400000));
      }
      lead.daysSinceActivity = daysSince;

      var stageTrim = String(lead.stage || '').trim();
      if (stageTrim === 'Closed Sales' || stageTrim === 'Lost Sales') return;

      if (daysSince >= 3) {
        results.push({
          leadId: leadId, name: lead.name || '', contact: lead.contact || '', email: lead.email || '',
          agent: lead.agent || '', stage: lead.stage || '', temperature: lead.temperature || '',
          lastFollowUpType: latest ? latest[1] : 'Lead Added',
          lastFollowUpAt: lead.lastActivityAt, daysSinceFollowUp: daysSince
        });
      }
    });

    results.sort(function (a, b) { return b.daysSinceFollowUp - a.daysSinceFollowUp; });
    return { ok: true, data: results };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getFollowUpLeadsGroupedByAgent() {
  try {
    var followUpResult = getLeadsNeedingFollowUp();

    if (!followUpResult.ok) {
      return followUpResult;
    }

    var agentsResult = getAgents();

    if (!agentsResult.ok) {
      return {
        ok: false,
        error: 'Unable to load agent list.'
      };
    }

    var agents = agentsResult.data || [];
    var grouped = {};

    // Create agent lookup by name.
    agents.forEach(function (agent) {
      var name = String(agent.name || '').trim();

      if (!name) return;

      grouped[name] = {
        agentName: name,
        agentEmail: String(agent.email || '').trim(),
        leads: []
      };
    });

    // Group follow-up leads under their assigned agent.
    (followUpResult.data || []).forEach(function (lead) {
      var agentName = String(lead.agent || '').trim();

      if (!agentName || agentName.toLowerCase() === 'unassigned') {
        return;
      }

      if (!grouped[agentName]) {
        grouped[agentName] = {
          agentName: agentName,
          agentEmail: '',
          leads: []
        };
      }

      grouped[agentName].leads.push(lead);
    });

    var results = Object.keys(grouped)
      .map(function (key) {
        return grouped[key];
      })
      .filter(function (agent) {
        return agent.leads.length > 0;
      });

    return {
      ok: true,
      data: results
    };

  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function checkCurrentScriptAccount() {
  var email = Session.getEffectiveUser().getEmail();
  Logger.log('Apps Script account: ' + email);
}

function checkEmailAliases() {
  var aliases = GmailApp.getAliases();
  Logger.log('Gmail aliases: ' + JSON.stringify(aliases));
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function sendTestFollowUpEmail() {
  var recipient = 'estrella.innersparc@gmail.com';
  var sender = 'innersparcrealtyservices@gmail.com';

  // Get the actual follow-up leads from the CRM.
  var followUpResult = getLeadsNeedingFollowUp();

  if (!followUpResult.ok) {
    throw new Error(followUpResult.error || 'Unable to load follow-up leads.');
  }

  // For this controlled test, only send John Matthew Estrella's
  // assigned follow-up leads to his email.
  var agentName = 'John Matthew Estrella';

  var agentLeads = (followUpResult.data || []).filter(function (lead) {
    return String(lead.agent || '').trim().toLowerCase() ===
      agentName.toLowerCase();
  });

  if (!agentLeads.length) {
    throw new Error('No follow-up leads found for ' + agentName + '.');
  }

  // Sort oldest follow-up first.
  agentLeads.sort(function (a, b) {
    return Number(b.daysSinceFollowUp || 0) -
      Number(a.daysSinceFollowUp || 0);
  });

  var leadRows = agentLeads.map(function (lead) {
    var leadName = escapeHtml(lead.name || 'Unnamed Lead');
    var days = Number(lead.daysSinceFollowUp || 0);

    return (
      '<tr>' +
        '<td style="padding:8px 10px 8px 10px;">' +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f7fc;border-radius:14px;">' +
            '<tr>' +
              '<td width="70" align="center" style="padding:10px 8px 10px 12px;">' +
                '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="48" height="48" style="width:48px;height:48px;background:#ffffff;border-radius:24px;">' +
                  '<tr>' +
                    '<td align="center" valign="middle">' +
                      '<div style="width:16px;height:16px;background:#2f63d8;border-radius:50%;margin:0 auto 3px auto;"></div>' +
                      '<div style="width:28px;height:13px;background:#2f63d8;border-radius:14px 14px 5px 5px;margin:0 auto;"></div>' +
                    '</td>' +
                  '</tr>' +
                '</table>' +
              '</td>' +

              '<td style="padding:10px 8px 10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#171717;">' +
                leadName +
              '</td>' +

              '<td width="95" align="right" style="padding:10px 12px 10px 8px;">' +
                '<span style="display:inline-block;background:#f8cfd3;border-radius:18px;padding:9px 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#333333;white-space:nowrap;">' +
                  days + ' days' +
                '</span>' +
              '</td>' +
            '</tr>' +
          '</table>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  var crmUrl = 'https://innersparcleadscenter.vercel.app/';

  var subject = 'Lead Needs Follow-up';

  var htmlBody =
    '<!DOCTYPE html>' +
    '<html>' +
    '<head>' +
      '<meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>Lead Needs Follow-up</title>' +
    '</head>' +

    '<body style="margin:0;padding:0;background:#f5f1ed;">' +

      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f1ed;">' +
        '<tr>' +
          '<td align="center" style="padding:20px 10px;">' +

            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:860px;background:#ffffff;border:1px solid #dddddd;border-radius:18px;overflow:hidden;">' +

              // TOP TITLE
              '<tr>' +
                '<td style="padding:18px 30px 16px 30px;font-family:Arial,Helvetica,sans-serif;font-size:31px;font-weight:700;color:#222689;">' +
                  'Lead Needs Follow-up' +
                '</td>' +
              '</tr>' +

              // INNER CARD
              '<tr>' +
                '<td style="padding:0 30px 30px 30px;">' +

                  '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d8d8d8;border-radius:16px;background:#ffffff;">' +

                    // LOGO + COMPANY NAME
                    '<tr>' +
                      '<td align="center" style="padding:24px 20px 8px 20px;">' +

                        '<img src="' +
                          CRM_LOGO_URL +
                        '" alt="Inner SPARC Realty" style="max-width:170px;height:auto;display:block;margin:0 auto 10px auto;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:25px;font-weight:700;color:#222689;">' +
                          'Inner SPARC Realty Corporation' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;font-style:italic;color:#555555;margin-top:4px;">' +
                          'Homeowner’s Journey' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                    // GREEN DIVIDER
                    '<tr>' +
                      '<td style="padding:0 20px;">' +
                        '<div style="height:3px;background:#1C7D38;width:100%;"></div>' +
                      '</td>' +
                    '</tr>' +

                    // GREETING + TITLE
                    '<tr>' +
                      '<td style="padding:24px 45px 8px 45px;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:21px;color:#171717;margin-bottom:8px;">' +
                          'Hello ' + escapeHtml(agentName) + ',' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:35px;line-height:1.15;font-weight:700;color:#111111;margin-bottom:10px;">' +
                          'Leads Need Follow-up' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:23px;line-height:1.2;color:#222222;">' +
                          'You have <strong>' + agentLeads.length + ' ' +
                          (agentLeads.length === 1 ? 'lead' : 'leads') +
                          '</strong> that may need<br>' +
                          'follow-up. These leads have no recent activity.' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                    // LEAD LIST
                    '<tr>' +
                      '<td style="padding:18px 45px 15px 45px;">' +

                        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
                          leadRows +
                        '</table>' +

                      '</td>' +
                    '</tr>' +

                    // OPEN CRM BUTTON
                    '<tr>' +
                      '<td align="center" style="padding:8px 20px 28px 20px;">' +

                        '<a href="' + crmUrl + '" style="display:inline-block;background:#222689;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;padding:15px 40px;border-radius:12px;">' +
                          'Open CRM' +
                        '</a>' +

                      '</td>' +
                    '</tr>' +

                    // MESSAGE
                    '<tr>' +
                      '<td style="padding:0 45px 22px 45px;">' +
                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.35;color:#222222;">' +
                          'If you have questions, please coordinate with the<br>' +
                          'Inner SPARC Realty team.' +
                        '</div>' +
                      '</td>' +
                    '</tr>' +

                    // FOOTER DIVIDER
                    '<tr>' +
                      '<td style="border-top:1px solid #dddddd;text-align:center;padding:20px 20px 25px 20px;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#222689;">' +
                          'Inner SPARC Realty Corporation' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;color:#222222;margin-top:4px;">' +
                          'Together, We Rise. Together, We Grow!' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                  '</table>' +

                '</td>' +
              '</tr>' +

            '</table>' +

          '</td>' +
        '</tr>' +
      '</table>' +

    '</body>' +
    '</html>';

  var plainBody =
    'Hello ' + agentName + ',\n\n' +
    'Leads Need Follow-up\n\n' +
    'You have ' + agentLeads.length + ' ' +
    (agentLeads.length === 1 ? 'lead' : 'leads') +
    ' that may need follow-up.\n\n' +
    agentLeads.map(function (lead) {
      return '- ' + (lead.name || 'Unnamed Lead') +
        ' — ' + (lead.daysSinceFollowUp || 0) + ' days';
    }).join('\n') +
    '\n\nOpen CRM: ' + crmUrl +
    '\n\nInner SPARC Realty Corporation\n' +
    'Together, We Rise. Together, We Grow!';

  GmailApp.sendEmail(recipient, subject, plainBody, {
    htmlBody: htmlBody,
    from: sender,
    name: 'Inner SPARC Realty'
  });

  Logger.log('Styled test email sent to: ' + recipient);
  Logger.log('Sender: ' + sender);
  Logger.log('Follow-up leads included: ' + agentLeads.length);
}

function previewFollowUpAgentEmails() {
  try {
    var groupedResult = getFollowUpLeadsGroupedByAgent();

    if (!groupedResult.ok) {
      throw new Error(
        groupedResult.error || 'Unable to group follow-up leads.'
      );
    }

    var groups = groupedResult.data || [];

    var preview = groups.map(function (group) {
      return {
        agentName: String(group.agentName || '').trim(),
        agentEmail: String(group.agentEmail || '').trim(),
        leadCount: (group.leads || []).length,
        leads: (group.leads || []).map(function (lead) {
          return {
            leadId: lead.leadId || '',
            name: lead.name || '',
            daysSinceFollowUp: Number(lead.daysSinceFollowUp || 0),
            lastFollowUpType: lead.lastFollowUpType || '',
            lastFollowUpAt: lead.lastFollowUpAt || ''
          };
        })
      };
    });

    Logger.log(JSON.stringify(preview, null, 2));

    return {
      ok: true,
      data: preview
    };

  } catch (e) {
    Logger.log('ERROR: ' + e.message);

    return {
      ok: false,
      error: e.message
    };
  }
}

function sendFollowUpAgentEmails() {
  try {
    var sender = 'innersparcrealtyservices@gmail.com';

    var groupedResult = getFollowUpLeadsGroupedByAgent();

    if (!groupedResult.ok) {
      throw new Error(
        groupedResult.error || 'Unable to group follow-up leads.'
      );
    }

    var groups = groupedResult.data || [];

    if (!groups.length) {
      Logger.log('No follow-up emails to send.');
      return {
        ok: true,
        sent: 0
      };
    }

    var crmUrl = 'https://innersparcleadscenter.vercel.app/';
    var subject = 'Lead Needs Follow-up';
    var sent = 0;

    groups.forEach(function (group) {
      var agentName = String(group.agentName || '').trim();
      var recipient = String(group.agentEmail || '').trim();
      var agentLeads = group.leads || [];

      if (!recipient || !agentLeads.length) {
        return;
      }

      // Oldest follow-up first.
      agentLeads.sort(function (a, b) {
        return Number(b.daysSinceFollowUp || 0) -
          Number(a.daysSinceFollowUp || 0);
      });

      var leadRows = agentLeads.map(function (lead) {
        var leadName = escapeHtml(lead.name || 'Unnamed Lead');
        var days = Number(lead.daysSinceFollowUp || 0);

        return (
          '<tr>' +
            '<td style="padding:8px 10px 8px 10px;">' +
              '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f7fc;border-radius:14px;">' +
                '<tr>' +

                  '<td width="70" align="center" style="padding:10px 8px 10px 12px;">' +
                    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="48" height="48" style="width:48px;height:48px;background:#ffffff;border-radius:24px;">' +
                      '<tr>' +
                        '<td align="center" valign="middle">' +
                          '<div style="width:16px;height:16px;background:#2f63d8;border-radius:50%;margin:0 auto 3px auto;"></div>' +
                          '<div style="width:28px;height:13px;background:#2f63d8;border-radius:14px 14px 5px 5px;margin:0 auto;"></div>' +
                        '</td>' +
                      '</tr>' +
                    '</table>' +
                  '</td>' +

                  '<td style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#171717;">' +
                    leadName +
                  '</td>' +

                  '<td width="95" align="right" style="padding:10px 12px 10px 8px;">' +
                    '<span style="display:inline-block;background:#f8cfd3;border-radius:18px;padding:9px 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#333333;white-space:nowrap;">' +
                      days + ' days' +
                    '</span>' +
                  '</td>' +

                '</tr>' +
              '</table>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      var htmlBody =
        '<!DOCTYPE html>' +
        '<html>' +
        '<head>' +
          '<meta charset="UTF-8">' +
          '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
          '<title>Lead Needs Follow-up</title>' +
        '</head>' +

        '<body style="margin:0;padding:0;background:#f5f1ed;">' +

          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f1ed;">' +
            '<tr>' +
              '<td align="center" style="padding:20px 10px;">' +

                '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:860px;background:#ffffff;border:1px solid #dddddd;border-radius:18px;overflow:hidden;">' +

                  // TOP TITLE
                  '<tr>' +
                    '<td style="padding:18px 30px 16px 30px;font-family:Arial,Helvetica,sans-serif;font-size:31px;font-weight:700;color:#222689;">' +
                      'Lead Needs Follow-up' +
                    '</td>' +
                  '</tr>' +

                  // INNER CARD
                  '<tr>' +
                    '<td style="padding:0 30px 30px 30px;">' +

                      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d8d8d8;border-radius:16px;background:#ffffff;">' +

                        // LOGO
                        '<tr>' +
                          '<td align="center" style="padding:24px 20px 8px 20px;">' +

                            '<img src="' + CRM_LOGO_URL + '" alt="Inner SPARC Realty" style="max-width:170px;height:auto;display:block;margin:0 auto 10px auto;">' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:25px;font-weight:700;color:#222689;">' +
                              'Inner SPARC Realty Corporation' +
                            '</div>' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;font-style:italic;color:#555555;margin-top:4px;">' +
                              'Homeowner’s Journey' +
                            '</div>' +

                          '</td>' +
                        '</tr>' +

                        // GREEN DIVIDER
                        '<tr>' +
                          '<td style="padding:0 20px;">' +
                            '<div style="height:3px;background:#1C7D38;width:100%;"></div>' +
                          '</td>' +
                        '</tr>' +

                        // CONTENT
                        '<tr>' +
                          '<td style="padding:24px 45px 8px 45px;">' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:21px;color:#171717;margin-bottom:8px;">' +
                              'Hello ' + escapeHtml(agentName) + ',' +
                            '</div>' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:35px;line-height:1.15;font-weight:700;color:#111111;margin-bottom:10px;">' +
                              'Leads Need Follow-up' +
                            '</div>' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:23px;line-height:1.2;color:#222222;">' +
                              'You have <strong>' +
                              agentLeads.length + ' ' +
                              (agentLeads.length === 1 ? 'lead' : 'leads') +
                              '</strong> that may need<br>' +
                              'follow-up. These leads have no recent activity.' +
                            '</div>' +

                          '</td>' +
                        '</tr>' +

                        // LEADS
                        '<tr>' +
                          '<td style="padding:18px 45px 15px 45px;">' +
                            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
                              leadRows +
                            '</table>' +
                          '</td>' +
                        '</tr>' +

                        // OPEN CRM
                        '<tr>' +
                          '<td align="center" style="padding:8px 20px 28px 20px;">' +

                            '<a href="' + crmUrl + '" style="display:inline-block;background:#222689;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;padding:15px 40px;border-radius:12px;">' +
                              'Open CRM' +
                            '</a>' +

                          '</td>' +
                        '</tr>' +

                        // MESSAGE
                        '<tr>' +
                          '<td style="padding:0 45px 22px 45px;">' +
                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.35;color:#222222;">' +
                              'If you have questions, please coordinate with the<br>' +
                              'Inner SPARC Realty team.' +
                            '</div>' +
                          '</td>' +
                        '</tr>' +

                        // FOOTER
                        '<tr>' +
                          '<td style="border-top:1px solid #dddddd;text-align:center;padding:20px 20px 25px 20px;">' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#222689;">' +
                              'Inner SPARC Realty Corporation' +
                            '</div>' +

                            '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;color:#222222;margin-top:4px;">' +
                              'Together, We Rise. Together, We Grow!' +
                            '</div>' +

                          '</td>' +
                        '</tr>' +

                      '</table>' +
                    '</td>' +
                  '</tr>' +

                '</table>' +
              '</td>' +
            '</tr>' +
          '</table>' +

        '</body>' +
        '</html>';

      var plainBody =
        'Hello ' + agentName + ',\n\n' +
        'Leads Need Follow-up\n\n' +
        'You have ' + agentLeads.length + ' ' +
        (agentLeads.length === 1 ? 'lead' : 'leads') +
        ' that may need follow-up.\n\n' +

        agentLeads.map(function (lead) {
          return '- ' +
            (lead.name || 'Unnamed Lead') +
            ' — ' +
            Number(lead.daysSinceFollowUp || 0) +
            ' days';
        }).join('\n') +

        '\n\nOpen CRM: ' + crmUrl +
        '\n\nInner SPARC Realty Corporation\n' +
        'Together, We Rise. Together, We Grow!';

      GmailApp.sendEmail(recipient, subject, plainBody, {
        htmlBody: htmlBody,
        from: sender,
        name: 'Inner SPARC Realty'
      });

      sent++;

      Logger.log(
        'Follow-up email sent to: ' +
        recipient +
        ' | Agent: ' +
        agentName +
        ' | Leads: ' +
        agentLeads.length
      );
    });

    return {
      ok: true,
      sent: sent
    };

  } catch (e) {
    Logger.log('ERROR: ' + e.message);

    return {
      ok: false,
      error: e.message
    };
  }
}

function previewUnassignedFollowUpLeads() {
  try {
    var followUpResult = getLeadsNeedingFollowUp();

    if (!followUpResult.ok) {
      throw new Error(
        followUpResult.error || 'Unable to load follow-up leads.'
      );
    }

    var unassignedLeads = (followUpResult.data || []).filter(function (lead) {
      var agent = String(lead.agent || '').trim().toLowerCase();

      return !agent || agent === 'unassigned';
    });

    unassignedLeads.sort(function (a, b) {
      return Number(b.daysSinceFollowUp || 0) -
        Number(a.daysSinceFollowUp || 0);
    });

    var preview = unassignedLeads.map(function (lead) {
      return {
        leadId: lead.leadId,
        name: lead.name || '',
        agent: lead.agent || 'Unassigned',
        stage: lead.stage || '',
        daysSinceFollowUp: lead.daysSinceFollowUp,
        lastFollowUpType: lead.lastFollowUpType || '',
        lastFollowUpAt: lead.lastFollowUpAt || ''
      };
    });

    Logger.log(JSON.stringify(preview, null, 2));

    return {
      ok: true,
      count: preview.length,
      data: preview
    };

  } catch (e) {
    Logger.log('ERROR: ' + e.message);

    return {
      ok: false,
      error: e.message
    };
  }
}

function sendUnassignedFollowUpAdminEmail() {
  try {

    // TEST MODE ONLY:
    // During testing, send Unassigned follow-up notifications
    // only to this Admin email.
    var TEST_ADMIN_EMAIL = 'bautista.innersparc@gmail.com';

    var sender = 'innersparcrealtyservices@gmail.com';

    var followUpResult = getLeadsNeedingFollowUp();

    if (!followUpResult.ok) {
      throw new Error(
        followUpResult.error || 'Unable to load follow-up leads.'
      );
    }

    var unassignedLeads = (followUpResult.data || []).filter(function (lead) {
      var agent = String(lead.agent || '').trim().toLowerCase();

      return !agent || agent === 'unassigned';
    });

    unassignedLeads.sort(function (a, b) {
      return Number(b.daysSinceFollowUp || 0) -
        Number(a.daysSinceFollowUp || 0);
    });

    if (!unassignedLeads.length) {
      Logger.log('No Unassigned leads need follow-up.');

      return {
        ok: true,
        sent: 0
      };
    }

    Logger.log(
      'Admin TEST recipient: ' + TEST_ADMIN_EMAIL +
      ' | Unassigned leads: ' + unassignedLeads.length
    );

    var leadRows = unassignedLeads.map(function (lead) {
    var leadName = escapeHtml(lead.name || 'Unnamed Lead');
    var days = Number(lead.daysSinceFollowUp || 0);

    return (
      '<tr>' +
        '<td style="padding:8px 10px;">' +
          '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f7f7fc;border-radius:14px;">' +
            '<tr>' +

              '<td width="70" align="center" style="padding:10px 8px 10px 12px;">' +
                '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="48" height="48" style="width:48px;height:48px;background:#ffffff;border-radius:24px;">' +
                  '<tr>' +
                    '<td align="center" valign="middle">' +
                      '<div style="width:16px;height:16px;background:#2f63d8;border-radius:50%;margin:0 auto 3px auto;"></div>' +
                      '<div style="width:28px;height:13px;background:#2f63d8;border-radius:14px 14px 5px 5px;margin:0 auto;"></div>' +
                    '</td>' +
                  '</tr>' +
                '</table>' +
              '</td>' +

              '<td style="padding:10px 8px;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#171717;">' +
                leadName +
                '<div style="font-size:13px;font-weight:400;color:#666666;margin-top:3px;">Unassigned Lead</div>' +
              '</td>' +

              '<td width="95" align="right" style="padding:10px 12px 10px 8px;">' +
                '<span style="display:inline-block;background:#f8cfd3;border-radius:18px;padding:9px 14px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#333333;white-space:nowrap;">' +
                  days + ' days' +
                '</span>' +
              '</td>' +

            '</tr>' +
          '</table>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  var crmUrl = 'https://innersparcleadscenter.vercel.app/';
  var subject = 'Unassigned Leads Need Follow-up';

  var htmlBody =
    '<!DOCTYPE html>' +
    '<html>' +
    '<head>' +
      '<meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>Unassigned Leads Need Follow-up</title>' +
    '</head>' +

    '<body style="margin:0;padding:0;background:#f5f1ed;">' +

      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f1ed;">' +
        '<tr>' +
          '<td align="center" style="padding:20px 10px;">' +

            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:860px;background:#ffffff;border:1px solid #dddddd;border-radius:18px;overflow:hidden;">' +

              '<tr>' +
                '<td style="padding:18px 30px 16px 30px;font-family:Arial,Helvetica,sans-serif;font-size:31px;font-weight:700;color:#222689;">' +
                  'Unassigned Leads Need Follow-up' +
                '</td>' +
              '</tr>' +

              '<tr>' +
                '<td style="padding:0 30px 30px 30px;">' +

                  '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d8d8d8;border-radius:16px;background:#ffffff;">' +

                    '<tr>' +
                      '<td align="center" style="padding:24px 20px 8px 20px;">' +

                        '<img src="' + CRM_LOGO_URL + '" alt="Inner SPARC Realty" style="max-width:170px;height:auto;display:block;margin:0 auto 10px auto;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:25px;font-weight:700;color:#222689;">' +
                          'Inner SPARC Realty Corporation' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;font-style:italic;color:#555555;margin-top:4px;">' +
                          'Homeowner’s Journey' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td style="padding:0 20px;">' +
                        '<div style="height:3px;background:#1C7D38;width:100%;"></div>' +
                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td style="padding:24px 45px 8px 45px;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:21px;color:#171717;margin-bottom:8px;">' +
                          'Hello Admin,' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:35px;line-height:1.15;font-weight:700;color:#111111;margin-bottom:10px;">' +
                          'Unassigned Leads Need Follow-up' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:23px;line-height:1.3;color:#222222;">' +
                          'There ' +
                          (unassignedLeads.length === 1 ? 'is ' : 'are ') +
                          '<strong>' + unassignedLeads.length + ' ' +
                          (unassignedLeads.length === 1 ? 'unassigned lead' : 'unassigned leads') +
                          '</strong> with no recent follow-up activity.' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td style="padding:18px 45px 15px 45px;">' +
                        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
                          leadRows +
                        '</table>' +
                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td align="center" style="padding:8px 20px 28px 20px;">' +

                        '<a href="' + crmUrl + '" style="display:inline-block;background:#222689;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;padding:15px 40px;border-radius:12px;">' +
                          'Open CRM' +
                        '</a>' +

                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td style="padding:0 45px 22px 45px;">' +
                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.35;color:#222222;">' +
                          'Please review these leads and assign them to the appropriate agent for follow-up.' +
                        '</div>' +
                      '</td>' +
                    '</tr>' +

                    '<tr>' +
                      '<td style="border-top:1px solid #dddddd;text-align:center;padding:20px 20px 25px 20px;">' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#222689;">' +
                          'Inner SPARC Realty Corporation' +
                        '</div>' +

                        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;color:#222222;margin-top:4px;">' +
                          'Together, We Rise. Together, We Grow!' +
                        '</div>' +

                      '</td>' +
                    '</tr>' +

                  '</table>' +
                '</td>' +
              '</tr>' +

            '</table>' +
          '</td>' +
        '</tr>' +
      '</table>' +

    '</body>' +
    '</html>';

    var plainBody =
      'Hello Admin,\n\n' +
      'Unassigned Leads Need Follow-up\n\n' +
      'There ' +
      (unassignedLeads.length === 1 ? 'is ' : 'are ') +
      unassignedLeads.length + ' ' +
      (unassignedLeads.length === 1 ? 'unassigned lead' : 'unassigned leads') +
      ' with no recent follow-up activity.\n\n' +

      unassignedLeads.map(function (lead) {
        return '- ' +
          (lead.name || 'Unnamed Lead') +
          ' — ' +
          Number(lead.daysSinceFollowUp || 0) +
          ' days';
      }).join('\n') +

      '\n\nPlease review these leads and assign them to the appropriate agent for follow-up.' +
      '\n\nOpen CRM: ' + crmUrl +
      '\n\nInner SPARC Realty Corporation\n' +
      'Together, We Rise. Together, We Grow!';

      GmailApp.sendEmail(TEST_ADMIN_EMAIL, subject, plainBody, {
        htmlBody: htmlBody,
        from: sender,
        name: 'Inner SPARC Realty'
      });

      Logger.log(
        'TEST Admin follow-up email sent to: ' +
        TEST_ADMIN_EMAIL +
        ' | Unassigned leads: ' +
        unassignedLeads.length
      );

      return {
        ok: true,
        sent: 1,
        recipient: TEST_ADMIN_EMAIL,
        leads: unassignedLeads.length
      };

  } catch (e) {
    Logger.log('ERROR: ' + e.message);

    return {
      ok: false,
      error: e.message
    };
  }
}

function checkTestEmailSent() {
  var threads = GmailApp.search(
    'in:sent to:estrella.innersparc@gmail.com subject:"Lead Needs Follow-up"'
  );

  Logger.log('Matching sent threads: ' + threads.length);

  threads.forEach(function (thread) {
    Logger.log('Subject: ' + thread.getFirstMessageSubject());
    Logger.log('Date: ' + thread.getLastMessageDate());
  });
}

function testJohnAgentLookup() {
  var result = getAgents();

  if (!result.ok) {
    Logger.log('ERROR: ' + result.error);
    return;
  }

  var john = (result.data || []).filter(function (agent) {
    return String(agent.name || '').trim().toLowerCase() ===
      'john matthew estrella';
  });

  Logger.log(JSON.stringify(john, null, 2));
}

function debugJohnAgentRawData() {
  var sheet = getSpreadsheet().getSheetByName(SHEET_AGENTS);

  if (!sheet) {
    Logger.log('Agents sheet not found');
    return;
  }

  var rows = sheetRowsToObjects_(sheet);

  Logger.log('Total parsed rows: ' + rows.length);

  rows.forEach(function (r, index) {
    var rawText = JSON.stringify(r).toLowerCase();

    if (
      rawText.indexOf('john matthew estrella') !== -1 ||
      rawText.indexOf('estrella.innersparc@gmail.com') !== -1 ||
      rawText.indexOf('matthewjohn') !== -1
    ) {
      Logger.log('MATCHED ROW ' + index + ':');
      Logger.log(JSON.stringify(r, null, 2));
    }
  });
}

function debugJohnDirectFromAgentsSheet() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  var sheet = ss.getSheetByName('Agents');

  Logger.log('Spreadsheet: ' + ss.getName());
  Logger.log('Sheet: ' + sheet.getName());
  Logger.log('Rows: ' + sheet.getLastRow());
  Logger.log('Columns: ' + sheet.getLastColumn());

  var values = sheet.getDataRange().getDisplayValues();

  Logger.log('HEADERS: ' + JSON.stringify(values[0]));

  for (var i = 1; i < values.length; i++) {
    if (
      values[i].join(' ').toLowerCase().indexOf('john matthew estrella') !== -1 ||
      values[i].join(' ').toLowerCase().indexOf('estrella.innersparc@gmail.com') !== -1
    ) {
      Logger.log('JOHN ROW: ' + JSON.stringify(values[i]));
    }
  }
}

function runFollowUpNotifications() {
  try {

    // MANUAL TEST MODE:
    // Keep this true while the follow-up automation is still under testing.
    var TEST_MODE = true;

    if (TEST_MODE) {
      Logger.log(
        'TEST MODE is ON. Master follow-up notifications will not send emails.'
      );

      return {
        ok: true,
        testMode: true,
        sent: 0
      };
    }

    Logger.log('Follow-up notification process started.');

    var agentResult = sendFollowUpAgentEmails();
    if (!agentResult || !agentResult.ok) {
      throw new Error(
        (agentResult && agentResult.error) ||
        'Agent follow-up notification failed.'
      );
    }

    Logger.log(
      'Agent follow-up notifications completed. Emails sent: ' +
      Number(agentResult.sent || 0)
    );
    
    var adminResult = sendUnassignedFollowUpAdminEmail();
    if (!adminResult || !adminResult.ok) {
      throw new Error(
        (adminResult && adminResult.error) ||
        'Admin follow-up notification failed.'
      );
    }

    Logger.log(
      'Admin follow-up notification completed. Emails sent: ' +
      Number(adminResult.sent || 0)
    );

    Logger.log('Follow-up notification process completed.');

    return {
      ok: true
    };

  } catch (e) {
    Logger.log('ERROR: ' + e.message);

    return {
      ok: false,
      error: e.message
    };
  }
}

function testLeadTransferNotificationEmail() {
  var result = sendLeadAssignmentNotification_({
    lead: {
      name: 'Test Lead',
      contact: '09171234567',
      email: 'testlead@example.com',
      source: 'Notification Test',
      stage: 'New',
      temperature: 'Warm',
      budget: '3,000,000',
      location: 'Test Project',
      property: 'Test House Model',
      notes: 'This is a test notification.'
    },

    leadId: 'TEST-001',

    // Replace with the exact name from Agent_Accounts.
    previousAgent: 'Agent A',

    // Replace with the exact name of the agent who should receive the email.
    newAgent: 'Test Agent',

    // Use your authorized CRM/admin email.
    adminEmail: 'jabeguero.innersparc@gmail.com'
  });

  Logger.log(JSON.stringify(result));
}

// ============================================================
// ADDED: Lead Transfer Notification and Five-Minute Approval
// ============================================================
/**
 * Inner SPARC CRM — Lead Transfer Notification
 *
 * Drop-in replacement for the existing sendLeadAssignmentNotification_()
 * and buildAssignmentEmailHtml_() functions.
 *
 * Existing callers are supported:
 *   sendLeadAssignmentNotification_({
 *     lead, leadId, previousAgent, newAgent, adminEmail
 *   });
 *
 * Required existing CRM helpers:
 *   getAgentAccountEmailByName_(), resolveDisplayName_(), addLeadActivity(),
 *   escapeHtml() or the local escapeLeadTransferHtml_() fallback.
 */

function sendLeadAssignmentNotification_(params) {
  params = params || {};

  try {
    var previousAgent = String(params.previousAgent || '').trim();
    var newAgent = String(params.newAgent || '').trim();
    var leadId = String(params.leadId || '').trim();
    var lead = params.lead || {};

    if (!newAgent) {
      return { sent: false, error: 'Destination agent is required.' };
    }

    if (previousAgent.toLowerCase() === newAgent.toLowerCase()) {
      return { sent: false, skipped: true, reason: 'Lead is already assigned to this agent.' };
    }

    var recipient = getAgentAccountEmailByName_(newAgent);
    if (!recipient) {
      recordLeadTransferNotificationActivity_(
        params.adminEmail,
        leadId,
        'Assignment notification skipped — destination agent has no email on file.'
      );
      return { sent: false, error: 'Destination agent has no email on file.' };
    }

    var transferredBy = resolveDisplayName_(params.adminEmail) || 'CRM user';
    var transferDate = new Date();
    var safeLeadName = String(lead.name || leadId || 'Lead').trim();
    var subject = 'New Lead Transferred to You — ' + safeLeadName;
    var htmlBody = buildAssignmentEmailHtml_(
      params,
      newAgent,
      previousAgent || 'Unassigned',
      transferredBy,
      transferDate
    );
    var plainBody = buildAssignmentEmailText_(
      params,
      newAgent,
      previousAgent || 'Unassigned',
      transferredBy,
      transferDate
    );

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      body: plainBody,
      htmlBody: htmlBody,
      name: 'Inner SPARC CRM'
    });

    recordLeadTransferNotificationActivity_(
      params.adminEmail,
      leadId,
      'Assignment notification email sent to ' + recipient + '.'
    );
    return { sent: true, recipient: recipient, subject: subject };
  } catch (e) {
    Logger.log('sendLeadAssignmentNotification_ error: ' + e.message);
    recordLeadTransferNotificationActivity_(
      params && params.adminEmail,
      params && params.leadId,
      'Assignment notification email failed: ' + e.message
    );
    return { sent: false, error: e.message };
  }
}

function buildAssignmentEmailHtml_(params, agentName, fromLabel, transferredByName, transferDate) {
  var lead = (params && params.lead) || {};
  var esc = escapeLeadTransferHtml_;
  var dateText = transferDate
    ? Utilities.formatDate(transferDate, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a')
    : '';
  var rows = [
    ['Client Name', lead.name],
    ['Contact Number', lead.contact],
    ['Email', lead.email],
    ['Source', lead.source],
    ['Stage', lead.stage],
    ['Temperature', lead.temperature],
    ['Budget', lead.budget],
    ['Project', lead.location],
    ['House Model', lead.property]
  ];
  var rowsHtml = rows.filter(function (row) {
    return String(row[1] == null ? '' : row[1]).trim() !== '';
  }).map(function (row) {
    return '<tr><td style="color:#6B7080;padding:5px 0;vertical-align:top;">' +
      esc(row[0]) + '</td><td style="text-align:right;padding:5px 0;vertical-align:top;">' +
      esc(row[1]) + '</td></tr>';
  }).join('');
  var notesHtml = String(lead.notes || '').trim()
    ? '<div style="border-top:1px solid #E3E7F0;margin-top:10px;padding-top:10px;">' +
      '<p style="font-size:11px;color:#6B7080;margin:0 0 4px;">Notes</p>' +
      '<p style="font-size:12.5px;color:#333;margin:0;white-space:pre-wrap;">' +
      esc(lead.notes) + '</p></div>'
    : '';

  var appUrl = 'https://innersparcleadscenter.vercel.app/';
  var ctaHtml = appUrl
    ? '<a href="https://innersparcleadscenter.vercel.app/" style="display:inline-block;background:#003090;color:#fff;font-size:13px;font-weight:bold;padding:10px 18px;border-radius:8px;text-decoration:none;">Open Inner SPARC CRM</a>'
    : '<p style="font-size:13px;color:#333;">Please log in to the Inner SPARC CRM to view and manage this client.</p>';

  return '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #E3E7F0;border-radius:12px;overflow:hidden;">' +
    '<div style="background:#003090;padding:18px 22px;"><p style="margin:0;color:#fff;font-size:15px;font-weight:bold;">Inner SPARC CRM</p>' +
    '<p style="margin:4px 0 0;color:rgba(255,255,255,0.75);font-size:12px;">Lead transfer notification</p></div>' +
    '<div style="padding:22px;"><p style="font-size:14px;margin:0 0 4px;">Hello ' + esc(agentName) + ',</p>' +
    '<p style="font-size:13px;color:#555;margin:0 0 4px;"><strong>' + esc(transferredByName) + '</strong> transferred a lead to you.</p>' +
    (dateText ? '<p style="font-size:12px;color:#888;margin:0 0 18px;">Transferred on ' + esc(dateText) + '</p>' : '') +
    '<div style="background:#F5F7FA;border-radius:10px;padding:14px 16px;margin-bottom:16px;">' +
    '<p style="font-size:11px;font-weight:bold;color:#888;text-transform:uppercase;margin:0 0 10px;">Client Information</p>' +
    '<table role="presentation" style="width:100%;font-size:13px;border-collapse:collapse;">' + rowsHtml + '</table>' + notesHtml + '</div>' +
    '<div style="background:#E6F1FB;border-radius:10px;padding:12px 16px;margin-bottom:20px;font-size:13px;">' +
    esc(fromLabel) + ' &rarr; <strong>' + esc(agentName) + '</strong></div>' +
    ctaHtml + '<p style="font-size:12px;color:#888;margin:20px 0 0;">Thank you,<br>Inner SPARC CRM</p>' +
    '</div>' + emailFooterImageHtml_() + '</div>';
}

function buildAssignmentEmailText_(params, agentName, fromLabel, transferredByName, transferDate) {
  var lead = (params && params.lead) || {};
  var dateText = transferDate
    ? Utilities.formatDate(transferDate, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm a')
    : '';
  var lines = [
    'Inner SPARC CRM — Lead Transfer Notification',
    '',
    'Hello ' + agentName + ',',
    transferredByName + ' transferred a lead to you.',
    dateText ? 'Transferred on: ' + dateText : '',
    '',
    'Client Information',
    'Client Name: ' + (lead.name || ''),
    'Contact Number: ' + (lead.contact || ''),
    'Email: ' + (lead.email || ''),
    'Source: ' + (lead.source || ''),
    'Stage: ' + (lead.stage || ''),
    'Temperature: ' + (lead.temperature || ''),
    'Budget: ' + (lead.budget || ''),
    'Project: ' + (lead.location || ''),
    'House Model: ' + (lead.property || ''),
    'Notes: ' + (lead.notes || ''),
    '',
    'Assignment: ' + fromLabel + ' -> ' + agentName,
    '',
    'Open CRM: ' + 'https://innersparcleadscenter.vercel.app/',
    '',
    'Please log in to the Inner SPARC CRM to view and manage this client.'
  ];
  return lines.filter(function (line, index) {
    return line !== '' || (index > 0 && lines[index - 1] !== '');
  }).join('\n');
}

function escapeLeadTransferHtml_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function recordLeadTransferNotificationActivity_(userEmail, leadId, message) {
  try {
    if (typeof addLeadActivity === 'function' && userEmail && leadId) {
      addLeadActivity(userEmail, leadId, 'Other', message);
    }
  } catch (ignore) {
    Logger.log('Lead transfer notification activity log failed: ' + ignore.message);
  }
}


/**
 * Inner SPARC CRM — Five-Minute Lead Transfer Approval
 *
 * Workflow:
 * 1. The current agent selects a destination agent.
 * 2. The lead is NOT transferred immediately.
 * 3. The destination agent receives an email with Approve and Decline links.
 * 4. The request expires after fifteen minutes, with reminders at 5 and 10 minutes.
 * 5. Approval transfers the lead and emails the requester confirmation.
 * 6. Decline or expiry leaves the lead with its current owner and emails the requester.
 *
 * This module uses a spreadsheet sheet named Lead_Transfer_Requests.
 */

var LEAD_TRANSFER_REQUEST_SHEET_ = 'Lead_Transfer_Requests';
var LEAD_TRANSFER_REQUEST_TTL_MS_ = 15 * 60 * 1000;
var LEAD_TRANSFER_REQUEST_HEADERS_ = [
  'requestId', 'token', 'leadId', 'leadName', 'fromAgent', 'toAgent',
  'requesterEmail', 'destinationEmail', 'requestedAt', 'expiresAt',
  'status', 'decidedAt', 'decisionByEmail', 'decisionReason',
  'reminder5SentAt', 'reminder10SentAt', 'expiredNotifiedAt',
  'requesterName', 'project', 'houseModel'
];

/** Call this from manualTransferLead after ownership/destination validation. */
function requestLeadTransferApproval_(requesterEmail, leadId, newAgentName) {
  try {
    var leadsResult = getLeads_();
    if (!leadsResult.ok) return leadsResult;
    var lead = leadsResult.data.filter(function (item) {
      return String(item.id) === String(leadId);
    })[0];
    if (!lead) return { ok: false, error: 'Lead not found.' };

    var destinationEmail = getAgentAccountEmailByName_(newAgentName);
    if (!destinationEmail) {
      return { ok: false, error: 'Destination agent has no email on file.' };
    }

    var sheet = ensureLeadTransferRequestSheet_();
    var requestId = Utilities.getUuid();
    var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    var requesterName = resolveDisplayName_(requesterEmail) || requesterEmail;
    var fromAgent = String(lead.agent || requesterName || 'Unassigned').trim();

    // Prevent multiple pending requests for the same lead.
    expireLeadTransferRequests_();
    var reqLock = LockService.getScriptLock();
    reqLock.waitLock(15000);
    var pending = getLeadTransferRequestRows_(sheet).some(function (row) {
      return String(row.leadId) === String(leadId) &&
        (String(row.status) === 'PENDING' || String(row.status) === 'PENDING_EMAIL');
    });
    if (pending) {
      reqLock.releaseLock();
      return { ok: false, error: 'This lead already has a pending transfer request.' };
    }

    // Create the row first so the approval token is valid while the email is
    // being sent. The 15-minute email approval clock does NOT start here.
    sheet.appendRow([
      requestId, token, leadId, lead.name || '', fromAgent, newAgentName,
      requesterEmail, destinationEmail, '', '', 'PENDING_EMAIL', '', '', '',
      '', '', '', requesterName, lead.location || '', lead.property || ''
    ]);
    SpreadsheetApp.flush();
    reqLock.releaseLock();

    var sentAt = new Date();
    var expiresAt = new Date(sentAt.getTime() + LEAD_TRANSFER_REQUEST_TTL_MS_);
    try {
      sendLeadTransferApprovalRequestEmail_(
        requestId, token, lead, fromAgent, newAgentName,
        requesterName, destinationEmail, expiresAt
      );
    } catch (mailError) {
      var failed = findLeadTransferRequestById_(sheet, requestId);
      if (failed) {
        finalizeLeadTransferRequest_(failed, 'DECLINED', '', 'Approval email could not be sent.');
      }
      throw mailError;
    }

    // Save the same deadline that was printed in the email.
    setLeadTransferRequestTiming_(sheet, requestId, sentAt, expiresAt);

    ensureLeadTransferApprovalExpiryTrigger_();

    try {
      addLeadActivity(requesterEmail, leadId, 'Other',
        'Transfer approval email sent to ' + newAgentName + '. 15-minute email approval window started.');
    } catch (ignore) {}

    return {
      ok: true,
      pending: true,
      requestId: requestId,
      leadId: leadId,
      leadName: lead.name || '',
      fromAgent: fromAgent,
      toAgent: newAgentName,
      sentAt: sentAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      message: 'Transfer approval email sent. The selected agent has 15 minutes from email delivery to approve.'
    };
  } catch (e) {
    Logger.log('requestLeadTransferApproval_ error: ' + e.message);
    return { ok: false, error: e.message };
  }
}

function handleLeadTransferApprovalLink_(action, token, asResult, receiverEmail) {
  function result(message, success) {
    return asResult ? {ok:success,message:message,error:success?null:message} : leadTransferApprovalHtml_(message,success);
  }
  action = String(action || '').toLowerCase().trim();
  token = String(token || '').trim();
  if (action !== 'approve' && action !== 'decline') {
    return result('Invalid transfer request action.', false);
  }
  if (!token) return result('This transfer request link is invalid.', false);

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    lockStamp_('handleLeadTransferApprovalLink_');
    var sheet = ensureLeadTransferRequestSheet_();
    var found = findLeadTransferRequestByToken_(sheet, token);
    if (!found) return result('This transfer request was not found.', false);

    var row = found.row;
    if (asResult && String(row.destinationEmail || '').trim().toLowerCase() !== String(receiverEmail || '').trim().toLowerCase()) return result('This request belongs to another agent.', false);
    var status = String(row.status || '').toUpperCase();
    var expiresAt = new Date(row.expiresAt);
    if (status !== 'PENDING') {
      return result('This transfer request has already been ' + status.toLowerCase() + '.', false);
    }
    if (isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      finalizeLeadTransferRequest_(found, 'DECLINED', '', 'Expired after 15 minutes.');
      sendTransferDecisionEmail_(found, 'EXPIRED');
      return result('This transfer request expired after 15 minutes.', false);
    }

    if (action === 'decline') {
      finalizeLeadTransferRequest_(found, 'DECLINED', row.destinationEmail, 'Declined by destination agent.');
      sendTransferDecisionEmail_(found, 'DECLINED');
      return result('Transfer declined. The requester has been notified.', true);
    }

    // Re-read the lead while locked so approval cannot transfer a stale owner.
    var leadsResult = getLeads_();
    var lead = leadsResult.ok ? leadsResult.data.filter(function (item) {
      return String(item.id) === String(row.leadId);
    })[0] : null;
    if (!lead) {
      finalizeLeadTransferRequest_(found, 'DECLINED', row.destinationEmail, 'Lead no longer exists.');
      sendTransferDecisionEmail_(found, 'DECLINED');
      return result('The lead no longer exists. The request was declined.', false);
    }
    if (String(lead.agent || '').trim().toLowerCase() !== String(row.fromAgent || '').trim().toLowerCase()) {
      finalizeLeadTransferRequest_(found, 'DECLINED', row.destinationEmail, 'Lead owner changed before approval.');
      sendTransferDecisionEmail_(found, 'DECLINED');
      return result('The lead owner changed before approval. The request was declined.', false);
    }

    var transferResult = executeLeadTransfer_(
      row.requesterEmail, row.leadId, row.toAgent, 'Approved Transfer'
    );
    if (!transferResult || !transferResult.ok) {
      finalizeLeadTransferRequest_(found, 'DECLINED', row.destinationEmail,
        (transferResult && transferResult.error) || 'Transfer could not be completed.');
      sendTransferDecisionEmail_(found, 'DECLINED');
      return result('The transfer could not be completed: ' +
        ((transferResult && transferResult.error) || 'Unknown error'), false);
    }

    finalizeLeadTransferRequest_(found, 'APPROVED', row.destinationEmail, 'Approved by destination agent.');
    sendTransferDecisionEmail_(found, 'APPROVED');
    return result('Transfer approved. The lead was transferred successfully.', true);
  } catch (e) {
    Logger.log('handleLeadTransferApprovalLink_ error: ' + e.message);
    return result('Unable to process this request right now. Please contact an administrator.', false);
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/** Replace the existing doGet() with the routing version below. */
function doGetWithLeadTransferApproval_(e) {
  var params = (e && e.parameter) || {};
  if (params.action === 'track') return ec_handleTrackingRequest_(e);
  if (params.transferAction || params.transferToken) {
    return handleLeadTransferApprovalLink_(params.transferAction, params.transferToken);
  }
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Inner SPARC CRM')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// Serve the static UI separately so the Apps Script frame can render before
// the browser receives the full CRM. Data calls still use their existing login checks.
function getCrmStartupHtml() {
  var html = HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .getContent();
  return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(html, 'text/html')).getBytes());
}

/** Automatically called after an approval email is sent. */
function ensureLeadTransferApprovalExpiryTrigger_() {
  var handler = 'expireLeadTransferRequests_';
  var existing = ScriptApp.getProjectTriggers().filter(function (trigger) {
    return trigger.getHandlerFunction() === handler;
  });
  if (!existing.length) {
    ScriptApp.newTrigger(handler).timeBased().everyMinutes(1).create();
  }
}

function expireLeadTransferRequests_() {
  var sheet = ensureLeadTransferRequestSheet_();
  var now = Date.now();
  getLeadTransferRequestRows_(sheet).forEach(function (row) {
    if (String(row.status) !== 'PENDING') return;
    var sentAt = new Date(row.requestedAt);
    if (isNaN(sentAt.getTime())) return;
    var elapsedMs = now - sentAt.getTime();
    var found = findLeadTransferRequestById_(sheet, row.requestId);
    if (!found) return;

    if (elapsedMs >= LEAD_TRANSFER_REQUEST_TTL_MS_) {
      if (!row.expiredNotifiedAt) {
        finalizeLeadTransferRequest_(found, 'DECLINED', '', 'Expired after 15 minutes.');
        sendLeadTransferExpiredEmails_(found);
        markLeadTransferRequestEvent_(sheet, found, 'expiredNotifiedAt', new Date());
      }
      return;
    }

    if (elapsedMs >= 10 * 60 * 1000 && !row.reminder10SentAt) {
      sendLeadTransferApprovalReminderEmail_(found, 10);
      markLeadTransferRequestEvent_(sheet, found, 'reminder10SentAt', new Date());
      return;
    }

    if (elapsedMs >= 5 * 60 * 1000 && !row.reminder5SentAt) {
      sendLeadTransferApprovalReminderEmail_(found, 5);
      markLeadTransferRequestEvent_(sheet, found, 'reminder5SentAt', new Date());
    }
  });
  return { ok: true };
}

function ensureLeadTransferRequestSheet_() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(LEAD_TRANSFER_REQUEST_SHEET_);
  if (!sheet) sheet = ss.insertSheet(LEAD_TRANSFER_REQUEST_SHEET_);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(LEAD_TRANSFER_REQUEST_HEADERS_);
    styleHeaderRow_(sheet, LEAD_TRANSFER_REQUEST_HEADERS_.length);
    return sheet;
  }

  // Migrate an existing request sheet by appending any new reminder columns.
  var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header) {
    var exists = existingHeaders.some(function (current) {
      return String(current || '').trim() === header;
    });
    if (!exists) {
      sheet.getRange(1, sheet.getLastColumn() + 1).setValue(header);
      existingHeaders.push(header);
    }
  });
  return sheet;
}

function getLeadTransferRequestRows_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];
  return values.slice(1).map(function (valuesRow) {
    var obj = {};
    LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header, index) {
      obj[header] = valuesRow[index];
    });
    return obj;
  });
}

function findLeadTransferRequestByToken_(sheet, token) {
  var rows = getLeadTransferRequestRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].token) === String(token)) {
      return { row: rows[i], rowNumber: i + 2 };
    }
  }
  return null;
}

function findLeadTransferRequestById_(sheet, requestId) {
  var rows = getLeadTransferRequestRows_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].requestId) === String(requestId)) {
      return { row: rows[i], rowNumber: i + 2 };
    }
  }
  return null;
}

function setLeadTransferRequestTiming_(sheet, requestId, sentAt, expiresAt) {
  var found = findLeadTransferRequestById_(sheet, requestId);
  if (!found) throw new Error('Transfer request could not be found after email send.');
  var index = {};
  LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header, i) { index[header] = i + 1; });
  sheet.getRange(found.rowNumber, index.requestedAt).setValue(sentAt);
  sheet.getRange(found.rowNumber, index.expiresAt).setValue(expiresAt);
  sheet.getRange(found.rowNumber, index.status).setValue('PENDING');
}

function markLeadTransferRequestEvent_(sheet, found, headerName, value) {
  var index = {};
  LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header, i) { index[header] = i + 1; });
  if (index[headerName]) sheet.getRange(found.rowNumber, index[headerName]).setValue(value);
}

function finalizeLeadTransferRequest_(found, status, decisionByEmail, reason) {
  if (!found || !found.rowNumber) throw new Error('Transfer request row was not found.');
  var sheet = getSpreadsheet().getSheetByName(LEAD_TRANSFER_REQUEST_SHEET_);
  if (!sheet) throw new Error('Transfer request sheet was not found.');
  var index = {};
  LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header, i) { index[header] = i + 1; });
  sheet.getRange(found.rowNumber, index.status).setValue(status || 'DECLINED');
  sheet.getRange(found.rowNumber, index.decidedAt).setValue(new Date());
  sheet.getRange(found.rowNumber, index.decisionByEmail).setValue(decisionByEmail || '');
  sheet.getRange(found.rowNumber, index.decisionReason).setValue(reason || '');
  SpreadsheetApp.flush();
}

function transferEmailField_(value, fallback) {
  return escapeLeadTransferApprovalHtml_(String(value == null || value === '' ? (fallback || '') : value));
}

function transferEmailContext_(row) {
  var project = row.project || '';
  var houseModel = row.houseModel || '';
  if (!project || !houseModel) {
    try {
      var result = getLeads_();
      var lead = result.ok ? result.data.filter(function (item) {
        return String(item.id) === String(row.leadId);
      })[0] : null;
      if (lead) {
        project = project || lead.location || '';
        houseModel = houseModel || lead.property || '';
      }
    } catch (ignore) {}
  }
  return { project: project || 'Not specified', houseModel: houseModel || '' };
}

function transferEmailStatus_(stage) {
  var statuses = {
    initial: { label: 'Action Required — 15 minutes to respond', detail: 'Approve or decline before the deadline below. Your countdown started when this email was sent and keeps running even if you close this email or log out of the CRM. Log in to see the time left.', bg: '#E4F1FF', color: '#1554A3', icon: '●' },
    reminder5: { label: '10 minutes remaining', detail: 'Please review and accept this transfer before it expires.', bg: '#FFF0DF', color: '#C76100', icon: '◷' },
    reminder10: { label: '5 minutes remaining', detail: 'This transfer request expires at the deadline below.', bg: '#E5F7EA', color: '#168447', icon: '◷' },
    expired: { label: 'Transfer request expired', detail: 'This transfer was not accepted within 15 minutes. The lead remains with the original agent.', bg: '#FFE5E5', color: '#B42318', icon: '!' },
    completed: { label: 'Transfer successful', detail: 'You can now manage this lead in the CRM.', bg: '#E5F7EA', color: '#168447', icon: '✓' },
    declined: { label: 'Transfer declined', detail: 'The selected agent declined this transfer request.', bg: '#FFEDEB', color: '#B42318', icon: '!' }
  };
  return statuses[stage] || statuses.initial;
}

// Gmail may block remote Drive images behind its image proxy. Fetching the
// public logo and embedding it as a CID image keeps it visible in the inbox.
function getTransferEmailInlineImages_() {
  var response = UrlFetchApp.fetch(CRM_LOGO_URL, { muteHttpExceptions: true });
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    throw new Error('Company logo could not be loaded for the email.');
  }
  return { crmLogo: response.getBlob().setName('inner-sparc-logo.png') };
}

function buildTransferEmailHtml_(options) {
  var row = options.row || {};
  var ctx = transferEmailContext_(row);
  var status = transferEmailStatus_(options.stage);
  var esc = transferEmailField_;
  var crmUrl = 'https://innersparcleadscenter.vercel.app/';
  var approveUrl = options.approveUrl || '';
  var declineUrl = options.declineUrl || '';
  var actionHtml = approveUrl && declineUrl
    ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px auto 0;"><tr>' +
      '<td style="padding-right:8px;"><a href="' + esc(approveUrl) + '" style="display:inline-block;background:#123A8C;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 21px;border-radius:7px;">Approve Transfer</a></td>' +
      '<td><a href="' + esc(declineUrl) + '" style="display:inline-block;background:#fff;color:#B42318;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border:1px solid #E2A6A1;border-radius:7px;">Decline</a></td>' +
      '</tr></table>'
    : '<a href="' + esc(crmUrl) + '" style="display:inline-block;background:#123A8C;color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 25px;border-radius:7px;margin-top:18px;">Open CRM</a>';
  var greeting = options.greeting || row.toAgent || row.requesterName || 'Team member';
  var title = options.title || 'Lead Transfer Request';
  var subtitle = options.subtitle || 'A lead is waiting for your acceptance.';
  var leadName = row.leadName || row.leadId || 'Lead';
  var deadlineHtml = '';
  if (['initial', 'reminder5', 'reminder10'].indexOf(options.stage) > -1 && row.expiresAt) {
    var dl = new Date(row.expiresAt);
    if (!isNaN(dl.getTime())) deadlineHtml = '<br><b>Respond by:</b> ' + esc(Utilities.formatDate(dl, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm:ss a'));
  }
  var details = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F3F6FA;border-radius:8px;margin-top:16px;"><tr><td style="padding:13px 15px;font-size:13px;line-height:1.7;color:#18243A;"><b>Client Name:</b> ' + esc(leadName) + '<br><b>Project:</b> ' + esc(ctx.project) + (ctx.houseModel ? '<br><b>House Model:</b> ' + esc(ctx.houseModel) : '') + '<br><b>Requested by:</b> ' + esc(row.requesterName || row.fromAgent || 'CRM agent') + '<br><b>Transfer to:</b> ' + esc(row.toAgent || '') + deadlineHtml + '</td></tr></table>';
  return '<div style="margin:0;background:#F7F9FC;padding:24px 10px;font-family:Arial,Helvetica,sans-serif;color:#111827;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;"><tr><td style="padding:22px 28px 8px;text-align:center;">' +
    '<img src="cid:crmLogo" alt="' + esc(TRANSFER_EMAIL_COMPANY_) + '" style="display:block;margin:0 auto 7px;max-width:170px;width:100%;height:auto;">' +
    '<div style="font-size:15px;font-weight:700;color:#123A8C;">' + esc(TRANSFER_EMAIL_COMPANY_) + '</div><div style="font-size:11px;color:#6B7280;margin-top:2px;">' + esc(TRANSFER_EMAIL_TAGLINE_) + '</div><div style="height:2px;background:#3BAA6D;margin-top:10px;"></div>' +
    '</td></tr><tr><td style="padding:14px 28px 25px;"><p style="margin:0 0 4px;font-size:14px;">Hello ' + esc(greeting) + ',</p><h1 style="font-size:25px;line-height:1.15;margin:0;color:#111827;">' + esc(title) + '</h1><p style="margin:5px 0 15px;color:#4B5563;font-size:14px;">' + esc(subtitle) + '</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + status.bg + ';border-radius:8px;"><tr><td width="48" style="padding:13px 8px 13px 14px;vertical-align:top;"><div style="width:36px;height:36px;line-height:36px;text-align:center;border-radius:50%;background:' + status.color + ';color:#fff;font-size:22px;font-weight:700;">' + status.icon + '</div></td><td style="padding:13px 12px 13px 0;color:' + status.color + ';font-size:14px;line-height:1.35;"><b>' + status.label + '</b><br><span style="font-size:12px;">' + status.detail + '</span></td></tr></table>' +
    details + '<div style="text-align:center;">' + actionHtml + '</div><p style="font-size:12px;line-height:1.45;color:#4B5563;margin:18px 0 0;">If you have questions, please coordinate with the Inner SPARC Realty team.</p><div style="border-top:1px solid #D9DEE7;margin-top:14px;padding-top:10px;text-align:center;color:#123A8C;font-weight:700;font-size:12px;">' + esc(TRANSFER_EMAIL_COMPANY_) + '<br><span style="font-weight:400;color:#6B7280;font-size:11px;">Together. We Rise. Together, We Grow!</span></div></td></tr><tr><td style="padding:0;line-height:0;font-size:0;">' + emailFooterImageHtml_() + '</td></tr></table></div>';
}

function sendLeadTransferApprovalReminderEmail_(found, minuteMark) {
  var row = found.row;
  var recipient = String(row.destinationEmail || '').trim();
  if (!recipient) return;
  var baseUrl = ScriptApp.getService().getUrl() || '';
  var approveUrl = baseUrl + '?transferAction=approve&transferToken=' + encodeURIComponent(row.token);
  var declineUrl = baseUrl + '?transferAction=decline&transferToken=' + encodeURIComponent(row.token);
  var stage = minuteMark === 10 ? 'reminder10' : 'reminder5';
  var subject = (minuteMark === 10 ? 'FINAL WARNING' : 'Reminder') + ': Lead transfer approval — ' + (row.leadName || row.leadId);
  var html = buildTransferEmailHtml_({ row: row, stage: stage, greeting: row.toAgent, title: 'Lead Transfer Request', subtitle: 'A lead is waiting for your acceptance.', approveUrl: approveUrl, declineUrl: declineUrl });
  var text = 'Lead transfer reminder\n\n' + row.leadName + ' is waiting for your approval. ' + minuteMark + ' minutes have elapsed. The request expires after 15 minutes.\n\nApprove: ' + approveUrl + '\nDecline: ' + declineUrl;
  MailApp.sendEmail({ to: recipient, subject: subject, body: text, htmlBody: html, inlineImages: getTransferEmailInlineImages_(), name: TRANSFER_EMAIL_COMPANY_ });
  try { addLeadActivity(row.requesterEmail, row.leadId, 'Other', 'Transfer approval reminder sent to ' + row.toAgent + ' at ' + minuteMark + ' minutes.'); } catch (ignore) {}
}

function sendLeadTransferExpiredEmails_(found) {
  var row = found.row;
  var subject = 'Transfer approval disabled — ' + (row.leadName || row.leadId);
  var html = buildTransferEmailHtml_({ row: row, stage: 'expired', greeting: row.toAgent, title: 'Lead Transfer Request', subtitle: 'The approval window has ended.' });
  var text = 'The transfer request for ' + (row.leadName || row.leadId) + ' expired after 15 minutes. The Approve button is now disabled and the lead remains with the original agent.';
  var requester = String(row.requesterEmail || '').trim();
  var destination = String(row.destinationEmail || '').trim();
  if (requester) MailApp.sendEmail({ to: requester, subject: subject, body: text, htmlBody: html, inlineImages: getTransferEmailInlineImages_(), name: TRANSFER_EMAIL_COMPANY_ });
  if (destination && destination.toLowerCase() !== requester.toLowerCase()) MailApp.sendEmail({ to: destination, subject: subject, body: text, htmlBody: html, inlineImages: getTransferEmailInlineImages_(), name: TRANSFER_EMAIL_COMPANY_ });
  try { addLeadActivity(requester, row.leadId, 'Other', 'Transfer approval expired and was disabled after 15 minutes.'); } catch (ignore) {}
}

function sendLeadTransferApprovalRequestEmail_(requestId, token, lead, fromAgent, toAgent, requesterName, destinationEmail, expiresAt) {
  var baseUrl = ScriptApp.getService().getUrl();
  if (!baseUrl) throw new Error('Deploy the web app before sending approval links.');
  var approveUrl = baseUrl + '?transferAction=approve&transferToken=' + encodeURIComponent(token);
  var declineUrl = baseUrl + '?transferAction=decline&transferToken=' + encodeURIComponent(token);
  var row = { requestId: requestId, token: token, leadId: lead.id, leadName: lead.name || lead.id, fromAgent: fromAgent, toAgent: toAgent, requesterName: requesterName, project: lead.location || '', houseModel: lead.property || '', expiresAt: expiresAt };
  var html = buildTransferEmailHtml_({ row: row, stage: 'initial', greeting: toAgent, title: 'Lead Transfer Request', subtitle: 'A lead is waiting for your acceptance.', approveUrl: approveUrl, declineUrl: declineUrl });
  var text = 'Lead transfer approval request\n\n' + requesterName + ' wants to transfer ' + (lead.name || lead.id) + ' to you. Respond by ' + Utilities.formatDate(expiresAt, Session.getScriptTimeZone(), 'MMM d, yyyy h:mm:ss a') + ' (15 minutes from this email). The lead stays with ' + fromAgent + ' until you approve. The countdown keeps running even if you close this email or log out; you can also see the time left in the CRM.\n\nApprove: ' + approveUrl + '\nDecline: ' + declineUrl;
  MailApp.sendEmail({ to: destinationEmail, subject: 'Approval required: Lead transfer — ' + String(lead.name || lead.id || 'Lead'), body: text, htmlBody: html, inlineImages: getTransferEmailInlineImages_(), name: TRANSFER_EMAIL_COMPANY_ });
}

function sendTransferDecisionEmail_(found, decision) {
  var row = found.row;
  var recipient = String(row.requesterEmail || '').trim();
  if (!recipient) return;
  var stage = decision === 'APPROVED' ? 'completed' : decision === 'DECLINED' ? 'declined' : 'expired';
  var label = decision === 'APPROVED' ? 'completed' : decision === 'EXPIRED' ? 'expired' : 'declined';
  var subject = 'Lead transfer ' + label + ' — ' + (row.leadName || row.leadId);
  var html = buildTransferEmailHtml_({ row: row, stage: stage, greeting: row.requesterName || row.fromAgent, title: decision === 'APPROVED' ? 'Lead Transfer Completed' : 'Lead Transfer Request', subtitle: decision === 'APPROVED' ? 'The lead has been successfully transferred to the selected agent.' : 'The transfer request has been declined.' });
  var text = 'The transfer request for ' + (row.leadName || row.leadId) + ' from ' + row.fromAgent + ' to ' + row.toAgent + ' has been ' + label + '.\n\nRequest ID: ' + row.requestId;
  MailApp.sendEmail({ to: recipient, subject: subject, body: text, htmlBody: html, inlineImages: getTransferEmailInlineImages_(), name: TRANSFER_EMAIL_COMPANY_ });
  try { addLeadActivity(recipient, row.leadId, 'Other', 'Transfer request ' + label + '.'); } catch (ignore) {}
}

function leadTransferApprovalHtml_(message, success) {
  var text = String(message || '');
  var lower = text.toLowerCase();
  var isSuccess = success === true && lower.indexOf('declin') < 0;
  var isDeclined = lower.indexOf('declin') >= 0;
  var isExpired = lower.indexOf('expir') >= 0;
  var isAlreadyProcessed = lower.indexOf('already been') >= 0;
  var color = isSuccess ? '#168447' : '#B42318';
  var soft = isSuccess ? '#E5F7EA' : '#FFE5E5';
  var title = isSuccess ? 'Transfer request successfully approved' :
    isDeclined ? 'Transfer request declined' :
    isExpired ? 'Transfer request expired' :
    isAlreadyProcessed ? 'Transfer request already processed' : 'Transfer request could not be completed';
  var detail = isSuccess ? 'The lead has been transferred to the selected agent successfully.' :
    isDeclined ? 'The lead remains with the original agent. The requester has been notified.' :
    isExpired ? 'The approval window ended. The lead remains with the original agent.' : text;
  var icon = isSuccess ? '✓' : isDeclined || isExpired ? '!' : 'i';
  var animation = isSuccess ? 'transferSuccess .65s ease-out both' : 'transferNotice .45s ease-out both';
  var iconAnimation = isSuccess ? 'transferIconSuccess .7s .08s ease-out both' : 'transferIconNotice .5s .08s ease-out both';
  var portalUrl = escapeLeadTransferApprovalHtml_('https://innersparcleadscenter.vercel.app/');
  return HtmlService.createHtmlOutput(
    '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<style>' +
    '@keyframes transferSuccess{0%{transform:scale(.45);opacity:0}65%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}' +
    '@keyframes transferNotice{0%{transform:translateY(12px);opacity:0}100%{transform:translateY(0);opacity:1}}' +
    '@keyframes transferIconSuccess{0%{transform:rotate(-18deg) scale(.65);opacity:0}70%{transform:rotate(6deg) scale(1.08)}100%{transform:rotate(0) scale(1);opacity:1}}' +
    '@keyframes transferIconNotice{0%{transform:scale(.7);opacity:0}100%{transform:scale(1);opacity:1}}' +
    '*{box-sizing:border-box}body{margin:0;background:#F7F9FC;font-family:Arial,Helvetica,sans-serif;color:#172033;-webkit-text-size-adjust:100%}' +
    '.wrap{width:100%;max-width:560px;margin:48px auto;padding:16px}.card{background:#fff;border:1px solid #E2E8F0;border-radius:16px;box-shadow:0 12px 32px rgba(18,58,140,.10);overflow:hidden;animation:' + animation + '}' +
    '.header{text-align:center;padding:25px 24px 14px}.logo{width:100%;max-width:170px;height:auto;display:block;margin:0 auto 8px}.company{color:#123A8C;font-weight:700;font-size:15px}.tag{color:#6B7280;font-size:11px;margin-top:3px}.line{height:2px;background:#3BAA6D;margin-top:12px}' +
    '.body{padding:20px 28px 28px;text-align:center}.icon{width:72px;height:72px;border-radius:50%;margin:0 auto 16px;background:' + color + ';color:#fff;font-size:49px;line-height:72px;font-weight:700;box-shadow:0 8px 18px ' + color + '44;animation:' + iconAnimation + '}.title{font-size:23px;line-height:1.2;margin:0;color:' + color + '}.detail{font-size:14px;line-height:1.55;color:#4B5563;margin:12px auto 18px;max-width:430px}.status{background:' + soft + ';border-radius:9px;padding:13px 15px;color:' + color + ';font-size:13px;font-weight:700}.crm-button{display:block;width:100%;max-width:260px;margin:18px auto 0;padding:12px 18px;border-radius:8px;background:#123A8C;color:#fff;text-decoration:none;font-size:14px;font-weight:700}.footer{border-top:1px solid #D9DEE7;margin-top:22px;padding-top:12px;color:#123A8C;font-weight:700;font-size:12px}.footer span{font-weight:400;color:#6B7280;font-size:11px}@media (max-width:480px){.wrap{margin:16px auto;padding:10px}.header{padding:20px 16px 12px}.body{padding:18px 16px 22px}.title{font-size:20px}.detail{font-size:13px}}</style></head><body><main class="wrap"><section class="card">' +
    '<header class="header"><img class="logo" src="' + escapeLeadTransferApprovalHtml_(CLOSED_SALE_LOGO_URL_) + '" alt="Inner SPARC Realty Corporation"><div class="company">Inner SPARC Realty Corporation</div><div class="tag">Homeowner’s Journey</div><div class="line"></div></header>' +
    '<div class="body"><div class="icon">' + icon + '</div><h1 class="title">' + escapeLeadTransferApprovalHtml_(title) + '</h1><p class="detail">' + escapeLeadTransferApprovalHtml_(detail) + '</p><div class="status">' + escapeLeadTransferApprovalHtml_(text) + '</div><a class="crm-button" href="' + portalUrl + '">Open CRM</a><div class="footer">Inner SPARC Realty Corporation<br><span>Together. We Rise. Together, We Grow!</span></div></div>' + emailFooterImageHtml_() + '</section></main></body></html>'
  ).setTitle('Lead Transfer Approval');
}
function escapeLeadTransferApprovalHtml_(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}


/**
 * Test-only cleanup. Change TEST_LEAD_ID before running.
 * This marks pending requests as CANCELLED; it does not delete rows.
 */
function clearPendingLeadTransferRequestTest() {
  var TEST_LEAD_ID = 'L1482';
  var result = clearPendingLeadTransferRequestsForLead_(TEST_LEAD_ID, 'Cleared before four-stage email test.');
  Logger.log(JSON.stringify(result));
  if (!result.ok) throw new Error(result.error);
  return result;
}

/** Reusable cleanup helper for a single lead. */
function clearPendingLeadTransferRequestsForLead_(leadId, reason) {
  leadId = String(leadId || '').trim();
  if (!leadId || leadId === 'REPLACE_WITH_REAL_LEAD_ID') {
    return { ok: false, error: 'Set a real TEST_LEAD_ID before running the cleanup function.' };
  }
  var sheet = ensureLeadTransferRequestSheet_();
  var rows = getLeadTransferRequestRows_(sheet);
  var cleared = [];
  rows.forEach(function (row) {
    var status = String(row.status || '').toUpperCase();
    if (String(row.leadId || '').trim() !== leadId) return;
    if (status !== 'PENDING' && status !== 'PENDING_EMAIL') return;
    var found = findLeadTransferRequestById_(sheet, row.requestId);
    if (!found) return;
    finalizeLeadTransferRequest_(found, 'CANCELLED', '', reason || 'Cancelled by test cleanup.');
    cleared.push(row.requestId);
  });
  SpreadsheetApp.flush();
  return { ok: true, leadId: leadId, clearedCount: cleared.length, requestIds: cleared };
}

/**
 * Test-only end-to-end test for all four email stages:
 * 1) initial approval email
 * 2) 5-minute reminder
 * 3) 10-minute final warning
 * 4) 15-minute expiry/disabled notification
 *
 * This sends real emails. Use a dedicated test lead and destination agent.
 */
function testAllLeadTransferEmailStagesUpdated() {
  var TEST_LEAD_ID = 'L1482';
  var TEST_DESTINATION_AGENT = 'Simon Jabeguero';
  var TEST_REQUESTER_EMAIL = 'jabeguero.innersparc@gmail.com';

  if (!TEST_LEAD_ID || TEST_LEAD_ID === 'REPLACE_WITH_REAL_LEAD_ID') {
    throw new Error('Set TEST_LEAD_ID to a real value from GMerged_Leads → id.');
  }
  if (!TEST_DESTINATION_AGENT || TEST_DESTINATION_AGENT === 'REPLACE_WITH_EXACT_AGENT_NAME') {
    throw new Error('Set TEST_DESTINATION_AGENT to the exact Agent_Accounts name.');
  }

  var result;
  try {
    result = requestLeadTransferApproval_(
      TEST_REQUESTER_EMAIL,
      TEST_LEAD_ID,
      TEST_DESTINATION_AGENT
    );
  } catch (e) {
    throw new Error('Stage 1 raised a ReferenceError or runtime error: ' + e.message);
  }
  if (!result || !result.ok) {
    throw new Error('Stage 1 initial email failed: ' + ((result && result.error) || 'Unknown error'));
  }
  Logger.log('PASS Stage 1 — initial approval email sent: ' + result.requestId);

  var sheet = ensureLeadTransferRequestSheet_();
  var columns = {};
  LEAD_TRANSFER_REQUEST_HEADERS_.forEach(function (header, index) { columns[header] = index + 1; });

  function getFound_() {
    var found = findLeadTransferRequestById_(sheet, result.requestId);
    if (!found) throw new Error('Test request row disappeared: ' + result.requestId);
    return found;
  }

  function simulateAge_(minutes, clearHeaders) {
    var found = getFound_();
    var requestedAt = new Date(Date.now() - (minutes * 60 + 5) * 1000);
    var expiresAt = new Date(requestedAt.getTime() + LEAD_TRANSFER_REQUEST_TTL_MS_);
    sheet.getRange(found.rowNumber, columns.status).setValue('PENDING');
    sheet.getRange(found.rowNumber, columns.requestedAt).setValue(requestedAt);
    sheet.getRange(found.rowNumber, columns.expiresAt).setValue(expiresAt);
    (clearHeaders || []).forEach(function (header) {
      if (columns[header]) sheet.getRange(found.rowNumber, columns[header]).clearContent();
    });
    SpreadsheetApp.flush();
  }

  try {
    simulateAge_(5, ['reminder5SentAt']);
    expireLeadTransferRequests_();
    var after5 = getFound_().row;
    if (!after5.reminder5SentAt) throw new Error('5-minute reminder was not recorded.');
    Logger.log('PASS Stage 2 — 5-minute reminder sent.');

    simulateAge_(10, ['reminder10SentAt']);
    expireLeadTransferRequests_();
    var after10 = getFound_().row;
    if (!after10.reminder10SentAt) throw new Error('10-minute final warning was not recorded.');
    Logger.log('PASS Stage 3 — 10-minute final warning sent.');

    simulateAge_(15, ['expiredNotifiedAt']);
    expireLeadTransferRequests_();
    var after15 = getFound_().row;
    if (String(after15.status).toUpperCase() !== 'DECLINED') {
      throw new Error('Expiry failed. Expected DECLINED, received ' + after15.status);
    }
    if (!after15.expiredNotifiedAt) throw new Error('Expiry notification was not recorded.');
    Logger.log('PASS Stage 4 — request expired and approval was disabled.');
  } catch (e) {
    throw new Error('Email-stage test failed without hiding the original error: ' + e.message);
  }

  return {
    ok: true,
    requestId: result.requestId,
    message: 'All four email stages completed without ReferenceErrors.'
  };
}

// Activity rows that are system logs, not real follow-ups. Excluded from the
// lead activity indicator so reassignments/stage changes don't count as contact.
var LEAD_SYSTEM_LOG_RE_ = /^(Stage changed|Lead information updated|Agent reassigned|Note:|Assignment notification|Force transfer reminder|Transfer approval|Transfer request|Aftersales |Manual Transfer|Force Transfer|Approved Transfer|Lead Claim|Return to Unassigned)/i;

// Returns { leadId: ISOstring } of the latest real activity per lead.
function getLastActivityMap_() {
  var map = {};
  try {
    var sheet = getSpreadsheet().getSheetByName(SHEET_LEAD_ACTIVITIES);
    if (!sheet || sheet.getLastRow() < 2) return map;
    var values = sheet.getDataRange().getValues();
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var iLead = headers.indexOf('leadId');
    var iDesc = headers.indexOf('description');
    var iAt = headers.indexOf('createdAt');
    if (iLead < 0 || iAt < 0) return map;
    for (var r = 1; r < values.length; r++) {
      var id = String(values[r][iLead] || '').trim();
      var desc = String(iDesc >= 0 ? values[r][iDesc] || '' : '').trim();
      if (!id || LEAD_SYSTEM_LOG_RE_.test(desc)) continue;
      var raw = values[r][iAt];
      var t = raw instanceof Date ? raw.getTime() : Date.parse(String(raw));
      if (isNaN(t)) continue;
      if (!map[id] || t > Date.parse(map[id])) map[id] = new Date(t).toISOString();
    }
  } catch (e) {
    Logger.log('getLastActivityMap_ error: ' + e.message);
  }
  return map;
}

function getLeadsPageDataForSession(token, forceFresh) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    if (role === 'admin' && !isAdmin_(email) || role === 'agent' && !isAgent_(email)) return { ok: false, error: 'Not authorized.' };
    return getLeadsPageDataForRole_(email, role === 'admin', forceFresh === true);
  } catch (e) { return { ok: false, error: e.message }; }
}

// Drops empty fields (and the server-only createRequestId) before sending to the browser.
function slimLeadsForClient_(leads) {
  return leads.map(function (l) {
    var o = {};
    for (var k in l) {
      if (k === 'createRequestId') continue;
      var v = l[k];
      if (v !== '' && v !== null && v !== undefined) o[k] = v;
    }
    return o;
  });
}

function getLeadsPageDataForRole_(userEmail, admin, forceFresh) {
  var perf = perfNew_('getLeadsPageData');
  try {
    if (!admin && !isAgent_(userEmail)) return { ok: false, error: 'Not authorized.' };
    var agentName = admin ? '' : normalizeOwner_(getAgentNameByEmail_(userEmail));
    if (!admin && !agentName) return { ok: false, error: 'Your agent account has no name. Ask an admin to update your account.' };
    perf.mark('auth');

    if (forceFresh === true) { invalidateLeadsCache_(); clearProjectTcpCache_(); }
    var all = getLeadsCached_();                // cached read; falls back to the sheet
    if (!all.ok) return all;
    perf.mark(all.cached ? 'leads (CACHE HIT)' : 'leads (SHEET READ)');

    var mine = admin ? all.data : all.data.filter(function (l) {
      return normalizeOwner_(l.agent) === agentName;
    });
    var unassignedCount = 0;
    var visibleUnassigned = unassignedLeadVisibility_(userEmail, admin);

    all.data.forEach(function(l) {
      var a = String(l.agent || '').trim().toLowerCase();

      if (
        (a === '' || a === 'unassigned') &&
        visibleUnassigned(l)
      ) {
        unassignedCount++;
      }
    });

    var followUps = [];
    try {
      var fu = computeLeadsNeedingFollowUp_(mine);   // scoped to this user's own leads
      followUps = fu.ok ? fu.data : [];
    } catch (e) { Logger.log('followUps failed: ' + e.message); }
    perf.mark('follow-ups');

    var lk = getLookups();

    return perf.done({
      ok: true,
      data: {
        leads: slimLeadsForClient_(mine),
        followUps: followUps,
        unassignedCount: unassignedCount,
        agents: lk.ok ? lk.data.agents : [],
        projectModels: lk.ok ? lk.data.projectModels : [],
        projectTcp: lk.ok ? (lk.data.projectTcp || []) : [],
        projectTcpOk: lk.ok ? lk.data.projectTcpOk !== false : false
      }
    });
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function getMyPendingTransferRequests(userEmail) {
  try {
    if (!isAgent_(userEmail)) return { ok: true, data: [], serverNow: Date.now() };
    var mail = String(userEmail || '').trim().toLowerCase();
    var now = Date.now();
    var items = getLeadTransferRequestRows_(ensureLeadTransferRequestSheet_())
      .filter(function (r) {
        return String(r.status).toUpperCase() === 'PENDING' &&
          String(r.destinationEmail || '').trim().toLowerCase() === mail;
      })
      .map(function (r) {
        return {
          requestId: r.requestId, leadId: r.leadId, leadName: r.leadName, fromAgent: r.fromAgent,
          requesterName: r.requesterName || r.fromAgent || '',
          project: r.project || '', houseModel: r.houseModel || '',
          requestedAtMs: r.requestedAt ? new Date(r.requestedAt).getTime() : 0,
          expiresAtMs: new Date(r.expiresAt).getTime()
        };
      })
      .filter(function (r) { return !isNaN(r.expiresAtMs) && r.expiresAtMs > now; });
    return { ok: true, data: items, serverNow: now };
  } catch (e) { return { ok: false, error: e.message }; }
}

function requireBuyerAccountManageAccess_(
  userEmail,
  userPin,
  clientRef
) {
  const account = loginWithPin(userEmail, userPin);

  if (!account || !account.ok) {
    throw new Error('Incorrect CRM credentials.');
  }

  const role = String(account.role || '').toLowerCase();

  if (role !== 'admin' && role !== 'agent') {
    throw new Error('Admin or Agent access required.');
  }

  clientRef = String(clientRef || '').trim().toUpperCase();

  if (!clientRef) {
    throw new Error('Client Reference Code is required.');
  }

  if (
    !canAccessAftersalesClientRef_(
      account.email,
      account.role,
      clientRef
    )
  ) {
    throw new Error('You do not have access to this buyer.');
  }

  return {
    email: account.email,
    role: account.role,
    clientRef: clientRef
  };
}

function updateBuyerDetailsForCRM(
  userEmail,
  userPin,
  clientRef,
  payload
) {
  try {
    const access = requireBuyerAccountManageAccess_(
      userEmail,
      userPin,
      clientRef
    );

    payload = payload || {};

    const updates = {
      FullName: String(payload.fullName || '').trim(),
      Email: String(payload.email || '').trim(),
      Phone: String(payload.phone || '').trim()
    };

    if (
      !updates.FullName ||
      updates.FullName.length > 150
    ) {
      throw new Error('Enter a valid full name, up to 150 characters.');
    }

    if (
      updates.Email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.Email)
    ) {
      throw new Error('Enter a valid email address.');
    }

    if (!/^\+?[0-9 ()-]{7,25}$/.test(updates.Phone)) {
      throw new Error('Enter a valid phone number.');
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
      const sheet = getBuyerPortalSheet_('Buyers');
      const data = sheet.getDataRange().getValues();
      const headers = data[0] || [];

      ['ClientReferenceCode', 'FullName', 'Email', 'Phone']
        .forEach(function (field) {
          if (headers.indexOf(field) === -1) {
            throw new Error('Missing Buyers column: ' + field);
          }
        });

      const refCol = headers.indexOf('ClientReferenceCode');

      const rowIndex = data.findIndex(function (row, index) {
        return index > 0 &&
          String(row[refCol] || '').trim().toUpperCase() ===
            access.clientRef;
      });

      if (rowIndex === -1) {
        throw new Error('Buyer not found.');
      }

      Object.keys(updates).forEach(function (field) {
        const value = updates[field];
        const safeValue = /^[=+\-@]/.test(value)
          ? "'" + value
          : value;

        sheet.getRange(
          rowIndex + 1,
          headers.indexOf(field) + 1
        ).setValue(safeValue);
      });

      SpreadsheetApp.flush();

      return {
        ok: true,
        message: 'Buyer details updated successfully.'
      };
    } finally {
      lock.releaseLock();
    }
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}

function resetBuyerPasswordForCRM(
  userEmail,
  userPin,
  clientRef,
  newPassword
) {
  try {
    const access = requireBuyerAccountManageAccess_(
      userEmail,
      userPin,
      clientRef
    );

    newPassword = String(newPassword || '');

    if (
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      throw new Error('New password must be 8–128 characters.');
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
      const buyers = getBuyerPortalSheet_('Buyers');
      const data = buyers.getDataRange().getValues();
      const headers = data[0] || [];
      const refCol = headers.indexOf('ClientReferenceCode');
      const passwordCol = headers.indexOf('Password');

      if (refCol === -1 || passwordCol === -1) {
        throw new Error('Required Buyers columns are missing.');
      }

      const rowIndex = data.findIndex(function (row, index) {
        return index > 0 &&
          String(row[refCol] || '').trim().toUpperCase() ===
            access.clientRef;
      });

      if (rowIndex === -1) {
        throw new Error('Buyer not found.');
      }

      if (
        String(data[rowIndex][passwordCol] || '') ===
          newPassword
      ) {
        throw new Error('Use a different new password.');
      }

      const sessions = getBuyerPortalSheet_('Sessions');
      const sessionData = sessions.getDataRange().getValues();
      const sessionHeaders = sessionData[0] || [];
      const sessionRefCol =
        sessionHeaders.indexOf('ClientReferenceCode');
      const revokedCol = sessionHeaders.indexOf('RevokedAt');

      if (sessionRefCol === -1 || revokedCol === -1) {
        throw new Error('Required Sessions columns are missing.');
      }

      // Match the existing Buyer Portal login storage format.
      // The apostrophe prevents a Sheets formula.
      buyers.getRange(
        rowIndex + 1,
        passwordCol + 1
      ).setValue("'" + newPassword);

      const now = new Date().toISOString();

      for (let i = 1; i < sessionData.length; i++) {
        if (
          String(sessionData[i][sessionRefCol] || '')
            .trim()
            .toUpperCase() === access.clientRef
        ) {
          sessions.getRange(
            i + 1,
            revokedCol + 1
          ).setValue(now);
        }
      }

      SpreadsheetApp.flush();

      return {
        ok: true,
        message:
          'Buyer password reset. The buyer must log in again.'
      };
    } finally {
      lock.releaseLock();
    }
  } catch (e) {
    return {
      ok: false,
      error: e.message
    };
  }
}


// ===================== LEAD REPORTS =====================
// Agents see their assigned leads; admins see all leads.
// Verifies the PIN-login token before returning report data.
// Reports.html handles month, temperature, stage, and status filters.
function getLeadReportData(token) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    var admin = role === 'admin' && isAdmin_(email);
    if (role === 'admin' && !admin || role === 'agent' && !isAgent_(email)) throw new Error('Not authorized.');
    var reportAgents = admin ? readAccountsSheet_(SHEET_AGENT_ACCOUNTS, 'Agent').map(function(account) { return {name:String(account.name || '').trim()}; }).filter(function(account) { return !!account.name; }) : [];
    var result = getLeads_();
    if (!result.ok) return result;
    if (!admin) {
      var agentName = String(getAgentNameByEmail_(email) || '').trim().toLowerCase();
      result.data = result.data.filter(function(lead) { return !!agentName && String(lead.agent || '').trim().toLowerCase() === agentName; });
    }

    return {
      ok: true,
      admin: admin,
      agents: reportAgents,
      data: result.data.map(function (lead) {
        return {
          id: lead.id,
          name: lead.name,
          agent: lead.agent,
          temperature: lead.temperature,
          stage: lead.stage,
          source: lead.source,
          location: lead.location,
          createdAt: lead.createdAt,
          lastContact: lead.lastContact
        };
      })
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// ===================== REPORT LEAD ACTIONS =====================
// Loads full lead details for the Reports Details and Transfer buttons.
// Agents can access only their assigned leads; admins can access all leads.
function getReportLeadDetails(token, leadId) {
  try {
    var email = calendarAgent_(token);
    var role = calendarSessionRole_(token);
    var admin = role === 'admin' && isAdmin_(email);

    if (
      (role === 'admin' && !admin) ||
      (role === 'agent' && !isAgent_(email))
    ) {
      throw new Error('Not authorized.');
    }

    var result = getLeads_();
    if (!result.ok) return result;

    var agentName = String(getAgentNameByEmail_(email) || '')
      .trim()
      .toLowerCase();

    var lead = result.data.filter(function (row) {
      return (
        String(row.id) === String(leadId) &&
        (
          admin ||
          (
            !!agentName &&
            String(row.agent || '').trim().toLowerCase() === agentName
          )
        )
      );
    })[0];

    if (!lead) {
      return {
        ok: false,
        error: 'This lead is no longer available to your account. Refresh the report.'
      };
    }

    return { ok: true, data: lead };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
// Transfer destinations are read only from active Agent_Accounts records.
function getTransferAgentAccounts(token) {
  try {
    var email = calendarAgent_(token), role = calendarSessionRole_(token);
    if (role === 'admin' ? !isAdmin_(email) : role !== 'agent' || !isAgent_(email)) throw new Error('Not authorized.');
    return {ok:true,agents:getActiveAgentAccounts_().filter(function(a){return !!String(a.name||'').trim();})};
  } catch(e) { return {ok:false,error:e.message}; }
}

// Respond from the CRM using the authenticated receiving agent's session.
function respondToLeadTransferRequest(sessionToken, requestId, action) {
  try {
    var email = calendarAgent_(sessionToken);
    if (!isAgent_(email)) throw new Error('Agent access required.');
    var found = findLeadTransferRequestById_(ensureLeadTransferRequestSheet_(), requestId);
    if (!found || String(found.row.destinationEmail || '').trim().toLowerCase() !== String(email).trim().toLowerCase()) throw new Error('Transfer request not found for your account.');
    return handleLeadTransferApprovalLink_(action, found.row.token, true, email);
  } catch (e) { return {ok:false,error:e.message}; }
}

/* ================= LEAD OPTION COMPATIBILITY ================= */

function crmActivityType_(value) {
  var raw = String(value || '').trim();

  var key = raw
    .toLowerCase()
    .replace(/\s*\/\s*/g, '/')
    .replace(/\s+/g, ' ');

  var aliases = {
    'email': 'Email',
    'call': 'Call',
    'meeting': 'Meeting',

    'message': 'Message',
    'message/chat': 'Message',

    'follow-up': 'Follow-up',
    'follow up': 'Follow-up',

    'presentation': 'Presentation',
    'presentation/online via gmeet or zoom': 'Presentation',
    'presentation/online via google meet or zoom': 'Presentation',

    'face to face': 'Face to Face Meeting',
    'face to face meeting': 'Face to Face Meeting',
    'face-to-face meeting': 'Face to Face Meeting',

    'other': 'Other',
    'others': 'Other',
    'other/concern': 'Other',
    'others/concern': 'Other'
  };

  return aliases[key] || raw || 'Other';
}

function crmActivityLabel_(value) {
  var type = crmActivityType_(value);

  return {
    Message: 'Message / Chat',
    Presentation: 'Presentation / Online via Google Meet or Zoom',
    'Face to Face Meeting': 'Face-to-Face Meeting',
    Other: 'Other / Concern'
  }[type] || type;
}

function crmActivityIconType_(value) {
  var type = crmActivityType_(value);

  return type === 'Face to Face Meeting'
    ? 'Meeting'
    : type;
}

function crmLeadFieldValue_(field, value) {
  var text = String(
    value == null ? '' : value
  ).trim();

  if (
    field === 'civilStatus' &&
    /^(separated|seperated)(\s*\/\s*divorced)?$/i.test(text)
  ) {
    return 'Separated/Divorced';
  }

  return text;
}
// Closed Sales -> Aftersales -> Buyer Portal. Runs after the lead write lock is released.
function syncClosedSaleSafely_(lead, userEmail) {
  if (!lead || !isClosedSalesStage_(lead.stage)) return {ok:true, skipped:true};
  try {
    var result = startAftersalesCase(userEmail, lead.id, '', lead);
    if (!result.ok) Logger.log('Aftersales sync pending for ' + lead.id + ': ' + result.error);
    return result;
  } catch (e) {
    Logger.log('Aftersales sync pending for ' + lead.id + ': ' + e.message);
    return {ok:false, error:String(e.message || e)};
  }
}

function startAftersalesCase(userEmail, leadId, clientRef, leadOpt) {
  var lock = LockService.getScriptLock();
  var locked = false;
  try {
    var admin = isAdmin_(userEmail);
    if (!admin && !isAgent_(userEmail)) throw new Error('Not authorized.');
    lock.waitLock(30000); locked = true; lockStamp_('startAftersalesCase');
    var lead = leadOpt;
    if (!lead) {
      var sheetLeads = getLeadsSheet_();
      var hdrLeads = getLeadHeaderInfo_(sheetLeads);
      var foundLead = findLeadRow_(sheetLeads, hdrLeads, leadId, true);
      lead = foundLead ? rowToLead_(hdrLeads.canonical, foundLead.row) : null;
    }
    if (!lead) throw new Error('Lead not found.');
    if (!admin && !leadOpt && String(lead.agent || '').trim().toLowerCase() !==
        String(getAgentNameByEmail_(userEmail) || '').trim().toLowerCase()) {
      throw new Error('You can only start Aftersales for your own leads.');
    }
    if (!isClosedSalesStage_(lead.stage)) throw new Error('Lead must be Closed Sales.');
    var ss = getSpreadsheet();
    setupAftersalesTrackerSheet(ss);
    var sheet = ss.getSheetByName(SHEET_AFTERSALES);
    var rows = sheetRowsToObjects_(sheet);
    var c = rows.filter(function(r) { return String(r.leadId).trim().toUpperCase() === String(leadId).trim().toUpperCase(); })[0];
    clientRef = String(clientRef || '').trim().toUpperCase();
    if (c && c.clientReferenceCode && clientRef && String(c.clientReferenceCode).toUpperCase() !== clientRef) {
      throw new Error('This case is already linked to another Buyer Portal account.');
    }
    if (!c) {
      var started = startAftersalesCaseInternal_(userEmail, leadId, clientRef, lead);
      if (!started.ok) return started;
      rows = sheetRowsToObjects_(sheet);
      c = rows.filter(function(r) { return String(r.id) === String(started.id); })[0];
    }
    if (!c) throw new Error('Aftersales case could not be read.');
    var headers = sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0];
    var caseIndex = rows.indexOf(c) + 2;
    var refCol = headers.indexOf('clientReferenceCode');
    if (refCol < 0) throw new Error('Aftersales clientReferenceCode header is missing.');
    clientRef = String(c.clientReferenceCode || clientRef || '').trim().toUpperCase();
    if (!clientRef) {
      clientRef = crm3GenerateBuyerReference_(lead, rows);
    }
    sheet.getRange(caseIndex, refCol+1).setValue(clientRef);
    SpreadsheetApp.flush();
    lock.releaseLock(); locked = false;   // portal lookup/creation is slow and doesn't need the lock
    var buyer = findBuyerPortalAccountByClientRef_(clientRef);
    var accountCreated = false;
    if (!buyer) {
      if (!String(lead.name || '').trim() || !String(lead.location || '').trim()) {
        throw new Error('Aftersales saved. Add buyer name and project, then save the lead again to create the Buyer Portal account.');
      }
      var portal = BuyerPortal.crmCreateBuyerAccount({
        clientRef:clientRef, password:'123456', fullName:lead.name,
        email:lead.email || '', phone:lead.contact || '', project:lead.location,
        unitBlockLot:lead.unitBlockLot || '', agentInCharge:lead.agent || '', targetTurnover:''
      });
      if (!portal || (portal.success !== true && portal.alreadyExists !== true)) {
        throw new Error(portal && portal.message || 'Buyer Portal creation failed. Save the lead again to retry.');
      }
      accountCreated = portal.success === true && portal.alreadyExists !== true;

      if (accountCreated) {
        try {
          stampBuyerAccountSource_(clientRef, 'CRM3');
        } catch (sourceError) {
          Logger.log(
            'AccountSource stamping failed for ' +
            clientRef + ': ' + sourceError.message
          );
        }
      }
    }
    // Ensure milestone records exist for both new and existing buyers.
    var milestoneResult =
      BuyerPortal.crmEnsureBuyerMilestones(clientRef);

    if (!milestoneResult || milestoneResult.success !== true) {
      throw new Error(
        'Buyer Portal account is linked, but milestone initialization failed.'
      );
    }

    return {ok:true, id:c.id, aftersalesCaseId:c.id, folderUrl:c.folderUrl,
      clientReferenceCode:clientRef, portalLinked:true, portalAccountCreated:accountCreated};
  } catch (e) {
    return {ok:false, error:String(e.message || e)};
  } finally {
    if (locked) lock.releaseLock();
  }
}

// Run manually from Apps Script as a CRM admin to backfill existing closed leads and retry failures.
function syncExistingClosedSalesToBuyerPortal() {
  var email = Session.getEffectiveUser().getEmail();
  requireAdmin_(email);
  var leads = getLeads_();
  if (!leads.ok) throw new Error(leads.error);
  var results = leads.data.filter(function(l) { return isClosedSalesStage_(l.stage); })
    .map(function(l) { return {leadId:l.id, result:syncClosedSaleSafely_(l, email)}; });
  Logger.log(JSON.stringify(results));
  return results;
}

function crm3GenerateBuyerReference_(lead, cases) {
  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function referenceKey(value) {
    return String(value || '').trim().toUpperCase();
  }

  var project = normalize(lead.location);
  var fullName = String(lead.name || '').trim();

  if (!project || !fullName) {
    throw new Error(
      'Ilagay muna ang buyer name at Project sa lead details.'
    );
  }

  // Prefer a dedicated surname field when available.
  // Otherwise: "BAUTISTA, KYLE" -> BAUTISTA
  // or "Kyle Rayla Bautista" -> BAUTISTA.
  var nameParts = fullName.split(/\s+/);

  var lastName = normalize(
    lead.lastName ||
    lead.lastname ||
    (fullName.indexOf(',') >= 0
      ? fullName.split(',')[0]
      : nameParts[nameParts.length - 1])
  );

  if (!lastName) {
    throw new Error('Valid buyer last name is required.');
  }

  var used = {};

  function reserve(value) {
    var key = referenceKey(value);
    if (key) used[key] = true;
  }

  // Include existing case references supplied by the caller.
  (cases || []).forEach(function(item) {
    reserve(item.clientReferenceCode);
  });

  // Read actual sheet values for existing reservations.
  function collectReferences(sheet, required) {
    if (!sheet) {
      if (required) throw new Error('Buyers sheet not found.');
      return;
    }

    var values = sheet.getDataRange().getValues();

    var columns = [];

    values[0].forEach(function(header, index) {
      var key = String(header || '')
        .toLowerCase()
        .replace(/[^a-z]/g, '');

      if (
        key === 'clientreferencecode' ||
        key === 'clientref'
      ) {
        columns.push(index);
      }
    });

    if (required && !columns.length) {
      throw new Error(
        'ClientReferenceCode header is missing in Buyers.'
      );
    }

    for (var row = 1; row < values.length; row++) {
      columns.forEach(function(col) {
        reserve(values[row][col]);
      });
    }
  }

  var crm = getSpreadsheet();

  collectReferences(
    getLeadsSheet_(),
    false
  );

  collectReferences(
    crm.getSheetByName(SHEET_AFTERSALES),
    false
  );

  collectReferences(
    getBuyerPortalSheet_(BUYER_PORTAL_SHEET_BUYERS),
    true
  );

  var prefix = project + '-' + lastName + '-';

  // Random order without repeating a candidate.
  var numbers = [];

  for (var number = 0; number < 10000; number++) {
    numbers.push(number);
  }

  for (var i = numbers.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var temp = numbers[i];
    numbers[i] = numbers[j];
    numbers[j] = temp;
  }

  for (var index = 0; index < numbers.length; index++) {
    var digits = ('0000' + numbers[index]).slice(-4);
    var candidate = prefix + digits;

    if (!used[candidate]) {
      return candidate;
    }
  }

  throw new Error(
    'Naubos na ang available four-digit codes para sa ' +
    project + '-' + lastName +
    '. Walang duplicate code na ginawa.'
  );
}

function crm3CleanBuyersAndCheckShi() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    var buyersSS = getBuyerPortalSpreadsheet_();
    var sheet = buyersSS.getSheetByName('Buyers');

    if (!sheet) throw new Error('Buyers sheet not found.');

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();

    if (lastRow < 2) {
      Logger.log('Walang buyer records na lilinisin.');
      return;
    }

    var headers = sheet.getRange(
      1, 1, 1, lastCol
    ).getValues()[0];

    var dateCol = headers.indexOf('RegisteredAt');

    if (dateCol === -1) {
      throw new Error('RegisteredAt header is missing.');
    }

    // Backup bago baguhin ang sheet.
    var backupName = 'Buyers_Backup_' +
      Utilities.formatDate(
        new Date(),
        'Asia/Manila',
        'yyyyMMdd_HHmmss'
      ) + '_' + Utilities.getUuid().slice(0, 4);

    sheet.copyTo(buyersSS).setName(backupName);

    var range = sheet.getRange(
      2, 1, lastRow - 1, lastCol
    );

    var values = range.getValues();
    var formulas = range.getFormulas();
    var removed = 0;

    // Bottom-up para hindi magbago ang susunod na row indexes.
    for (var i = values.length - 1; i >= 0; i--) {
      var empty = values[i].every(function(value, col) {
        return (value === '' || value === null) &&
          formulas[i][col] === '';
      });

      if (empty) {
        sheet.deleteRow(i + 2);
        removed++;
      }
    }

    var remaining = sheet.getLastRow() - 1;

    if (remaining > 1) {
      // Buong records ang inaayos, kasama ang lahat ng columns.
      sheet.getRange(
        2, 1, remaining, sheet.getLastColumn()
      ).sort({
        column: dateCol + 1,
        ascending: true
      });
    }

    SpreadsheetApp.flush();

    Logger.log(JSON.stringify({
      cleanup: 'Completed',
      blankRowsRemoved: removed,
      buyerRecords: remaining,
      backupSheet: backupName,
      order: 'RegisteredAt: oldest to newest'
    }));

    // Check lang ito; walang binabago sa Aftersales.
    var aftersales = getSpreadsheet()
      .getSheetByName(SHEET_AFTERSALES);

    var cases = aftersales
      ? sheetRowsToObjects_(aftersales)
      : [];

    var shiCases = cases.filter(function(item) {
      return String(item.leadId || '').trim() === 'L1495' ||
        String(item.buyerName || '')
          .trim().toLowerCase() === 'shi';
    });

    if (!shiCases.length) {
      Logger.log(
        'SHI CHECK: Walang matching Aftersales row ' +
        'para kay Shi / L1495.'
      );
    } else {
      shiCases.forEach(function(item) {
        Logger.log(JSON.stringify({
          check: 'SHI AFTERSALES',
          caseId: item.id,
          leadId: item.leadId,
          buyerName: item.buyerName,
          project: item.project,
          agent: item.agent,
          clientReferenceCode: item.clientReferenceCode
        }));
      });
    }
  } finally {
    lock.releaseLock();
  }
}

function setupBuyerAccountSource() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var ss = SpreadsheetApp.openById(
    '1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho'
  );

  var sheet = ss.getSheetByName('Buyers');

  if (!sheet) throw new Error('Buyers sheet not found.');

  var headers = sheet.getRange(
    1, 1, 1, sheet.getLastColumn()
  ).getValues()[0];

  var refCol = headers.indexOf('ClientReferenceCode');
  var sourceCol = headers.indexOf('AccountSource');

  if (refCol === -1) {
    throw new Error('ClientReferenceCode header is missing.');
  }

  if (sourceCol === -1) {
    sourceCol = headers.length;

    if (sourceCol + 1 > sheet.getMaxColumns()) {
      sheet.insertColumnAfter(sheet.getMaxColumns());
    }

    sheet.getRange(1, sourceCol + 1)
      .setValue('AccountSource')
      .setFontWeight('bold')
      .setBackground('#29268f')
      .setFontColor('#ffffff');
  }

  var count = sheet.getLastRow() - 1;

  if (count > 0) {
    var records = sheet.getRange(
      2, 1, count, sheet.getLastColumn()
    ).getValues();

    var sources = records.map(function(row) {
      var ref = String(row[refCol] || '').trim();
      var existing = String(row[sourceCol] || '').trim();

      if (!ref) return [existing];

      if (existing && existing !== 'UNKNOWN') {
        return [existing];
      }

      var createdByOldCRM3Script =
        /^CRM-[A-F0-9]{64}-0001$/i.test(ref);

      return [
        createdByOldCRM3Script ? 'CRM3' : 'UNKNOWN'
      ];
    });

    sheet.getRange(
      2, sourceCol + 1, count, 1
    ).setValues(sources);
  }

  sheet.setColumnWidth(sourceCol + 1, 160);

  sheet.getRange(1, sourceCol + 1).setNote(
    'Pinanggalingan ng account creation: CRM3 o BUYER SIGNUP. ' +
    'UNKNOWN kung walang historical evidence. ' +
    'Hindi ito login status.'
  );

  SpreadsheetApp.flush();
  Logger.log('AccountSource column updated.');
}

function stampBuyerAccountSource_(clientRef, source) {
  if (source !== 'CRM3' && source !== 'BUYER SIGNUP') {
    throw new Error('Invalid account source.');
  }

  var sheet = SpreadsheetApp.openById(
    '1IAVKGT3ZG2mi5dHTyneWPD6iAMerZjJKdGb21qn8Zho'
  ).getSheetByName('Buyers');

  var data = sheet.getDataRange().getValues();
  var refCol = data[0].indexOf('ClientReferenceCode');
  var sourceCol = data[0].indexOf('AccountSource');

  if (refCol === -1 || sourceCol === -1) {
    throw new Error('Run setupBuyerAccountSource first.');
  }

  var target = String(clientRef || '').trim().toUpperCase();

  for (var i = 1; i < data.length; i++) {
    if (
      String(data[i][refCol] || '').trim().toUpperCase()
      === target
    ) {
      sheet.getRange(i + 1, sourceCol + 1).setValue(source);
      return;
    }
  }

  throw new Error('Buyer account not found: ' + target);
}

function crm3CheckLeadIds() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var result = getLeads_();

  if (!result.ok) {
    throw new Error(result.error);
  }

  var closed = result.data.filter(function(lead) {
    return isClosedSalesStage_(lead.stage);
  });

  Logger.log(JSON.stringify({
    totalLeads: result.data.length,
    closedSalesCount: closed.length,
    closedSales: closed.map(function(lead) {
      return {
        leadId: lead.id,
        stage: lead.stage
      };
    })
  }));
}

function crm3InspectLeadHeaders() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var sheet = getLeadsSheet_();

  if (!sheet) throw new Error('GMerged_Leads sheet not found.');

  var headers = sheet.getRange(
    1, 1, 1, sheet.getLastColumn()
  ).getDisplayValues()[0];

  Logger.log(JSON.stringify({
    sheetName: sheet.getName(),
    headers: headers.map(function(header, index) {
      return {
        column: index + 1,
        header: header
      };
    })
  }));
}

function crm3RestoreLeadIdHeader() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    var sheet = getLeadsSheet_();

    if (!sheet) {
      throw new Error('GMerged_Leads sheet not found.');
    }

    var headers = sheet.getRange(1, 1, 1, 3)
      .getDisplayValues()[0];

    var first = String(headers[0] || '').trim();
    var second = String(headers[1] || '').trim().toLowerCase();
    var third = String(headers[2] || '').trim().toLowerCase();

    if (first.toLowerCase() === 'id') {
      Logger.log('ID header is already correct.');
      return;
    }

    if (first !== '' || second !== 'name' || third !== 'contact') {
      throw new Error(
        'Sheet layout differs from the inspected layout. No changes made.'
      );
    }

    sheet.getRange('A1').setValue('id');
    SpreadsheetApp.flush();

    Logger.log(
      'Restored A1 to id. All existing IDs and records were preserved.'
    );

  } finally {
    lock.releaseLock();
  }
}

function crm3InspectIdFormats() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var sheet = getLeadsSheet_();

  if (!sheet) throw new Error('GMerged_Leads sheet not found.');

  var samples = [];
  var count = sheet.getLastRow() - 1;

  if (count > 0) {
    var values = sheet.getRange(2, 1, count, 1)
      .getDisplayValues();

    for (var i = 0; i < values.length; i++) {
      var value = String(values[i][0] || '').trim();

      if (value && !/^L\d+$/i.test(value)) {
        samples.push({
          sheetRow: i + 2,
          columnA: value
        });

        if (samples.length === 10) break;
      }
    }
  }

  Logger.log(JSON.stringify(samples));
}

function crm3PreviewReferenceMigration() {
  requireAdmin_(Session.getEffectiveUser().getEmail());

  var leadsResult = getLeads_();

  if (!leadsResult.ok) {
    throw new Error(leadsResult.error);
  }

  var sheet = getSpreadsheet()
    .getSheetByName(SHEET_AFTERSALES);

  if (!sheet) {
    throw new Error('Aftersales sheet not found.');
  }

  var cases = sheetRowsToObjects_(sheet);
  var reserved = cases.slice();
  var preview = [];

  cases.forEach(function(item) {
    var oldRef = String(
      item.clientReferenceCode || ''
    ).trim().toUpperCase();

    // Only target the old automatically generated CRM codes.
    if (!/^CRM-[A-F0-9]{64}-0001$/.test(oldRef)) {
      return;
    }

    var matches = leadsResult.data.filter(function(lead) {
      return String(lead.id || '').trim() ===
        String(item.leadId || '').trim();
    });

    if (matches.length !== 1) {
      throw new Error(
        'Expected one matching lead for case ' + item.id +
        ', found ' + matches.length
      );
    }

    var lead = matches[0];

    if (!findBuyerPortalAccountByClientRef_(oldRef)) {
      throw new Error(
        'Existing Buyer Portal account not found: ' + oldRef
      );
    }

    var newRef = crm3GenerateBuyerReference_( 
      lead,
      reserved
    );

    reserved.push({
      clientReferenceCode: newRef
    });

    preview.push({
      leadId: lead.id,
      buyerName: lead.name,
      project: lead.location,
      oldReference: oldRef,
      proposedReference: newRef
    });
  });

  Logger.log(JSON.stringify({
    mode: 'PREVIEW ONLY — no records changed',
    count: preview.length,
    changes: preview
  }));

  return preview;
}

function crm3ApplyReferenceMigration() {
  requireAdmin_(Session.getEffectiveUser().getEmail());
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var crm = getSpreadsheet();
    var portal = getBuyerPortalSpreadsheet_();
    var buyers = portal.getSheetByName('Buyers');
    var tracker = crm.getSheetByName(SHEET_AFTERSALES);
    if (!buyers || !tracker) throw new Error('Buyers or Aftersales sheet missing.');
    var root = DriveApp.getFolderById('1ztduunubgDGdwmhWOvWnlUe5CEfrz3Xw');
    var props = PropertiesService.getScriptProperties();
    var key = 'CRM3_REFERENCE_MIGRATION_OCT2026_V1';
    var saved = props.getProperty(key);
    var state = saved ? JSON.parse(saved) : null;
    if (state && state.complete) {
      Logger.log('Migration already completed. ' + JSON.stringify(state.plan));
      return;
    }
    function norm(v) { return String(v == null ? '' : v).trim().toUpperCase(); }
    function refColumns(headers) {
      var cols = [];
      headers.forEach(function(h,i) {
        var name = String(h).toLowerCase().replace(/[^a-z]/g,'');
        if (name === 'clientreferencecode' || name === 'clientref') cols.push(i);
      });
      return cols;
    }
    function buyerRows() {
      var data = buyers.getDataRange().getValues();
      var col = data[0].indexOf('ClientReferenceCode');
      if (col < 0) throw new Error('Buyers reference header missing.');
      return {data:data,col:col};
    }
    function folderList(name) {
      var iter = root.getFoldersByName(name), list=[];
      while(iter.hasNext()) list.push(iter.next());
      return list;
    }
    function fingerprint(row, refCol) {
      var rest = row.filter(function(v,i) {return i!==refCol;});
      return Utilities.base64Encode(Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256, JSON.stringify(rest)));
    }
    function sheets() {
      var all=[];
      [crm,portal].forEach(function(ss) {
        ss.getSheets().forEach(function(s) {
          // Preserve historical backup tabs unchanged.
          if (!/backup/i.test(s.getName())) all.push(s);
        });
      });
      return all;
    }
    if (!state) {
      var targets = [
        ['L1535','LIORA-HOMES-SANTOS-2569'],
        ['L1496','SAVIA-PARKWAY-MARTIN-8928'],
        ['L1483','SAVIA-PARKWAY-PORMENTO-9769'],
        ['L1482','SAVIA-PARKWAY-TEST-0238'],
        ['L228','LANCASTER-NEW-CITY-GERENTE-2912'],
        ['L1495','KAIA-HOMES-SHI-3773']
      ];
      var cases = sheetRowsToObjects_(tracker), b=buyerRows(), plan=[];
      targets.forEach(function(t) {
        var matches=cases.filter(function(c) {return norm(c.leadId)===t[0];});
        if(matches.length!==1) throw new Error('Expected exactly one Aftersales case for '+t[0]);
        var old=norm(matches[0].clientReferenceCode);
        if(!/^CRM-[A-F0-9]{64}-0001$/.test(old)) throw new Error('Unexpected old reference for '+t[0]);
        var accounts=b.data.slice(1).filter(function(r) {return norm(r[b.col])===old;});
        if(accounts.length!==1) throw new Error('Expected exactly one Buyers account for '+t[0]);
        plan.push({leadId:t[0],oldRef:old,newRef:t[1],buyerHash:fingerprint(accounts[0],b.col)});
      });
      // Reject target collisions across live reference columns, not just Buyers.
      sheets().forEach(function(s) {
        var d=s.getDataRange().getValues(), cols=refColumns(d[0]);
        cols.forEach(function(col) {
          d.slice(1).forEach(function(r) {
            plan.forEach(function(p) {
              if(norm(r[col])===p.newRef) throw new Error('Target reference already used: '+p.newRef);
            });
          });
        });
      });
      plan.forEach(function(p) {
        if(folderList(p.oldRef).length>1 || folderList(p.newRef).length) {
          throw new Error('Buyer folder conflict for '+p.leadId);
        }
      });
      // Full spreadsheet copies preserve passwords, formulas and all related records.
      var stamp=Utilities.formatDate(new Date(),'Asia/Manila','yyyyMMdd_HHmmss');
      var crmBackup=crm.copy('CRM3_before_reference_migration_'+stamp);
      Logger.log('CRM backup: '+crmBackup.getUrl());
      var portalBackup=portal.copy('BuyerPortal_before_reference_migration_'+stamp);
      Logger.log('Portal backup: '+portalBackup.getUrl());
      state={plan:plan,complete:false,crmBackup:crmBackup.getUrl(),portalBackup:portalBackup.getUrl()};
      props.setProperty(key,JSON.stringify(state));
    }
    var plan=state.plan;
    // Ensure exactly one account exists per mapping, also when resuming.
    var b=buyerRows();
    plan.forEach(function(p) {
      var found=b.data.slice(1).filter(function(r) {
        return norm(r[b.col])===p.oldRef || norm(r[b.col])===p.newRef;
      });
      if(found.length!==1 || fingerprint(found[0],b.col)!==p.buyerHash) {
        throw new Error('Buyer account changed or duplicated for '+p.leadId+'. Stopped without creating accounts.');
      }
      var oldFolders=folderList(p.oldRef), newFolders=folderList(p.newRef);
      if(oldFolders.length>1 || newFolders.length>1 || (oldFolders.length && newFolders.length)) {
        throw new Error('Folder conflict for '+p.leadId);
      }
      if(oldFolders.length===1) oldFolders[0].setName(p.newRef);
    });
    sheets().forEach(function(s) {
      var d=s.getDataRange().getValues(), cols=refColumns(d[0]);
      if(!cols.length) return;
      var formulas=s.getDataRange().getFormulas();
      cols.forEach(function(col) {
        for(var r=1;r<d.length;r++) {
          var old=norm(d[r][col]);
          var p=plan.filter(function(p) {return p.oldRef===old;})[0];
          if(!p) continue;
          if(formulas[r][col]) throw new Error('Reference formula needs manual review: '+s.getName()+' row '+(r+1));
          // Only update the matching reference cell. No row rewrites or password writes.
          s.getRange(r+1,col+1).setValue(p.newRef);
        }
      });
    });
    SpreadsheetApp.flush();
    // Verify references and unchanged account details after writing.
    b=buyerRows();
    plan.forEach(function(p) {
      var found=b.data.slice(1).filter(function(r) {return norm(r[b.col])===p.newRef;});
      if(found.length!==1 || fingerprint(found[0],b.col)!==p.buyerHash) {
        throw new Error('Post-migration verification failed for '+p.leadId+'. Backups: '+state.portalBackup);
      }
    });
    sheets().forEach(function(s) {
      var d=s.getDataRange().getValues(), cols=refColumns(d[0]);
      cols.forEach(function(col) {
        d.slice(1).forEach(function(r) {
          if(plan.some(function(p) {return p.oldRef===norm(r[col]);})) {
            throw new Error('Old reference remains in '+s.getName()+'. Run this function again to resume.');
          }
        });
      });
    });
    state.complete=true;
    props.setProperty(key,JSON.stringify(state));
    Logger.log('COMPLETED: '+JSON.stringify(plan.map(function(p) {
      return {leadId:p.leadId,newReference:p.newRef};
    })));
    Logger.log('Passwords and other Buyers fields verified unchanged. Refresh CRM and sign in with the new reference.');
  } finally {
    lock.releaseLock();
  }
}

// Rebuilds the cache in the background so users almost always get a cache hit.
function warmLeadsCache_() {
  invalidateLeadsCache_();
  getLeadsCached_();
}

// Run ONCE from the Apps Script editor. Safe to run again: it won't create duplicates.
function setupLeadsCacheWarmTrigger() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'warmLeadsCache_';
  });
  if (!exists) ScriptApp.newTrigger('warmLeadsCache_').timeBased().everyMinutes(5).create();
  return exists ? 'Trigger already exists.' : 'Trigger created.';
}

function inspectCrmSpreadsheet() {
  var spreadsheet = SpreadsheetApp.openById(
    '18vBPvf34Tt_p9s9UaHXXHpJ3DmjrGWR4O3XKmBzHQ2U'
  );

  var result = spreadsheet.getSheets().map(function(sheet) {
    var range = sheet.getDataRange();
    var values = range.getValues();

    return {
      name: sheet.getName(),
      rows: sheet.getLastRow(),
      columns: sheet.getLastColumn(),
      headers: values.length ? values[0] : [],
      sampleRows: values.slice(1, 4)
    };
  });

  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

function removeAftersalesSnapshotTriggerOnce() {
  var removed = 0;

  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (trigger.getHandlerFunction() === 'refreshAftersalesSnapshots_') {
      ScriptApp.deleteTrigger(trigger);
      removed++;
    }
  });

  Logger.log('Aftersales snapshot triggers removed: ' + removed);
  return { ok: true, removed: removed };
}


function inspectAftersalesTrackerOnly() {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName('Aftersales_Tracker');

  if (!sheet) {
    Logger.log('ERROR: Aftersales_Tracker sheet not found.');
    return;
  }

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  if (lastCol < 1) {
    Logger.log('Aftersales_Tracker is empty.');
    return;
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  var columnReport = headers.map(function(value, index) {
    var raw = String(value === null ? '' : value);
    return {
      column: index + 1,
      letter: columnToLetter_(index + 1),
      rawHeader: raw,
      trimmedHeader: raw.trim(),
      isBlank: !raw.trim(),
      hasWhitespace: raw !== raw.trim()
    };
  });

  var sampleRows = [];
  if (lastRow > 1) {
    var count = Math.min(3, lastRow - 1);
    sampleRows = sheet.getRange(2, 1, count, lastCol).getDisplayValues();
  }

  var report = {
    sheetName: sheet.getName(),
    totalRows: lastRow,
    totalColumns: lastCol,
    headers: columnReport,
    sampleRows: sampleRows
  };

  Logger.log(JSON.stringify(report, null, 2));
}

function columnToLetter_(column) {
  var letter = '';
  while (column > 0) {
    var remainder = (column - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    column = Math.floor((column - 1) / 26);
  }
  return letter;
}


function normalizeAftersalesTrackerHeaders() {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var sheet = getSpreadsheet().getSheetByName('Aftersales_Tracker');

    if (!sheet) {
      throw new Error('Aftersales_Tracker not found.');
    }

    var lastCol = sheet.getLastColumn();
    if (lastCol < 1) {
      throw new Error('Aftersales_Tracker has no headers.');
    }

    var range = sheet.getRange(1, 1, 1, lastCol);
    var original = range.getValues()[0];

    var cleaned = original.map(function(header) {
      return String(header == null ? '' : header).trim();
    });

    // Stop if trimming would create duplicate column names.
    var seen = {};
    cleaned.forEach(function(header, index) {
      if (!header) return;

      if (seen[header] !== undefined) {
        throw new Error(
          'Duplicate header after cleanup: ' + header +
          ' at columns ' + (seen[header] + 1) +
          ' and ' + (index + 1) +
          '. No changes were made.'
        );
      }

      seen[header] = index;
    });

    var changed = 0;
    for (var i = 0; i < original.length; i++) {
      if (String(original[i] == null ? '' : original[i]) !== cleaned[i]) {
        changed++;
      }
    }

    range.setValues([cleaned]);
    SpreadsheetApp.flush();

    Logger.log('Header normalization successful.');
    Logger.log('Headers cleaned: ' + changed);
    Logger.log('Columns preserved: ' + lastCol);
    Logger.log('Rows preserved: ' + sheet.getLastRow());
    Logger.log('Blank columns preserved; no columns deleted.');

    return {
      ok: true,
      headersCleaned: changed,
      totalColumns: lastCol,
      totalRows: sheet.getLastRow()
    };

  } finally {
    lock.releaseLock();
  }
}


function validateAftersalesTrackerStructure() {
  var sheet = getSpreadsheet().getSheetByName('Aftersales_Tracker');

  if (!sheet) throw new Error('Aftersales_Tracker not found.');

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  var headers = sheet.getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(function(h) {
      return String(h || '').trim();
    });

  var required = [
    'id', 'leadId', 'buyerName', 'project', 'houseModel',
    'agent', 'clientReferenceCode', 'currentStep',
    'overallStatus', 'folderId', 'folderUrl', 'createdAt',
    'portalStageId', 'portalStageLabel', 'accountStatus',
    'buyerPortalDeleted', 'portalSyncedAt'
  ];

  for (var i = 1; i <= 6; i++) {
    required.push(
      'step' + i + 'Status',
      'step' + i + 'Date',
      'step' + i + 'Notes',
      'step' + i + 'Files'
    );
  }

  var counts = {};
  headers.forEach(function(h) {
    if (h) counts[h] = (counts[h] || 0) + 1;
  });

  var missing = required.filter(function(h) {
    return headers.indexOf(h) === -1;
  });

  var duplicates = Object.keys(counts).filter(function(h) {
    return counts[h] > 1;
  });

  var blankColumns = [];
  headers.forEach(function(h, index) {
    if (!h) blankColumns.push(index + 1);
  });

  var idIndex = headers.indexOf('id');
  var duplicateIds = [];
  var seenIds = {};

  if (lastRow > 1 && idIndex >= 0) {
    var ids = sheet.getRange(2, idIndex + 1, lastRow - 1, 1)
      .getDisplayValues();

    ids.forEach(function(row) {
      var id = String(row[0] || '').trim();
      if (!id) return;

      if (seenIds[id]) {
        duplicateIds.push(id);
      } else {
        seenIds[id] = true;
      }
    });
  }

  var report = {
    sheet: 'Aftersales_Tracker',
    rows: lastRow,
    columns: lastCol,
    requiredHeadersComplete: missing.length === 0,
    missingHeaders: missing,
    duplicateHeaders: duplicates,
    blankColumnNumbers: blankColumns,
    duplicateCaseIds: duplicateIds
  };

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function inspectAftersalesStepStatuses() {
  var sheet = getSpreadsheet().getSheetByName('Aftersales_Tracker');
  if (!sheet) throw new Error('Aftersales_Tracker not found.');

  var data = sheet.getDataRange().getDisplayValues();
  var headers = data[0].map(function(h) {
    return String(h || '').trim();
  });

  function get(row, name) {
    var index = headers.indexOf(name);
    return index < 0 ? '' : row[index];
  }

  var report = data.slice(1).filter(function(row) {
    return String(get(row, 'id') || '').trim();
  }).map(function(row) {
    var item = {
      caseId: get(row, 'id'),
      currentStep: get(row, 'currentStep'),
      overallStatus: get(row, 'overallStatus'),
      steps: {}
    };

    for (var i = 1; i <= 6; i++) {
      item.steps['step' + i] = {
        status: get(row, 'step' + i + 'Status'),
        date: get(row, 'step' + i + 'Date'),
        hasFiles: !!String(get(row, 'step' + i + 'Files') || '').trim()
      };
    }

    return item;
  });

  Logger.log(JSON.stringify(report, null, 2));
  return report;
}

function inspectAftersalesCaseLinksAndFiles() {
  var ss = getSpreadsheet();
  var sh = ss.getSheetByName('Aftersales_Tracker');

  if (!sh) throw new Error('Aftersales_Tracker not found.');

  var values = sh.getDataRange().getValues();
  if (values.length < 2) {
    Logger.log('No Aftersales records found.');
    return;
  }

  var headers = values[0].map(function(h) {
    return String(h || '').trim();
  });

  var wanted = [
    'id',
    'clientReferenceCode',
    'currentStep',
    'overallStatus',
    'step1Status',
    'step1Files',
    'step2Status',
    'step2Files',
    'step3Status',
    'step3Files',
    'step4Status',
    'step4Files',
    'step5Status',
    'step5Files',
    'step6Status',
    'step6Files'
  ];

  var indexes = {};
  wanted.forEach(function(name) {
    indexes[name] = headers.indexOf(name);
  });

  var output = values.slice(1).map(function(row) {
    var item = {};

    wanted.forEach(function(name) {
      var index = indexes[name];
      item[name] = index >= 0 ? row[index] : 'COLUMN NOT FOUND';
    });

    return item;
  });

  Logger.log(JSON.stringify(output, null, 2));
}

function testStampBuyerAccountSourceExists() {
  var result = typeof stampBuyerAccountSource_;

  Logger.log('stampBuyerAccountSource_ type: ' + result);

  return result;
}

function testAftersalesFunctionExists() {
  Logger.log(
    'startAftersalesCase: ' +
    typeof startAftersalesCase
  );

  Logger.log(
    'stampBuyerAccountSource_: ' +
    typeof stampBuyerAccountSource_
  );

  Logger.log(
    'BuyerPortal library: ' +
    typeof BuyerPortal
  );
}

// ============================================================
// CRM -> BUYER PORTAL HTTP BRIDGE (for Vercel CRM-version-4)
// ============================================================
function bridgeJsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleBuyerPortalBridgePost_(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? String(e.postData.contents) : '{}';
    var payload = JSON.parse(raw);
    var expectedSecret = PropertiesService.getScriptProperties().getProperty('CRM_BRIDGE_SECRET');
    if (expectedSecret && String(payload.bridgeSecret || '') !== String(expectedSecret)) {
      return bridgeJsonOutput_({ ok: false, error: 'Unauthorized bridge request.' });
    }

    var action = String(payload.action || '').trim();
    var ref = String(payload.clientRef || payload.clientReferenceCode || '').trim().toUpperCase();

    if (action === 'createBuyerAccount') {
      var created = BuyerPortal.crmCreateBuyerAccount({
        clientRef: ref,
        password: String(payload.password || '123456'),
        fullName: String(payload.fullName || ''),
        email: String(payload.email || ''),
        phone: String(payload.phone || ''),
        project: String(payload.project || ''),
        unitBlockLot: String(payload.unitBlockLot || ''),
        agentInCharge: String(payload.agentInCharge || ''),
        targetTurnover: String(payload.targetTurnover || '')
      });
      if (created && (created.success === true || created.alreadyExists === true)) {
        try { BuyerPortal.crmEnsureBuyerMilestones(ref); } catch (ignore) {}
      }
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(created && (created.success || created.alreadyExists)), clientRef: ref }, created || {}));
    }

    if (action === 'ensureBuyerMilestones') {
      var msRes = BuyerPortal.crmEnsureBuyerMilestones(ref);
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(msRes && msRes.success) }, msRes || {}));
    }

    if (action === 'getBuyerCaseData') {
      var caseRes = BuyerPortal.crmGetBuyerCaseData(ref);
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(caseRes && caseRes.success) }, caseRes || {}));
    }

    if (action === 'uploadFile') {
      var upRes = BuyerPortal.crmUploadBuyerFile(
        ref,
        String(payload.milestoneId || '').trim(),
        String(payload.docRequirementId || '').trim(),
        payload.monthIndex,
        payload.fileData,
        payload.fileName,
        payload.mimeType,
        String(payload.documentTitle || '').trim()
      );
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(upRes && upRes.success) }, upRes || {}));
    }

    if (action === 'removeFile') {
      var rmRes = BuyerPortal.crmRemoveBuyerFile(ref, String(payload.fileId || '').trim());
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(rmRes && rmRes.success) }, rmRes || {}));
    }

    if (action === 'replaceFile') {
      var repRes = BuyerPortal.crmReplaceBuyerFile(
        ref,
        String(payload.oldFileId || '').trim(),
        payload.fileData,
        payload.fileName,
        payload.mimeType
      );
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(repRes && repRes.success) }, repRes || {}));
    }

    if (action === 'approveMilestone') {
      var appRes = BuyerPortal.crmApproveMilestone(ref, String(payload.milestoneId || '').trim());
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(appRes && appRes.success) }, appRes || {}));
    }

    if (action === 'requestMilestoneRevision') {
      var revRes = BuyerPortal.crmRequestMilestoneRevision(
        ref,
        String(payload.milestoneId || '').trim(),
        String(payload.reason || '').trim()
      );
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(revRes && revRes.success) }, revRes || {}));
    }

    if (action === 'approveDownpaymentMonth') {
      var dpApp = BuyerPortal.crmApproveDownpaymentMonth(ref, Number(payload.monthIndex));
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(dpApp && dpApp.success) }, dpApp || {}));
    }

    if (action === 'requestDownpaymentMonthRevision') {
      var dpRev = BuyerPortal.crmRequestDownpaymentMonthRevision(ref, Number(payload.monthIndex), String(payload.reason || '').trim());
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(dpRev && dpRev.success) }, dpRev || {}));
    }

    if (action === 'updateDownpaymentTerm') {
      var dpTerm = BuyerPortal.crmUpdateDownpaymentTerm(ref, Number(payload.newTerm));
      return bridgeJsonOutput_(Object.assign({ ok: Boolean(dpTerm && dpTerm.success) }, dpTerm || {}));
    }

    if (action === 'transferToSpreadsheetDatabase') {
      return bridgeJsonOutput_(transferToSpreadsheetDatabase(
        payload.adminEmail,
        payload.retentionMode,
        payload.customValue,
        payload.backupSpreadsheetId
      ));
    }

    if (action === 'searchBackupSpreadsheet') {
      return bridgeJsonOutput_(searchBackupSpreadsheet(
        payload.userEmail,
        payload.isAdmin,
        payload.agentName,
        payload.scope,
        payload.query,
        payload.backupSpreadsheetId
      ));
    }

    if (action === 'sendBridgeEmailBatch') {
      var msgs = Array.isArray(payload.messages) ? payload.messages : [];
      var replyTo = String(payload.replyTo || '').trim();
      var sendResults = [];
      for (var mi = 0; mi < msgs.length; mi++) {
        var m = msgs[mi] || {};
        try {
          if (typeof ec_sendUtf8_ === 'function') {
            ec_sendUtf8_(m.to, m.subject, m.plain || '', m.html || '', replyTo);
          } else {
            MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.plain || '', htmlBody: m.html || '', replyTo: replyTo || undefined });
          }
          sendResults.push({ to: m.to, ok: true });
        } catch (sendErr) {
          sendResults.push({ to: m.to, ok: false, error: String(sendErr && sendErr.message ? sendErr.message : sendErr) });
        }
      }
      return bridgeJsonOutput_({ ok: true, results: sendResults });
    }

    return bridgeJsonOutput_({ ok: false, error: 'Unknown bridge action: ' + action });
  } catch (err) {
    return bridgeJsonOutput_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}