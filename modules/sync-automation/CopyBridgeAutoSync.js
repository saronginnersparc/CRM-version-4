/**
 * modules/sync-automation/CopyBridgeAutoSync.js
 * Copy/Bridge Apps Script 15-minute incremental auto-sync trigger.
 *
 * SAFETY GUARDRAILS:
 * - Use ONLY in the Copy/Bridge Apps Script attached to spreadsheet
 *   1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc.
 * - NEVER deploy or run against Main Lead Center or Buyer's Portal.
 *
 * Setup:
 * 1. (Optional) Set Script Property CRON_SECRET if configured on Vercel.
 * 2. Run setup15MinCopySyncTrigger() once in the Copy/Bridge Apps Script editor
 *    to install the everyMinutes(15) time-driven trigger.
 */

var COPY_SYNC_ENDPOINT = 'https://crm-version4.vercel.app/api/cron-sync';

function run15MinSupabaseToCopySync() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    Logger.log('[copy-sync] Previous run still active; skipping.');
    return { ok: true, skipped: true };
  }
  try {
    var props = PropertiesService.getScriptProperties();
    var secret = String(props.getProperty('CRON_SECRET') || props.getProperty('BUYER_PORTAL_BRIDGE_SECRET') || '').trim();
    var options = {
      method: 'post',
      muteHttpExceptions: true,
      headers: secret ? { Authorization: 'Bearer ' + secret } : {}
    };
    var res = UrlFetchApp.fetch(COPY_SYNC_ENDPOINT, options);
    var body = res.getContentText();
    Logger.log('[copy-sync] HTTP ' + res.getResponseCode() + ': ' + body);
    return JSON.parse(body);
  } catch (err) {
    Logger.log('[copy-sync] Error: ' + err);
    return { ok: false, error: String(err) };
  } finally {
    lock.releaseLock();
  }
}

function setup15MinCopySyncTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === 'run15MinSupabaseToCopySync') {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger('run15MinSupabaseToCopySync')
    .timeBased()
    .everyMinutes(15)
    .create();
  Logger.log('[copy-sync] Installed 15-minute trigger for run15MinSupabaseToCopySync.');
}
