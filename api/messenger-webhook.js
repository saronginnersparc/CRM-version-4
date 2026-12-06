/**
 * api/messenger-webhook.js
 * Meta Messenger Webhook endpoint for real-time incoming customer messages.
 * - GET: handles Meta webhook verification challenge (hub.verify_token / hub.challenge)
 * - POST: verifies optional X-Hub-Signature-256 and delegates incoming messaging events
 *         to handleMessengerWebhookPayload_() for immediate lead creation / enrichment.
 */
const crypto = require('node:crypto');
const rpc = require('./rpc');

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = String((req.query && req.query['hub.mode']) || '');
    const token = String((req.query && req.query['hub.verify_token']) || '');
    const challenge = String((req.query && req.query['hub.challenge']) || '');
    const expected = String(
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      process.env.MESSENGER_WEBHOOK_VERIFY_TOKEN ||
      process.env.CRON_SECRET ||
      ''
    ).trim();
    if (mode === 'subscribe' && expected && token === expected) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).json({ ok: false, error: 'Webhook verification failed.' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const appSecret = String(process.env.META_APP_SECRET || process.env.FACEBOOK_APP_SECRET || '').trim();
    if (!appSecret) {
      res.status(500).json({ ok: false, error: 'META_APP_SECRET is not configured.' });
      return;
    }
    const sig = String(req.headers['x-hub-signature-256'] || '');
    const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const expectedSig = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (!sig || sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const out = await rpc.handleMessengerWebhookPayload_(body);
    res.status(200).json(out);
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
};
