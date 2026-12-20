#!/usr/bin/env python3
"""Apply LOCAL rebuild patches to scraper-src/instagram-scraper/index.ts.

The file in scraper-src/ is a copy of the Supabase function source
(~/workspace/instagram-fix-src/supabase/functions/instagram-scraper/index.ts).
This script rewrites only the platform seams; all provider/merge/cache
logic stays byte-identical to the source (including the zyla_no_media_fallback
fall-through fix that was written but never deployed to Supabase):

  1. Deno shim: env from process.env, serve() captures the handler.
  2. validateAccessKey: local SQLite check instead of POST to the old
     primary key server (same reason codes / cache semantics).
  3. ig_scrape_cache: SQLite instead of Supabase REST.
  4. Zyla: direct api.zylalabs call; key from ZYLALABS_API_KEY or
     ZYLA_API_KEY; literal "PLACEHOLDER" counts as unconfigured so the
     fallback chain still runs; API id from ZYLA_API_ID (default 12390).
  5. Admin chat ids also read ADMIN_CHAT_IDS; searches logged to
     search_events table.

Run after re-copying fresh source into scraper-src/. Each replacement is
asserted; the script fails loudly if the source drifted.
"""
import pathlib
import sys

P = pathlib.Path(__file__).parent / "scraper-src/instagram-scraper/index.ts"
s = P.read_text(encoding="utf-8")

def rep(old, new, label):
    global s
    if old not in s:
        print(f"FAIL: pattern not found: {label}")
        sys.exit(1)
    if new in s and old not in new:
        print(f"SKIP (already applied): {label}")
        return
    s = s.replace(old, new, 1)
    print(f"ok: {label}")

# 1. Deno shim after imports
rep(
    'import { SEARCH_REEL_PAGES, SEARCH_POST_PAGES, SEARCH_MAX_ITEMS, PUBLIC_DISCOVER_USERNAMES, discoverAllowed, cacheOnlyRequest } from "./searchPolicy.ts";',
    'import { SEARCH_REEL_PAGES, SEARCH_POST_PAGES, SEARCH_MAX_ITEMS, PUBLIC_DISCOVER_USERNAMES, discoverAllowed, cacheOnlyRequest } from "./searchPolicy.ts";\n'
    '\n'
    '// ---- LOCAL NODE SHIM (rebuild patch; not in Supabase source) ----\n'
    '// @ts-ignore\n'
    'const Deno = {\n'
    '  env: { get: (k: string) => process.env[k] },\n'
    '  serve: (h: any) => { (globalThis as any).__igScraperHandler = h; },\n'
    '};\n'
    'const __igLocal = () => (globalThis as any).__igLocal;',
    "deno shim",
)

# 2. validateAccessKey -> local check
rep(
    '''  try {
    // Same atomic validator as login; never grant a slot by best-effort PATCH.
    const r = await fetch(PRIMARY_KEY_SERVER + "check-key-status", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, deviceFingerprint: fp }), signal: AbortSignal.timeout(10000),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.valid === true) {''',
    '''  try {
    // LOCAL: validate against the local SQLite key store (same contract and
    // reason codes as the old primary key server check-key-status).
    const out = __igLocal().checkKeyStatus({ key, deviceFingerprint: fp });
    const d = out.body || {};
    if (out.status === 200 && d.valid === true) {''',
    "validateAccessKey local",
)
rep(
    '    return { ok: false, reason: r.status >= 500 ? "lookup_failed" : String(d.code || "lookup_failed") };',
    '    return { ok: false, reason: out.status >= 500 ? "lookup_failed" : String(d.code || "lookup_failed") };',
    "validateAccessKey reason",
)

# 3. admin ids + search log
rep(
    '''  const ids = [
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_1") || "",''',
    '''  const ids = [
    ...(Deno.env.get("ADMIN_CHAT_IDS") || "").split(","),
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_1") || "",''',
    "admin ids env",
)
rep(
    "  SEARCH_SEQ += 1;",
    '  SEARCH_SEQ += 1;\n  try { __igLocal()?.recordSearch?.(searcher.keyMasked || "", username, traceId); } catch { /* best-effort */ }',
    "search log",
)

# 4. Zyla env
rep(
    'const ZYLA_KEY = Deno.env.get("ZYLALABS_API_KEY") ?? "";',
    'const ZYLA_KEY_RAW = Deno.env.get("ZYLALABS_API_KEY") ?? Deno.env.get("ZYLA_API_KEY") ?? "";\n'
    '// LOCAL: literal PLACEHOLDER = not configured yet, so fallbacks still run.\n'
    'const ZYLA_KEY = ZYLA_KEY_RAW === "PLACEHOLDER" ? "" : ZYLA_KEY_RAW;',
    "zyla key env",
)
rep(
    'const ZYLA_BASE = `${ZYLA_CONNECTION_KEY ? "https://connector-gateway.lovable.dev/udc_zylalabs_instagram_media" : "https://zylalabs.com"}/api/12390/instagram+profile+and+media+data+api`;',
    'const ZYLA_API_ID = Deno.env.get("ZYLA_API_ID") || "12390";\n'
    'const ZYLA_BASE = `${ZYLA_CONNECTION_KEY ? "https://connector-gateway.lovable.dev/udc_zylalabs_instagram_media" : "https://zylalabs.com"}/api/${ZYLA_API_ID}/instagram+profile+and+media+data+api`;',
    "zyla api id env",
)

# 5. cache -> SQLite
rep(
    '''async function dbCacheGet(key: string): Promise<CacheRec | null> {
  if (!SUPABASE_URL_ENV || !SUPABASE_SRK) return null;
  try {
    const r = await fetch(
      `${SUPABASE_URL_ENV}/rest/v1/ig_scrape_cache?cache_key=eq.${encodeURIComponent(key)}&select=payload,updated_at&limit=1`,
      {
        headers: { apikey: SUPABASE_SRK, Authorization: `Bearer ${SUPABASE_SRK}`, Accept: "application/json" },
        signal: AbortSignal.timeout(2500),
      },
    );
    if (!r.ok) return null;
    const rows = await r.json();
    const row = rows?.[0];
    if (!row?.payload) return null;
    return { at: new Date(row.updated_at).getTime(), payload: row.payload };
  } catch {
    return null;
  }
}''',
    '''async function dbCacheGet(key: string): Promise<CacheRec | null> {
  // LOCAL: SQLite ig_scrape_cache instead of Supabase REST.
  try {
    const row = __igLocal().getDb()
      .prepare("SELECT payload, updated_at FROM ig_scrape_cache WHERE cache_key = ? LIMIT 1")
      .get(key);
    if (!row?.payload) return null;
    return { at: new Date(row.updated_at).getTime(), payload: JSON.parse(row.payload) };
  } catch {
    return null;
  }
}''',
    "dbCacheGet sqlite",
)
rep(
    '''async function discoverFromCache(): Promise<any[]> {
  if (!SUPABASE_URL_ENV || !SUPABASE_SRK) return [];
  try {
    const r = await fetch(
      `${SUPABASE_URL_ENV}/rest/v1/ig_scrape_cache?select=cache_key,payload&cache_key=like.*:full&order=updated_at.desc&limit=80`,
      {
        headers: { apikey: SUPABASE_SRK, Authorization: `Bearer ${SUPABASE_SRK}`, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!r.ok) return [];
    const rows = await r.json();''',
    '''async function discoverFromCache(): Promise<any[]> {
  // LOCAL: SQLite ig_scrape_cache instead of Supabase REST.
  try {
    const rows = __igLocal().getDb()
      .prepare("SELECT cache_key, payload FROM ig_scrape_cache WHERE cache_key LIKE '%:full' ORDER BY updated_at DESC LIMIT 80")
      .all()
      .map((r: any) => ({ cache_key: r.cache_key, payload: JSON.parse(r.payload) }));''',
    "discoverFromCache sqlite",
)
rep(
    '''async function dbCacheSet(key: string, payload: unknown) {
  if (!SUPABASE_URL_ENV || !SUPABASE_SRK) return;
  try {
    await fetch(`${SUPABASE_URL_ENV}/rest/v1/ig_scrape_cache?on_conflict=cache_key`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_SRK,
        Authorization: `Bearer ${SUPABASE_SRK}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({ cache_key: key, payload, updated_at: new Date().toISOString() }),
      signal: AbortSignal.timeout(5000),
    });
  } catch (_) { /* cache is best-effort */ }
}''',
    '''async function dbCacheSet(key: string, payload: unknown) {
  // LOCAL: SQLite ig_scrape_cache instead of Supabase REST.
  try {
    __igLocal().getDb()
      .prepare("INSERT INTO ig_scrape_cache (cache_key, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at")
      .run(key, JSON.stringify(payload), new Date().toISOString());
  } catch (_) { /* cache is best-effort */ }
}''',
    "dbCacheSet sqlite",
)

P.write_text(s, encoding="utf-8")
print("patched", P)
