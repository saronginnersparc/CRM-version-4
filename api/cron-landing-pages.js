/**
 * api/cron-landing-pages.js
 * Dedicated server-side Vercel Cron endpoint for incremental Landing Page Google Sheets -> Supabase sync.
 * Runs independently of Supabase -> Google Sheets backup mirror (/api/cron-sync).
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
      res.status(401).json({ ok: false, error: 'Unauthorized cron-landing-pages request.' });
      return;
    }
  }

  try {
    const sourceKey = String((req.query && req.query.sourceKey) || '').trim();
    const result = await rpcHandler.runScheduledLandingPageSync({ sourceKey });
    const statusCode = result && result.busy ? 409 : (result && result.ok ? 200 : 500);
    res.status(statusCode).json(result);
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
