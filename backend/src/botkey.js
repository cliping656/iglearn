'use strict';
// Internal mint endpoint for the central sales bot (Larpfy / Insightseditorall_bot).
// Mirrors the TikTok endpoint POST /api/public/bot/tiktok-key:
// authenticated with the shared BOT_INTERNAL_SECRET header, idempotent per
// order_id so duplicate payment callbacks never mint a second key.
// Keys go into the same access_keys table the app validates against, with
// the same format/charset as the Telegram bot /gen command.
const { withTx } = require('./db');
const { generateKey } = require('./telegram');
const notify = require('./notify');

// Sale notifications go only to this admin chat, via @fytyftf_bot.
const SALE_NOTIFY_CHAT_ID = '8766641148';
const PLAN_LABEL = { day: 'day (1 din)', week: 'week (7 din)', month: 'month (30 din)', lifetime: 'lifetime (permanent)' };

const PLAN_DAYS = { day: 1, week: 7, month: 30, lifetime: null };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAT_ID_RE = /^-?\d{1,20}$/;

function secretMatches(received, expected) {
  if (!received || typeof received !== 'string') return false;
  if (received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < received.length; i++) diff |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// Returns { status, body } — server.js sends it as JSON.
function mintInstagramKey(headers, body) {
  const secret = (process.env.BOT_INTERNAL_SECRET || '').trim();
  if (!secret) return { status: 503, body: { error: 'not configured' } };
  if (!secretMatches(headers['x-bot-internal-secret'], secret)) {
    return { status: 401, body: { error: 'unauthorized' } };
  }

  const b = body && typeof body === 'object' ? body : {};
  const product = b.product === undefined ? 'instagram' : b.product;
  const orderId = typeof b.order_id === 'string' ? b.order_id : '';
  const planId = typeof b.plan_id === 'string' ? b.plan_id : '';
  const chatId = typeof b.telegram_chat_id === 'string' ? b.telegram_chat_id : '';
  let maxDevices = 1;
  if (b.max_devices !== undefined) {
    if (!Number.isInteger(b.max_devices) || b.max_devices < 1 || b.max_devices > 100) {
      return { status: 400, body: { error: 'invalid request' } };
    }
    maxDevices = b.max_devices;
  }
  if (
    product !== 'instagram' ||
    !UUID_RE.test(orderId) ||
    !(planId in PLAN_DAYS) ||
    !CHAT_ID_RE.test(chatId)
  ) {
    return { status: 400, body: { error: 'invalid request' } };
  }

  try {
    const result = withTx((db) => {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO bot_orders (order_id, plan_id, telegram_chat_id, created_at)
         VALUES (?, ?, ?, ?) ON CONFLICT(order_id) DO NOTHING`
      ).run(orderId, planId, chatId, now);
      const order = db.prepare('SELECT * FROM bot_orders WHERE order_id = ?').get(orderId);
      if (order.plan_id !== planId || order.telegram_chat_id !== chatId) {
        return { conflict: true };
      }
      if (order.key_id) {
        const k = db.prepare('SELECT key, expires_at FROM access_keys WHERE id = ?').get(order.key_id);
        if (k) {
          return {
            data: { product: 'instagram', key_code: k.key, expires_at: k.expires_at ?? null, reused: true },
          };
        }
        // Key row was deleted after minting — fall through and mint a fresh one.
      }
      const days = PLAN_DAYS[planId];
      const expiresAt = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
      let key = null;
      let keyId = null;
      for (let attempt = 0; attempt < 10 && !key; attempt++) {
        const candidate = generateKey();
        try {
          const info = db.prepare(
            `INSERT INTO access_keys (key, label, owner_name, telegram_chat_id, plan_days, active, expires_at, max_devices, device_fingerprints)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?, '[]')`
          ).run(candidate, `bot:${chatId}`, `bot:${chatId}`, chatId, days, expiresAt, maxDevices);
          key = candidate;
          keyId = Number(info.lastInsertRowid);
        } catch (e) {
          if (!/UNIQUE/i.test(String(e && e.message))) throw e;
          // key collision — generate another
        }
      }
      if (!key) throw new Error('key generation collision');
      db.prepare('UPDATE bot_orders SET key_id = ? WHERE order_id = ?').run(keyId, orderId);
      return {
        data: { product: 'instagram', key_code: key, expires_at: expiresAt, reused: false },
      };
    });
    if (result.conflict) return { status: 409, body: { error: 'order conflict' } };
    // Notify admin only on a genuinely new key — never on reused, and
    // never include the access key itself. Fire-and-forget: a Telegram
    // failure must not fail the mint response.
    if (result.data && !result.data.reused) {
      const expiry = result.data.expires_at
        ? new Date(result.data.expires_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : 'Lifetime (permanent)';
      const text =
        `🔑 <b>New Key Generated</b>\n` +
        `📦 <b>Product:</b> Instagram\n` +
        `📅 <b>Plan:</b> ${PLAN_LABEL[planId]}\n` +
        `👤 <b>Buyer Chat ID:</b> <code>${chatId}</code>\n` +
        `⏳ <b>Expiry:</b> ${expiry}`;
      notify.sendMessage(SALE_NOTIFY_CHAT_ID, text)
        .then((r) => console.log('sale notification instagram', r && r.ok ? 'sent' : 'failed'))
        .catch((e) => console.error('sale notification instagram error', String(e)));
    }
    return { status: 200, body: result.data };
  } catch (e) {
    console.error('instagram-key mint error', e);
    return { status: 500, body: { error: 'key creation failed' } };
  }
}

module.exports = { mintInstagramKey };
