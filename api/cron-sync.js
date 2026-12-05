/**
 * api/cron-sync.js
 * Lightweight incremental sync endpoint (Supabase vrghumdniniprisqrvan ->
 * Copy/Bridge Spreadsheet 1eT-gxpbOPESLgJ2eWhOp_UWKu2ZsDYdDmyd1oWKndcc).
 * Designed to be triggered every 15 minutes by Copy Bridge Apps Script
 * (or Vercel Cron on Pro plans) without hitting Supabase egress or timeouts.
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
    const result = await rpcHandler.runIncrementalCopySync();
    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
