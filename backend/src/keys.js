'use strict';
// Access-key logic mirroring the Supabase functions check-key-status,
// logout-device, claim-key-by-phone, tg-get-key and _shared/key-authority.
// The local service IS the authority: primary-proxying and legacy-backend
// migration from the old code are dropped (old Supabase keys cannot migrate).
const crypto = require('node:crypto');
const { getDb, withTx } = require('./db');

const KEY_RE = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const isAccessKey = (k) => KEY_RE.test(k || '');
const nowIso = () => new Date().toISOString();

function parseFps(row) {
  try {
    const v = JSON.parse(row.device_fingerprints || '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

function getKeyRow(db, key) {
  return db.prepare('SELECT * FROM access_keys WHERE key = ?').get(key) || null;
}

// Mirrors RPC validate_and_bind_access_key (migration 0011) + the function
// layer checks in check-key-status. Returns {status, body}.
function checkKeyStatus(body) {
  const key = String((body && body.key) || '').trim().toUpperCase();
  const fp = String((body && body.deviceFingerprint) || '').trim();
  if (!isAccessKey(key)) {
    return { status: 400, body: { valid: false, error: 'Missing key' } };
  }
  if (!fp || fp.length > 128) {
    return { status: 400, body: { valid: false, error: 'Device verification required.' } };
  }
  try {
    const result = withTx((db) => {
      const row = getKeyRow(db, key);
      if (!row) {
        return { status: 404, body: { valid: false, code: 'invalid_key', error: 'Invalid access key.' } };
      }
      const now = Date.now();
      if (row.expires_at && Date.parse(row.expires_at) <= now) {
        return { status: 403, body: { valid: false, code: 'expired', error: 'This key has expired.' } };
      }
      if (!row.active) {
        return { status: 403, body: { valid: false, code: 'deactivated', error: 'This key has been deactivated.' } };
      }
      const fps = parseFps(row);
      const maxDevices = Math.max(row.max_devices || 1, 1);
      if (!fps.includes(fp)) {
        if (fps.length >= maxDevices) {
          return { status: 403, body: { valid: false, code: 'device_limit', error: 'Device limit reached. Log out on another device first.' } };
        }
        fps.push(fp);
        db.prepare('UPDATE access_keys SET device_fingerprints = ?, last_seen_at = ?, updated_at = ? WHERE id = ?')
          .run(JSON.stringify(fps), nowIso(), nowIso(), row.id);
      } else if (!row.last_seen_at || Date.parse(row.last_seen_at) < now - 10 * 60 * 1000) {
        db.prepare('UPDATE access_keys SET last_seen_at = ? WHERE id = ?').run(nowIso(), row.id);
      }
      return {
        status: 200,
        body: { valid: true, label: row.label ?? null, expires_at: row.expires_at ?? null, max_devices: row.max_devices },
      };
    });
    return result;
  } catch (e) {
    console.error('check-key-status error', e);
    return { status: 500, body: { valid: false, error: 'Server error' } };
  }
}

// Local equivalent of _shared/key-authority checkPrimaryDevice, used by
// scraper / upload-media / telegram alerts. Same return contract.
function checkDevice(keyRaw, fpRaw) {
  const key = String(keyRaw || '').trim().toUpperCase();
  const fp = String(fpRaw || '').trim();
  if (!key || !fp) return { ok: false, status: 401, code: 'missing_credentials', error: 'Login required.' };
  const { status, body } = checkKeyStatus({ key, deviceFingerprint: fp });
  if (status === 200 && body.valid === true) {
    return { ok: true, label: body.label || 'User', expiresAt: body.expires_at ? Date.parse(body.expires_at) : Infinity, key };
  }
  if (status >= 500 || !body.code) {
    return { ok: false, status: 503, code: 'verification_unavailable', error: 'Verification temporarily unavailable. Please try again.' };
  }
  return { ok: false, status, code: String(body.code), error: String(body.error || 'Access verification failed.') };
}

// Mirrors logout-device + RPC logout_access_key_device (migration 0012).
function logoutDevice(body) {
  const fp = String((body && body.device_fp) || '').trim();
  const key = String((body && body.key) || '').trim().toUpperCase();
  if (!key || !fp) {
    return { status: 400, body: { ok: false, error: 'key and device_fp required' } };
  }
  try {
    return withTx((db) => {
      const row = getKeyRow(db, key);
      const fps = row ? parseFps(row) : [];
      if (!row || !row.active || !fps.includes(fp)) {
        return { status: 401, body: { ok: false, code: 'device_not_bound', error: 'Device is not signed in with this key.' } };
      }
      const next = fps.filter((f) => f !== fp);
      db.prepare('UPDATE access_keys SET device_fingerprints = ?, last_seen_at = NULL, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(next), nowIso(), row.id);
      return { status: 200, body: { ok: true } };
    });
  } catch (e) {
    console.error('logout-device error', e);
    return { status: 500, body: { ok: false, error: String(e) } };
  }
}

function isUsable(row, nowMs) {
  return !!row && !!row.active && (!row.expires_at || Date.parse(row.expires_at) > nowMs);
}

// Mirrors claim-key-by-phone (device-fingerprint matching only; phone lookup
// was removed in the source for security and stays removed).
function claimKeyByPhone(body) {
  const fp = String((body && body.device_fp) || '').trim();
  let createdAfter = String((body && body.created_after) || '').trim();
  if (createdAfter) {
    const t = Date.parse(createdAfter);
    createdAfter = Number.isNaN(t) ? '' : new Date(t).toISOString();
  }
  if (!fp) return { status: 400, body: { found: false, error: 'device_fp required' } };
  try {
    const db = getDb();
    const now = Date.now();
    // Path A: direct device match (newest usable key bound to this device).
    const rows = db.prepare(
      `SELECT key, expires_at, active, device_fingerprints, created_at FROM access_keys
       WHERE active = 1 AND (expires_at IS NULL OR expires_at > ?)
       ${createdAfter ? 'AND created_at >= ?' : ''}
       ORDER BY created_at DESC`
    ).all(...(createdAfter ? [nowIso(), createdAfter] : [nowIso()]));
    for (const row of rows) {
      if (parseFps(row).includes(fp) && isUsable(row, now)) {
        return { status: 200, body: { found: true, key: row.key, expires_at: row.expires_at ?? null } };
      }
    }
    // Path B: webhook_logs notes fallback (Razorpay shape), 24h window.
    const since = createdAfter || new Date(now - 24 * 3600 * 1000).toISOString();
    const logs = db.prepare(
      `SELECT generated_key, payment_id, raw, created_at FROM webhook_logs
       WHERE created_at >= ? AND status IN ('success_no_chat','success')
         AND generated_key IS NOT NULL
       ORDER BY created_at DESC LIMIT 200`
    ).all(since);
    for (const log of logs) {
      let notes = {};
      try {
        const raw = JSON.parse(log.raw || '{}');
        notes = (raw && raw.payload && ((raw.payload.payment && raw.payload.payment.entity && raw.payload.payment.entity.notes) ||
          (raw.payload.order && raw.payload.order.entity && raw.payload.order.entity.notes))) || {};
      } catch {}
      if (String(notes.device_fp || '').trim() !== fp) continue;
      const row = db.prepare('SELECT key, expires_at, active FROM access_keys WHERE razorpay_payment_id = ?')
        .get(log.payment_id);
      if (isUsable(row, now)) {
        return { status: 200, body: { found: true, key: row.key, expires_at: row.expires_at ?? null } };
      }
    }
    return { status: 200, body: { found: false } };
  } catch (e) {
    console.error('claim-key-by-phone error', e);
    return { status: 500, body: { found: false, error: String(e) } };
  }
}

// Mirrors tg-get-key: Telegram WebApp initData HMAC validation, then newest
// usable key for that telegram_chat_id.
function tgGetKey(body, botToken) {
  const initData = String((body && body.init_data) || '').trim();
  if (!initData || !botToken) {
    return { status: 400, body: { found: false, error: 'Missing Telegram initData' } };
  }
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    const authDate = Number(params.get('auth_date') || '0');
    let userId = '';
    let valid = false;
    if (hash && authDate && Date.now() / 1000 - authDate <= 86400) {
      params.delete('hash');
      const dcs = [...params.entries()].sort((a, b) => a[0].localeCompare(b[0]))
        .map(([k, v]) => `${k}=${v}`).join('\n');
      const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
      const computed = crypto.createHmac('sha256', secret).update(dcs).digest('hex');
      if (computed === hash) {
        try {
          const user = JSON.parse(params.get('user') || '{}');
          userId = String((user && user.id) || '');
          valid = true;
        } catch { valid = false; }
      }
    }
    if (!valid || !userId) {
      return { status: 401, body: { found: false, error: 'Invalid Telegram signature' } };
    }
    const db = getDb();
    const row = db.prepare(
      `SELECT key, label, expires_at, active FROM access_keys
       WHERE telegram_chat_id = ? AND active = 1
         AND (expires_at IS NULL OR expires_at > ?)
       ORDER BY created_at DESC LIMIT 1`
    ).get(userId, nowIso());
    if (!row) return { status: 200, body: { found: false } };
    return { status: 200, body: { found: true, key: row.key, expires_at: row.expires_at ?? null, label: row.label ?? null } };
  } catch (e) {
    console.error('tg-get-key error', e);
    return { status: 500, body: { found: false, error: String(e) } };
  }
}

module.exports = { isAccessKey, checkKeyStatus, checkDevice, logoutDevice, claimKeyByPhone, tgGetKey, getKeyRow, parseFps, nowIso };
