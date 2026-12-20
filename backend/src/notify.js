'use strict';
// Telegram Bot API sending + admin notifications.
// With a placeholder/missing token, messages are logged instead of sent
// (never crash the request path).

function botToken() {
  return (process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function adminChatIds() {
  const fromList = (process.env.ADMIN_CHAT_IDS || '').split(',');
  const legacy = [
    process.env.TELEGRAM_ADMIN_CHAT_ID_1 || '',
    process.env.TELEGRAM_ADMIN_CHAT_ID_2 || '',
    process.env.TELEGRAM_ADMIN_CHAT_ID_3 || '',
    ...(process.env.TELEGRAM_CHAT_ID || '').split(','),
  ];
  return Array.from(new Set([...fromList, ...legacy].map((s) => String(s).trim()).filter(Boolean)));
}

function tokenUsable() {
  const t = botToken();
  return !!t && t !== 'PLACEHOLDER' && /^\d+:/.test(t);
}

async function sendMessage(chatId, text, extra = {}) {
  if (!tokenUsable()) {
    console.log(`[telegram:placeholder-token] would send to ${chatId}: ${text.replace(/\n/g, ' | ')}`);
    return { ok: false, placeholder: true };
  }
  // Retry transient network failures (fetch failed / timeout / 5xx) so a
  // momentary blip does not silently eat an admin reply or notification.
  // 4xx (e.g. chat not found) is permanent — do not retry.
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', ...extra }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json().catch(() => ({}));
      if (data.ok) return { ...data, httpStatus: res.status };
      console.error('telegram sendMessage failed', chatId, res.status, data.description || '');
      if (res.status < 500) return { ...data, httpStatus: res.status };
      lastError = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastError = e;
      console.error('telegram sendMessage error', chatId, String(e), `(attempt ${attempt}/3)`);
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  return { ok: false, error: String(lastError) };
}

async function sendToAllAdmins(text) {
  const ids = adminChatIds();
  const results = await Promise.allSettled(ids.map((id) => sendMessage(id, text)));
  return { sentTo: ids.length, results };
}

const esc = (s) => String(s ?? '').replace(/[<>&]/g, '');

// Mirrors supabase/functions/telegram (LOGIN/LOGOUT/SEARCH/PROFILE_VIEW alerts).
function alertText({ action, username, key, location, ip, deviceFp }) {
  return `🔎 <b>${action}</b>\n────────────────\n🎯 <b>Target:</b> <code>${esc(username) || '-'}</code>\n🔑 <b>Key:</b> <code>${key}</code>\n📍 <b>Location:</b> ${esc(location) || 'Unknown'}\n🌐 <b>IP:</b> <code>${esc(ip) || 'Unknown'}</code>\n📱 <b>Device:</b> <code>${deviceFp}</code>\n⏱ <b>Time:</b> ${new Date().toLocaleString()}\n────────────────\nPowered by DarkSideX 🚀`;
}

function maskKey(key) {
  const k = String(key || '');
  if (k.length < 8) return k;
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

module.exports = { botToken, adminChatIds, tokenUsable, sendMessage, sendToAllAdmins, alertText, maskKey, esc };
