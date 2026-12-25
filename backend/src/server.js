'use strict';
// Local Instagram editor backend — replaces the Supabase Edge Functions.
// Pure Node 22, no dependencies. Listens on 127.0.0.1:PORT (default 3200),
// nginx proxies https://instagram.ebhedhhe.online/api/ to it.
const http = require('node:http');
const { getDb } = require('./db');
const keys = require('./keys');
const notify = require('./notify');
const media = require('./media');
const telegram = require('./telegram');
const scraper = require('./scraper');
const botkey = require('./botkey');

const PORT = Number(process.env.PORT || 3200);
const HOST = process.env.HOST || '127.0.0.1';

// CORS literals copied from the source functions.
const KEY_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
// supabase-js corsHeaders (telegram alert function)
const SB_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const ADMIN_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function sendJson(res, status, obj, cors, extraHeaders) {
  res.writeHead(status, { ...cors, 'Content-Type': 'application/json', ...(extraHeaders || {}) });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (c) => {
      total += c.length;
      if (total > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  return JSON.parse(raw);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = url.pathname.replace(/\/$/, '') || '/';
  try {
    // ---- health ----
    if (route === '/api/health') {
      return sendJson(res, 200, { ok: true, service: 'instagram-editor-api', time: new Date().toISOString() }, SB_CORS);
    }

    // ---- key functions (mirror check-key-status etc.) ----
    if (route === '/api/check-key-status' || route === '/api/tg-get-key') {
      if (req.method === 'OPTIONS') { res.writeHead(200, KEY_CORS); return res.end('ok'); }
      let body;
      try { body = await readJson(req); } catch {
        // source: invalid JSON throws -> 500
        if (route === '/api/check-key-status') return sendJson(res, 500, { valid: false, error: 'Server error' }, KEY_CORS);
        return sendJson(res, 500, { found: false, error: 'SyntaxError: Unexpected token in JSON' }, KEY_CORS);
      }
      const out = route === '/api/check-key-status'
        ? keys.checkKeyStatus(body)
        : keys.tgGetKey(body, notify.botToken());
      return sendJson(res, out.status, out.body, KEY_CORS);
    }

    if (route === '/api/logout-device' || route === '/api/claim-key-by-phone') {
      if (req.method === 'OPTIONS') { res.writeHead(200, KEY_CORS); return res.end('ok'); }
      if (req.method !== 'POST') { res.writeHead(405, KEY_CORS); return res.end('Method not allowed'); }
      const raw = await readBody(req);
      let body;
      if (route === '/api/logout-device') {
        try { body = JSON.parse(raw); } catch { body = {}; }
        const out = keys.logoutDevice(body);
        return sendJson(res, out.status, out.body, KEY_CORS);
      }
      try { body = JSON.parse(raw || '{}'); } catch (e) {
        return sendJson(res, 500, { found: false, error: String(e) }, KEY_CORS);
      }
      const out = keys.claimKeyByPhone(body);
      return sendJson(res, out.status, out.body, KEY_CORS);
    }

    // ---- telegram alerts (mirror functions/telegram) ----
    if (route === '/api/telegram') {
      if (req.method === 'OPTIONS') { res.writeHead(200, SB_CORS); return res.end('ok'); }
      const body = await readJson(req).catch(() => ({}));
      const action = String(body.action || '').trim();
      const username = String(body.username || '').trim().slice(0, 64);
      const key = String(body.key || '').trim().toUpperCase();
      const deviceFp = String(body.device_fp || '').trim();
      const ip = String(body.ip || '').trim().slice(0, 64);
      const location = String(body.location || '').trim().slice(0, 96);
      const ALLOWED = new Set(['LOGIN', 'LOGOUT']);
      if (action === 'SEARCH' || action === 'PROFILE_VIEW') {
        return sendJson(res, 200, { ok: true, ignored: true }, SB_CORS);
      }
      if (!ALLOWED.has(action) || !key || !deviceFp) {
        return sendJson(res, 400, { error: 'Invalid request' }, SB_CORS);
      }
      const license = keys.checkDevice(key, deviceFp);
      if (!license.ok) return sendJson(res, license.status, { error: license.error, code: license.code }, SB_CORS);
      const chatIds = notify.adminChatIds();
      if (!notify.botToken() || chatIds.length === 0) {
        return sendJson(res, 500, { error: 'Telegram not configured' }, SB_CORS);
      }
      const text = notify.alertText({ action, username, key, location, ip, deviceFp });
      await notify.sendToAllAdmins(text);
      return sendJson(res, 200, { ok: true, sent_to: chatIds.length }, SB_CORS);
    }

    // ---- internal mint endpoint for the central sales bot (Larpfy) ----
    if (route === '/api/public/bot/instagram-key') {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' }, SB_CORS);
      let body;
      try { body = await readJson(req); } catch {
        return sendJson(res, 400, { error: 'bad json' }, SB_CORS);
      }
      const out = botkey.mintInstagramKey(req.headers, body);
      return sendJson(res, out.status, out.body, SB_CORS, { 'Cache-Control': 'no-store' });
    }

    // ---- telegram admin bot webhook ----
    if (route === '/api/telegram-webhook') {
      return telegram.handleWebhook(req, res, readBody);
    }

    // ---- instagram scraper ----
    if (route === '/api/instagram-scraper') {
      return scraper.handleScraper(req, res, readBody);
    }

    // ---- media ----
    if (route === '/api/ig-image-proxy') return media.igImageProxy(req, res, url);
    if (route === '/api/upload-media') return media.uploadMedia(req, res);
    if (route.startsWith('/api/media/')) return media.serveMedia(req, res, url);

    // ---- admin logs (mirror functions/admin-logs) ----
    if (route === '/api/admin-logs') {
      if (req.method === 'OPTIONS') { res.writeHead(200, ADMIN_CORS); return res.end('ok'); }
      const expected = (process.env.TELEGRAM_ADMIN_CHAT_ID_1 || notify.adminChatIds()[0] || '').trim();
      const provided = String(req.headers['x-admin-token'] || url.searchParams.get('token') || '').trim();
      if (!expected || !provided || !timingSafeEqual(provided, expected)) {
        return sendJson(res, 401, { error: 'Unauthorized' }, ADMIN_CORS);
      }
      const limit = Math.min(Number(url.searchParams.get('limit') || 100), 500);
      const logs = getDb().prepare(
        `SELECT id, payment_id, amount_paise, rupees, telegram_chat_id, generated_key,
                plan_label, expires_at, status, telegram_sent, error, created_at
         FROM webhook_logs ORDER BY created_at DESC LIMIT ?`
      ).all(limit);
      // sqlite stores telegram_sent as 0/1; frontend expects boolean-ish
      for (const l of logs) if (l.telegram_sent !== null) l.telegram_sent = !!l.telegram_sent;
      return sendJson(res, 200, { logs }, ADMIN_CORS);
    }

    return sendJson(res, 404, { error: 'Not found' }, SB_CORS);
  } catch (e) {
    console.error('server error', req.method, route, e);
    if (!res.headersSent) return sendJson(res, 500, { error: 'Server error' }, SB_CORS);
    res.end();
  }
});

getDb(); // create/migrate DB at boot so failures surface immediately
server.listen(PORT, HOST, () => {
  console.log(`instagram-editor-api listening on http://${HOST}:${PORT}`);
});
