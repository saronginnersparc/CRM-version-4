/**
 * api/cron-messenger-reconcile.js
 * Dedicated server-side endpoint for hourly incremental Messenger reconciliation.
 * Triggered by Supabase Cron (0 * * * *) with Authorization: Bearer <CRON_SECRET>.
 * Never runs deep full-history backfill.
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
    if (authHeader !== expectedSecret) {
      res.status(401).json({ ok: false, error: 'Unauthorized cron-messenger-reconcile request.' });
      return;
    }
  }

  try {
    const result = await rpcHandler.runScheduledMessengerReconcile();
    res.status(result && result.ok ? 200 : 500).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
