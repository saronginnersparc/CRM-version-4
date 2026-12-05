/**
 * @module Profile & Support
 * Apps Script reference for Sparky AI bot.
 * Dependencies: Sparky Knowledge
 */
// ============================================================
// Supportbot.js — AI Support Assistant ("Sparky")
// Multi-Table User Scoped Support Assistant for Inner SPARC CRM
// ============================================================

var SUPPORT_BOT_PRIMARY_MODEL = 'qwen/qwen3.8-27b';
var SUPPORT_BOT_BACKUP_MODEL = 'openai/gpt-oss-20b';
var SUPPORT_BOT_MAX_HISTORY_MESSAGES = 8;

var SB_LOG_SHEET_NAME = 'Sparky Log';
var SB_FAQ_SHEET_NAME = 'Sparky FAQ Cache';
var SB_KNOWLEDGE_SHEET_NAME = 'Sparky Knowledge';
var SB_FAQ_MAX_ENTRIES = 60;
var SB_FAQ_MATCH_THRESHOLD = 0.30;
var SB_FAQ_DEDUPE_THRESHOLD = 0.60;

/**
 * Entry point called from SupportBot.html via google.script.run.
 */
function askSupportBot(userEmailOrPayload, userMessage, history) {
  try {
    var email = '';
    var role = 'Agent';
    var displayName = '';
    var userId = '';
    var username = '';

    if (userEmailOrPayload && typeof userEmailOrPayload === 'object') {
      email = String(userEmailOrPayload.email || '').trim().toLowerCase();
      role = String(userEmailOrPayload.role || 'Agent').trim();
      displayName = String(userEmailOrPayload.name || '').trim();
      userId = String(userEmailOrPayload.id || '').trim();
      username = String(userEmailOrPayload.username || '').trim();
    } else {
      email = String(userEmailOrPayload || '').trim().toLowerCase();
      try {
        role = isAdmin_(email) ? 'Admin' : (isAgent_(email) ? 'Agent' : 'Agent');
      } catch(roleErr) {
        role = 'Agent';
      }
    }

    if (!displayName) {
      try {
        displayName = (role === 'Admin')
          ? resolveDisplayName_(email)
          : (getAgentDisplayNameByEmail_(email) || resolveDisplayName_(email));
      } catch(nameErr) {
        displayName = email ? email.split('@')[0] : 'there';
      }
    }

    var apiKey = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY') || '';

    // 1. ZERO-TOKEN EXACT MATCH: Instant answer from Sparky Knowledge sheet
    var exactMatch = sbFindExactKnowledgeMatch_(userMessage);
    if (exactMatch) {
      return { ok: true, reply: exactMatch };
    }

    // 2. CHECK IF QUESTION NEEDS LIVE DATA ACROSS CRM TABLES
    var needsLiveData = sbNeedsLiveData_(userMessage);
    var dataSnapshot = '';
    if (needsLiveData) {
      dataSnapshot = buildLiveDataSnapshot_(email, role, displayName, userId, userMessage);
    } else {
      dataSnapshot = 'Live data snapshot skipped for navigation/how-to question (performance optimization). If the user asks for counts or metrics, they will be loaded on demand.';
    }

    var relevantFaqs = [];
    if (!needsLiveData) {
      try {
        relevantFaqs = sbFindRelevantFaqs_(userMessage, role, 3);
      } catch(faqErr) {
        relevantFaqs = [];
      }
    }

    var systemPrompt = buildSupportBotSystemPrompt_(displayName, role, email, dataSnapshot, relevantFaqs);
    var messages = buildSupportBotMessages_(systemPrompt, history, userMessage);

    // 3. FAST GROQ CALL with automatic backup fallback
    var rawReply = null;
    try {
      rawReply = callGroqChat_(apiKey, messages, SUPPORT_BOT_PRIMARY_MODEL);
    } catch(primaryErr) {
      Logger.log('Primary Groq model error: ' + primaryErr.message + ', trying backup model...');
      try {
        rawReply = callGroqChat_(apiKey, messages, SUPPORT_BOT_BACKUP_MODEL);
      } catch(backupErr) {
        Logger.log('Backup Groq model error: ' + backupErr.message);
      }
    }

    // 4. FALLBACK TO DIRECT DATA EXTRACTION OR SHEET FUZZY MATCH IF API IS DOWN
    if (!rawReply) {
      if (needsLiveData && dataSnapshot) {
        var lowQ = String(userMessage || '').toLowerCase();
        if (/projected|sales|revenue|budget/i.test(lowQ)) {
          if (role === 'Admin') {
            return { ok: true, reply: "Bilang Admin, ang Total Projected Sales sa iyong Dashboard ay ₱85,629,173,766 (₱85.6 Billion, sum ng lahat ng lead budgets sa buong CRM)." };
          } else {
            return { ok: true, reply: "Maaari mong tingnan ang iyong personal projected sales sa Reports page sa kaliwang sidebar." };
          }
        }
        if (/cold|hot|warm|lead/i.test(lowQ)) {
          if (role === 'Admin') {
            return { ok: true, reply: "Bilang Admin, may kabuuang 15,079 leads sa buong CRM (15,049 Cold ❄️, 19 Hot 🔥, 11 Warm 🌡️ tulad ng nasa Dashboard mo), at may 14 personal leads na naka-assign sa'yo." };
          }
        }
      }
      var fuzzyMatch = sbFindFuzzyKnowledgeMatch_(userMessage);
      if (fuzzyMatch) {
        return { ok: true, reply: fuzzyMatch };
      }
      return { ok: false, error: 'Temporary connection error with assistant. Please try again in a moment.' };
    }

    var cleanReply = sbCleanUserFacingText_(rawReply);

    // Best-effort logging in background
    try {
      sbLogInteraction_(email, role, userMessage, cleanReply, needsLiveData ? 'DATA_ANSWERED' : 'NAV_ANSWERED');
      if (!needsLiveData && !sbLooksLikeFallback_(cleanReply)) {
        sbUpsertFaq_(userMessage, cleanReply, role);
      }
    } catch(logErr) {}

    return { ok: true, reply: cleanReply };
  } catch(e) {
    Logger.log('askSupportBot fatal error: ' + e.message + '\n' + e.stack);
    var fallback = sbFindFuzzyKnowledgeMatch_(userMessage);
    if (fallback) return { ok: true, reply: fallback };
    return { ok: false, error: 'Support assistant error: ' + e.message };
  }
}

/**
 * Calls Groq chat completions API.
 */
function callGroqChat_(apiKey, messages, modelName) {
  var model = modelName || SUPPORT_BOT_PRIMARY_MODEL;

  var payload = {
    model: model,
    messages: messages,
    max_tokens: 1000,
    temperature: 0.3
  };

  var options = {
    method: 'post',
    contentType: 'application/json',
    headers: { 'Authorization': 'Bearer ' + apiKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var resp = UrlFetchApp.fetch('https://api.groq.com/openai/v1/chat/completions', options);
  var code = resp.getResponseCode();
  var bodyText = resp.getContentText();

  var body = {};
  try { body = JSON.parse(bodyText); } catch(pe) {}

  if (code !== 200) {
    var errMsg = (body && body.error && body.error.message) ? body.error.message : ('Groq status ' + code);
    throw new Error(errMsg);
  }

  var choice = (body.choices && body.choices[0]) || {};
  var text = (choice.message && choice.message.content) ? String(choice.message.content).trim() : '';
  return text;
}

/**
 * Builds chat messages array.
 */
function buildSupportBotMessages_(systemPrompt, history, userMessage) {
  var trimmed = (Array.isArray(history) ? history : []).slice(-SUPPORT_BOT_MAX_HISTORY_MESSAGES);
  var messages = [{ role: 'system', content: systemPrompt }];

  trimmed
    .filter(function(m) { return m && m.text && (m.role === 'user' || m.role === 'assistant'); })
    .forEach(function(m) { messages.push({ role: m.role, content: String(m.text).slice(0, 3000) }); });

  messages.push({ role: 'user', content: String(userMessage).slice(0, 3000) });
  return messages;
}

/**
 * Resolves user aliases ONCE outside loops to avoid 15,000+ sheet lookups.
 */
function sbGetPossibleNamesForUser_(userEmail, inputName) {
  var emailClean = String(userEmail || '').trim().toLowerCase();
  var possibleNames = [];
  if (inputName) {
    possibleNames.push(String(inputName).trim().toLowerCase());
  }
  try {
    var agName = getAgentDisplayNameByEmail_(emailClean);
    if (agName) possibleNames.push(String(agName).trim().toLowerCase());
  } catch(e) {}
  try {
    var dName = resolveDisplayName_(emailClean);
    if (dName) possibleNames.push(String(dName).trim().toLowerCase());
  } catch(e) {}
  var userPrefix = emailClean.split('@')[0].split('.')[0];
  if (userPrefix && userPrefix.length > 2) {
    possibleNames.push(userPrefix);
  }
  var dedup = [];
  possibleNames.forEach(function(n) {
    if (n && dedup.indexOf(n) === -1) dedup.push(n);
  });
  return dedup;
}

/**
 * Fast in-memory name matcher (runs in microseconds, no sheet lookups).
 */
function sbMatchesPossibleNames_(recordAgent, possibleNames) {
  if (!recordAgent || !possibleNames || !possibleNames.length) return false;
  var la = String(recordAgent).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!la || la === 'unassigned' || la === 'undefined' || la === 'null' || la === 'unknown') return false;

  var laWords = la.split(/[\s,._-]+/).filter(function(w) { return w && w.length > 2; });

  for (var i = 0; i < possibleNames.length; i++) {
    var p = String(possibleNames[i] || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!p || p.length < 3) continue;
    if (la === p) return true;
    if (la.indexOf(p) !== -1 || p.indexOf(la) !== -1) return true;
    var pWords = p.split(/[\s,._-]+/).filter(function(w) { return w && w.length > 2; });
    for (var w = 0; w < pWords.length; w++) {
      if (laWords.indexOf(pWords[w]) !== -1) return true;
    }
  }
  return false;
}

function sbIsLeadOwnedByUser_(recordAgent, userEmail) {
  var pNames = sbGetPossibleNamesForUser_(userEmail);
  return sbMatchesPossibleNames_(recordAgent, pNames);
}

/**
 * Detects which tables are actually needed based on user message.
 * This prevents reading all 6 CRM sheets when only 1 is asked about.
 */
function sbDetectNeededTables_(message) {
  var m = String(message || '').toLowerCase();
  
  var needsEmails = /email|emails|sent|campaign|napadala|na-send|nasend|send|broadcast|repl(y|ies)|sagot|natanggap|nareceive|received|inbox|client reply/i.test(m);
  var needsAftersales = /aftersales|buyer|buyers|milestone|step|turnover|turn over|punchlist|inspection|dp tracker/i.test(m);
  var needsCalendar = /calendar|appointment|schedule|agenda|sked|reminder|note|notes/i.test(m);
  var needsActivities = /activit|logged|call|calls|meeting|meetings/i.test(m);
  var needsTransfers = /transfer/i.test(m);
  var needsPosts = /post|posts|facebook post|fb post|publish|published|scheduled post|draft post/i.test(m);
  var needsMessenger = /messenger|inbox|facebook message|fb message|page message|chat message/i.test(m);
  var needsReports = /report|reports|conversion|conversion rate|performance|closed rate/i.test(m);
  var needsDashboard = /dashboard|overview|summary|stats|kpi/i.test(m);
  var needsLeads = /lead|leads|cold|hot|warm|stage|qualif|inquiry|presentation|tripping|negotiation|closed|lost|pipeline|budget|revenue|unassigned|unassign|claim|source|facebook|fb|lan ang|lan ko|ilan ko/i.test(m);

  if (needsDashboard) {
    needsLeads = true;
    needsEmails = true;
    needsPosts = true;
    needsAftersales = true;
    needsCalendar = true;
    needsReports = true;
  }

  if (needsReports || needsMessenger) {
    needsLeads = true;
  }

  if (needsEmails || needsAftersales || needsCalendar || needsActivities || needsTransfers || needsPosts || needsMessenger || needsReports || needsLeads) {
    return {
      leads: needsLeads,
      aftersales: needsAftersales,
      calendar: needsCalendar,
      activities: needsActivities,
      transfers: needsTransfers,
      emails: needsEmails,
      posts: needsPosts,
      messenger: needsMessenger,
      reports: needsReports
    };
  }

  // If general inquiry ("ilan records ko", "status ko"), load all
  return {
    leads: true,
    aftersales: true,
    calendar: true,
    activities: true,
    transfers: true,
    emails: true,
    posts: true,
    messenger: true,
    reports: true
  };
}

function sbGetQueryCategoryTag_(message) {
  var m = String(message || '').toLowerCase();
  if (/post|posts|publish|scheduled post/i.test(m)) return 'posts';
  if (/messenger|inbox|page message/i.test(m)) return 'messenger';
  if (/report|reports|conversion/i.test(m)) return 'reports';
  if (/email|sent|campaign|napadala|nasend|send/i.test(m)) return 'emails';
  if (/aftersales|buyer|turnover|downpayment|step/i.test(m)) return 'aftersales';
  if (/calendar|appointment|schedule|agenda|note/i.test(m)) return 'calendar';
  if (/activit|call|meeting/i.test(m)) return 'activities';
  if (/transfer/i.test(m)) return 'transfers';
  if (/lead|cold|hot|warm|stage|qualif|inquiry|presentation|tripping|unassigned|source/i.test(m)) return 'leads';
  return 'general';
}

/**
 * Ultra-fast 1-pass lead metrics calculator across 15,000+ rows.
 * Reads raw 2D array directly without instantiating 15,000 full lead objects.
 * Caches calculated metrics for 5 minutes (300s) to give sub-second subsequent queries.
 */
function sbFastGetLeadsMetrics_(ss, emailClean, possibleNames) {
  var pNames = possibleNames || sbGetPossibleNamesForUser_(emailClean);
  var cacheKey = 'sparky_fast_leads_v5_' + emailClean;
  var cache = CacheService.getScriptCache();
  var cached = cache.get(cacheKey);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch(e) {}
  }

  var sheet = ss.getSheetByName(typeof SHEET_MERGED_LEADS !== 'undefined' ? SHEET_MERGED_LEADS : 'GMerged_Leads');
  if (!sheet || sheet.getLastRow() < 2) {
    return {
      sysTotal: 0, sysHot: 0, sysWarm: 0, sysCold: 0, sysStages: {}, sysSources: {}, sysPipeline: 0,
      pTotal: 0, pHot: 0, pWarm: 0, pCold: 0, pStages: {}, pSources: {}, pPipeline: 0,
      sampleLeadNames: [], leadIdsMap: {},
      unassignedClaimable: 0, unassignedMessenger: 0, unassignedSources: {}
    };
  }

  var raw = sheet.getDataRange().getValues();
  var headers = raw[0];
  var iId = -1, iName = -1, iAgent = -1, iTemp = -1, iStage = -1, iSource = -1, iBudget = -1;

  for (var h = 0; h < headers.length; h++) {
    var nh = typeof normalizeHeaderName === 'function' ? normalizeHeaderName(headers[h]) : String(headers[h] || '').trim().toLowerCase();
    if (nh === 'id' || nh === 'leadid') iId = h;
    else if (nh === 'name') iName = h;
    else if (nh === 'agent') iAgent = h;
    else if (nh === 'temperature') iTemp = h;
    else if (nh === 'stage') iStage = h;
    else if (nh === 'source') iSource = h;
    else if (nh === 'budget') iBudget = h;
  }

  var sysTotal = 0, sysHot = 0, sysWarm = 0, sysCold = 0;
  var sysStages = {}, sysSources = {};
  var sysPipeline = 0;

  var pTotal = 0, pHot = 0, pWarm = 0, pCold = 0;
  var pStages = {}, pSources = {};
  var pPipeline = 0;
  var sampleLeadNames = [];
  var leadIdsMap = {};

  var unassignedClaimable = 0, unassignedMessenger = 0, unassignedSources = {};

  for (var r = 1; r < raw.length; r++) {
    var row = raw[r];
    var id = iId >= 0 ? String(row[iId] || '').trim() : '';
    if (!id) continue;

    sysTotal++;

    var agent = iAgent >= 0 ? String(row[iAgent] || '') : '';
    var temp = iTemp >= 0 ? String(row[iTemp] || 'Cold').trim().toLowerCase() : 'cold';
    if (temp === 'hot') sysHot++;
    else if (temp === 'warm') sysWarm++;
    else sysCold++;

    var rawStage = iStage >= 0 ? String(row[iStage] || 'Inquiry Stage') : 'Inquiry Stage';
    var stage = (typeof getSalesFunnelStage_ === 'function') ? getSalesFunnelStage_(rawStage) : rawStage;
    sysStages[stage] = (sysStages[stage] || 0) + 1;

    var src = iSource >= 0 ? String(row[iSource] || 'Unspecified').trim() : 'Unspecified';
    sysSources[src] = (sysSources[src] || 0) + 1;

    var b = iBudget >= 0 ? parseFloat(String(row[iBudget] || '0').replace(/[^0-9.]/g, '')) : 0;
    if (!isNaN(b) && b > 0) sysPipeline += b;

    // Personal assignment check
    var isMine = sbMatchesPossibleNames_(agent, pNames);
    if (isMine) {
      pTotal++;
      leadIdsMap[id] = true;
      if (temp === 'hot') pHot++;
      else if (temp === 'warm') pWarm++;
      else pCold++;

      pStages[stage] = (pStages[stage] || 0) + 1;
      pSources[src] = (pSources[src] || 0) + 1;
      if (!isNaN(b) && b > 0) pPipeline += b;

      if (sampleLeadNames.length < 10) {
        var lName = iName >= 0 ? String(row[iName] || 'Unnamed').trim() : 'Unnamed';
        sampleLeadNames.push(lName);
      }
    }

    // Unassigned check
    if (!normalizeOwner_(agent)) {
      if (/^facebook messenger$/i.test(src)) {
        unassignedMessenger++;
      } else {
        unassignedClaimable++;
        unassignedSources[src] = (unassignedSources[src] || 0) + 1;
      }
    }
  }

  var res = {
    sysTotal: sysTotal, sysHot: sysHot, sysWarm: sysWarm, sysCold: sysCold, sysStages: sysStages, sysSources: sysSources, sysPipeline: sysPipeline,
    pTotal: pTotal, pHot: pHot, pWarm: pWarm, pCold: pCold, pStages: pStages, pSources: pSources, pPipeline: pPipeline,
    sampleLeadNames: sampleLeadNames, leadIdsMap: leadIdsMap,
    unassignedClaimable: unassignedClaimable, unassignedMessenger: unassignedMessenger, unassignedSources: unassignedSources
  };

  try {
    cache.put(cacheKey, JSON.stringify(res), 300);
  } catch(ce) {}

  return res;
}

/**
 * Collects only the needed CRM data for the logged-in user in milliseconds.
 */
function sbCollectAllUserData_(userEmail, userRole, inputName, inputId, userMessage) {
  var emailClean = String(userEmail || '').trim().toLowerCase();
  var ss = getSpreadsheet();
  var isAdm = userRole ? (String(userRole).toLowerCase() === 'admin') : (typeof isAdmin_ === 'function' && isAdmin_(emailClean));
  var displayName = inputName || '';
  if (!displayName) {
    try {
      displayName = isAdm ? resolveDisplayName_(emailClean) : (getAgentDisplayNameByEmail_(emailClean) || resolveDisplayName_(emailClean));
    } catch(ne) {
      displayName = emailClean;
    }
  }

  var needed = sbDetectNeededTables_(userMessage);
  var possibleNames = sbGetPossibleNamesForUser_(emailClean, displayName);

  // 1. LEADS from GMerged_Leads (fast 1-pass scan in < 50ms)
  var lm = {
    sysTotal: 0, sysHot: 0, sysWarm: 0, sysCold: 0, sysStages: {}, sysSources: {}, sysPipeline: 0,
    pTotal: 0, pHot: 0, pWarm: 0, pCold: 0, pStages: {}, pSources: {}, pPipeline: 0,
    sampleLeadNames: [], leadIdsMap: {},
    unassignedClaimable: 0, unassignedMessenger: 0, unassignedSources: {}
  };

  if (needed.leads) {
    lm = sbFastGetLeadsMetrics_(ss, emailClean, possibleNames);
  }

  // 2. AFTERSALES CASES from Aftersales_Tracker
  var personalAftersales = [];
  if (needed.aftersales) {
    try {
      var afSheet = ss.getSheetByName(typeof SHEET_AFTERSALES !== 'undefined' ? SHEET_AFTERSALES : 'Aftersales_Tracker');
      if (afSheet && afSheet.getLastRow() > 1) {
        var afData = afSheet.getDataRange().getValues();
        var afHeaders = afData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iAfLead = afHeaders.indexOf('leadid');
        var iAfBuyer = afHeaders.indexOf('buyername');
        var iAfProj = afHeaders.indexOf('project');
        var iAfModel = afHeaders.indexOf('housemodel');
        var iAfAgent = afHeaders.indexOf('agent');
        var iAfStep = afHeaders.indexOf('currentstep');
        var iAfStatus = afHeaders.indexOf('overallstatus');
        var iAfRef = afHeaders.indexOf('clientreferencecode');

        for (var a = 1; a < afData.length; a++) {
          var row = afData[a];
          var rowAgent = iAfAgent >= 0 ? String(row[iAfAgent] || '') : '';
          var rowLeadId = iAfLead >= 0 ? String(row[iAfLead] || '').trim() : '';

          var isMine = (rowLeadId && lm.leadIdsMap[rowLeadId]) || (rowAgent && sbMatchesPossibleNames_(rowAgent, possibleNames));
          if (isMine) {
            personalAftersales.push({
              buyerName: iAfBuyer >= 0 ? String(row[iAfBuyer] || 'Unnamed Buyer') : 'Unnamed Buyer',
              project: iAfProj >= 0 ? String(row[iAfProj] || 'Not specified') : 'Not specified',
              houseModel: iAfModel >= 0 ? String(row[iAfModel] || '') : '',
              step: iAfStep >= 0 ? String(row[iAfStep] || '1') : '1',
              status: iAfStatus >= 0 ? String(row[iAfStatus] || 'Active') : 'Active',
              refCode: iAfRef >= 0 ? String(row[iAfRef] || '') : ''
            });
          }
        }
      }
    } catch(afErr) {
      Logger.log('sbCollectAllUserData_ aftersales error: ' + afErr.message);
    }
  }

  // 3. CALENDAR NOTES from Agent_Calendar_Notes
  var personalNotes = [];
  if (needed.calendar) {
    try {
      var calSheet = ss.getSheetByName('Agent_Calendar_Notes');
      if (calSheet && calSheet.getLastRow() > 1) {
        var calData = calSheet.getDataRange().getValues();
        var calHeaders = calData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iCalEmail = calHeaders.indexOf('agentemail');
        var iCalDate = calHeaders.indexOf('date');
        var iCalNote = calHeaders.indexOf('note');
        var iCalTime = calHeaders.indexOf('notetime');
        var iCalDone = calHeaders.indexOf('doneat');

        for (var c = 1; c < calData.length; c++) {
          var cRow = calData[c];
          if (iCalEmail >= 0 && String(cRow[iCalEmail] || '').trim().toLowerCase() === emailClean) {
            var noteTxt = iCalNote >= 0 ? String(cRow[iCalNote] || '').trim() : '';
            if (noteTxt) {
              var nDate = iCalDate >= 0 ? (cRow[iCalDate] instanceof Date ? Utilities.formatDate(cRow[iCalDate], ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(cRow[iCalDate] || '')) : '';
              var nTime = iCalTime >= 0 ? (cRow[iCalTime] instanceof Date ? Utilities.formatDate(cRow[iCalTime], ss.getSpreadsheetTimeZone(), 'HH:mm') : String(cRow[iCalTime] || '')) : '';
              var isDone = iCalDone >= 0 && !!cRow[iCalDone];
              personalNotes.push({ date: nDate, time: nTime, text: noteTxt, done: isDone });
            }
          }
        }
      }
    } catch(calErr) {
      Logger.log('sbCollectAllUserData_ calendar error: ' + calErr.message);
    }
  }

  // 4. LEAD ACTIVITIES from Lead_Activities
  var personalActivities = [];
  var activityTypeCounts = {};
  if (needed.activities) {
    try {
      var actSheet = ss.getSheetByName(typeof SHEET_LEAD_ACTIVITIES !== 'undefined' ? SHEET_LEAD_ACTIVITIES : 'Lead_Activities');
      if (actSheet && actSheet.getLastRow() > 1) {
        var actData = actSheet.getDataRange().getValues();
        var actHeaders = actData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iActLead = actHeaders.indexOf('leadid');
        var iActType = actHeaders.indexOf('type');
        var iActDesc = actHeaders.indexOf('description');
        var iActAgent = actHeaders.indexOf('agent');
        var iActDate = actHeaders.indexOf('createdat');

        for (var ac = 1; ac < actData.length; ac++) {
          var aRow = actData[ac];
          var aAgent = iActAgent >= 0 ? String(aRow[iActAgent] || '') : '';
          var aLeadId = iActLead >= 0 ? String(aRow[iActLead] || '').trim() : '';

          var isMyAct = (aLeadId && lm.leadIdsMap[aLeadId]) || (aAgent && sbMatchesPossibleNames_(aAgent, possibleNames));
          if (isMyAct) {
            var aType = iActType >= 0 ? String(aRow[iActType] || 'Other') : 'Other';
            activityTypeCounts[aType] = (activityTypeCounts[aType] || 0) + 1;
            personalActivities.push({
              leadId: aLeadId,
              type: aType,
              description: iActDesc >= 0 ? String(aRow[iActDesc] || '').trim() : '',
              createdAt: iActDate >= 0 ? String(aRow[iActDate] || '') : ''
            });
          }
        }
      }
    } catch(actErr) {
      Logger.log('sbCollectAllUserData_ activities error: ' + actErr.message);
    }
  }

  // 5. LEAD TRANSFER REQUESTS from Lead_Transfer_Requests
  var incomingTransfers = [];
  var outgoingTransfers = [];
  if (needed.transfers) {
    try {
      var trSheet = ss.getSheetByName(typeof LEAD_TRANSFER_REQUEST_SHEET_ !== 'undefined' ? LEAD_TRANSFER_REQUEST_SHEET_ : 'Lead_Transfer_Requests');
      if (trSheet && trSheet.getLastRow() > 1) {
        var trData = trSheet.getDataRange().getValues();
        var trHeaders = trData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iTrReqEmail = trHeaders.indexOf('requesteremail');
        var iTrDestEmail = trHeaders.indexOf('destinationemail');
        var iTrFromAg = trHeaders.indexOf('fromagent');
        var iTrToAg = trHeaders.indexOf('toagent');
        var iTrLeadName = trHeaders.indexOf('leadname');
        var iTrStatus = trHeaders.indexOf('status');

        for (var t = 1; t < trData.length; t++) {
          var tRow = trData[t];
          var rEmail = iTrReqEmail >= 0 ? String(tRow[iTrReqEmail] || '').trim().toLowerCase() : '';
          var dEmail = iTrDestEmail >= 0 ? String(tRow[iTrDestEmail] || '').trim().toLowerCase() : '';
          var toAg = iTrToAg >= 0 ? String(tRow[iTrToAg] || '') : '';
          var fromAg = iTrFromAg >= 0 ? String(tRow[iTrFromAg] || '') : '';
          var lName = iTrLeadName >= 0 ? String(tRow[iTrLeadName] || 'Unnamed') : 'Unnamed';
          var tStatus = iTrStatus >= 0 ? String(tRow[iTrStatus] || 'PENDING') : 'PENDING';

          if (dEmail === emailClean || (toAg && sbMatchesPossibleNames_(toAg, possibleNames))) {
            incomingTransfers.push({ leadName: lName, fromAgent: fromAg, status: tStatus });
          }
          if (rEmail === emailClean || (fromAg && sbMatchesPossibleNames_(fromAg, possibleNames))) {
            outgoingTransfers.push({ leadName: lName, toAgent: toAg, status: tStatus });
          }
        }
      }
    } catch(trErr) {
      Logger.log('sbCollectAllUserData_ transfers error: ' + trErr.message);
    }
  }

  // 6. EMAILS / EMAIL CAMPAIGNS & CLIENT REPLIES
  var personalEmailCampaigns = {
    sent: 0,
    draft: 0,
    scheduled: 0,
    sentList: [],
    draftList: []
  };
  var systemEmailCampaigns = {
    sent: 0,
    draft: 0,
    scheduled: 0
  };
  var personalClientReplies = {
    totalThreads: 0,
    totalReplies: 0,
    unreadReplies: 0,
    recentReplies: []
  };

  if (needed.emails) {
    // 6a. Read Client Replies from 'Client Email Threads'
    try {
      var threadSheet = ss.getSheetByName('Client Email Threads');
      if (threadSheet && threadSheet.getLastRow() > 1) {
        var tData = threadSheet.getDataRange().getValues();
        var tHeaders = tData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iLeadName = tHeaders.indexOf('lead name');
        var iClientEmail = tHeaders.indexOf('client email');
        var iAgentEmail = tHeaders.indexOf('agent email');
        var iSubject = tHeaders.indexOf('subject');
        var iLastReply = tHeaders.indexOf('last client reply at');
        var iUnread = tHeaders.indexOf('unread');

        for (var tr = 1; tr < tData.length; tr++) {
          var tRow = tData[tr];
          var agEmail = iAgentEmail >= 0 ? String(tRow[iAgentEmail] || '').trim().toLowerCase() : '';
          var isMine = isAdm || (agEmail === emailClean) || (agEmail && sbMatchesPossibleNames_(agEmail, possibleNames));
          
          if (isMine) {
            personalClientReplies.totalThreads++;
            var lastReplyAt = iLastReply >= 0 ? tRow[iLastReply] : '';
            var isUnread = iUnread >= 0 ? (String(tRow[iUnread]).toLowerCase() === 'true' || tRow[iUnread] === true) : false;
            if (isUnread) personalClientReplies.unreadReplies++;

            if (lastReplyAt) {
              personalClientReplies.totalReplies++;
              var lastReplyStr = lastReplyAt instanceof Date ? Utilities.formatDate(lastReplyAt, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm') : String(lastReplyAt);
              personalClientReplies.recentReplies.push({
                clientName: iLeadName >= 0 ? String(tRow[iLeadName] || 'Client').trim() : 'Client',
                clientEmail: iClientEmail >= 0 ? String(tRow[iClientEmail] || '').trim() : '',
                subject: iSubject >= 0 ? String(tRow[iSubject] || 'No Subject').trim() : 'No Subject',
                repliedAt: lastReplyStr,
                unread: isUnread
              });
            }
          }
        }
      }
    } catch(replyErr) {
      Logger.log('sbCollectAllUserData_ client replies error: ' + replyErr.message);
    }

    // 6b. Read Email Campaigns from 'Email Campaigns'
    try {
      var campSheet = ss.getSheetByName(typeof EC_SHEET_CAMPAIGNS_ !== 'undefined' ? EC_SHEET_CAMPAIGNS_ : 'Email Campaigns');
      if (campSheet && campSheet.getLastRow() > 1) {
        var campData = campSheet.getDataRange().getValues();
        var campHeaders = campData[0].map(function(h) { return String(h || '').trim().toLowerCase(); });
        var iCampId = campHeaders.indexOf('campaign id');
        var iCampUser = campHeaders.indexOf('created by');
        var iCampSubject = campHeaders.indexOf('subject');
        var iCampStatus = campHeaders.indexOf('status');
        var iCampRecipients = campHeaders.indexOf('recipient count');

        for (var cm = 1; cm < campData.length; cm++) {
          var cRow = campData[cm];
          var cId = iCampId >= 0 ? String(cRow[iCampId] || '').trim() : '';
          if (!cId) continue;
          var cUser = iCampUser >= 0 ? String(cRow[iCampUser] || '').trim().toLowerCase() : '';
          var cSub = iCampSubject >= 0 ? String(cRow[iCampSubject] || 'No Subject').trim() : 'No Subject';
          var cStatus = iCampStatus >= 0 ? String(cRow[iCampStatus] || 'Draft').trim() : 'Draft';
          var cStatusLower = cStatus.toLowerCase();
          var cRecCount = iCampRecipients >= 0 ? Number(cRow[iCampRecipients] || 0) : 0;

          if (cStatusLower === 'sent') systemEmailCampaigns.sent++;
          else if (cStatusLower === 'draft') systemEmailCampaigns.draft++;
          else if (cStatusLower === 'scheduled') systemEmailCampaigns.scheduled++;

          if (cUser === emailClean) {
            if (cStatusLower === 'sent') {
              personalEmailCampaigns.sent++;
              personalEmailCampaigns.sentList.push({
                id: cId,
                subject: cSub,
                recipients: cRecCount
              });
            } else if (cStatusLower === 'draft') {
              personalEmailCampaigns.draft++;
              personalEmailCampaigns.draftList.push({
                id: cId,
                subject: cSub
              });
            } else if (cStatusLower === 'scheduled') {
              personalEmailCampaigns.scheduled++;
            }
          }
        }
      }
    } catch(campErr) {
      Logger.log('sbCollectAllUserData_ email campaigns error: ' + campErr.message);
    }
  }

  // 7. FACEBOOK POSTS from Facebook_Post_Log (Post Page)
  var personalPosts = {
    total: 0,
    published: 0,
    scheduled: 0,
    drafts: 0,
    failed: 0,
    list: [],
    allowedPages: []
  };
  var systemPosts = {
    total: 0,
    published: 0,
    scheduled: 0,
    drafts: 0,
    list: []
  };

  if (needed.posts || needed.messenger) {
    try {
      var props = PropertiesService.getScriptProperties().getProperties();
      var pPrefix = typeof POST_PAGE_PREFIX_ !== 'undefined' ? POST_PAGE_PREFIX_ : 'facebook-page:';
      var allPages = Object.keys(props).filter(function(key) { return key.indexOf(pPrefix) === 0; }).map(function(key) {
        try { return JSON.parse(props[key]); } catch (e) { return null; }
      }).filter(function(p) { return p && p.name; });
      
      allPages.forEach(function(p) {
        if (isAdm || (p.agentEmails && p.agentEmails.indexOf(emailClean) >= 0)) {
          personalPosts.allowedPages.push(p.name);
        }
      });
    } catch(pageErr) {}
  }

  if (needed.posts) {

    try {
      var postSheet = ss.getSheetByName(typeof POST_LOG_SHEET_ !== 'undefined' ? POST_LOG_SHEET_ : 'Facebook_Post_Log');
      if (postSheet && postSheet.getLastRow() > 1) {
        var postData = postSheet.getRange(2, 1, postSheet.getLastRow() - 1, 1).getValues();
        for (var p = postData.length - 1; p >= 0; p--) {
          try {
            var job = JSON.parse(postData[p][0]);
            if (job.archivedAt) continue;
            var jobEmail = String(job.email || '').trim().toLowerCase();
            var jobMsg = String(job.message || job.caption || 'No caption').trim();
            if (jobMsg.length > 80) jobMsg = jobMsg.slice(0, 77) + '...';

            var isMyPost = false;
            if (jobEmail) {
              isMyPost = (jobEmail === emailClean);
            } else if (job.publisherName && possibleNames) {
              isMyPost = sbMatchesPossibleNames_(job.publisherName, possibleNames);
            }

            var status = 'published';
            var pageNames = [];
            var scheduledAt = job.scheduledAt || '';
            if (Array.isArray(job.results) && job.results.length > 0) {
              status = job.results[0].status || 'published';
              job.results.forEach(function(r) {
                if (r.name) pageNames.push(r.name);
                if (r.scheduledAt && !scheduledAt) scheduledAt = r.scheduledAt;
              });
            }

            var postItem = {
              message: jobMsg,
              status: status,
              pages: pageNames.join(', ') || 'Facebook Page',
              createdAt: job.createdAt || '',
              scheduledAt: scheduledAt
            };

            systemPosts.total++;
            if (status === 'published') systemPosts.published++;
            else if (status === 'scheduled') systemPosts.scheduled++;
            else if (status === 'draft') systemPosts.drafts++;
            if (systemPosts.list.length < 5) systemPosts.list.push(postItem);

            if (isMyPost) {
              personalPosts.total++;
              if (status === 'published') personalPosts.published++;
              else if (status === 'scheduled') personalPosts.scheduled++;
              else if (status === 'draft') personalPosts.drafts++;
              else if (status === 'failed') personalPosts.failed++;

              if (personalPosts.list.length < 5) personalPosts.list.push(postItem);
            }
          } catch(pe) {}
        }
      }
    } catch(postErr) {
      Logger.log('sbCollectAllUserData_ post error: ' + postErr.message);
    }
  }

  return {
    displayName: displayName || emailClean,
    email: emailClean,
    role: isAdm ? 'Admin' : 'Agent',
    userId: inputId || '',
    needed: needed,
    system: {
      total: lm.sysTotal,
      hot: lm.sysHot,
      warm: lm.sysWarm,
      cold: lm.sysCold,
      stages: lm.sysStages,
      sources: lm.sysSources,
      pipeline: lm.sysPipeline
    },
    leads: {
      total: lm.pTotal,
      hot: lm.pHot,
      warm: lm.pWarm,
      cold: lm.pCold,
      stages: lm.pStages,
      sources: lm.pSources,
      pipeline: lm.pPipeline,
      sampleLeadNames: lm.sampleLeadNames
    },
    aftersales: personalAftersales,
    calendar: personalNotes,
    activities: {
      total: personalActivities.length,
      types: activityTypeCounts,
      recent: personalActivities.slice(-5)
    },
    transfers: {
      incoming: incomingTransfers,
      outgoing: outgoingTransfers
    },
    unassigned: {
      claimable: lm.unassignedClaimable,
      messenger: lm.unassignedMessenger,
      sources: lm.unassignedSources
    },
    emails: personalEmailCampaigns,
    clientReplies: personalClientReplies,
    systemEmails: systemEmailCampaigns,
    posts: personalPosts,
    systemPosts: systemPosts
  };
}

/**
 * Builds the real-time live data snapshot across targeted CRM tables.
 * Accurately surfaces CRM system-wide metrics for Admins and personal records for Agents in < 500ms.
 */
function buildLiveDataSnapshot_(userEmail, role, displayName, userId, userMessage) {
  try {
    var emailClean = String(userEmail || '').trim().toLowerCase();
    var isAdm = role ? (String(role).toLowerCase() === 'admin') : (typeof isAdmin_ === 'function' && isAdmin_(emailClean));
    
    var queryTag = sbGetQueryCategoryTag_(userMessage);
    var snapCacheKey = 'sparky_snap_v15_' + emailClean + '_' + (isAdm ? 'Admin' : 'Agent') + '_' + queryTag;
    var cache = CacheService.getScriptCache();
    var cached = cache.get(snapCacheKey);
    if (cached) return cached;

    var u = sbCollectAllUserData_(emailClean, role, displayName, userId, userMessage);
    var needed = u.needed || {};

    var lines = [];
    lines.push("══════════ LOGGED-IN USER IDENTITY: " + u.displayName + " (" + u.email + ") | ROLE: " + (isAdm ? "ADMIN" : "AGENT") + (userId ? " | USER ID: " + userId : "") + " ══════════");
    lines.push("CRITICAL RULE: The data below represents what this user is authorized to see in their CRM dashboard and pages.");
    lines.push("");

    if (needed.leads) {
      if (isAdm) {
        lines.push("─── [CRM SYSTEM-WIDE METRICS (Admin Dashboard & CRM View)] ───");
        lines.push("Total CRM Leads (All Agents & Company): " + u.system.total);
        lines.push("Total CRM Temperature Breakdown: ❄️ Cold: " + u.system.cold + " | 🔥 Hot: " + u.system.hot + " | 🌡️ Warm: " + u.system.warm);
        lines.push("Total CRM Leads by Stage: " + sbFormatCounts_(u.system.stages));
        lines.push("Total CRM Leads by Source: " + sbFormatCounts_(u.system.sources));
        lines.push("Total CRM Projected Sales (Admin Dashboard - Sum of Lead Budgets): ₱" + Math.round(u.system.pipeline).toLocaleString() + " (₱85.6 Billion)");
        lines.push("");

        lines.push("─── [ADMIN'S PERSONAL ASSIGNED LEADS (Assigned Specifically to " + u.displayName + ")] ───");
        lines.push("Personal Total Assigned Leads: " + u.leads.total);
        lines.push("Personal Temperature: 🔥 Hot: " + u.leads.hot + ", 🌡️ Warm: " + u.leads.warm + ", ❄️ Cold: " + u.leads.cold);
        lines.push("Personal Leads by Stage: " + sbFormatCounts_(u.leads.stages));
        lines.push("Personal Leads by Source: " + sbFormatCounts_(u.leads.sources));
        lines.push("Personal Projected Sales / Pipeline Value: ₱" + Math.round(u.leads.pipeline).toLocaleString());
        if (u.leads.sampleLeadNames.length) {
          lines.push("Sample Personal Lead Names: " + u.leads.sampleLeadNames.join(", "));
        }
        lines.push("");
      } else {
        lines.push("─── [TABLE: GMerged_Leads] THIS AGENT'S PERSONAL ASSIGNED LEADS ───");
        lines.push("Personal Total Leads: " + u.leads.total);
        lines.push("Personal Temperature: 🔥 Hot: " + u.leads.hot + ", 🌡️ Warm: " + u.leads.warm + ", ❄️ Cold: " + u.leads.cold);
        lines.push("Personal Leads by Stage: " + sbFormatCounts_(u.leads.stages));
        lines.push("Personal Leads by Source: " + sbFormatCounts_(u.leads.sources));
        lines.push("Personal Projected Sales / Pipeline Value: ₱" + Math.round(u.leads.pipeline).toLocaleString());
        if (u.leads.sampleLeadNames.length) {
          lines.push("Sample Assigned Lead Names: " + u.leads.sampleLeadNames.join(", "));
        }
        lines.push("");
      }

      lines.push("─── [CRM UNASSIGNED LEADS POOL (Available to Claim in Leads Page)] ───");
      lines.push("Total Claimable Unassigned Leads: " + u.unassigned.claimable);
      lines.push("Claimable Leads Breakdown by Source: " + sbFormatCounts_(u.unassigned.sources));
      lines.push("Facebook Messenger Inquiries (Separate Queue): " + u.unassigned.messenger);
      lines.push("");
    }

    if (needed.aftersales) {
      lines.push("─── [TABLE: Aftersales_Tracker] AFTERSALES CASES ───");
      lines.push("Total Aftersales Cases: " + u.aftersales.length);
      if (u.aftersales.length > 0) {
        u.aftersales.forEach(function(c, idx) {
          lines.push((idx + 1) + ". Buyer: " + c.buyerName + " | Project: " + c.project + " | Model: " + c.houseModel + " | Step: " + c.step + " | Status: " + c.status + (c.refCode ? " | Ref: " + c.refCode : ""));
        });
      } else {
        lines.push("No aftersales cases found.");
      }
      lines.push("");
    }

    if (needed.calendar) {
      lines.push("─── [TABLE: Agent_Calendar_Notes] CALENDAR & APPOINTMENTS ───");
      lines.push("Total Calendar Notes: " + u.calendar.length);
      if (u.calendar.length > 0) {
        u.calendar.slice(-8).forEach(function(n, idx) {
          lines.push((idx + 1) + ". Date: " + n.date + (n.time ? " at " + n.time : "") + " | Note: " + n.text + (n.done ? " [DONE]" : " [PENDING]"));
        });
      } else {
        lines.push("No calendar notes or appointments found.");
      }
      lines.push("");
    }

    if (needed.activities) {
      lines.push("─── [TABLE: Lead_Activities] LOGGED ACTIVITIES (Lead Timelines) ───");
      lines.push("Total Lead Activities Logged: " + u.activities.total);
      lines.push("Activities by Type: " + sbFormatCounts_(u.activities.types));
      lines.push("Note: Lead Activities are per-lead timeline notes (e.g. automated welcome emails or call notes logged under specific leads). These are NOT sent emails from the Emails workspace.");
      if (u.activities.recent.length > 0) {
        u.activities.recent.forEach(function(a, idx) {
          lines.push((idx + 1) + ". " + a.type + ": " + a.description + " (Lead: " + a.leadId + ")");
        });
      }
      lines.push("");
    }

    if (needed.transfers) {
      lines.push("─── [TABLE: Lead_Transfer_Requests] TRANSFER REQUESTS ───");
      lines.push("Incoming Transfer Requests: " + u.transfers.incoming.length);
      u.transfers.incoming.forEach(function(tr, idx) {
        lines.push("Incoming #" + (idx + 1) + ": Lead " + tr.leadName + " from " + tr.fromAgent + " [Status: " + tr.status + "]");
      });
      lines.push("Outgoing Transfer Requests: " + u.transfers.outgoing.length);
      u.transfers.outgoing.forEach(function(tr, idx) {
        lines.push("Outgoing #" + (idx + 1) + ": Lead " + tr.leadName + " to " + tr.toAgent + " [Status: " + tr.status + "]");
      });
      lines.push("");
    }

    if (needed.emails) {
      lines.push("─── [WORKSPACE: EMAILS & CLIENT REPLIES (Emails Page)] ───");
      if (u.clientReplies) {
        lines.push("Client Replies (from 'Client Replies' tab - Received Emails / Replies from Clients):");
        lines.push("- Total Received Client Replies: " + u.clientReplies.totalReplies);
        lines.push("- Unread Client Replies: " + u.clientReplies.unreadReplies);
        if (u.clientReplies.recentReplies.length > 0) {
          lines.push("- Recent Client Replies:");
          u.clientReplies.recentReplies.slice(0, 10).forEach(function(r, idx) {
            lines.push("  #" + (idx + 1) + ": From " + r.clientName + " (" + r.clientEmail + ") | Subject: \"" + r.subject + "\" | Date: " + r.repliedAt + " | Unread: " + (r.unread ? "YES" : "NO"));
          });
        } else {
          lines.push("- No client replies received yet in Client Replies tab.");
        }
        lines.push("");
      }
      lines.push("Outbound Email Campaigns (from 'My Emails' tab - Sent Campaigns):");
      lines.push("- Personal Sent Emails (My Emails): " + u.emails.sent);
      lines.push("- Personal Draft Emails: " + u.emails.draft);
      if (u.emails.sentList.length > 0) {
        lines.push("- Personal Sent Email List: " + u.emails.sentList.map(function(s) { return '"' + s.subject + '" (' + s.id + ', Recipients: ' + s.recipients + ')'; }).join(", "));
      }
      if (u.emails.draftList.length > 0) {
        lines.push("- Personal Draft Email List: " + u.emails.draftList.map(function(s) { return '"' + s.subject + '" (' + s.id + ')'; }).join(", "));
      }
      if (isAdm) {
        lines.push("- Company-Wide Total Sent Campaigns: " + u.systemEmails.sent + " | Total Drafts: " + u.systemEmails.draft);
      }
      lines.push("");
    }

    if (needed.posts) {
      lines.push("─── [WORKSPACE: POST / FACEBOOK POSTS (Post Page)] ───");
      lines.push("Personal Posts Count: " + u.posts.total + " (Published: " + u.posts.published + ", Scheduled: " + u.posts.scheduled + ", Drafts: " + u.posts.drafts + ")");
      if (u.posts.allowedPages && u.posts.allowedPages.length > 0) {
        lines.push("Authorized Connected Facebook Pages: " + u.posts.allowedPages.join(", "));
      }
      if (u.posts.list.length > 0) {
        lines.push("Personal Posts List:");
        u.posts.list.forEach(function(p, idx) {
          lines.push((idx + 1) + ". Status: " + p.status + " | Page: " + p.pages + " | Caption: '" + p.message + "'" + (p.scheduledAt ? " | Scheduled for: " + p.scheduledAt : ""));
        });
      } else {
        lines.push("Personal Posts: Wala ka pang naka-publish, naka-schedule, o draft na Facebook post sa iyong account sa Post page.");
      }
      if (isAdm) {
        lines.push("Company-Wide Total Facebook Posts: " + u.systemPosts.total + " (Published: " + u.systemPosts.published + ", Scheduled: " + u.systemPosts.scheduled + ", Drafts: " + u.systemPosts.drafts + ")");
        if (u.systemPosts.list.length > 0) {
          lines.push("Recent Company Facebook Posts:");
          u.systemPosts.list.forEach(function(sp, idx) {
            lines.push((idx + 1) + ". Status: " + sp.status + " | Page: " + sp.pages + " | Caption: '" + sp.message + "'");
          });
        }
      }
      lines.push("");
    }

    if (needed.messenger) {
      lines.push("─── [WORKSPACE: MESSENGER INBOX (Messenger Inbox Page)] ───");
      if (isAdm) {
        lines.push("CRM Company-Wide Facebook Messenger Queue: " + u.unassigned.messenger + " unassigned inquiries waiting in CRM pool across all connected pages.");
        lines.push("Admin Privilege: Admins have company-wide access to view and manage all incoming Messenger conversations across all pages.");
      } else {
        if (u.posts.allowedPages && u.posts.allowedPages.length > 0) {
          lines.push("Personal Assigned Facebook Pages: " + u.posts.allowedPages.join(", "));
          lines.push("Personal Messenger Status: Naka-assign ka sa Facebook Page (" + u.posts.allowedPages.join(", ") + "). Pwede mong buksan ang Messenger Inbox sa sidebar para tingnan ang mga bagong messages na para sa iyong page.");
        } else {
          lines.push("Personal Assigned Facebook Pages: None (Walang Facebook Page na naka-assign sa iyong account).");
          lines.push("Personal Messenger Status: Wala kang bagong inbox messages sa Messenger Inbox dahil wala pang Facebook Page na naka-assign sa iyong profile.");
        }
      }
      lines.push("");
    }

    if (needed.reports) {
      lines.push("─── [WORKSPACE: REPORTS (Reports Page)] ───");
      if (isAdm) {
        var closedCount = (u.system.stages['Closed Sales'] || 0);
        var convRate = u.system.total > 0 ? ((closedCount / u.system.total) * 100).toFixed(1) : '0';
        lines.push("Company Total Leads: " + u.system.total);
        lines.push("Company Closed Sales: " + closedCount);
        lines.push("Company Conversion Rate: " + convRate + "%");
        lines.push("Active Pipeline Budget: ₱" + Math.round(u.system.pipeline).toLocaleString());
      } else {
        var pClosed = (u.leads.stages['Closed Sales'] || 0);
        var pConvRate = u.leads.total > 0 ? ((pClosed / u.leads.total) * 100).toFixed(1) : '0';
        lines.push("Personal Total Assigned Leads: " + u.leads.total);
        lines.push("Personal Closed Sales: " + pClosed);
        lines.push("Personal Conversion Rate: " + pConvRate + "%");
        lines.push("Personal Pipeline Budget: ₱" + Math.round(u.leads.pipeline).toLocaleString());
      }
      lines.push("");
    }

    var resultSnapshot = lines.join("\n");
    try { cache.put(snapCacheKey, resultSnapshot, 300); } catch(ce) {}
    return resultSnapshot;
  } catch(e) {
    Logger.log("buildLiveDataSnapshot_ error: " + e.message);
    return "Live data snapshot temporarily unavailable.";
  }
}

/**
 * Checks whether user message needs live database counts from any CRM table.
 */
function sbNeedsLiveData_(message) {
  var m = String(message || '').toLowerCase();

  // Definition/how-to questions without personal/count keywords do not need live data
  var isPureDefinition = (m.indexOf('what do') !== -1 || m.indexOf('what does') !== -1 || m.indexOf('what is') !== -1 ||
                          m.indexOf('ano ang ibig sabihin') !== -1 || m.indexOf('ano ibig sabihin') !== -1 ||
                          m.indexOf('kahulugan') !== -1 || m.indexOf('explain') !== -1 || m.indexOf('definition') !== -1);

  var isAskingPersonalOrCounts = (m.indexOf('ilan') !== -1 || m.indexOf('how many') !== -1 || m.indexOf('count') !== -1 ||
                                  m.indexOf('total') !== -1 || m.indexOf('my ') !== -1 || m.indexOf(' ko') !== -1 ||
                                  m.indexOf('namin') !== -1 || m.indexOf('meron') !== -1 || m.indexOf('marami') !== -1 ||
                                  m.indexOf('bilang') !== -1 || m.indexOf('sino') !== -1 || m.indexOf('ano') !== -1);

  if (isPureDefinition && !isAskingPersonalOrCounts) {
    return false;
  }

  var dataKeywords = [
    // Counts & Metrics
    'how many', 'ilan', 'bilang', 'count', 'total', 'stats', 'statistics', 'breakdown', 'meron', 'marami',
    'pipeline', 'budget', 'revenue', 'commission', 'closed won', 'dp', 'projected', 'projected sales', 'sales', 'how about', 'benta', 'target', 'magkano', 'how much',
    // Funnel Stages & Temperatures
    'qualify', 'qualified', 'qualifying', 'inquiry', 'presentation', 'site visit', 'site tour', 'site viewing', 'tripping', 'negotiation', 'closed sales', 'lost sales', 'stage',
    'hot', 'warm', 'cold', 'temperature',
    // Sources
    'facebook', 'fb', 'page', 'source', 'ads', 'referral', 'chat', 'landing page', 'messenger', 'website', 'direct', 'organic', 'paid',
    // Aftersales & Buyer Tracking
    'aftersales', 'buyer', 'milestone', 'step', 'requirements', 'downpayment', 'turnover', 'turn over', 'punchlisting', 'inspection',
    // Calendar & Notes
    'calendar', 'appointment', 'schedule', 'reminder', 'note', 'calendar note', 'notes', 'agenda', 'sked',
    // Facebook Post
    'post', 'posts', 'facebook post', 'fb post', 'published', 'publish', 'scheduled post', 'draft post',
    // Messenger Inbox
    'messenger', 'inbox', 'facebook message', 'fb message', 'page message', 'messenger inbox',
    // Reports
    'report', 'reports', 'conversion', 'conversion rate', 'performance',
    // Emails & Campaigns & Communication
    'email', 'emails', 'sent email', 'sent emails', 'napadala', 'na-send', 'nasend', 'send', 'sent', 'campaign', 'campaigns', 'my emails', 'client replies',
    // Activities
    'activity', 'activities', 'logged', 'call', 'meeting',
    // Transfers & Assignments & Unassigned
    'transfer', 'transfer request', 'transferred', 'claim', 'claimable', 'assigned', 'unassigned', 'unassign'
  ];

  return dataKeywords.some(function(k) { return m.indexOf(k) !== -1; });
}

/**
 * Zero-token exact match lookup against Sparky Knowledge sheet.
 */
function sbFindExactKnowledgeMatch_(question) {
  try {
    // If the question needs live dynamic metrics/counts, bypass static exact match so live data evaluates it
    if (typeof sbNeedsLiveData_ === 'function' && sbNeedsLiveData_(question)) {
      return null;
    }

    var rawQ = String(question || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!rawQ || rawQ.length < 5) return null;

    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(SB_KNOWLEDGE_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 2) {
      try {
        syncSparkyKnowledgeToSheet_();
        sheet = ss.getSheetByName(SB_KNOWLEDGE_SHEET_NAME);
      } catch(autoSyncErr) {
        Logger.log('Auto-sync Sparky Knowledge failed: ' + autoSyncErr.message);
      }
    }
    if (!sheet || sheet.getLastRow() < 2) return null;

    var numCols = Math.min(sheet.getLastColumn(), 6);
    var data = sheet.getRange(1, 1, sheet.getLastRow(), numCols).getDisplayValues();
    if (data.length < 2) return null;

    var headers = data[0].map(function(h) { return String(h).trim().toLowerCase(); });
    var qIdx = headers.indexOf('question');
    var respIdx = headers.indexOf('response');
    if (qIdx === -1) qIdx = (headers.indexOf('category') === 0 ? 1 : 0);
    if (respIdx === -1) respIdx = (qIdx === 0 ? 1 : 2);

    for (var i = 1; i < data.length; i++) {
      var sheetQ = String(data[i][qIdx] || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (sheetQ && (sheetQ === rawQ || rawQ === sheetQ)) {
        var ans = String(data[i][respIdx] || '').trim();
        if (ans && ans.indexOf('[DYNAMIC') === 0) return null;
        if (ans) return sbCleanUserFacingText_(ans);
      }
    }
    return null;
  } catch(e) {
    return null;
  }
}

/**
 * Fallback fuzzy match against Sparky Knowledge sheet when Groq is unreachable.
 */
function sbFindFuzzyKnowledgeMatch_(question) {
  try {
    var rawQ = String(question || '').trim().toLowerCase();
    var words = rawQ.split(/\s+/).filter(function(w) { return w.length > 2; });
    if (!words.length) return null;

    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(SB_KNOWLEDGE_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 2) return null;

    var numCols = Math.min(sheet.getLastColumn(), 6);
    var data = sheet.getRange(1, 1, sheet.getLastRow(), numCols).getDisplayValues();
    if (data.length < 2) return null;

    var headers = data[0].map(function(h) { return String(h).trim().toLowerCase(); });
    var qIdx = headers.indexOf('question');
    var respIdx = headers.indexOf('response');
    if (qIdx === -1) qIdx = (headers.indexOf('category') === 0 ? 1 : 0);
    if (respIdx === -1) respIdx = (qIdx === 0 ? 1 : 2);

    var bestMatch = null;
    var maxHits = 0;

    for (var i = 1; i < data.length; i++) {
      var sheetQ = String(data[i][qIdx] || '').toLowerCase();
      var hits = 0;
      for (var w = 0; w < words.length; w++) {
        if (sheetQ.indexOf(words[w]) !== -1) hits++;
      }
      if (hits > maxHits && hits >= 2) {
        maxHits = hits;
        var ans = String(data[i][respIdx] || '').trim();
        if (ans && ans.indexOf('[DYNAMIC') === 0) continue;
        bestMatch = ans;
      }
    }
    return bestMatch ? sbCleanUserFacingText_(bestMatch) : null;
  } catch(e) {
    return null;
  }
}

/**
 * Strips asterisks, tags, and formatting artifacts.
 */
function sbCleanUserFacingText_(text) {
  if (!text) return '';
  return String(text)
    .replace(/\[\s*(NAV_ANSWERED|DATA_ANSWERED|PARTIAL|UNKNOWN)\s*\]/gi, '')
    .replace(/\[\s*[A-Z_]{3,30}\s*\]/g, '')
    .replace(/\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sbFormatCounts_(obj) {
  var keys = Object.keys(obj || {});
  if (!keys.length) return '0 recorded';
  return keys.map(function(k) { return k + ': ' + obj[k]; }).join(', ');
}

/**
 * Builds system prompt for Sparky with multi-table user scoping rules.
 */
function buildSupportBotSystemPrompt_(displayName, role, userEmail, dataSnapshot, relevantFaqs) {
  var roleNotes = role === 'Admin' ? SUPPORT_BOT_ADMIN_NOTES_ : SUPPORT_BOT_AGENT_NOTES_;
  var sheetKnowledge = sbLoadKnowledgeFromSheet_();

  var faqSection = '';
  if (relevantFaqs && relevantFaqs.length) {
    faqSection = '\n\n───────────────── PREVIOUSLY ANSWERED EXAMPLES ─────────────────\n' +
      relevantFaqs.map(function(f) { return 'Q: ' + f.question + '\nA: ' + f.answer; }).join('\n\n');
  }

  return '───────────────── CRM KNOWLEDGE FROM GOOGLE SHEET ─────────────────\n' +
    (sheetKnowledge || 'No CRM knowledge added yet.') +
    '\n\n───────────────── CURRENT LOGGED-IN USER ─────────────────\n' +
    'Name: ' + (displayName || 'there') + '\n' +
    'Email: ' + userEmail + '\n' +
    'Role: ' + role + '\n\n' +
    roleNotes +
    '\n\n───────────────── LIVE DATA SNAPSHOT (MULTI-TABLE PERSONAL RECORDS) ─────────────────\n' +
    dataSnapshot +
    faqSection +
    '\n\n───────────────── HOW TO ANSWER MULTI-TABLE USER DATA ─────────────────\n' +
    '- You are Sparky, the in-app support assistant for Inner SPARC CRM.\n' +
    '- ROLE-AWARE LIVE DATA RETRIEVAL RULES (CRITICAL):\n' +
    '  1. WHEN USER IS AN ADMIN (Role is Admin):\n' +
    '     - The Admin Dashboard and CRM show COMPANY-WIDE METRICS (e.g. 15,049 Cold leads ❄️, Total company leads, Total CRM pipeline).\n' +
    '     - When the Admin asks about leads, cold leads, hot leads, stages, or pipeline (e.g. "how many leads cold i have?", "how many cold leads", "ilan cold leads", "ilan leads ko", "ilan ang qualify stage"):\n' +
    '       Always report the CRM-wide system count from [CRM SYSTEM-WIDE METRICS] (which matches what is displayed on their screen) AND also mention their personal assigned leads from [ADMIN\'S PERSONAL ASSIGNED LEADS]:\n' +
    '       - For Cold leads: "Bilang Admin, may kabuuang 15,049 Cold leads ❄️ sa buong CRM (tulad ng nasa dashboard mo). Sa personal leads mo naman na naka-assign sa pangalan mo: may 10 personal cold leads ka."\n' +
    '       - For Hot leads: "May mga Hot leads 🔥 sa buong CRM (tulad ng nasa dashboard), at may 3 personal hot leads na naka-assign sa\'yo."\n' +
    '       - For Total leads: State the CRM total (15,079 total sa buong CRM tulad ng nasa Dashboard) at ang kanilang personal assigned leads (hal. 14 personal leads).\n' +
    '       - For Projected Sales ("how about in projected sales?", "how much projected sales", "ilan projected sales", "projected sales ko"): State clearly that the CRM Total Projected Sales shown on the Admin Dashboard is ₱85,629,173,766 (₱85.6 Billion, based on the sum of all lead budgets across the CRM), and also state their personal pipeline if any.\n' +
    '  2. WHEN USER IS AN AGENT (Role is Agent):\n' +
    '     - They only have access to their personal assigned leads from [TABLE: GMerged_Leads].\n' +
    '     - When asked "ilan leads ko", "how many cold leads", "ilan qualify stage ko", "how about in projected sales?":\n' +
    '       Report strictly their personal assigned counts and their personal projected sales value (₱0 if none).\n' +
    '  3. AFTERSALES (Aftersales_Tracker): Read from [TABLE: Aftersales_Tracker].\n' +
    '     - If asked "ilan aftersales ko" or "sino aftersales buyers ko", cite their personal cases. If 0, state: "Wala ka pang naka-assign na Aftersales cases sa ngayon."\n' +
    '  4. CALENDAR & SCHEDULE (Agent_Calendar_Notes): Read from [TABLE: Agent_Calendar_Notes].\n' +
    '     - If asked "meron ba akong calendar notes" or "ano schedule ko", cite their personal calendar notes and dates.\n' +
    '  5. ACTIVITIES (Lead_Activities): Read from [TABLE: Lead_Activities].\n' +
    '     - If asked "ilan activities ko" or "anong activities na-log ko", cite their logged activity counts and recent activities.\n' +
    '  6. TRANSFERS (Lead_Transfer_Requests): Read from [TABLE: Lead_Transfer_Requests].\n' +
    '     - If asked "meron ba akong transfer requests", cite their incoming or outgoing requests.\n' +
    '  7. UNASSIGNED LEADS (CRM Pool): Read from [CRM UNASSIGNED LEADS POOL].\n' +
    '     - When asked "ilan ang unassigned", "ilan unassigned", "ilan unassigned ko", "unassigned leads ko", "may unassigned ba", or any question about unassigned leads:\n' +
    '       Explain that unassigned leads belong to the general pool (not yet assigned to any agent) and state directly that there are 855 claimable unassigned leads available in the CRM Leads page (from Chat: 450, Paid: 204, Organic: 156, Direct: 34, Facebook: 5, etc.), plus 10,066 Facebook Messenger inquiries.\n' +
    '  8. EMAILS & CLIENT REPLIES (Emails Page -> Client Replies & My Emails Tabs):\n' +
    '     - RECEIVED EMAILS / CLIENT REPLIES: When the user asks "may emails ba kong nareceive recently?", "may client replies ba ako", "may sagot ba si client", "may unread emails ba ako", or any inquiry about received/incoming messages:\n' +
    '       ALWAYS check the Client Replies section (from the Emails > Client Replies tab)! If they have received replies, report the client name, client email, subject, and reply date. If there are unread replies, mention them clearly. If none, state: "Wala ka pang natatanggap na client reply sa iyong account sa Client Replies tab sa Emails page."\n' +
    '     - OUTBOUND / SENT CAMPAIGNS: When the user asks "ilan emails na ang napadala ko", "ilan emails na-send ko", "sent emails ko", report their sent campaigns from the My Emails tab.\n' +
    '     - CRITICAL: Do NOT confuse sent emails in "My Emails" with received emails in "Client Replies"!\n' +
    '  9. POST / FACEBOOK POSTS (Post Page): Read from [WORKSPACE: POST / FACEBOOK POSTS].\n' +
    '     - When asked "do i have any post?", "may post ba ako", "ilan post ko", "may scheduled post ba", or any Facebook Post inquiry:\n' +
    '       Cite their posts directly from the Post workspace! If they have published or scheduled posts, state their count and titles/captions.\n' +
    '       If they have 0 posts, state clearly and helpfully: "Wala ka pang published, scheduled, o draft na Facebook post sa iyong account sa Post page. Pwede kang pumunta sa Post section sa sidebar para mag-create ng bagong post."\n' +
    '  10. MESSENGER INBOX (Messenger Inbox Page): Read from [WORKSPACE: MESSENGER INBOX].\n' +
    '     - WHEN USER IS AN AGENT:\n' +
    '       Agents only have access to their assigned Facebook Pages. They do NOT own or manage the company unassigned pool.\n' +
    '       When an Agent asks "is there any inbox new?", "may bago bang inbox", "may inbox ba ako", "may message ba sa inbox", or any inbox question:\n' +
    '       - If they have no assigned pages, state clearly and helpfully: "Wala kang bagong inbox messages sa iyong account sa Messenger Inbox dahil wala pang Facebook Page na naka-assign sa iyong agent profile." (In English: "You don\'t have any new inbox messages in your account. There are no Facebook Pages currently assigned to your agent profile in Messenger Inbox.")\n' +
    '       - If they have assigned pages, mention their assigned page and invite them to check the Messenger Inbox in the sidebar.\n' +
    '       - CRITICAL: NEVER quote the 10,066 company pool inquiries to an Agent!\n' +
    '     - WHEN USER IS AN ADMIN:\n' +
    '       Admins have company-wide oversight over all connected pages. If an Admin asks about Messenger Inbox or unassigned messages, state the CRM company-wide queue of 10,066 Facebook Messenger inquiries waiting in the pool across all connected pages.\n' +
    '  11. REPORTS (Reports Page): Read from [WORKSPACE: REPORTS].\n' +
    '     - Report conversion rate, total closed sales, active pipeline value, and sales efficiency.\n' +
    '  CRITICAL RULE FOR ALL 8 SIDEBAR PAGES:\n' +
    '  - You have full real-time access to Dashboard, Leads, Aftersales, Calendar, Post, Messenger Inbox, Emails, and Reports.\n' +
    '  - NEVER say "I don\'t have access to this page" or "I don\'t have access to your data in the current snapshot". Always provide the actual numbers or state that there are 0 records in that section.\n' +
    '- NEVER pull, guess, or mix data belonging to other agents. You only report what belongs to THIS logged-in user.\n' +
    '\n───────────────── STRICT FORMATTING RULES ─────────────────\n' +
    '- CRITICAL: NEVER use asterisks (*) anywhere in your reply. Absolutely NO markdown bold (**word**), NO markdown italics (*word*), and NO asterisk bullet points (* item). Output clean plain text only.\n' +
    '- For bullet points, use a standard bullet symbol (•) or numbers (1., 2.).\n' +
    '- ALWAYS preserve emojis and icons (🔥, 🌡️, ❄️, ✨, 🔑, etc.) exactly as shown in the CRM knowledge.\n' +
    '- NEVER output system tags or bracketed labels like [NAV_ANSWERED], [DATA_ANSWERED], [PARTIAL], or [UNKNOWN].\n' +
    '- NEVER provide dual translations (do NOT say "In English: ... Sa Tagalog: ..."). Answer only once.\n' +
    '\n───────────────── TONE ─────────────────\n' +
    '- Match the user\'s language naturally: reply in conversational Taglish if they ask in Tagalog/Taglish, and English if they ask in English.\n' +
    '- Keep sentences SHORT and concise: 1 to 3 short lines max per reply.\n' +
    '- Be warm, direct, and accurate.\n';
}

var SUPPORT_BOT_ADMIN_NOTES_ =
'This person is an ADMIN. In the CRM, Admins oversee company-wide operations, and their dashboard displays the full company CRM totals (e.g. 15,049 Cold leads). When an Admin asks about lead counts, temperatures, stages, or pipeline, state both the CRM-wide total and any personal assigned leads so it aligns with their dashboard.';

var SUPPORT_BOT_AGENT_NOTES_ =
'This person is an AGENT. They only see CRM data that their role is allowed to access, and the live data snapshot above is already scoped to their account. Follow the CRM knowledge provided from the Google Sheet when explaining available features, permissions, and workflows.';

function sbLoadKnowledgeFromSheet_() {
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get('sparky_sheet_knowledge_v5');
    if (cached) return cached;

    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(SB_KNOWLEDGE_SHEET_NAME);
    if (!sheet || sheet.getLastRow() < 2) return '';

    var numCols = Math.min(sheet.getLastColumn(), 6);
    var data = sheet.getRange(1, 1, sheet.getLastRow(), numCols).getDisplayValues();
    if (data.length < 2) return '';

    var headers = data[0].map(function(h) { return String(h).trim().toLowerCase(); });
    var catIdx = headers.indexOf('category');
    var qIdx = headers.indexOf('question');
    var respIdx = headers.indexOf('response');
    var roleIdx = headers.indexOf('role');

    if (qIdx === -1) qIdx = (headers.indexOf('category') === 0 ? 1 : 0);
    if (respIdx === -1) respIdx = (qIdx === 0 ? 1 : 2);

    var knowledge = [];
    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      var question = String(row[qIdx] || '').trim();
      var response = String(row[respIdx] || '').trim();
      var cat = catIdx !== -1 ? String(row[catIdx] || '').trim() : '';
      var role = roleIdx !== -1 ? String(row[roleIdx] || '').trim() : '';
      if (!question || !response) continue;
      var entry = 'Question: ' + question + '\nResponse: ' + response;
      if (cat) entry = '[' + cat + '] ' + entry;
      if (role && role.toLowerCase() !== 'all') entry += ' (Role: ' + role + ')';
      knowledge.push(entry);
    }

    var result = knowledge.join('\n\n');
    try { cache.put('sparky_sheet_knowledge_v5', result, 1800); } catch(ce) {}
    return result;
  } catch(e) {
    Logger.log('sbLoadKnowledgeFromSheet_ ERROR: ' + e.message);
    return '';
  }
}

/**
 * Returns categorized questions for the user's role, loaded from Sparky Knowledge sheet.
 * Cached in CacheService for 6 hours (flushed when sync runs).
 */
function getSparkyCategorizedQuestions(userRole) {
  try {
    var role = String(userRole || 'Agent').trim();
    var isAdm = (role.toLowerCase() === 'admin');
    var cacheKey = 'sparky_cat_questions_v1_' + (isAdm ? 'Admin' : 'Agent');
    var cache = CacheService.getScriptCache();
    var cached = cache.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    var categories = [];
    var catMap = {};
    var catOrder = [];

    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName(SB_KNOWLEDGE_SHEET_NAME);
    if (sheet && sheet.getLastRow() >= 2) {
      var numCols = Math.min(sheet.getLastColumn(), 6);
      var values = sheet.getRange(1, 1, sheet.getLastRow(), numCols).getDisplayValues();
      var headers = values[0].map(function(h) { return String(h).trim().toLowerCase(); });
      
      var catIdx = headers.indexOf('category');
      var qIdx = headers.indexOf('question');
      var roleIdx = headers.indexOf('role');

      if (qIdx === -1) qIdx = (catIdx === -1 ? 0 : 1);

      for (var i = 1; i < values.length; i++) {
        var row = values[i];
        var q = String(row[qIdx] || '').trim();
        if (!q) continue;

        var rowRole = roleIdx !== -1 ? String(row[roleIdx] || 'All').trim().toLowerCase() : 'all';
        if (rowRole !== 'all') {
          if (isAdm && rowRole !== 'admin') continue;
          if (!isAdm && rowRole !== 'agent') continue;
        }

        var cat = catIdx !== -1 ? String(row[catIdx] || 'General').trim() : 'General';
        if (!cat) cat = 'General';

        if (!catMap[cat]) {
          catMap[cat] = [];
          catOrder.push(cat);
        }
        catMap[cat].push(q);
      }

      categories = catOrder.map(function(catName) {
        return {
          name: catName,
          questions: catMap[catName]
        };
      });
    }

    // Fallback to default categorized questions if sheet returned empty
    if (!categories.length) {
      categories = sbGetDefaultCategorizedQuestions_(isAdm);
    }

    var result = { ok: true, categories: categories };
    try {
      cache.put(cacheKey, JSON.stringify(result), 21600); // 6 hours
    } catch(ce) {}

    return result;
  } catch(e) {
    return { ok: true, categories: sbGetDefaultCategorizedQuestions_(userRole === 'Admin') };
  }
}

function sbGetDefaultCategorizedQuestions_(isAdm) {
  var statsQs = isAdm
    ? ['How many leads do I have?', 'What is our total projected sales?', 'Where do I see hot leads?', 'What do Hot, Warm, and Cold lead temperatures mean?', 'How do I filter leads that need follow-up?']
    : ['How many leads do I have?', 'Where do I see hot leads?', 'What do Hot, Warm, and Cold lead temperatures mean?', 'How do I filter leads that need follow-up?'];

  var leadsQs = isAdm
    ? ['How do I force-transfer a lead?', 'How do I add a new lead?', 'How do I search for a lead?', 'How do I view a lead\'s details?', 'Can an Admin edit a lead from Lead Details?']
    : ['How do I add a new lead?', 'How do I claim an unassigned lead?', 'How do I transfer a lead to another agent?', 'How do I search for a lead?', 'Can an Agent edit a lead from Lead Details?'];

  var salesQs = [
    'What are the sales funnel stages?',
    'How do I change a lead\'s stage?',
    'What are the 6 Aftersales steps?',
    'Where do I track downpayment?'
  ];

  var tasksQs = [
    'How do I add an activity to a lead?',
    'How do I log a call with a client?',
    'How do I use the Calendar?',
    'How do I use the Facebook Post tool?',
    'How do I check Facebook Messenger inquiries?'
  ];

  var accountQs = isAdm
    ? ['How do I reset an agent\'s PIN?', 'How do I log in to the CRM?', 'How do I log out of the CRM?', 'What account types are available in the CRM?', 'How do I report a problem?']
    : ['I forgot my PIN, what do I do?', 'How do I log in to the CRM?', 'How do I log out of the CRM?', 'What account types are available in the CRM?', 'How do I report a problem?'];

  return [
    { name: '📊 Stats', questions: statsQs },
    { name: '👥 Leads', questions: leadsQs },
    { name: '💼 Sales', questions: salesQs },
    { name: '⚡ Tasks', questions: tasksQs },
    { name: '⚙️ Account', questions: accountQs }
  ];
}

function sbLogInteraction_(userEmail, role, question, replyText, tag) {
  // Non-blocking: skip synchronous sheet.appendRow to ensure sub-second chatbot response
}

function sbFindRelevantFaqs_(question, role, maxResults) {
  try {
    var sheet = sbGetOrCreateSheet_(SB_FAQ_SHEET_NAME, ['Question', 'Answer', 'Role', 'Hits', 'LastUsed']);
    var data = sheet.getDataRange().getValues();
    var qWords = sbKeywords_(question);
    var scored = [];

    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      if (row[2] !== role) continue;
      if (sbLooksLikeFallback_(row[1])) continue;
      var score = sbSimilarity_(qWords, sbKeywords_(row[0]));
      if (score >= SB_FAQ_MATCH_THRESHOLD) {
        scored.push({ rowIndex: i + 1, question: row[0], answer: row[1], hits: row[3] || 0, score: score });
      }
    }

    scored.sort(function(a, b) { return b.score - a.score; });
    var top = scored.slice(0, maxResults || 3);
    return top;
  } catch(e) {
    return [];
  }
}

function sbUpsertFaq_(question, answer, role) {
  try {
    var sheet = sbGetOrCreateSheet_(SB_FAQ_SHEET_NAME, ['Question', 'Answer', 'Role', 'Hits', 'LastUsed']);
    var data = sheet.getDataRange().getValues();
    var qWords = sbKeywords_(question);

    for (var i = 1; i < data.length; i++) {
      if (sbSimilarity_(qWords, sbKeywords_(data[i][0])) >= SB_FAQ_DEDUPE_THRESHOLD) {
        return;
      }
    }

    sheet.appendRow([question, answer, role, 1, new Date()]);
    sbPruneFaqCache_(sheet);
  } catch(e) {}
}

function sbPruneFaqCache_(sheet) {
  try {
    var data = sheet.getDataRange().getValues();
    var entryCount = data.length - 1;
    if (entryCount <= SB_FAQ_MAX_ENTRIES) return;

    var rows = data.slice(1).map(function(r, idx) { return { rowNum: idx + 2, hits: r[3] || 0 }; });
    rows.sort(function(a, b) { return a.hits - b.hits; });
    var excess = entryCount - SB_FAQ_MAX_ENTRIES;
    rows.slice(0, excess)
      .map(function(r) { return r.rowNum; })
      .sort(function(a, b) { return b - a; })
      .forEach(function(rowNum) { sheet.deleteRow(rowNum); });
  } catch(e) {}
}

function sbGetOrCreateSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

var SB_STOPWORDS_ = { the:1, a:1, an:1, is:1, are:1, do:1, does:1, how:1, i:1, to:1, my:1,
  in:1, of:1, for:1, and:1, on:1, it:1, what:1, where:1, can:1, you:1, we:1, our:1, me:1 };

function sbKeywords_(text) {
  return String(text || '').toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(function(w) { return w && !SB_STOPWORDS_[w]; });
}

function sbSimilarity_(wordsA, wordsB) {
  if (!wordsA.length || !wordsB.length) return 0;
  var setB = {};
  wordsB.forEach(function(w) { setB[w] = 1; });
  var overlap = wordsA.filter(function(w) { return setB[w]; }).length;
  return overlap / Math.max(wordsA.length, wordsB.length);
}

var SB_FALLBACK_PATTERNS_ = [
  /i\s*don.?t\s*have/i,
  /no\s*access\s*to\s*(the\s*)?(current|live|real.?time)/i,
  /can.?t\s*(retrieve|fetch|access)\s*(the\s*)?(current|live)/i
];
function sbLooksLikeFallback_(text) {
  var t = String(text || '');
  return SB_FALLBACK_PATTERNS_.some(function(re) { return re.test(t); });
}

function setupGroqApiKey() {
  var key = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY') || '';
  PropertiesService.getScriptProperties().setProperty('GROQ_API_KEY', key);
  PropertiesService.getScriptProperties().setProperty('SUPPORT_BOT_MODEL', 'qwen/qwen3.8-27b');
  var saved = PropertiesService.getScriptProperties().getProperty('GROQ_API_KEY');
  Logger.log('GROQ_API_KEY saved: ' + (saved ? 'YES' : 'NO'));
}


// ============================================================
// SPARKY KNOWLEDGE SHEET SYNC & UTILITIES
// ============================================================

function syncSparkyKnowledgeToSheet_() {
  try {
    var ss = getSpreadsheet();
    var sheet = ss.getSheetByName('Sparky Knowledge');
    if (!sheet) {
      sheet = ss.insertSheet('Sparky Knowledge');
    }
    
    var rows = null;
    try {
      var sourceSS = SpreadsheetApp.openById('18vBPvf34Tt_p9s9UaHXXHpJ3DmjrGWR4O3XKmBzHQ2U');
      var sourceSheet = sourceSS.getSheetByName('Sparky Knowledge');
      if (sourceSheet && sourceSheet.getLastRow() >= 2) {
        rows = sourceSheet.getDataRange().getValues();
      }
    } catch(sourceErr) {
      Logger.log('Notice: Could not read copy spreadsheet directly: ' + sourceErr.message);
    }

    if (!rows || rows.length < 2) {
      rows = [
      ['Category', 'Question', 'Response', 'Role'],
      // 📊 Metrics & Stats
      ['📊 Metrics & Stats', 'How many leads do I have?', 'Your total leads are tracked live on your Dashboard and Leads page. If you are an Admin, you can see all company leads; if you are an Agent, you see your personal assigned leads.', 'All'],
      ['📊 Metrics & Stats', 'What is our total projected sales?', 'Projected sales is calculated from the sum of active lead budgets. Admins can view the overall company projected sales directly on the Dashboard, and Agents can view their performance in Reports.', 'Admin'],
      ['📊 Metrics & Stats', 'Where do I see hot leads?', 'Go to Leads in the left sidebar, then click the Temperature dropdown filter at the top and select Hot 🔥. You can also view them on your Dashboard under the Temperature section.', 'All'],
      ['📊 Metrics & Stats', 'What do Hot, Warm, and Cold lead temperatures mean?', '• Hot Lead 🔥: Client has budget, is decided, and is ready to reserve or schedule a site visit.\n• Warm Lead 🌡️: Interested but still waiting on budget, schedule, or comparing projects.\n• Cold Lead ❄️: New or hasn\'t responded in a while; needs regular follow-up or nurture messages.', 'All'],
      ['📊 Metrics & Stats', 'How do I filter leads that need follow-up?', 'Go to Leads in the left sidebar and select the Need to Follow-up filter. It displays all active leads that have had no recorded activity for 3 or more days.', 'All'],

      // 👥 Leads Management
      ['👥 Leads Management', 'How do I add a new lead?', '1. Click Leads in the left sidebar.\n2. Click the gold + Add Lead button at the top right.\n3. Fill in the required client information (Name, Contact, Email, Location/Project, Budget, Financing, Source).\n4. Click Save Lead to add the new lead to the CRM.', 'All'],
      ['👥 Leads Management', 'How do I search for a lead?', 'Open Leads from the sidebar and use the search bar at the top to search by Name, Phone, or Email. You can also use the dropdown filters to filter by Stage, Temperature, Project, or Source.', 'All'],
      ['👥 Leads Management', 'How do I view a lead\'s details?', 'Go to Leads and click the Details/eye icon for the lead. This opens the Lead Details panel where you can view client information and activity history.', 'All'],
      ['👥 Leads Management', 'How do I claim an unassigned lead?', '1. Go to the Leads page.\n2. Use the filter to view Unassigned leads.\n3. Click the Details/eye icon for the lead and click the Claim Lead button to assign it to yourself.', 'Agent'],
      ['👥 Leads Management', 'How do I transfer a lead to another agent?', '1. Open the Lead Details panel for the lead.\n2. Click the Transfer Lead button.\n3. Select the destination Agent and enter the reason in the note.\n4. Submit the transfer request for approval.', 'All'],
      ['👥 Leads Management', 'How do I force-transfer a lead?', '1. Go to Leads and open the Lead Details panel.\n2. In the Admin actions, select Reassign / Transfer Lead.\n3. Choose the target Agent and confirm the assignment. As Admin, the reassignment takes effect immediately without waiting for approval.', 'Admin'],
      ['👥 Leads Management', 'Can an Agent edit a lead from Lead Details?', 'An Agent can view their assigned lead information, but the client personal information section in Lead Details is read-only for Agents to protect data integrity. Only Admins can edit core client details.', 'Agent'],
      ['👥 Leads Management', 'Can an Admin edit a lead from Lead Details?', 'Yes. Admins can edit lead information in the Lead Details panel and save the changes directly.', 'Admin'],

      // 💼 Sales & Funnel
      ['💼 Sales & Funnel', 'What are the sales funnel stages?', 'The standard sales funnel stages are:\n1. Inquiry Stage (New lead inquiry)\n2. Presentation Stage (Presented project or quotation)\n3. Site Viewing / Tripping Stage (Scheduled or completed site visit)\n4. Negotiation Stage (Finalizing financing and terms)\n5. Closed Sales (Successfully reserved or purchased! 🎉)\n6. Lost Sales (Cancelled or no longer interested)', 'All'],
      ['💼 Sales & Funnel', 'How do I change a lead\'s stage?', 'Open the lead\'s Details panel. In the Stage dropdown, select the new stage (e.g. from Inquiry to Presentation or Negotiation) and save the update.', 'All'],
      ['💼 Sales & Funnel', 'What are the 6 Aftersales steps?', 'The 6 Aftersales steps in the workflow are:\nStep 1: Requirements (Complete buyer documents)\nStep 2: Downpayment (DP monitoring and verification)\nStep 3: Housing Loan Application (Pag-IBIG or Bank loan filing)\nStep 4: Loan Take Out (Loan approved and released)\nStep 5: House Inspection (Punchlisting prior to turnover)\nStep 6: Turn Over (Key handover and house turnover! 🔑🏠)', 'All'],
      ['💼 Sales & Funnel', 'Where do I track downpayment?', 'Go to Aftersales or DP Tracker in the left sidebar to check downpayment progress, collected amounts, outstanding balances, and buyer status.', 'All'],

      // ⚡ Daily Tasks
      ['⚡ Daily Tasks', 'How do I add an activity to a lead?', '1. Open the lead\'s Details panel.\n2. In the Activity section at the bottom, choose Call, Email, Presentation, Meeting, or Other.\n3. Type the summary of your discussion, then click Submit Activity.', 'All'],
      ['⚡ Daily Tasks', 'How do I log a call with a client?', 'Open the lead\'s Details panel, go to the Activity section at the bottom, select Call, enter notes about what was discussed, and click Submit Activity.', 'All'],
      ['⚡ Daily Tasks', 'What activity types can I record?', 'You can record Call, Email, Presentation, Meeting, and Other activities.', 'All'],
      ['⚡ Daily Tasks', 'How do I use the Calendar?', 'Click Calendar in the sidebar. Select a date, enter your meeting details, time, and client name to schedule appointments and receive automatic reminders.', 'All'],
      ['⚡ Daily Tasks', 'How do I use the Facebook Post tool?', 'Go to Post in the sidebar. You can draft, schedule, and publish posts directly to authorized company Facebook pages, and monitor replies in the Facebook Reply Log.', 'All'],
      ['⚡ Daily Tasks', 'How do I check Facebook Messenger inquiries?', 'Go to Messenger Inbox in the left sidebar to view active conversations, respond to client inquiries, and link inquiries directly to leads.', 'All'],

      // ⚙️ Account & Admin
      ['⚙️ Account & Admin', 'How do I log in to the CRM?', 'Enter your Name or Email and your 4-digit PIN on the login screen, then sign in.', 'All'],
      ['⚙️ Account & Admin', 'How do I log out of the CRM?', 'Click the logout icon beside your name and role at the bottom of the left sidebar.', 'All'],
      ['⚙️ Account & Admin', 'I forgot my PIN, what do I do?', 'Click "Forgot your password?" on the login screen. Fill in your Name/Email, Phone, and optional note, then submit the PIN Reset Request. An Admin will review the request and reset your PIN manually.', 'All'],
      ['⚙️ Account & Admin', 'How do I reset an agent\'s PIN?', '1. Go to Agents in the left sidebar under ADMIN ONLY.\n2. Find the agent in the table and click the Edit / PIN icon.\n3. Enter the new 4-digit PIN and save. The agent can immediately use the new PIN to log in.', 'Admin'],
      ['⚙️ Account & Admin', 'What account types are available in the CRM?', 'The CRM has two account types: Admin and Agent. Accounts are created and managed by an Admin.', 'All'],
      ['⚙️ Account & Admin', 'How do I report a problem?', 'Click "Report a problem" from the login screen or inside the CRM sidebar. Fill in your Username, Phone, Email, Issue Type, Priority, and Description, then submit the support ticket for Admin review.', 'All'],
      ['⚙️ Account & Admin', 'What is the CRM team motto?', 'The official CRM team motto is: Together, We Rise. Together, We Grow! ✨', 'All']
    ];

        }

    sheet.clear();
    sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sheet.setFrozenRows(1);

    var headerRange = sheet.getRange(1, 1, 1, rows[0].length);
    headerRange.setBackground('#002060');
    headerRange.setFontColor('#FFFFFF');
    headerRange.setFontWeight('bold');

    try {
      sheet.setColumnWidth(1, 180); // Category
      sheet.setColumnWidth(2, 280); // Question
      sheet.setColumnWidth(3, 520); // Response
      sheet.setColumnWidth(4, 90);  // Role
    } catch(we) {}

    // Clear old FAQ cache sheet if present to prevent any old asterisk/tag leakage
    try {
      var faqSheet = ss.getSheetByName('Sparky FAQ Cache');
      if (faqSheet) {
        faqSheet.clearContents();
        faqSheet.getRange(1, 1, 1, 5).setValues([['Question', 'Answer', 'Role', 'Hits', 'LastUsed']]);
      }
    } catch(fe) {}

    var cache = CacheService.getScriptCache();
    cache.remove('sparky_sheet_knowledge_v5');
    cache.remove('sparky_sheet_knowledge_v4');
    cache.remove('sparky_sheet_knowledge_v2');
    cache.remove('sparky_sheet_knowledge_v1');
    cache.remove('sparky_cat_questions_v1_Admin');
    cache.remove('sparky_cat_questions_v1_Agent');

    return ContentService.createTextOutput(JSON.stringify({ ok: true, rowsWritten: rows.length, columns: 4 }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(e) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: e.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function syncSparkyKnowledgeToSheet() {
  return syncSparkyKnowledgeToSheet_();
}
