'use strict';
// Telegram admin bot webhook — mirrors supabase/functions/telegram-webhook
// command-for-command, including reply texts and dispatch order.
// Admin replies fan out to ALL admins (source behavior).
const crypto = require('node:crypto');
const { getDb } = require('./db');
const notify = require('./notify');
const { parseFps, nowIso } = require('./keys');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

function expectedSecret() {
  const envSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (envSecret) return envSecret;
  const token = notify.botToken();
  if (token) return crypto.createHash('sha256').update(`admin-telegram-webhook:${token}`).digest('hex');
  return '';
}

function secureEqual(actual, expected) {
  if (!expected || !actual) return false;
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

const send = (chatId, text, extra) => notify.sendMessage(chatId, text, extra);
const sendAdmins = (text) => notify.sendToAllAdmins(text);

function fmtIST(iso) {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}
const expIST = (iso) => (iso ? fmtIST(iso) : 'Lifetime');
const expDateLong = (iso) => new Date(iso).toLocaleDateString('en-US', {
  weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
});

function generateKey() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${part()}-${part()}-${part()}`;
}

function parseDuration(input) {
  const s = String(input || '').toLowerCase();
  if (s === 'lifetime' || s === 'lt') return { days: 0, label: 'Lifetime' };
  let days = null;
  if (/^\d+$/.test(s)) days = parseInt(s, 10);
  else if (/^\d+d$/.test(s)) days = parseInt(s, 10);
  if (days === null || days <= 0) return null;
  return { days, label: `${days} day${days > 1 ? 's' : ''}` };
}

function requestedDeviceLimit(input = '1') {
  if (!/^\d+$/.test(input)) return null;
  const n = Number(input);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

const accessIsUsable = (k, now) => !!k.active && (!k.expires_at || Date.parse(k.expires_at) > now);
function accessFailureReason(k, now) {
  if (k.expires_at && Date.parse(k.expires_at) <= now) return 'expired';
  if (!k.active) return 'revoked';
  return null;
}

const HELP_TEXT = `🚀🚀🚀 <b>WELCOME TO DARKSIDEX</b> 🚀🚀🚀
━━━━━━━━━━━━━━━━━━━━

🔥 <b>A NEW BEGINNING STARTS TODAY!</b> 🔥

👑 <b>BOTH ADMINS ARE NOW CONNECTED</b> 👑
💎 Every message, every key, every action —
   <b>BOTH OF YOU WILL SEE EVERYTHING.</b>

━━━━━━━━━━━━━━━━━━━━
⚡ <b>THE MISSION</b> ⚡
━━━━━━━━━━━━━━━━━━━━

💪 <b>WORK HARD. STAY UNITED. DOMINATE.</b>

🌟 With this hustle, by <b>2026</b> we will become
   <b>MILLIONAIRES TOGETHER!</b> 💰💰💰

🎯 Every key sold = one step closer
🎯 Every customer = one brick in our empire
🎯 Every day = a chance to grow stronger

━━━━━━━━━━━━━━━━━━━━
🤖 <b>DARKSIDEX KEY MANAGER</b>
━━━━━━━━━━━━━━━━━━━━

<b>📌 Commands:</b>

🔑 <code>/gen name days [devices]</code>
   Generate a new key

📢 <code>/broadcast message</code>
   Send message to all public bot users

📋 <code>/list</code>
   List all keys (active + revoked)

🚫 <code>/revoke KEY-CODE</code>
   Deactivate a key

🔁 <code>/setapi NEW_RAPIDAPI_KEY</code>
   Replace RapidAPI key (zero downtime)

📊 <code>/quota</code>
   Show RapidAPI usage status

🔍 <code>/status</code>
   Detailed key + quota + alert flags

<b>💡 Examples:</b>
<code>/gen Ahmed 7</code> → 7 days
<code>/gen Ali 30 2</code> → 30 days, 2 devices
<code>/gen VIP lifetime</code> → permanent

━━━━━━━━━━━━━━━━━━━━
🔥 <b>LET'S BUILD THE EMPIRE!</b> 🔥
💎 <b>DARKSIDEX — TO THE MOON!</b> 🚀🌙
━━━━━━━━━━━━━━━━━━━━`;

async function handleUpdate(update) {
  const msg = update && update.message;
  if (!Number.isSafeInteger(update && update.update_id) || !msg || !msg.text ||
      !msg.chat || msg.chat.type !== 'private' || !msg.from || msg.from.id !== msg.chat.id) {
    return;
  }
  const chatId = msg.chat.id;
  const text = String(msg.text).trim();
  const db = getDb();
  const admins = notify.adminChatIds();
  const isAdmin = admins.includes(String(chatId));

  // ---- public: /start, /buy*, /pay* ----
  if (text === '/start' || text.startsWith('/buy') || text.startsWith('/pay')) {
    const base = process.env.PAYMENT_PAGE_URL || 'https://instagram.ebhedhhe.online/pay';
    const payUrl = new URL(base);
    payUrl.searchParams.set('chat_id', String(chatId));
    await send(chatId, `👋 <b>Welcome!</b>\n\nApna plan choose karke payment karo. Payment successful hote hi <b>Access Key</b> yahi pe mil jayegi.\n\n💰 <b>Plans:</b>\n• ₹100 → 1 Day\n• ₹500 → 7 Days\n• ₹1000 → 30 Days\n\n🔗 <b>Pay Here:</b>\n${payUrl.toString()}\n\n<i>Link sirf aapke account ke liye hai. Payment ke baad key automatic deliver hogi.</i>`,
      { disable_web_page_preview: true });
    return;
  }

  // ---- public: /mykey, /key ----
  if (text === '/mykey' || text === '/key') {
    const rows = db.prepare(
      'SELECT key, expires_at, active FROM access_keys WHERE telegram_chat_id = ? ORDER BY created_at DESC LIMIT 5'
    ).all(String(chatId));
    if (!rows.length) {
      await send(chatId, '❌ Aapke paas koi key nahi hai.\n\nKey lene ke liye /buy command bhejo.');
      return;
    }
    const list = rows.map((k, i) =>
      `${i + 1}. ${k.active ? '✅' : '🚫'} <code>${k.key}</code>\n   📅 ${expIST(k.expires_at)}`).join('\n\n');
    await send(chatId, `🔑 <b>Your Keys</b>\n\n${list}`);
    return;
  }

  // ---- public: /claim <payment_id> ----
  if (text.startsWith('/claim')) {
    const parts = text.split(/\s+/);
    const paymentId = (parts[1] || '').trim();
    if (!paymentId || !paymentId.startsWith('pay_')) {
      await send(chatId, '❌ Usage:\n<code>/claim pay_XXXXXXXX</code>\n\nRazorpay receipt me jo Payment ID hai woh bhejo.');
      return;
    }
    const row = db.prepare(
      'SELECT key, label, expires_at, telegram_chat_id, razorpay_payment_id FROM access_keys WHERE razorpay_payment_id = ?'
    ).get(paymentId);
    if (!row) {
      await send(chatId, `❌ Payment ID nahi mili: <code>${paymentId}</code>\n\nPayment successful hai to admin ko receipt bhejo.`);
      return;
    }
    if (row.telegram_chat_id && row.telegram_chat_id !== String(chatId)) {
      await send(chatId, '⚠️ Ye payment already kisi Telegram account se linked hai. Admin ko contact karo.');
      return;
    }
    db.prepare('UPDATE access_keys SET telegram_chat_id = ?, updated_at = ? WHERE razorpay_payment_id = ?')
      .run(String(chatId), nowIso(), paymentId);
    await send(chatId, `✅ <b>Payment linked successfully!</b>\n\n🔑 <code>${row.key}</code>\n📅 <b>Valid till:</b> ${expIST(row.expires_at)} IST\n\n<i>👆 Tap key to copy, app me paste karke login karo.</i>`);
    await sendAdmins(`✅ <b>User claimed payment</b>\n\n👤 Chat ID: <code>${chatId}</code>\n🧾 Payment: <code>${paymentId}</code>\n🔑 <code>${row.key}</code>`);
    return;
  }

  // ---- admin gate ----
  if (!isAdmin) {
    console.log('Unauthorized - chatId not in adminChatIds');
    await send(chatId, '⛔ Ye admin command hai.\n\nKey lene ke liye /buy bhejo.');
    return;
  }

  // ---- admin: /broadcast, /bc ----
  if (text.startsWith('/broadcast') || text.startsWith('/bc')) {
    const body = text.replace(/^\/(broadcast|bc)(@\w+)?/, '').trim();
    if (!body) {
      await sendAdmins('📢 <b>Usage:</b>\n<code>/broadcast Your message here</code>\n\nYe message @Insightseditorall_bot ke sabhi users ko jayega.');
      return;
    }
    const publicToken = (process.env.PUBLIC_TELEGRAM_BOT_TOKEN || '').trim();
    if (!publicToken) {
      await sendAdmins('❌ Public bot token configured nahi hai.');
      return;
    }
    // async job; webhook returns immediately (source used EdgeRuntime.waitUntil)
    (async () => {
      try {
        const ids = db.prepare('SELECT telegram_chat_id FROM public_bot_users').all()
          .map((r) => r.telegram_chat_id);
        await sendAdmins(`📢 Broadcast shuru: <b>${ids.length}</b> users`);
        let ok = 0, failed = 0;
        for (let i = 0; i < ids.length; i += 25) {
          const batch = ids.slice(i, i + 25);
          const results = await Promise.allSettled(batch.map((id) =>
            fetch(`https://api.telegram.org/bot${publicToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ chat_id: id, text: body, disable_web_page_preview: false }),
            }).then((r) => { if (!r.ok) throw new Error(String(r.status)); })
          ));
          for (const r of results) (r.status === 'fulfilled' ? ok++ : failed++);
          await new Promise((r) => setTimeout(r, 1100));
        }
        await sendAdmins(`✅ <b>Broadcast complete</b>\n\n📨 Sent: <b>${ok}</b>\n🚫 Failed/blocked: <b>${failed}</b>`);
      } catch (e) {
        console.error('broadcast error', e);
      }
    })();
    return;
  }

  // ---- admin: /gen <name> <duration> [devices] ----
  if (text.startsWith('/gen') || text.startsWith('/generate')) {
    const parts = text.split(/\s+/);
    if (parts.length < 3) {
      await sendAdmins('❌ <b>Usage:</b>\n<code>/gen &lt;name&gt; &lt;days&gt;</code>\n\n<b>Examples:</b>\n<code>/gen Ahmed 7</code> → 7 din\n<code>/gen Ali 30</code> → 30 din\n<code>/gen VIP lifetime</code> → permanent');
      return;
    }
    const userName = parts[1];
    const durationInput = parts[2];
    const maxDevices = requestedDeviceLimit(parts[3] || '1');
    if (maxDevices === null) {
      await sendAdmins('❌ Device count must be a positive whole number.');
      return;
    }
    const duration = parseDuration(durationInput);
    if (!duration) {
      await sendAdmins(`❌ Invalid: <code>${durationInput}</code>\n\nSirf number daalo (1, 2, 7, 30...) ya "lifetime"`);
      return;
    }
    const key = generateKey();
    const expiresAt = duration.days > 0
      ? new Date(Date.now() + duration.days * 24 * 60 * 60 * 1000).toISOString()
      : null;
    try {
      db.prepare(
        `INSERT INTO access_keys (key, label, owner_name, active, expires_at, max_devices, device_fingerprints)
         VALUES (?, ?, ?, 1, ?, ?, '[]')`
      ).run(key, userName, userName, expiresAt, maxDevices);
    } catch (e) {
      await sendAdmins(`❌ DB Error: ${e.message}`);
      return;
    }
    const adminName = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || 'Admin';
    const adminUser = msg.from.username ? `@${msg.from.username}` : '(no username)';
    const expLine = expiresAt
      ? `📅 <b>Exp:</b> ${expDateLong(expiresAt)}`
      : '📅 <b>Exp:</b> Never (Lifetime)';
    await sendAdmins(`🔑🔑🔑 <b>INSTAGRAM KEY GENERATED</b> 🔑🔑🔑\n━━━━━━━━━━━━━━━━━━━━\n👑 <b>Admin:</b> ${adminName} ${adminUser}\n🆔 <b>Admin ID:</b> <code>${chatId}</code>\n👤 <b>User:</b> <b>${userName}</b>\n⏳ <b>Duration:</b> <b>${duration.label}</b>\n━━━━━━━━━━━━━━━━━━━━\n🔑 <code>${key}</code>\n${expLine}\n📱 <b>Max Devices:</b> ${maxDevices}`);
    return;
  }

  // ---- admin: /list ----
  if (text.startsWith('/list')) {
    let rows;
    try {
      rows = db.prepare(
        'SELECT key, label, active, expires_at, device_fingerprints FROM access_keys ORDER BY created_at DESC LIMIT 30'
      ).all();
    } catch (e) {
      await sendAdmins(`❌ Error: ${e.message}`);
      return;
    }
    if (!rows.length) {
      await sendAdmins('📭 No keys found.');
      return;
    }
    const now = Date.now();
    const active = rows.filter((k) => accessIsUsable(k, now));
    const expired = rows.filter((k) => accessFailureReason(k, now) === 'expired');
    const revoked = rows.filter((k) => accessFailureReason(k, now) === 'revoked');
    const item = (k, i) => {
      const status = accessIsUsable(k, now) ? '✅' : accessFailureReason(k, now) === 'expired' ? '⌛' : '🚫';
      const exp = k.expires_at ? new Date(k.expires_at).toLocaleDateString() : 'Lifetime';
      const devices = parseFps(k).length;
      return `${i + 1}. ${status} <b>${k.label}</b>\n   <code>${k.key}</code>\n   📅 ${exp} | 📱 ${devices} device(s)`;
    };
    let message = `📋 <b>All Keys (${rows.length})</b>\n\n`;
    if (active.length) message += `<b>✅ Active (${active.length})</b>\n\n${active.map(item).join('\n\n')}\n\n`;
    if (revoked.length) message += `<b>🚫 Revoked (${revoked.length})</b>\n\n${revoked.map(item).join('\n\n')}`;
    if (expired.length) message += `\n\n<b>⌛ Expired (${expired.length})</b>\n\n${expired.map(item).join('\n\n')}`;
    await sendAdmins(message.trim());
    return;
  }

  // ---- admin: /revoke usage check (actual revoke below, after /deliver) ----
  if (text.startsWith('/revoke') && text.split(/\s+/).length < 2) {
    await sendAdmins('❌ Usage: <code>/revoke KEY-CODE</code>');
    return;
  }

  // ---- admin: /deliver, /send ----
  if (text.startsWith('/deliver') || text.startsWith('/send')) {
    const parts = text.split(/\s+/);
    if (parts.length < 3) {
      await sendAdmins('❌ <b>Usage:</b>\n<code>/deliver pay_XXXX 123456789</code>\n<code>/deliver KEY-CODE-HERE 123456789</code>\n\nUser ka chat_id /admin/logs me Chat ID column me bhi dikhta hai jab user /start karta hai.');
      return;
    }
    const ref = parts[1];
    const targetChat = parts[2];
    const row = ref.startsWith('pay_')
      ? db.prepare('SELECT key, label, expires_at, telegram_chat_id, razorpay_payment_id FROM access_keys WHERE razorpay_payment_id = ?').get(ref)
      : db.prepare('SELECT key, label, expires_at, telegram_chat_id, razorpay_payment_id FROM access_keys WHERE key = ?').get(ref.toUpperCase());
    if (!row) {
      await sendAdmins(`❌ Not found: <code>${ref}</code>`);
      return;
    }
    db.prepare('UPDATE access_keys SET telegram_chat_id = ?, updated_at = ? WHERE key = ?')
      .run(targetChat, nowIso(), row.key);
    const expFmt = expIST(row.expires_at);
    const res = await send(targetChat,
      `✅ <b>Your Access Key</b>\n\n🔑 <code>${row.key}</code>\n📅 <b>Valid till:</b> ${expFmt} IST\n\n<i>👆 Tap the key to copy. App me paste karke login karo.</i>`);
    if (res && res.ok) {
      await sendAdmins(`📨 <b>Delivered to user</b> <code>${targetChat}</code>\n\n🔑 <code>${row.key}</code>\n📅 ${expFmt}`);
    } else {
      await sendAdmins(`❌ Send failed (${res && res.httpStatus ? res.httpStatus : 'network'}). User ne shayad bot /start nahi kiya. Bolo: pehle bot pe /start bhejo, phir dobara try.`);
    }
    return;
  }

  // ---- admin: /revoke <key> ----
  if (text.startsWith('/revoke')) {
    const targetKey = text.split(/\s+/)[1].toUpperCase();
    const existing = db.prepare(
      'SELECT key, label, active, expires_at FROM access_keys WHERE key = ?'
    ).get(targetKey);
    if (!existing) {
      await sendAdmins(`❌ Key <code>${targetKey}</code> not found.`);
      return;
    }
    if (!existing.active) {
      await sendAdmins(`⚠️ Key <code>${targetKey}</code> (${existing.label}) is already ${accessFailureReason(existing, Date.now())}.`);
      return;
    }
    try {
      db.prepare('UPDATE access_keys SET active = 0, updated_at = ? WHERE key = ?').run(nowIso(), targetKey);
    } catch (e) {
      await sendAdmins(`❌ Error: ${e.message}`);
      return;
    }
    const adminName = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ') || 'Admin';
    const adminUser = msg.from.username ? `@${msg.from.username}` : '(no username)';
    const expLine = existing.expires_at
      ? `📅 Expiry: ${expDateLong(existing.expires_at)}`
      : '📅 Expiry: Lifetime';
    await sendAdmins(`🚫🚫🚫 <b>INSTAGRAM KEY REVOKED</b> 🚫🚫🚫\n━━━━━━━━━━━━━━━━━━━━\n👑 <b>Admin:</b> ${adminName} ${adminUser}\n🆔 <b>Admin ID:</b> <code>${chatId}</code>\n👤 <b>User:</b> <b>${existing.label}</b>\n━━━━━━━━━━━━━━━━━━━━\n🔑 <code>${targetKey}</code>\n${expLine}\n\n<i>This key is now deactivated.</i>`);
    return;
  }

  // ---- admin: /setapi <key> ----
  if (text.startsWith('/setapi')) {
    const parts = text.split(/\s+/);
    if (parts.length < 2 || !parts[1]) {
      await sendAdmins('❌ <b>Usage:</b>\n<code>/setapi YOUR_NEW_RAPIDAPI_KEY</code>\n\n📌 New Gmail se RapidAPI account banao, Instagram120 API subscribe karo, key copy karke yahan bhejo.');
      return;
    }
    const newKey = parts.slice(1).join('').trim();
    if (newKey.length < 20) {
      await sendAdmins('❌ Key bahut chhoti lag rahi hai. Sahi RapidAPI key bhejo.');
      return;
    }
    try {
      db.prepare(
        `UPDATE api_settings SET current_key = ?, used_count = 0, alerted_warning = 0,
         alerted_urgent = 0, period_start = ?, updated_at = ? WHERE id = 1`
      ).run(newKey, nowIso(), nowIso());
    } catch (e) {
      await sendAdmins(`❌ DB Error: ${e.message}`);
      return;
    }
    const masked = `${newKey.slice(0, 6)}••••${newKey.slice(-4)}`;
    await sendAdmins(`✅ <b>NEW RAPIDAPI KEY ACTIVATED!</b>\n\n🔑 <b>Key:</b> <code>${masked}</code>\n📊 <b>Quota:</b> Reset to 0 / 500\n🚀 <b>Status:</b> Live — users ab bina ruke search kar sakte hain.\n\n<i>Purani key automatically replace ho gayi. Within ~30 sec sab edge instances naya key use karenge.</i>`);
    return;
  }

  // ---- admin: /quota, /status ----
  if (text.startsWith('/quota') || text.startsWith('/status')) {
    const data = db.prepare(
      'SELECT monthly_limit, used_count, period_start, current_key, alerted_warning, alerted_urgent, updated_at FROM api_settings WHERE id = 1'
    ).get();
    if (!data) {
      await sendAdmins('❌ Status fetch failed.');
      return;
    }
    const remaining = Math.max(0, (data.monthly_limit || 0) - (data.used_count || 0));
    const hasCustom = !!(data.current_key && data.current_key.length > 0);
    const keyMasked = hasCustom ? `${data.current_key.slice(0, 6)}••••${data.current_key.slice(-4)}` : 'Default (env)';
    const pct = Math.round(((data.used_count || 0) / (data.monthly_limit || 1)) * 100);
    const barFilled = Math.min(10, Math.round(pct / 10));
    const bar = '█'.repeat(barFilled) + '░'.repeat(10 - barFilled);
    const warnFlag = data.alerted_urgent ? '🚨 URGENT SENT' : data.alerted_warning ? '⚠️ WARNING SENT' : '✅ Normal';
    await sendAdmins(`📊 <b>DARKSIDEX • API STATUS</b>
━━━━━━━━━━━━━━━━━━━━
🔑 <b>Active Key:</b> <code>${keyMasked}</code>
📦 <b>Source:</b> ${hasCustom ? 'Custom (via /setapi)' : 'Default env'}

🔢 <b>Used:</b> ${data.used_count} / ${data.monthly_limit} (${pct}%)
🟢 <b>Remaining:</b> ${remaining} searches
📈 <code>${bar}</code>

🚦 <b>Alert State:</b> ${warnFlag}
   • Warning flag: ${data.alerted_warning ? '🟡 ON' : '⚪ OFF'}
   • Urgent flag:  ${data.alerted_urgent ? '🔴 ON' : '⚪ OFF'}

📅 <b>Period start:</b> ${new Date(data.period_start).toLocaleString()}
🕒 <b>Last update:</b> ${new Date(data.updated_at).toLocaleString()}
━━━━━━━━━━━━━━━━━━━━
<i>Naya key bhejne ke liye:</i> <code>/setapi NEW_KEY</code>`);
    return;
  }

  // ---- admin: /help, /start* ----
  if (text.startsWith('/start') || text.startsWith('/help')) {
    await sendAdmins(HELP_TEXT);
    return;
  }

  await sendAdmins('🤔 Unknown command. Send /help for usage.');
}

async function handleWebhook(req, res, readBody) {
  if (req.method === 'OPTIONS') { res.writeHead(200, CORS); return res.end('ok'); }
  if (req.method !== 'POST') { res.writeHead(405, CORS); return res.end('POST required'); }
  const actual = req.headers['x-telegram-bot-api-secret-token'];
  if (!secureEqual(actual, expectedSecret())) {
    res.writeHead(401, CORS);
    return res.end('Unauthorized');
  }
  try {
    if (!notify.botToken() || notify.adminChatIds().length === 0) {
      console.log('Telegram bot is not configured with admin chat IDs');
      res.writeHead(200);
      return res.end('ok');
    }
    const raw = await readBody(req);
    const update = JSON.parse(raw);
    await handleUpdate(update);
  } catch (e) {
    console.error('Webhook error:', e);
  }
  res.writeHead(200);
  res.end('ok');
}

module.exports = { handleWebhook, handleUpdate, generateKey, parseDuration };
