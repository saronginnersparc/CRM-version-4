/**
 * @module Analytics & Storage
 * Apps Script reference for GA4 AnalyticsData reporting.
 * Dependencies: Google Analytics Data API
 */
// GoogleAnalytics.gs
var GA_PROPERTY_ID_KEY = 'GA4_PROPERTY_ID';   // stored in Script Properties, never in code
var GA_TRACKED_EVENTS_ = [
  'crm_opened','login','logout','dashboard_opened','leads_opened','aftersales_opened','agents_opened',
  'admin_opened','dp_tracker_opened','analytics_opened','lead_created','lead_edited','lead_deleted',
  'lead_claimed','lead_transferred','email_automation_triggered'
];

function gaRun_(prop, body) { return AnalyticsData.Properties.runReport(body, prop); }
function gaRows_(res) {
  return (res.rows || []).map(function (r) {
    return {
      d: (r.dimensionValues || []).map(function (x) { return x.value; }),
      m: (r.metricValues || []).map(function (x) { return Number(x.value); })
    };
  });
}

function getAnalyticsReport(adminEmail, days) {
  try {
    requireAdmin_(adminEmail);
    var pid = PropertiesService.getScriptProperties().getProperty(GA_PROPERTY_ID_KEY);
    if (!pid) return { ok: false, error: 'GA4 Property ID is not set. Add Script Property GA4_PROPERTY_ID.' };
    if (typeof AnalyticsData === 'undefined') return { ok: false, error: 'Add the "Google Analytics Data API" service in the Apps Script editor.' };

    days = [7, 28, 90].indexOf(Number(days)) > -1 ? Number(days) : 28;
    var prop = 'properties/' + pid;
    var dateRanges = [{ startDate: days + 'daysAgo', endDate: 'today' }];
    var evFilter = { filter: { fieldName: 'eventName', inListFilter: { values: GA_TRACKED_EVENTS_ } } };

    var tot = gaRows_(gaRun_(prop, {
      dateRanges: dateRanges,
      metrics: [{ name: 'activeUsers' }, { name: 'sessions' }, { name: 'screenPageViews' }, { name: 'eventCount' }]
    }))[0] || { m: [0, 0, 0, 0] };

    var events = gaRows_(gaRun_(prop, {
      dateRanges: dateRanges, dimensions: [{ name: 'eventName' }],
      metrics: [{ name: 'eventCount' }, { name: 'totalUsers' }],
      dimensionFilter: evFilter, orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }]
    })).map(function (r) { return { name: r.d[0], count: r.m[0], users: r.m[1] }; });

    var daily = gaRows_(gaRun_(prop, {
      dateRanges: dateRanges, dimensions: [{ name: 'date' }], metrics: [{ name: 'eventCount' }],
      dimensionFilter: evFilter, orderBys: [{ dimension: { dimensionName: 'date' } }]
    })).map(function (r) { return { date: r.d[0], count: r.m[0] }; });

    var roles = [], rolesNote = '';
    try {
      roles = gaRows_(gaRun_(prop, {
        dateRanges: dateRanges, dimensions: [{ name: 'customEvent:user_role' }], metrics: [{ name: 'eventCount' }],
        dimensionFilter: evFilter
      })).map(function (r) { return { role: r.d[0], count: r.m[0] }; });
    } catch (e) {
      rolesNote = 'Register "user_role" as an event-scoped custom dimension in GA4 (Admin → Custom definitions) to see Admin vs Agent activity.';
    }

    return { ok: true, data: {
      days: days,
      totals: { activeUsers: tot.m[0], sessions: tot.m[1], pageViews: tot.m[2], eventCount: tot.m[3] },
      events: events, daily: daily, roles: roles, rolesNote: rolesNote
    } };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// Run ONCE from the editor: triggers the OAuth consent and tests the connection.
function gaAuthorizeAnalytics() {
  var pid = PropertiesService.getScriptProperties().getProperty(GA_PROPERTY_ID_KEY);
  var res = AnalyticsData.Properties.runReport({
    dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }], metrics: [{ name: 'activeUsers' }]
  }, 'properties/' + pid);
  Logger.log(JSON.stringify(res));
}