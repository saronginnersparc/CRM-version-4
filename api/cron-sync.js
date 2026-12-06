/**
 * api/cron-sync.js
 * Runs independent capture and resumable mirror work within the scheduled invocation.
 * 1. Runs autoCaptureMessengerContactsBatch() to capture PH mobile numbers &
 *    emails from recent Messenger Inbox threads into Supabase GMerged_Leads.
 * 2. Runs runIncrementalCopySync() to mirror recent Supabase updates into
 *    Copy/Bridge Spreadsheet (1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc).
 */
const rpcHandler = require('./rpc');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const expectedSecret = String(
    process.env.CRON_SECRET ||
    process.env.BUYER_PORTAL_BRIDGE_SECRET ||
    ''
  ).trim();
  const isVercelCron = String(req.headers['x-vercel-cron'] || '') === '1';

  if (expectedSecret && !isVercelCron) {
    const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    const querySecret = String((req.query && req.query.secret) || '').trim();
    if (authHeader !== expectedSecret && querySecret !== expectedSecret) {
      res.status(401).json({ ok: false, error: 'Unauthorized cron-sync request.' });
      return;
    }
  }

  try {
    const forceSync = String((req.query && req.query.force) || '') === '1';
    const [copySync, messengerCapture] = await Promise.all([
      rpcHandler.runIncrementalCopySync({ force: forceSync }),
      rpcHandler.autoCaptureMessengerContactsBatch({ force: true }).catch(e => ({ ok: false, error: e.message }))
    ]);
    const statusCode = copySync.ok ? (copySync.done ? 200 : 202) : (copySync.status === 'BUSY' ? 409 : 502);
    res.status(statusCode).json({ ...copySync, messengerCapture });
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
