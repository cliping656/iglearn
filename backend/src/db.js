'use strict';
// SQLite storage for the local Instagram editor backend.
// Uses Node 22 built-in node:sqlite — no external dependencies.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || '/var/lib/instagram-editor/instagram.db';

let db = null;

function getDb() {
  if (db) return db;
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

function migrate(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS access_keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      label TEXT,
      owner_name TEXT,
      telegram_chat_id TEXT,
      phone TEXT,
      plan_days INTEGER,
      max_devices INTEGER NOT NULL DEFAULT 1,
      device_fingerprints TEXT NOT NULL DEFAULT '[]',
      active INTEGER NOT NULL DEFAULT 1,
      legacy INTEGER NOT NULL DEFAULT 0,
      legacy_checked_at TEXT,
      razorpay_payment_id TEXT,
      expires_at TEXT,
      last_seen_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_access_keys_telegram ON access_keys(telegram_chat_id);
    CREATE INDEX IF NOT EXISTS idx_access_keys_phone ON access_keys(phone);

    CREATE TABLE IF NOT EXISTS ig_scrape_cache (
      cache_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS search_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      access_key TEXT,
      username TEXT,
      trace_id TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
    CREATE INDEX IF NOT EXISTS idx_search_events_key ON search_events(access_key);

    CREATE TABLE IF NOT EXISTS webhook_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id TEXT,
      amount_paise INTEGER,
      rupees REAL,
      telegram_chat_id TEXT,
      generated_key TEXT,
      plan_label TEXT,
      expires_at TEXT,
      status TEXT,
      telegram_sent INTEGER,
      error TEXT,
      notes TEXT,
      raw TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS api_settings (
      id INTEGER PRIMARY KEY,
      current_key TEXT,
      used_count INTEGER NOT NULL DEFAULT 0,
      monthly_limit INTEGER NOT NULL DEFAULT 500,
      alerted_warning INTEGER NOT NULL DEFAULT 0,
      alerted_urgent INTEGER NOT NULL DEFAULT 0,
      period_start TEXT,
      updated_at TEXT
    );
    INSERT OR IGNORE INTO api_settings (id, used_count, monthly_limit, period_start, updated_at)
      VALUES (1, 0, 500, strftime('%Y-%m-%dT%H:%M:%fZ','now'), strftime('%Y-%m-%dT%H:%M:%fZ','now'));

    CREATE TABLE IF NOT EXISTS public_bot_users (
      telegram_chat_id TEXT PRIMARY KEY,
      telegram_name TEXT,
      telegram_username TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );

    CREATE TABLE IF NOT EXISTS bot_orders (
      order_id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      telegram_chat_id TEXT NOT NULL,
      key_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    );
  `);
}

// Run fn inside BEGIN IMMEDIATE so read-modify-write on a key row is atomic
// (mirrors the old Postgres row-lock RPC semantics; single process anyway).
function withTx(fn) {
  const d = getDb();
  d.exec('BEGIN IMMEDIATE');
  try {
    const out = fn(d);
    d.exec('COMMIT');
    return out;
  } catch (e) {
    try { d.exec('ROLLBACK'); } catch {}
    throw e;
  }
}

module.exports = { getDb, withTx, DB_PATH };
