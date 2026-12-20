# API Contract Spec — instagram-scraper + ig-image-proxy (local rebuild)

Source of truth read in full (2026-12-15):
`supabase/functions/instagram-scraper/index.ts` (2072 lines) + `profileCounts.ts`, `resultStatus.ts`,
`searchPolicy.ts`, `zylaError.ts`, `zylaPagination.ts`, `supabase/functions/ig-image-proxy/index.ts`,
`supabase/functions/_shared/bounded-enrichment.ts`, `_shared/public-bot-notifications.ts`,
frontend `src/lib/instagramApi.ts` (599 lines) + `src/lib/scrapeRequestPolicy.ts`, `src/lib/auth.ts`
(telegram alert), `supabase/functions/telegram/index.ts` (LOGIN alert — see §8).
All paths below are relative to `~/workspace/instagram-fix-src/` unless stated.

> ⚠️ **Headline finding on the "known bug":** in the source as read, the early-`return null` bug is
> **already fixed in `buildForUsername`** (comment + `zyla_no_media_fallback` log + fall-through to the
> multi-provider chain, index.ts ~line 1525–1535). So the deployed/live function differs from this
> source (fix written, never deployed — consistent with the Supabase 402/no-login blocker). The rebuild
> must implement the fall-through behavior described in §5.6, i.e. what this source does, **not** what
> live does. Do not "re-fix" by reverting; just port this logic.

---

## 1. `instagram-scraper` request contract

Endpoint (old): `POST {SUPABASE_URL}/functions/v1/instagram-scraper`
Frontend base: `import.meta.env.VITE_SUPABASE_URL` (`src/lib/instagramApi.ts:66`).
Local rebuild must expose the same path or the frontend base URL must change (frontend decision, out of scope here).

### 1.1 Method / handler order (exact)

`Deno.serve` handler (index.ts ~1880+), in this order:

1. `OPTIONS` → `200`, body `ok` (plain text), CORS headers only. No auth.
2. `traceId = req.headers.get("x-trace-id") || newTraceId()` (see §8.3).
3. `method !== "POST"` → `405 {"error":"method_not_allowed"}` + `x-trace-id` header.
4. **Auth check (§2) — before body parsing.**
5. Body JSON parse; failure → `400 {"error":"invalid_json"}` + `x-trace-id`.
6. `body.discover === true` → discover mode (§1.4).
7. Username validation (§1.3).
8. Pagination mode if `cursor` (§1.5).
9. Cache lookup (§3), then lite/cache-only gate, then admin broadcast (§8), then live build (§4–§6).

All JSON responses go through `json(data, status, extra)`:
`Content-Type: application/json` + CORS headers (§10) + per-response extra headers.
Response headers the frontend reads: `x-trace-id`, `x-cache`, `x-cache-age`, `x-duration-ms`
(also reads `x-cache-stats` / `x-cache-heatmap` — **never set by this server code**; dead reads).

### 1.2 Headers

Server actually **reads** only three request headers:

| Header | Use |
|---|---|
| `x-access-key` | access key, auth gate (§2). Default `""`. |
| `x-device-fp` | device fingerprint, auth gate (§2). Default `""`. |
| `x-trace-id` | echoed back; generated if absent (§8.3). |

Frontend (`fetchInstagramData`, instagramApi.ts ~213–225) sends exactly:

```
Content-Type: application/json
apikey: <VITE_SUPABASE_PUBLISHABLE_KEY>
x-trace-id: <newClientTraceId()>
x-access-key: <session.key>
x-device-fp: <session.deviceFingerprint || getDeviceFingerprint()>
Authorization: Bearer <VITE_SUPABASE_PUBLISHABLE_KEY>   ← only if key does NOT start with "sb_publishable_"
```

`apikey` / `Authorization` / `x-client-info` are **never read by the function code** — they exist for the
Supabase gateway. In the local rebuild they can be ignored (but keep them in CORS allow-headers, §10).
Client timeout: `AbortSignal.timeout(150_000)` (150 s). Discover call: 20 s, same headers minus `x-trace-id`.

### 1.3 Body fields

```jsonc
{
  "username": "mrbeast",   // string, required unless discover
  "type": "all",           // frontend always sends ("profile"|"reels"|"posts"|"highlights"|"all") — server IGNORES it entirely
  "force": true,           // optional, only sent when true; bypass cache (but NOT for lite, see §3)
  "pages": 4,              // optional; see below
  "cursor": "...",         // optional; pagination (§1.5)
  "background": true,      // frontend policy converts to {background:true, pages:1} but fetchInstagramData does NOT put background in reqBody — server only sees pages:1. Server still honors body.background if sent.
  "discover": true         // optional; discover mode (§1.4), username not required
}
```

Server-side derivation (exact):

- `raw = String(body.username || "").trim().replace(/^@/, "").toLowerCase()`
  (only **one** leading `@` stripped).
- Validation: `/^[a-z0-9._]{1,40}$/` else `400 {"error":"invalid_username"}` + `x-trace-id`.
- `lite = cacheOnlyRequest(body)` = `body.pages === 1 || body.background === true`
  (`searchPolicy.ts`; note strict `=== 1`, so `pages:"1"` is **not** lite).
- `cursor = !lite && typeof body.cursor === "string" ? body.cursor : ""`
  (cursor is silently ignored on lite requests).
- `pages = Math.min(Math.max(Number(body.pages) || 4, 1), 30)` — default 4, clamped 1–30.
  **But:** `pages` only affects the fallback chain's ClipsSaver page count (§5). The Zyla primary path
  ignores client `pages` and uses fixed server budgets (§4.3). Frontend callers: user search/clone sends
  no `pages` (or explicit), background/home sends `pages:1` (cache-only), `loadMore` sends `{cursor}` only.

### 1.4 Discover mode

Request: `POST {"discover": true}` (auth still required first).
Response: `200 {"accounts": [ {profile, reels[≤6], posts[≤6]}, ... ]}` with headers
`x-trace-id`, `x-cache: DISCOVER`. Source is **cache only** (`discoverFromCache`, §3.4) — no provider calls.
Frontend `fetchDiscoverAccounts()` returns `j.accounts` if array else `[]`; any non-OK → `[]`.
Note: `PUBLIC_DISCOVER_USERNAMES` (20 seed names in `searchPolicy.ts`) is imported but **never used**
in index.ts — dead code; discover is purely "recently cached `:full` payloads".

### 1.5 Pagination mode

If `cursor` non-empty (and not lite): fetch **one** more page, no cache read/write, no admin broadcast.

- Cursor starting with `zyla:` → provider-tagged continuation:
  `zyla:` + `encodeURIComponent(JSON.stringify({reels: "<cursor>", posts: "<cursor>"}))`
  (either may be `""`). Produced by `zylaCursor()` (index.ts:1269).
  Parse failure of the inner JSON throws → caught → `502 {"error":"pagination_failed"}`.
  If `cursors.reels`/`cursors.posts` are not both strings → `400 {"error":"invalid_cursor"}`
  (note: this one response has **no** `x-trace-id` header — bug-compatible detail).
  Fetches 1 Zyla page each for reels/posts in parallel (only for non-empty cursors), merges+dedupe by code.
  Response `200`:
  ```jsonc
  { "username": raw, "reels": [...isVideo], "posts": [...!isVideo], "paginated": true,
    "reelsNextCursor": "<next zyla: cursor or \"\">", "reelsHasMore": bool,
    "postsNextCursor": "", "postsHasMore": false }
  ```
  Headers: `x-trace-id` only (no `x-cache`/`x-duration-ms` on this branch).
- Any other cursor → treated as a **ClipsSaver reels cursor**: `clipsReelPages(raw, 1, cursor)`.
  Response `200 {username, reels, posts: [], paginated: true, reelsNextCursor: page.cursor,
  reelsHasMore: page.hasMore, postsNextCursor: "", postsHasMore: false}`
  with headers `x-trace-id`, `x-cache: MISS`, `x-duration-ms`.
- Errors: `ZylaProviderError` → status = upstream status, `{"error":"provider_request_failed","message":<msg>}`;
  anything else → `502 {"error":"pagination_failed"}`. Both + `x-trace-id`.

⚠️ **Quirk to preserve or consciously fix:** the Zyla primary success path in `buildForUsername`
returns `reelsHasMore:false, reelsNextCursor:"", postsHasMore:false, postsNextCursor:""` **always**
(it never calls `zylaCursor(data)`), so frontend `loadMore` (which needs `reelsNextCursor||postsNextCursor`
and `reelsHasMore ?? postsHasMore`) can never paginate a Zyla-served search. Only the fallback-merged
path can return a non-empty `reelsNextCursor` (ClipsSaver cursor). The `zyla:` pagination branch is
therefore currently unreachable from a first search. Rebuild decision needed: port as-is (exact compat)
or wire `zylaCursor()` into the Zyla return (behavior change, extra paid pages on load-more).

### 1.6 Error responses (complete list)

| Status | Body (exact) | When |
|---|---|---|
| 405 | `{"error":"method_not_allowed"}` | non-POST (after OPTIONS) |
| 401 | `{"error":"unauthorized","reason":<reason>}` | auth fail, non-temporary (§2) |
| 503 | `{"error":"unauthorized","reason":<reason>}` | auth fail, temporary (`lookup_failed`/`lookup_error`/`server_misconfig`) |
| 400 | `{"error":"invalid_json"}` | body not JSON |
| 400 | `{"error":"invalid_username"}` | regex fail |
| 400 | `{"error":"invalid_cursor"}` | `zyla:` cursor with non-string fields |
| 502 | `{"error":"pagination_failed"}` | pagination throw (non-Zyla) |
| 503 | `{"error":"provider_unavailable","message":"cache_only"}` | lite request, cache miss (§3) — headers via `hdr("CACHE-ONLY")` |
| 503 | `{"error":"provider_unavailable","message":"Instagram data for @<u> could not be retrieved right now. Please try again later."}` | build returned null (`unavailableResult`, resultStatus.ts) |
| `<upstream>` | `{"error":"provider_request_failed","message":<zyla message>}` | `ZylaProviderError` (401/402/403/429 preserved, §4.4) |
| 502 | `{"error":"scraper_failed","message":"Instagram data provider is temporarily down."}` | any other build throw |

Frontend error handling: reads `reason` from error JSON; 401 + definitive key failure
(`shouldEndKeySession`) → clears session + redirect `/`; friendly messages via
`instagramFailureMessage(status, bodyText, username)`; 429 → `"Too many requests right now. Please wait a minute and try again."`

---

## 2. Auth / key validation inside the scraper

The scraper does **not** check any local table. `validateAccessKey(key, fp)` (index.ts ~65–86):

1. `!key || !fp` → `{ok:false, reason:"missing_credentials"}` → handler: **401**
   `{"error":"unauthorized","reason":"missing_credentials"}`.
2. In-memory cache `KEY_CACHE` keyed `` `${key}::${fp}` ``, TTL `KEY_CACHE_TTL_MS = 30_000` (30 s),
   and only honored while cached `expiresAt > Date.now()`. Hit → `{ok:true, label, keyMasked}`.
   Cache capped at 1000 entries (evicts oldest inserted).
3. Otherwise POST to the **primary key server** (hardcoded, not env):
   `https://xkgjifugwislpbczoduy.supabase.co/functions/v1/check-key-status`
   headers `{"Content-Type":"application/json"}`, body `{"key": key, "deviceFingerprint": fp}`,
   timeout 10 s. (Same server/contract as `_shared/key-authority.ts:checkPrimaryDevice`.)
   - `r.ok && d.valid === true` → ok; `label = d.label || "User"`;
     `expiresAt = d.expires_at ? Date.parse(d.expires_at) : Infinity`; cached.
   - else → `{ok:false, reason: r.status >= 500 ? "lookup_failed" : String(d.code || "lookup_failed")}`.
   - fetch throw/timeout → `{ok:false, reason:"lookup_error"}`.
4. Handler mapping: reason in {`lookup_failed`, `lookup_error`, `server_misconfig`} → **503**, else **401**.
   (`server_misconfig` is checked but never produced by `validateAccessKey` — dead.)
   Body always `{"error":"unauthorized","reason":<reason>}` + `x-trace-id`.

Device binding: entirely delegated to `check-key-status` (key + deviceFingerprint pair; the scraper
itself stores no device state). For the local rebuild: either keep calling that primary key server
(exact compat) or validate against the new local SQLite `access_keys` + device slots — **decision for
the rebuild owner**; if local, must reproduce: `valid`, `label`, `expires_at`, error `code` strings,
and the 401-vs-503 temporary-failure distinction, because the frontend ends the session only on a
definitive 401.

`maskKey(k)`: `""` if empty; `k[0] + "•••" + k.slice(-1)` if `len <= 8`;
else `` `${k.slice(0,4)}••••${k.slice(-4)}` ``. Used only in the admin broadcast (§8).

---

## 3. Cache

Two layers: per-isolate in-memory `Map` + persistent DB table `ig_scrape_cache`.
In the local rebuild both collapse to: in-process Map + SQLite table (same keys/semantics).

### 3.1 Keys and stored value

- Cache key: `` `${username}:full` `` or `` `${username}:lite` `` (username already lowercased/validated).
- Stored value: the **entire success payload** (§7) as JSON, plus timestamp.
- DB table (inferred from PostgREST calls only — **no migration in this repo**; `supabase/` has only
  `config.toml` + `functions/`): `ig_scrape_cache(cache_key text PK/unique, payload jsonb, updated_at timestamptz)`.
  - Read: `GET {SUPABASE_URL}/rest/v1/ig_scrape_cache?cache_key=eq.<key>&select=payload,updated_at&limit=1`
    headers `apikey: <SRK>`, `Authorization: Bearer <SRK>`, `Accept: application/json`, timeout 2.5 s.
    Any failure/non-OK/no row → `null` (cache is best-effort, never errors the request).
  - Write: `POST {SUPABASE_URL}/rest/v1/ig_scrape_cache?on_conflict=cache_key`,
    headers `apikey`/`Authorization: Bearer` (SRK), `Content-Type: application/json`,
    `Prefer: resolution=merge-duplicates,return=minimal`,
    body `{"cache_key": key, "payload": payload, "updated_at": new Date().toISOString()}`, timeout 5 s, errors swallowed.
  - Disabled entirely if `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` env missing.
  - SQLite equivalent: `CREATE TABLE ig_scrape_cache(cache_key TEXT PRIMARY KEY, payload TEXT, updated_at TEXT)`,
    upsert on conflict.

### 3.2 When writes happen (`runBuild`)

Payload is cached (memory + DB) **only if complete**:
`payload && Number(payload.profile?.followers || 0) > 0 && (reels.length + posts.length > 0)`.
Incomplete/zero-follower payloads are returned to the caller but never cached.
Memory cache capped at 500 entries (evicts oldest by `at`).

### 3.3 Read path / freshness / stale-while-revalidate

Constants: `CACHE_TTL_MS = 60_000` (memory, 60 s), `DB_FRESH_MS = 10*60*1000` (10 min),
`DB_STALE_MS = 6*60*60*1000` (6 h).

Cache is consulted only `if (!body.force || lite)` — i.e. `force:true` bypasses cache **except**
lite requests always read cache (force is ignored for lite). Order:

1. Memory: `CACHE.get(myKey) || (lite ? CACHE.get(fullKey) : undefined)`.
   Hit if `age < 60s && !payloadMediaExpired(payload)` → return, `x-cache: HIT`.
2. DB: lite reads **both** `:lite` and `:full` in parallel; full reads `:full` only.
   Candidates filtered to `Number(payload?.profile?.followers) > 0`, newest `updated_at` wins.
   Served if `age < DB_STALE_MS (6h) && !payloadMediaExpired(payload)` →
   `x-cache: HIT-DB` if `age < DB_FRESH_MS (10min)` else `x-cache: STALE`.
3. Lite trimming: lite responses from cache are `{...payload, reels: reels.slice(0,15), posts: posts.slice(0,15)}`.
4. Headers on cache/build responses via `hdr(cache, at?)`:
   `x-trace-id`, `x-cache: <HIT|HIT-DB|STALE|MISS|CACHE-ONLY>`,
   `x-cache-age: <seconds, rounded>` (only when `at` given — i.e. cache hits),
   `x-duration-ms: <elapsed>`.

**Stale-while-revalidate is effectively DISABLED:** the background-refresh block is guarded by
`if (false && age >= DB_FRESH_MS && !REFRESHING.has(myKey))` — dead code (comment: "No background
rebuilds: every paid provider call must come from a user search"). `REFRESHING` set + `EdgeRuntime.waitUntil`
machinery exists but never runs. So: stale (10 min–6 h) payloads are served as-is with **no** refresh;
only age ≥ 6 h or expired media or `force` (non-lite) triggers a live build. Rebuild: port the
disabled behavior (do not add background refresh — it would spend paid Zyla calls).

5. Lite cache miss → `503 {"error":"provider_unavailable","message":"cache_only"}` (`x-cache: CACHE-ONLY`).
   Lite requests **never** call providers and never broadcast to admins.
6. Non-lite miss → admin broadcast (§8) then `runBuild()` → `200` payload `x-cache: MISS`,
   or null → 503 `provider_unavailable` (§1.6), or throw → §1.6.

### 3.4 Discover-from-cache

`GET .../ig_scrape_cache?select=cache_key,payload&cache_key=like.*:full&order=updated_at.desc&limit=80`
(timeout 6 s). Filters: profile username present, dedupe by lowercase username,
`discoverAllowed(profile)` = `!!username && !isPrivate && !is_private`,
has reels or posts, `!payloadMediaExpired`. Emits `{profile, reels: slice(0,6), posts: slice(0,6)}`,
max 40 accounts. Any failure → `[]`.

### 3.5 Media-expiry check

`mediaExpiresAt(url)`: parse URL; `exp` param matching `/^\d{12,14}$/` → `Number(exp)` (ms epoch);
else `oe` param matching `/^[0-9a-f]{8}$/i` → `parseInt(oe,16)*1000`. Else `null`.
`payloadMediaExpired(payload)`: take first 6 items of `[...reels, ...posts]`, collect thumbnail expiry
stamps; if none → `false`; else expired when `min(stamps) - 15*60_000 <= Date.now()`
(15-minute safety margin). Only **thumbnails** are checked, not videoUrl/avatar.


---

## 4. ZylaLabs integration (primary provider)

### 4.1 URLs (exact construction, index.ts:1162–1171)

```ts
const ZYLA_KEY            = env ZYLALABS_API_KEY ?? "";
const ZYLA_CONNECTION_KEY = env UDC_ZYLALABS_INSTAGRAM_MEDIA_API_KEY ?? "";
const ZYLA_GATEWAY_KEY    = env LOVABLE_API_KEY ?? "";
const ZYLA_BASE = `${ZYLA_CONNECTION_KEY
    ? "https://connector-gateway.lovable.dev/udc_zylalabs_instagram_media"
    : "https://zylalabs.com"}/api/12390/instagram+profile+and+media+data+api`;
const ZYLA_PROFILE_EP = `${ZYLA_BASE}/23416/get+profile+details`;
const ZYLA_POSTS_EP   = `${ZYLA_BASE}/23417/get+profile+posts+list`;
const ZYLA_REELS_EP   = `${ZYLA_BASE}/23418/get+profile+reels+list`;
```

So: API id `12390` ("instagram+profile+and+media+data+api"), endpoint ids `23416` profile /
`23417` posts / `23418` reels. The `+` characters are literal in the path.

**Direct-call form (rebuild target)** — already coded as the no-connection-key branch:
```
GET https://zylalabs.com/api/12390/instagram+profile+and+media+data+api/23416/get+profile+details?username=<u>
GET https://zylalabs.com/api/12390/instagram+profile+and+media+data+api/23417/get+profile+posts+list?username=<u>[&nextCursor=<c>]
GET https://zylalabs.com/api/12390/instagram+profile+and+media+data+api/23418/get+profile+reels+list?username=<u>[&nextCursor=<c>]
```
Gateway form (live today): same paths under
`https://connector-gateway.lovable.dev/udc_zylalabs_instagram_media/api/12390/...`.

### 4.2 Auth headers (`zylaGet`, timeout `ZYLA_TIMEOUT_MS = 15_000` per call)

- Gateway mode (`UDC_..._KEY` set): `Accept: application/json`,
  `Authorization: Bearer <LOVABLE_API_KEY>`, `X-Connection-Api-Key: <UDC_ZYLALABS_INSTAGRAM_MEDIA_API_KEY>`.
- **Direct mode (rebuild):** `Accept: application/json`, `Authorization: Bearer <ZYLALABS_API_KEY>`.
  No `X-Connection-Api-Key`. This is already the code path when only `ZYLALABS_API_KEY` is set —
  the rebuild just sets that one env var and leaves the UDC/Lovable vars unset.
- Zyla is considered configured iff `ZYLA_KEY || ZYLA_CONNECTION_KEY`; `zylaScrape` returns `null`
  immediately if neither.

### 4.3 Request parameters / page budget

Query params only: `username=<encodeURIComponent(username)>`, plus `nextCursor=<encodeURIComponent(cursor)>`
on pages after the first. No body, no page-size param (~12 items/page upstream, per comment).

Fixed server budget per user search (`searchPolicy.ts`, client `pages` ignored on this path):
`SEARCH_REEL_PAGES = 3`, `SEARCH_POST_PAGES = 2`, `SEARCH_MAX_ITEMS = 60`.
Worst case 6 paid calls/search: 1 profile + 3 reels + 2 posts. Fewer if pagination ends early
(`zylaPages` stops when: empty page, `!hasMore`, or cursor repeats).

`zylaScrape(username, pages=4, postPages=pages)` runs profile + reels-pages + posts-pages
**in parallel** (`Promise.all`, each `.catch(preserveZylaFailure)` — see §4.4).
`zylaPages(username, pages, reel, startCursor="")` is sequential per stream (cursor chaining).

### 4.4 Response parsing / errors

`zylaGet`: parse JSON (null on parse fail). If `!r.ok || j?.success === false` →
`throw zylaFailure(r.status, j)` = `ZylaProviderError(status, body?.message || "ZylaLabs request failed (<status>).")`
(`zylaError.ts`). If body unparseable but HTTP ok → `throw new Error("zyla_status=<status>")`.

`preserveZylaFailure(e)`: rethrows only `ZylaProviderError` with status in **[401, 402, 403, 429]**
(auth/quota — surfaced to client as `provider_request_failed` with that status, §1.6);
all other errors → returns `null` (treated as "no data", fall through). In `zylaPages`, a page
failure after ≥1 successful page keeps accumulated items (log `zyla_page_failed`); failure on the
first page propagates to `preserveZylaFailure`. Non-array `page.data.items` → `Error("zyla_invalid_media_response")`.

Pagination (`zylaPagination.ts`): `cursor = String(page?.data?.pagination?.nextCursor || page?.data?.nextCursor || page?.nextCursor || "")`;
`hasMore = !!cursor && page?.data?.pagination?.hasNextPage !== false`.

Profile mapping `zylaProfile(profJson?.data, username)` (null if no `data`):

| Output | Source |
|---|---|
| `username` | `d.username` ‖ requested username |
| `fullName` | `d.fullName` |
| `bio` | `d.biography` |
| `avatarUrl` | `d.avatarUrl` |
| `isVerified` | `!!d.isVerified` |
| `followers` | `firstNumber(d.followerCount)` |
| `following` | `firstNumber(d.followingCount)` |
| `postsCount` | `firstNumber(d.totalPosts)` |
| `category` | `d.category` |
| `externalUrl` | `d.bioLinks[0]` (string) or `d.bioLinks[0].url`, else `d.linkedFacebookInfo?.url` |

(`firstString` = first non-empty trimmed string among args, flattening arrays, else `""`.
`firstNumber` = first value parsing to a finite number > 0 — accepts `"1.2K"`-style strings via
`parseMetricNumber` with K/M/B/T multipliers — else `0`.)

Item mapping `zylaItem(p, idx, reel)` over `page.data.items[]`, media via `zylaMedia(p, reel)`
(`zylaPagination.ts`): `first = p.mediaList[0] || {}`;
`downloadUrl = first.downloadUrl || p.downloadUrl || p.videoUrl || ""`;
`isVideo = reel || first.mediaType?.toUpperCase()==="VIDEO" || !!p.isVideo || !!p.videoUrl`;
`thumbnail = p.thumbnailUrl || first.thumbnailUrl || (!isVideo ? downloadUrl : "")`;
`videoUrl = isVideo && !/\.m3u8/i.test(downloadUrl) ? downloadUrl : ""`.

| Output | Source |
|---|---|
| `id` | `String(p.id)` ‖ code |
| `code` | `p.code` ‖ `String(p.id)` ‖ `` `zyla_post_${idx}` `` |
| `caption` | `p.title` ‖ `p.caption` |
| `thumbnail` / `videoUrl` / `isVideo` | `zylaMedia` above |
| `duration` | `Math.round(p.duration \|\| first.duration \|\| 0)` |
| `views` | `firstNumber(p.statistics?.playCount, p.statistics?.viewCount, p.playCount)` (usually 0 — Zyla omits views, see §6) |
| `likes` | `firstNumber(p.statistics?.likeCount)` |
| `comments` | `firstNumber(p.statistics?.commentCount)` |
| `shares` | `firstNumber(p.statistics?.shareCount, p.shareCount, p.share_count, p.shares)` |
| `reposts` | `firstNumber(p.statistics?.repostCount, p.repostCount, p.repost_count, p.reposts)` |
| `takenAt` | `toMs(firstNumber(p.createdAt))` — normalized to **ms** (s/ms/µs auto-detected) |
| `width`/`height` | `first.width`/`first.height` ‖ 0 |
| `src` | `isVideo ? "reels" : "posts"` (extra field, present in response items) |

`zylaScrape` result: `{profile, items: dedupeByCode([...reels, ...posts]), reels, posts}`
(reels first). **Null condition:** `if (!items.length && (!profile || profile.postsCount > 0)) return null;`
— i.e. empty media + (no profile OR profile claims posts exist) = miss; empty media + profile with
`postsCount === 0` = valid empty account, returned.

Zyla success path in `buildForUsername`: sort items `takenAt` desc, slice 60, backfill stats (§6,
bounded 1.5 s), return payload (§7) with all `*Ok:true`, `highlights:[]`, cursors `""`/hasMore `false`
(see quirk §1.5). Requires `data.profile && data.items.length` — profile-only or items-only Zyla
results do **not** short-circuit; they fall through (§5.6) and Zyla data is then only reused via
merge if it came from the no-key branch (see §5.6 note).

---

## 5. Fallback providers

### 5.1 When the fallback chain runs

`buildForUsername(username, pages=4, lite=false)`:
1. If Zyla configured: try Zyla (§4). Success (profile + items) → return.
   Miss/null → log `zyla_no_media_fallback`, **fall through** (the fix, §5.6).
   `ZylaProviderError` 401/402/403/429 → propagates out (client gets `provider_request_failed`); no fallback.
2. Fallback chain (below). `requestedItemCount = lite ? 24 : 350`;
   non-lite sets global `paginationDeadline = now + 80_000` (`PAGINATION_BUDGET_MS`; paginated loops
   check `pastDeadline()` between pages). ⚠️ module-global mutable deadline — concurrent requests
   share/overwrite it in Deno; in Node port keep as-is or make request-scoped (behavioral difference
   only under concurrency; flagging, not prescribing).
   Note: handler never calls `buildForUsername` with `lite=true` (lite = cache-only, §3.3) — the
   `lite` branches inside are dead from the HTTP path but port anyway for exactness.

### 5.2 Providers run in parallel (first wave)

All started together, awaited via `Promise.all` / `allSettled`:

| Provider | Call | Timeout wrapper | Notes |
|---|---|---|---|
| WIG | `wigScrape` | 15 s lite / 120 s | `fastFallbacks[0]` |
| ClipsSaver | `clipsSaverScrape(username, pages)` | 30 s lite / 140 s | `fastFallbacks[1]`; `pages` = client pages (default 4, clamp 30) |
| Zyla (again) | `zylaScrape(username, 4)` | — | **only if Zyla NOT configured in step 1 and not lite** — in practice unreachable (`zylaScrape` returns null without keys); effectively dead. If Zyla was configured and missed, `zylaPromise = Promise.resolve(null)` ("never pay twice") — so missed Zyla items/profile are **discarded**, not merged. |
| Alpha | `alphaScrape` | internal 4 s/req | skipped if lite |
| IG public | `instagramPublicScrape(username, requestedItemCount)` | internal | skipped if lite |
| Looter profile-only | `looterProfileOnly` | 20 s | profile enrichment only, `items: []` |
| IG HTML profile | `igHtmlProfile` | 6 s × ≤3 attempts | profile enrichment (§6.2) |
| IG feed avatar | `igPublicFeedPage(username)` → `items[0].user.hd_profile_pic_url_info.url \|\| profile_pic_url` | 15 s | avatar enrichment |

WIG/ClipsSaver results are rejected (treated as failed) if `!data || (items.length===0 && profile.postsCount>0)`
(`wig_no_media` / `clipssaver_no_media`).

### 5.3 Merge (first wave success)

If merged items > 0:
- `mergeItemsByCode` order (priority): **ClipsSaver → Zyla → Alpha → Looter(items, always []) → WIG → IG public**.
  Identity from first occurrence; numeric fields (`views,likes,comments,shares,reposts,duration,takenAt,width,height`)
  take first non-zero in priority order; text (`caption,thumbnail,videoUrl,id`) first non-empty;
  `isVideo` OR-ed; `src` recomputed. Dedupe key `code || id`.
- Sort `takenAt` desc (missing timestamps last), slice `requestedItemCount` (350).
- Stats backfill: items missing views(video)/likes/comments get first non-zero
  views/likes/comments/shares/reposts by code from Zyla/Alpha/fallbacks; if still missing and
  not lite, public scrape (24) is consulted (reuses `publicData` if present).
- Photo-as-video fix: `videoUrl` path ending `.jpg/.jpeg/.png/.webp/.heic/.avif` → `videoUrl=""`, `isVideo=false`.
- Profile choice: `clipsData.profile || zylaData.profile || alphaData.profile || first fallback profile || synthetic`
  (`{username, fullName:username, bio:"", avatarUrl:"", isVerified:false, followers:0, following:0, postsCount:items.length, category:"", externalUrl:""}`),
  then `fillProfile` enrichment (§6.3). `postsCount: profile.postsCount || allItems.length`.
- Return payload (§7): `highlights` = concat of fallback highlights (always `[]` in practice),
  `reelsHasMore` = any fallback hasMore, `reelsNextCursor` = first non-empty fallback cursor
  (ClipsSaver), posts cursor `""`/false.

### 5.4 Second wave (only if first wave merged 0 items)

Sequential, in order:
1. `instagramPublicScrape(username, 25)` + `legacyFallback(username)` in parallel.
   Accept if `pub && (items>0 || profile.postsCount===0) && (profile || items>0)`;
   legacy profile fields fill gaps (`fullName/bio/avatarUrl/isVerified/followers/following/category`
   if empty; `postsCount` legacy wins if present). Then `fillProfile`. Return.
2. `rapidApiScrape(username)` (instagram120). Same acceptance shape. Return with `fillProfile`.
3. Primary w-ig-fudt: `GET https://w-ig-fudt.vercel.app/info?username=<u>` +
   `GET https://w-ig-fudt.vercel.app/posts?username=<u>` in parallel via `fetchJson` (25 s, 1 retry).
   Items via `normalizeItem`. If 0 items → `legacyFallback` again for items/profile.
   `if ((!profile && !items.length) || (!items.length && profile.postsCount>0)) return null;`
   → handler 503 `provider_unavailable`. Else return with `fillProfile`.

### 5.5 Each provider: endpoint, request, parsing

Common item shape produced by every normalizer: see §7.2. All `takenAt` normalized to ms via `toMs`.

**(a) ClipsSaver** — `CLIPS_BASE = "https://clipssaver.com/api/instagram/instagramDownloader"`,
`POST {base}/{profile|reels|posts|highlights}`, JSON body `{"username": u}` (+ `"cursor"` if paging),
headers `Content-Type: application/json`, `Accept: application/json`,
`User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36`,
`Origin: https://clipssaver.com`, `Referer: https://clipssaver.com/instagram-profile-downloader`.
Success iff `r.ok && j.status === "success" && j.data` → returns `j.data`, else throw
`` `clipssaver_<endpoint>_failed: status=<s> body=<first 140 chars>` ``.
Profile endpoint: 2 attempts × 13 s; others 1 × 18 s (`CLIPS_TIMEOUT_MS`).
`clipsSaverScrape`: profile + `clipsReelPages(pages)` + `clipsPostPages(pages)` in parallel (`allSettled`);
highlights deliberately not fetched (`highlights: []`).
- Reels page: `data.reels[]` → `clipsReelItem`; `cursor = data.cursor`, `hasMore = !!data.hasNextPage && !!cursor`.
  First-page failure retried once, then throws; later-page failure keeps accumulated.
  Item: `code=shortCode|short_code|code`, `caption=description|caption|title`,
  `thumbnail=imageUrl|image_url|thumbnail`, `videoUrl=videoUrl|downloadUrl|url` (`.m3u8` → `""`),
  `views=playCount|videoViewCount|play_count`, `likes=likeCount|like_count`,
  `comments=commentCount|comment_count`, `shares=shareCount|…`, `reposts=repostCount|…`,
  `duration=videoDuration|video_duration`, `takenAt=createdAt|created_at|taken_at`, `isVideo:true`,
  `width/height=dimensions.*`.
- Posts page: edges at `data.posts.data.user.edge_owner_to_timeline_media.edges`
  (or `data.data.user.…`) → `clipsPostItem` (GraphQL node shape: `__typename==="GraphVideo"`,
  `edge_media_preview_like.count`, `display_url`, `edge_media_to_caption.edges[0].node.text`, …);
  cursor `timeline.page_info.end_cursor || data.cursor`,
  hasMore `(page_info.has_next_page ?? data.hasNextPage) && cursor`; stops at 350 posts.
  First-page failure throws; later keeps accumulated.
- Profile: `data.profile` → `clipsProfile` (`full_name, biography, profile_pic_url_hd|profile_pic_url,
  is_verified, edge_followed_by.count|follower_count|followers, edge_follow.count|…, media_count, category_name|category, external_url`).
- Result `{profile, items: dedupe(reels then posts), highlights: [], reelsCursor, reelsHasMore}`;
  null if no profile and no items.

**(b) WIG (w-ig-eight)** — `GET https://w-ig-eight.vercel.app/{info|reels|posts}?username=<u>`,
headers `Accept: application/json`, `User-Agent: Mozilla/5.0`; timeouts info 10 s, reels/posts 12 s;
1 attempt. Fail (`!r.ok || !j || j.error`) → throw `` `wig_<path>_failed: status=… body=…` ``.
`wigScrape`: all three parallel (`allSettled`); `reels` from `j.reels[]`, `posts` from `j.posts[]`.
Item `wigItem(m, idx, forceVideo)`: `isVideo = forceVideo || m.type==="video" || m.video_url_raw || m.video_url`;
`code=shortcode|code`; `caption=caption|accessibility_caption`;
`thumbnail=image_url|thumbnail_url|display_url`;
`videoUrl = wigMediaUrl(m.video_url_raw, m.video_url)` (raw preferred, `.m3u8`→`""`);
`views=plays|play_count|views`; `likes=likes|like_count`; `comments=comments|comment_count`;
`shares=statistics.shareCount|shareCount|share_count|shares`; `reposts` analogous;
`duration=duration_seconds`; `takenAt=taken_at`; `width/height` direct.
Profile `wigProfile` (null unless `p.username`): `full_name, bio|biography,
profile_picture|profile_pic_url_hd|profile_pic_url, is_verified, followers, following, posts→postsCount,
category, website|bio_links[0]→externalUrl`.
Null if no profile and no items. (Known 2026-12-11: this host returns `DEPLOYMENT_DISABLED / Payment required` — port anyway, it fails soft.)

**(c) Alpha** — `GET https://insta-scraper-api-alpha.vercel.app/api/instagram/<u>/{profile|posts}`,
headers `Accept: application/json`, `User-Agent: Mozilla/5.0`, 4 s timeout each, 1 attempt,
fail → throw `` `alpha_<path>_failed: …` ``. Parallel (`allSettled`).
Profile `alphaProfile` (null unless `p.username`): `fullName|full_name, biography|bio,
profilePicUrl|profile_pic_url, isVerified, followers, following, postsCount, category, externalUrl`.
Items `alphaItem` over `j.posts[]`: `isVideo=!!m.isVideo || m.mediaType==="video"`;
`code=shortcode|id`; `thumbnail=thumbnailUrl|displayUrl`;
`videoUrl=downloadUrl|videoUrl` (non-m3u8, video only); `views=views|playCount`; `likes`;
`comments`; `shares=shareCount|…`; `reposts=repostCount|…`; `duration`; `takenAt=takenAt`;
`src` by isVideo. Null if no profile and no items. (Known down 2026-12-11 — fails soft.)

**(d) Instagram public (unauth)** — headers `IG_HEADERS`:
`x-ig-app-id: 936619743392459`,
`User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36`,
`Accept: */*`, `Accept-Language: en-US,en;q=0.9`.
- `igPublicUser`: `GET https://www.instagram.com/api/v1/users/web_profile_info/?username=<u>` (15 s);
  `j.data.user` → `{id, profile{username, full_name, biography, profile_pic_url_hd|profile_pic_url,
  is_verified, edge_followed_by.count, edge_follow.count, edge_owner_to_timeline_media.count,
  category_name, external_url}}`; null on any failure.
- `igPublicFeedPage(username, maxId?)`:
  `GET https://i.instagram.com/api/v1/feed/user/<u>/username/?count=18[&max_id=<maxId>]` (15 s) →
  `{items: j.items, nextMaxId: j.next_max_id, more: !!j.more_available}`.
- `instagramPublicScrape(username, target=45)`: user + feed pages
  (`ceil(target/12)+2` iterations max, deadline-aware) until `target` items;
  profile fallback from `items[0].user`; items normalized with `normalizeRapidItem` (below), sliced to target.
  Null if no user and no items.

**(e) Looter (RapidAPI instagram-looter2)** — env `RAPIDAPI_LOOTER_KEY`,
host env `RAPIDAPI_LOOTER_HOST` default `instagram-looter2.p.rapidapi.com`, 25 s timeout,
headers `x-rapidapi-key`, `x-rapidapi-host`. No key → null.
- `looterProfileOnly` (the one actually used): `GET https://<host>/profile?username=<u>`;
  null if `!info || info.status === false`; profile via `firstString(info.username|u, full_name,
  biography, profile_pic_url_hd|profile_pic_url)`, `isVerified=!!info.is_verified`,
  counts via `profileCounts(info)` (§6.4), `category=category_name|business_category_name`,
  `externalUrl=external_url`; `items: []`.
- `looterScrape` (**defined but never called** — dead): profile + uid (`id|pk|eimu_id`, no uid → null) +
  `GET /user-feeds?id=<uid>&count=60` and `GET /reels?id=<uid>&count=60` parallel, items via
  `normalizeRapidItem`, reels first, dedupe by code.

**(f) RapidAPI instagram120** — env `RAPIDAPI_KEY`, host env `RAPIDAPI_HOST`
default `instagram120.p.rapidapi.com`, 22 s timeout. `POST https://<host>/api/instagram/{userInfo|posts|reels}`,
headers `Content-Type: application/json`, `x-rapidapi-key`, `x-rapidapi-host`, body `{"username": u}`.
All three parallel; non-OK/parse-fail → null per call (logged `rapidapi_non_ok`/`rapidapi_failed`).
Profile `extractRapidUser`: user object at first of `user, data.user, result.user, response.user, data, result, response`;
fields `username, full_name|fullName|name, biography|bio, profile_pic_url_hd|profile_pic_url|profilePicture|profile_pic,
is_verified|isVerified, follower_count|followers|edge_followed_by.count, following_count|following|edge_follow.count,
media_count|posts|post_count|edge_owner_to_timeline_media.count, category|category_name, external_url|website|url`.
Items `extractRapidArray` (first array among `items/posts/reels/medias` at root/`data`/`result`/`response`,
or `edge_owner_to_timeline_media.edges`) → `normalizeRapidItem(x, i, forceVideo=reels)`, reels first,
filter `thumbnail||videoUrl`, dedupe by `id||code||thumbnail||videoUrl`.
`normalizeRapidItem` (also used for IG-public + Looter items): node = `input.node || input`;
`videoUrl` first non-m3u8 of `video_url, videoUrl, video_versions[].url, video_dash_manifest`;
`isVideo = forceVideo || videoUrl || media_type===2 || is_video || product_type includes "clips"`;
`thumbnail=thumbnail_url|thumbnail|display_url|image_url|image_versions2.candidates[0].url|…`;
`views=play_count|ig_play_count|view_count|video_view_count|video_play_count|fb_play_count|plays|views|playCount|videoViewCount|clips_metadata.play_count|media.play_count|media.view_count|edge_media_video_play_count.count`;
`likes=like_count|likes|edge_media_preview_like.count`;
`comments=comment_count|comments|edge_media_to_comment.count`; `shares=share_count|shares`;
caption `caption.edges[0].node.text | caption.text | caption(string)`;
`code=code|shortcode|short_code|pk|id|rapid_<idx>`; `takenAt=taken_at|taken_at_timestamp|device_timestamp|created_at`;
`duration=duration|video_duration`; `width=original_width|width|dimensions.width` (height analogous).
**No `reposts` field** from this normalizer (absent key, not 0).

**(g) Legacy Railway** — `GET https://instaprofile-production.up.railway.app/api/profile?username=<u>`,
headers `Accept: application/json`, `User-Agent: Mozilla/5.0 (compatible; IGScraper/1.0)`, 15 s,
2 attempts. **HTTP status ignored** (endpoint returns 404 with valid body); uses parsed `data.response`.
Null if no response or (no username and no posts). Items: `id, shortcode→code, caption, thumbnail,
videoUrl:"", duration:0, views=views|plays|view_count|video_view_count, likes, comments, shares:0,
takenAt, isVideo=!!is_video, width/height:0`. Profile: `username, full_name, biography,
profile_picture|profile_pic, is_verified, followers, following, post_count|items.length, category, externalUrl:""`.

**(h) Primary w-ig-fudt** (second wave last resort) — `PRIMARY_BASE = "https://w-ig-fudt.vercel.app"`,
`GET /info?username=<u>`, `GET /posts?username=<u>` via `fetchJson` (headers `Accept: application/json`,
`User-Agent: Mozilla/5.0 (compatible; IGScraper/1.0)`; 25 s; retries=1 → up to 2 attempts; non-OK → null).
`normalizeItem(p)`: `isVideo = p.type?.toLowerCase()==="video"`; `id=p.id|shortcode`;
`code=p.shortcode|p.id`; `caption`; `thumbnail=p.image_url`; `videoUrl=isVideo?p.video_url:""`;
`views=plays|views|view_count|video_view_count`; `likes`; `comments`;
`shares=shares|share_count`; `duration=duration_seconds`; `takenAt`; `width/height`. No `reposts`/`src`.
Profile from info: `username, full_name, bio, profile_picture→avatarUrl, is_verified, followers,
following, posts→postsCount, category, website→externalUrl`.

Header comment at top of index.ts lists older provider roles (w-ig-eight "PRIMARY", ClipsSaver
"FALLBACK", etc.) — **stale**; actual order is §5.1–5.4 above. Trust code, not the comment.

### 5.6 The early-return-null bug — exact location & required rebuild behavior

Old live behavior (per task brief): Zyla configured + no usable profile/media → `buildForUsername`
returned `null` → handler `503 provider_unavailable`, fallback chain never tried (@whop/@just4abhii unsearchable).

Current source (index.ts, `buildForUsername`, ~1525–1535) already contains the fix:

```ts
if (data?.profile && data.items.length) { /* ...return Zyla payload... */ }
// The configured primary returned no usable media for this username ...
console.warn(JSON.stringify({ event: "zyla_no_media_fallback", username }));
// (no return — falls through to multi-provider chain)
```

Rebuild requirements:
1. Zyla miss (null from `zylaScrape`, incl. empty-items cases in §4.4) **must** fall through to §5.2–5.4.
2. Zyla auth/quota errors (401/402/403/429) still propagate as `provider_request_failed` — do not
   silently fall back on those (preserves billing/auth visibility; matches `preserveZylaFailure`).
3. Note the subtlety: on fall-through, the missed Zyla profile/items are **discarded**
   (`zylaPromise = Promise.resolve(null)` when Zyla configured), so `fillProfile`'s
   `zylaData?.profile?.followers` references are always empty in that path. Port as-is unless
   deliberately improving (reusing Zyla profile counts would change follower numbers vs. source).
4. Only if every provider fails/empty → `return null` → `503 provider_unavailable` (§1.6).
   Empty provider responses must never be reported as "account not found/private" (`resultStatus.ts`).


---

## 6. Public Instagram enrichment

### 6.1 Timeline stats backfill (Zyla path)

`igPublicTimelineStats(username)` — started **in parallel** with the Zyla scrape
(`const statsPromise = igPublicTimelineStats(username)` before `zylaScrape`), awaited only on Zyla
success via `boundedEnrichment(statsPromise, emptyMap)` = race with **1500 ms** default
(`_shared/bounded-enrichment.ts`: resolves fallback on timeout or rejection; never throws).

- URL: `https://www.instagram.com/api/v1/users/web_profile_info/?username=<u>`
- Headers: `IG_HEADERS` (§5.5d) with `User-Agent` rotated through 3 agents until one returns
  `r.ok` with `j.data.user`: (1) desktop Chrome 124 UA, (2)
  `Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1`,
  (3) `Mozilla/5.0`. 6 s timeout each, sequential.
- Extract: edges from `data.user.edge_owner_to_timeline_media.edges` +
  `data.user.edge_felix_video_timeline.edges`; per `node.shortcode`:
  `views=video_view_count|video_play_count`, `likes=edge_liked_by.count|edge_media_preview_like.count`,
  `comments=edge_media_to_comment.count` (all `firstNumber`).
- `applyTimelineStats(items, map)`: fills only zero fields (`views`/`likes`/`comments`) by exact
  `code` match. Latest posts only (whatever the profile JSON embeds) — older items keep Zyla values
  (views often 0; frontend estimates those, out of scope).

### 6.2 HTML profile enrichment (fallback path)

`igHtmlProfile(username)` — up to 3 attempts, 6 s each:
1. `GET https://www.instagram.com/<u>/` UA `facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)`
2. `GET https://www.instagram.com/<u>/?hl=en` UA = desktop Chrome 124
3. `GET https://www-instagram-com.translate.goog/<u>/?_x_tr_sl=auto&_x_tr_tl=en&_x_tr_hl=en` UA facebookexternalhit
All with `Accept-Language: en-US,en;q=0.9`. Non-OK → next attempt.

Parsing `parseProfileHtml(html, username)` (`profileCounts.ts`): meta tags parsed attribute-order-independently;
requires `og:title` to contain `(@<username>)` (case-insensitive) else null (login-wall guard);
`fullName` = title before `(@`; `avatarUrl` = `og:image`;
counts prefer embedded exact `"edge_followed_by":{"count":N}` / `"edge_follow":…` /
`"edge_owner_to_timeline_media":…` in decoded HTML, else `og:description`/`description` metrics
`"<n> Followers"`, `"<n> Following"`, `"<n> Posts"` (K/M/B shorthand via `countNumber`).
Accepted early if `followers !== undefined && following !== undefined`.
Final-attempt fallback parse: regex counts from description/HTML, exact embedded followers/following,
avatar only if real profile page; returns null if `!followers && !avatarUrl`.
Result shape: `{username, fullName, avatarUrl, followers, following, postsCount}` (counts may be
`undefined` from `parseProfileHtml`, or `0` from fallback parse — `fillProfile` handles both, §6.3).

### 6.3 `fillProfile(p)` (fallback paths only — NOT applied to Zyla success)

Merges chosen profile `p` with Looter profile (`lp`), HTML profile (`hp`), feed avatar:
- `fullName`: first of lp/p/hp that is non-empty and `!== username`, else `p.fullName || username`
- `bio`: `lp.bio || p.bio || ""`
- `avatarUrl`: first "real" (not matching `/static\.cdninstagram\.com\/rsrc/`) of
  `lp.avatarUrl, p.avatarUrl, feedAvatar, hp.avatarUrl`, else `""`
- `isVerified`: `!!(lp.isVerified || p.isVerified)`
- `followers`: `lp.followers || p.followers || hp.followers || zyla?.followers || alpha?.followers || public?.followers || 0`
- `following`: `lp.following ?? hp.following ?? (p.following || zyla?.following || alpha?.following || public?.following || 0)`
  (note `??` — explicit 0 from Looter/HTML is kept)
- `postsCount`: `lp.postsCount || hp.postsCount || p.postsCount || 0`
- `category`: `p.category || lp.category || ""`; `externalUrl`: `p.externalUrl || lp.externalUrl || ""`
- `username` and any other keys pass through from `p` via spread.

### 6.4 `profileCounts(raw)` (`profileCounts.ts`, used by Looter profile-only)

User object = `raw.data.user ?? raw.data.profile ?? raw.user ?? raw.profile ?? raw.data ?? raw`.
`followers` = first defined `countNumber` of `edge_followed_by, follower_count, followers_count, followers, followerCount`;
`following` = `edge_follow, following_count, followings_count, following, followingCount`;
`postsCount` = `edge_owner_to_timeline_media, media_count, post_count, postsCount, posts`.
`countNumber`: unwraps `{count}`, rounds finite ≥0 numbers, parses `"1,234"` / `"207K"` strings
(K/M/B), else `undefined` (missing ≠ 0 — preserved through spread into profile; JSON drops undefined).

---

## 7. Success response shape (frontend-critical)

### 7.1 Full payload (200)

```jsonc
{
  "username": "mrbeast",              // normalized requested username (not provider's casing)
  "profile": { /* §7.3 */ },
  "reels": [ /* items with isVideo=true, §7.2 */ ],
  "posts": [ /* items with isVideo=false */ ],
  "highlights": [],                   // always [] from every current path; item type {id,name,image}
  "profileOk": true, "reelsOk": true, "postsOk": true, "highlightsOk": true,  // always true on success
  "reelsHasMore": false, "reelsNextCursor": "",
  "postsHasMore": false, "postsNextCursor": ""
}
```

Field order varies by path (Zyla vs merged vs public/rapid/primary) — JSON object, order irrelevant.
Counts: Zyla path ≤60 items total; merged fallback ≤350; public second-wave ≤25 feed items;
lite cache responses trimmed to 15+15. Reels/posts split purely by `item.isVideo`.
Discover response: `{"accounts":[{"profile":…,"reels":[≤6],"posts":[≤6]}]}` (no username/flags).
Pagination response: §1.5 (no `profile`/`highlights`/`*Ok`).

Frontend type (`InstaScrapeResult`, instagramApi.ts:41–57): `username: string` required;
`profile?/reels?/posts?/highlights?/profileOk?/reelsOk?/postsOk?/highlightsOk?/postsNextCursor?/
postsHasMore?/reelsNextCursor?/reelsHasMore?/paginated?` optional. Frontend also strips a `_debug`
key if present — server never sends one (dead handling). It caches the payload in localStorage
(`ig_cache_v26:<scopeHash>:<username>:<type>`, soft TTL 30 min / hard 2 h) and in-memory 60 s —
client-side only, no server contract impact beyond §3.

### 7.2 Item shape (reels[] / posts[] elements)

```jsonc
{
  "id": "string",          // provider id or code fallback; stringified
  "code": "string",        // shortcode; dedupe/merge identity
  "caption": "string",     // "" if none
  "thumbnail": "string",   // URL or ""
  "videoUrl": "string",    // MP4 URL or "" (never .m3u8 from Zyla/Clips/Alpha/WIG; Rapid may pass m3u8 only if it's the sole candidate)
  "duration": 0,           // seconds, rounded int
  "views": 0, "likes": 0, "comments": 0, "shares": 0,
  "reposts": 0,            // present from Zyla/Clips/WIG/Alpha; ABSENT from Rapid/IG-public/Looter/legacy/w-ig-fudt normalizers
  "takenAt": 0,            // epoch MILLISECONDS, 0 if unknown
  "isVideo": true,
  "width": 0, "height": 0,
  "src": "reels"           // "reels"|"posts"; present from Zyla/Alpha items and merged items; may be absent on second-wave paths
}
```

Frontend `InstaReel` requires `id, code, caption, thumbnail, videoUrl, duration, views, likes,
comments, shares, takenAt` (all present from every normalizer), `reposts?` optional.
Extra keys (`isVideo, width, height, src`) are ignored by the typed frontend but persisted in
clones/cache — keep emitting them.

### 7.3 Profile shape

```jsonc
{
  "username": "string", "fullName": "string", "bio": "string", "avatarUrl": "string",
  "isVerified": false,
  "followers": 0, "following": 0, "postsCount": 0,
  "category": "string", "externalUrl": "string"
}
```

All 10 keys emitted by every profile builder (values may be `""`/`0`/`false`).
Exception: Looter-profile-only counts can be `undefined` (§6.4) but that profile is only used for
enrichment, never returned directly. No `isPrivate` field is ever emitted (discover check reads it
defensively). Frontend `InstaProfile` matches exactly (`externalUrl?/category?` optional there).

---

## 8. Notifications (Telegram admin)

### 8.1 LIVE SEARCH (in scraper)

Trigger: non-lite request that missed cache (memory+DB) and is about to live-build —
`broadcastSearchToAdmins(raw, traceId, {label: auth.label, keyMasked: auth.keyMasked})`,
fire-and-forget, **before** the build (fires even if build then fails). Not fired for:
cache hits, lite, discover, pagination, auth/validation failures.

Env: `TELEGRAM_BOT_TOKEN`; chat ids from `TELEGRAM_ADMIN_CHAT_ID_1`, `_2`, `_3`, plus
`TELEGRAM_CHAT_ID` split on `,` — trimmed, deduped, empties dropped (`getAdminChatIds`).
No token or no ids → silently skip. Send: `POST https://api.telegram.org/bot<token>/sendMessage`
per chat id, JSON `{chat_id: id, text: msg, parse_mode: "HTML", disable_web_page_preview: true}`,
`Promise.allSettled`, errors swallowed, scheduled via `EdgeRuntime.waitUntil` if available
(Node: just don't await / `setImmediate`; must not block or fail the response).

Counter: module-global `SEARCH_SEQ`, incremented per broadcast (per isolate/process — resets on
restart, not persisted, not shared across instances). Timestamp:
`new Date().toLocaleString("en-US", {weekday:"short", month:"short", day:"numeric", hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:true})`
(server local timezone; no tz specified).

Exact message (verbatim template; `𝗗𝗔𝗥𝗞𝗦𝗜𝗗𝗘𝗫` etc. are Unicode math-bold):

```
🛰️ <b>𝗗𝗔𝗥𝗞𝗦𝗜𝗗𝗘𝗫 • 𝗟𝗜𝗩𝗘 𝗦𝗘𝗔𝗥𝗖𝗛</b> 🛰️
━━━━━━━━━━━━━━━━━━━━
👤 <b>Searcher:</b> <code>{label || "Unknown"}</code>
🔑 <b>Access Key:</b> <code>{keyMasked || "—"}</code>
🔎 <b>Target:</b> <code>@{username}</code>
🆔 <b>Trace:</b> <code>{traceId}</code>
📊 <b>Search #</b> <code>{seq}</code>
⏱ <b>Time:</b> {ts}
━━━━━━━━━━━━━━━━━━━━
🚀 <b>DARKSIDEX • TO THE MOON</b> 🌙
```

Key masking: `maskKey` (§2) — first 4 + `••••` + last 4 (len>8). Label from key validator (§2).
No HTML-escaping of label/username (username is regex-constrained; label is server-controlled).

### 8.2 LOGIN (NOT in scraper — separate function, for completeness)

LOGIN alerts do not come from `instagram-scraper`. Frontend `sendTelegramAlert({action:"Login Success"})`
(`src/lib/auth.ts`) maps actions `{"Login Success":"LOGIN","Logout":"LOGOUT","Search":"SEARCH","Profile View":"PROFILE_VIEW"}`
(default `SEARCH`), fetches `https://ipapi.co/json/` (3 s) for ip/city/country, then
`POST {edge}/telegram` with headers `Content-Type: application/json`, `apikey: <publishable>`
(+ `Authorization: Bearer` if legacy JWT key) and body
`{action, username, key, device_fp, ip, location}` (8 s timeout, errors swallowed; only if session key exists).

`supabase/functions/telegram/index.ts`: validates `action ∈ {LOGIN,LOGOUT,SEARCH,PROFILE_VIEW}`,
non-empty `key`/`device_fp` else `400 {"error":"Invalid request"}`; verifies key+device via
`checkPrimaryDevice` (§2 server) else returns its `{error, code}` + status; strips `[<>&]` from
username/ip/location (key/device sent **unmasked**); same env vars as §8.1; missing config →
`500 {"error":"Telegram not configured"}`; success `200 {"ok":true,"sent_to":<n>}`; catch →
`500 {"error":"Server error"}`. CORS from `https://esm.sh/@supabase/supabase-js@2/cors`.
Exact message:

```
🔎 <b>{action}</b>
────────────────
🎯 <b>Target:</b> <code>{username || "-"}</code>
🔑 <b>Key:</b> <code>{KEY uppercased, unmasked}</code>
📍 <b>Location:</b> {location || "Unknown"}
🌐 <b>IP:</b> <code>{ip || "Unknown"}</code>
📱 <b>Device:</b> <code>{device_fp}</code>
⏱ <b>Time:</b> {new Date().toLocaleString()}
────────────────
Powered by DarkSideX 🚀
```

Send body: `{chat_id, text, parse_mode:"HTML"}` (no `disable_web_page_preview` here).
If the rebuild consolidates functions, this endpoint must keep existing at whatever URL
`getEdgeFunctionUrl("telegram")` resolves to, or frontend changes. (Out of scraper scope; flagged.)

### 8.3 Trace id

`newTraceId() = Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 8)`
(≤12 chars base36). Client generates identically (`newClientTraceId`) and sends `x-trace-id`;
server echoes client's or generates its own; returned on (almost) every response (§1.5 exception).

### 8.4 `_shared/public-bot-notifications.ts` — not used by scraper

`reportBotEvent` / `notificationText` (sale/new-user reporting for the **public sales bot**) is
**not imported** by instagram-scraper or ig-image-proxy. It needs DB RPCs
`record_public_bot_event`, `claim_public_bot_notifications`, `public_bot_totals` and tables
`public_bot_users`, `oxapay_orders`, `access_keys`, `public_bot_notifications`. Per workspace scope
rules the sales bot belongs to Larpfy Store, not this backend — **do not port into the scraper**.
Listed here only because it was in the reading list. `bounded-enrichment.ts` **is** used (§6.1).

---

## 9. `ig-image-proxy`

Endpoint (old): `GET {SUPABASE_URL}/functions/v1/ig-image-proxy?url=<encodeURIComponent(target)>`.
Frontend `proxyIgImage(url)` (instagramApi.ts:528): returns `""` for falsy; returns url unchanged if
already containing `/functions/v1/ig-image-proxy?url=` (idempotent) or if it doesn't match
`/cdninstagram\.com|fbcdn\.net|instagram\.com|socialhubapi\.com|clipssaver\.com/`;
else wraps with base `SUPABASE_URL || https://<VITE_SUPABASE_PROJECT_ID>.supabase.co`.

Handler (106 lines, no auth, no env vars):
1. `OPTIONS` → `200 "ok"` + CORS. (Other methods not rejected — any non-OPTIONS is processed as GET-like.)
2. Missing `url` param → `400 {"error":"Missing url"}`.
3. `new URL(target)` throws → `400 {"error":"Invalid url"}`.
4. Host allowlist: `parsed.hostname.endsWith(h)` for
   `["cdninstagram.com", "fbcdn.net", "instagram.com", "socialhubapi.com", "clipssaver.com"]`
   else `403 {"error":"Host not allowed"}`.
   ⚠️ `endsWith` without dot boundary: `evilcdninstagram.com` passes. Port as-is or tighten
   deliberately (tightening could break nothing legitimate; flagging).
   No scheme check (http allowed).
5. Upstream fetch `fetch(parsed.toString(), {headers})` — **no timeout**, redirects default-follow:
   `Referer: https://www.instagram.com/`,
   `User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36`,
   plus `Range: <client range header>` forwarded verbatim if present. No other client headers forwarded.
6. `!upstream.body || upstream.status >= 400` → `502 {"error":"Upstream fail","status":<upstream status>}`.
7. Content-Type: upstream `content-type` lowercased, passed through unless empty/`octet-stream`/`binary`,
   in which case inferred from pathname: `.mp4`→`video/mp4`, `.webm`→`video/webm`,
   `.mov`→`video/quicktime`, `.m3u8`→`application/vnd.apple.mpegurl`,
   `.jpg/.jpeg`→`image/jpeg`, `.png`→`image/png`, `.webp`→`image/webp`, else `application/octet-stream`.
   (`.mp4` test is `endsWith(".mp4") || includes(".mp4")` — effectively includes.)
8. Success: stream `upstream.body`, status = upstream status (200/206), headers:
   CORS (§10) + `Content-Type` (above), `Accept-Ranges: bytes`, `Content-Disposition: inline`,
   `Content-Length`/`Content-Range` copied if upstream sent them,
   `Cache-Control: public, max-age=600, s-maxage=1800, stale-while-revalidate=300`,
   `CDN-Cache-Control: public, max-age=1800, stale-while-revalidate=300`.
9. Any throw → `500 {"error": String(e)}`. All error bodies JSON + `Content-Type: application/json` + CORS.

---

## 10. Env vars + CORS

### 10.1 Env vars read by scraper / proxy

| Var | Used for | Required? |
|---|---|---|
| `ZYLALABS_API_KEY` | **Direct** Zyla auth `Bearer` (§4.2) | Yes for rebuild (primary) |
| `UDC_ZYLALABS_INSTAGRAM_MEDIA_API_KEY` | Lovable gateway connection key; its presence switches base URL + headers | No — leave unset in rebuild |
| `LOVABLE_API_KEY` | Gateway `Authorization: Bearer` | No — gateway only |
| `SUPABASE_URL` | DB cache REST base | Replace with SQLite; drop |
| `SUPABASE_SERVICE_ROLE_KEY` | DB cache REST auth | Drop with SQLite |
| `RAPIDAPI_KEY` / `RAPIDAPI_HOST` (default `instagram120.p.rapidapi.com`) | instagram120 fallback | Optional; absent → provider skipped |
| `RAPIDAPI_LOOTER_KEY` / `RAPIDAPI_LOOTER_HOST` (default `instagram-looter2.p.rapidapi.com`) | Looter profile enrichment | Optional; absent → skipped |
| `TELEGRAM_BOT_TOKEN` | Admin broadcasts (§8) | Optional; absent → no notifications |
| `TELEGRAM_ADMIN_CHAT_ID_1/2/3`, `TELEGRAM_CHAT_ID` (comma list) | Admin recipients | Optional |
| — | ig-image-proxy: none | — |

Hardcoded (not env): primary key server `https://xkgjifugwislpbczoduy.supabase.co/functions/v1/`,
all provider base URLs (§5.5), `IG_APP_ID = "936619743392459"`, Zyla API/endpoint ids (§4.1).
Frontend env (for reference): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

### 10.2 CORS

Scraper (all responses incl. errors; OPTIONS → `200 "ok"`):
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type, x-trace-id, x-access-key, x-device-fp
Access-Control-Allow-Methods: POST, OPTIONS
Access-Control-Expose-Headers: x-trace-id, x-cache, x-cache-age, x-duration-ms
```

Image proxy (all responses; OPTIONS → `200 "ok"`):
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Headers: authorization, x-client-info, apikey, content-type, range
Access-Control-Allow-Methods: GET, OPTIONS
Access-Control-Expose-Headers: content-type, content-length, content-range, accept-ranges
Cross-Origin-Resource-Policy: cross-origin
Timing-Allow-Origin: *
```

---

## 11. Ambiguities / decisions for rebuild owner

1. **Zyla fall-through already in source** (§5.6) — live differs; rebuild follows source.
2. **Zyla pagination cursor never emitted** on primary success (§1.5) — port bug or wire `zylaCursor()`?
3. **Key validation**: keep calling primary key server vs local SQLite (§2) — error `code` strings
   from `check-key-status` are not enumerable from scraper source (passed through verbatim).
4. **`ig_scrape_cache` schema** inferred from REST calls; no migration in repo (§3.1).
5. **Dead code** (port or drop, no behavior change): `PUBLIC_DISCOVER_USERNAMES`, `looterScrape`,
   SWR refresh block (`if (false && …)`), `server_misconfig` reason, header comment provider roles,
   `lite` branches inside `buildForUsername`, Zyla re-try promise when unconfigured, frontend
   `_debug`/`x-cache-stats`/`x-cache-heatmap` reads.
6. **Module globals** `SEARCH_SEQ`, `KEY_CACHE`, `CACHE`, `paginationDeadline`, `REFRESHING` are
   per-isolate in Deno; in a single Node process they become process-global (counter/cache shared
   across all requests — arguably more correct; deadline sharing is the only risky one, §5.1).
7. **Timeouts**: no overall handler timeout in code; worst-case fallback path can exceed the
   frontend's 150 s abort (ClipsSaver wrapper 140 s + second wave). Port timeouts as listed per provider.
8. **Known-dead fallbacks** (2026-12-11 checks): WIG `DEPLOYMENT_DISABLED`, Alpha erroring —
   they fail soft; keep for parity or drop to cut latency on Zyla-miss searches (decision).
9. Image-proxy host check `endsWith` weakness (§9) and missing upstream timeout — port or harden.
