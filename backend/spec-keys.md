# Access-Key Functions — Exact API Contract Spec

Scope: `check-key-status`, `logout-device`, `claim-key-by-phone`, `tg-get-key`, plus shared
`access-key-format.ts`, `key-authority.ts`, `legacy-license-response.ts`, `legacy-plan-terms.ts`,
`deployment-config.ts`. Frontend call sites grepped in `~/workspace/instagram-fix-src/src/`.
RPC bodies were additionally read from `drizzle/migrations/0011_atomic_access_device_check.sql` and
`0012_atomic_logout_device.sql` (the functions only call them; without these the success/error shapes
are unknowable — flagged where relevant). Table column types from `src/integrations/supabase/types.ts`.

All quoted error strings are verbatim. Nothing below is invented; ambiguities are flagged ⚠️.

---

## 0. Common to all four functions

### CORS (identical literal in all 4 files)
```ts
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
```
- `OPTIONS` → `200`, body plain text `ok`, headers = corsHeaders only (no `Content-Type` set explicitly).
- All JSON responses: corsHeaders + `"Content-Type": "application/json"`, **except** two cases noted
  per-function (logout missing-env 503 has corsHeaders only; proxy-failure 503 in key-authority has
  no headers at all — but the caller re-wraps proxied responses with corsHeaders + JSON content type,
  so on the wire it still gets them; see §0.1).
- No `Access-Control-Allow-Credentials`, no `Vary`, no max-age.

### Request headers read
**None of the four functions reads any request header.** No `authorization`, `apikey`, `x-access-key`,
`x-device-fp`, etc. is inspected server-side (the frontend sends `apikey` — see §6 — but the functions
ignore it; in Supabase the gateway consumed it). The new local backend must therefore **accept and
ignore** `Content-Type: application/json` and `apikey: <anything>` (and any `authorization` /
`x-client-info`) without rejecting. Auth is purely body-based (key + device fingerprint / Telegram initData).

### 0.1 Primary-key-server proxying (IMPORTANT — decide whether to keep)
There are two Supabase deployments; one is authoritative:
`PRIMARY_KEY_SERVER = 'https://xkgjifugwislpbczoduy.supabase.co/functions/v1/'` (key-authority.ts).

- `logout-device`, `claim-key-by-phone`, `tg-get-key` use `proxyPrimaryKeyRequest(name, raw, isPrimary)`:
  - `isPrimaryKeyServer(url)`: `new URL(url).origin === new URL(PRIMARY_KEY_SERVER).origin`, `false` on parse error.
  - If primary → returns `null` → local logic runs.
  - If not primary → `POST PRIMARY_KEY_SERVER + name`, header `Content-Type: application/json` only
    (no apikey/authorization forwarded), body = **raw request body verbatim**, `AbortSignal.timeout(10000)`.
    The upstream response (any status, including 5xx) is returned as-is: same status, same body text,
    re-wrapped with corsHeaders + `Content-Type: application/json`.
  - If the fetch throws (network/timeout) → synthetic response, status `503`, body:
    `{"valid":false,"found":false,"ok":false,"code":"verification_unavailable","error":"Verification temporarily unavailable. Please try again."}`
    (note: carries all three of `valid`/`found`/`ok` so any of the three callers parses it).
- `check-key-status` has its **own inline copy** (`forwardToPrimary`) with **different failure semantics**:
  - Primary detection: `Deno.env.get("SUPABASE_URL")?.includes("xkgjifugwislpbczoduy")` (substring, not origin).
  - If primary → no forwarding, local logic.
  - If not primary: forward raw body, 10s timeout. If forward fails (`null`) **or upstream status ≥ 500** →
    `503 {"valid":false,"code":"verification_unavailable","error":"Verification temporarily unavailable."}`
    (never falls back to local DB). If upstream status < 500 → pass through status + body verbatim.
- ⚠️ For the local rebuild: if the new Node service **is** the authoritative key server, all of this
  proxying should be dropped (treat self as primary). If it must coexist with the existing primary,
  replicate exactly, including the check-key-status vs others asymmetry.

### Env vars (complete list across the 9 files)
| Var | Used by | Notes |
|---|---|---|
| `SUPABASE_URL` | all 4 | primary-detection + DB client |
| `SUPABASE_SERVICE_ROLE_KEY` | all 4 | DB client (service role, bypasses RLS) |
| `TELEGRAM_BOT_TOKEN` | tg-get-key only | initData HMAC validation |
No other `Deno.env.get` in these files. Shared files read no env vars themselves
(`deployment-config.ts` takes `backendUrl`/`configured` as parameters — see §5.4).

### Notifications
**None of the four functions sends any notification** (no Telegram, email, webhook). Telegram alerts
(LOGIN/LOGOUT/SEARCH) are sent by the frontend to a separate `telegram` function (see §6.5), not here.

---

## 1. `check-key-status`

### Request
- Method: `POST` (⚠️ no explicit method check — any non-`OPTIONS` method is processed as a POST;
  contrast logout/claim which 405. Replicate or consciously tighten).
- Headers read: none.
- Body: JSON object, read as raw text first (for proxying), then `JSON.parse(raw || "{}")`.
  Invalid JSON → throws → 500 `Server error` (see below).
  | Field | Type | Required | Normalization |
  |---|---|---|---|
  | `key` | string (coerced `String(key \|\| "")`) | yes | `.trim().toUpperCase()` |
  | `deviceFingerprint` | string (coerced `String(deviceFingerprint \|\| "")`) | yes | `.trim()`; must be non-empty and `length <= 128` |
  Extra fields ignored. Note camelCase `deviceFingerprint` here vs `device_fp` elsewhere.

### Validation order & responses
1. `OPTIONS` → 200 `ok`.
2. Proxy step (§0.1): non-primary + (forward fail or upstream ≥500) →
   `503 {"valid":false,"code":"verification_unavailable","error":"Verification temporarily unavailable."}`;
   non-primary + upstream <500 → passthrough.
3. Key format: `isInstagramAccessKey(normalizedKey)` false →
   `400 {"valid":false,"error":"Missing key"}` (no `code` field; same response for missing *and* malformed).
4. Fingerprint empty or >128 chars →
   `400 {"valid":false,"error":"Device verification required."}` (no `code`).
5. `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` missing →
   `503 {"valid":false,"error":"Verification temporarily unavailable"}` ⚠️ note: **no trailing period, no `code`** — differs from other 503s.
6. DB lookup error → `503 {"valid":false,"code":"verification_unavailable","error":"Verification temporarily unavailable."}`
7. Key **not found** locally → legacy migration path (§1.1).
8. Key found, `expires_at` non-null and `<= now` →
   `403 {"valid":false,"code":"expired","error":"This key has expired."}`
9. Key found, `active` false →
   `403 {"valid":false,"code":"deactivated","error":"This key has been deactivated."}`
   (⚠️ RPC in step 11 uses different wording `"This key has been revoked."` for the same condition —
   unreachable via this path since step 9 catches it first, but reachable if state changes between
   the select and the RPC.)
10. Legacy recheck if `row.legacy` and last check >15 min ago (§1.2).
11. Atomic bind via RPC `validate_and_bind_access_key(p_key, p_device_fp)`:
    - RPC error or null data → `503 {"valid":false,"code":"verification_unavailable","error":"Verification temporarily unavailable."}`
    - Otherwise the RPC's JSON is returned verbatim, status `200` if `data.valid` else `403`.
      RPC return shapes (from migration 0011):
      - Success: `{"valid":true,"label":<string|null>,"expires_at":<timestamptz|null>,"max_devices":<int>}`
      - `{"valid":false,"code":"device_required","error":"Device verification required."}` (fp empty/>128 — normally pre-caught by step 4)
      - `{"valid":false,"code":"invalid_key","error":"Invalid access key."}` (row vanished)
      - `{"valid":false,"code":"expired","error":"This key has expired."}`
      - `{"valid":false,"code":"deactivated","error":"This key has been revoked."}`
      - `{"valid":false,"code":"device_limit","error":"Device limit reached. Log out on another device first."}`
12. Any uncaught exception → `500 {"valid":false,"error":"Server error"}` (no `code`).

### 1.1 Legacy migration (key not in local DB)
Calls previous backend: `POST https://phtlqnljsnwzzqcnmnoz.supabase.co/functions/v1/check-key-status`,
headers `Content-Type: application/json` only, body `{"key":<normalizedKey>,"deviceFingerprint":<fp>}`,
8s timeout (`AbortSignal.timeout(8000)`). Response interpreted by `legacyLicenseResponse` (§5.2).
Fetch throw → `{status:"unknown", expiresAt:null}`.

| Legacy status | Response |
|---|---|
| `device_limit` | `403 {"valid":false,"code":"device_limit","error":"Device limit reached. Log out on another device first."}` |
| `valid` | Import + bind (below) |
| `expired` | `403 {"valid":false,"code":"expired","error":"This key has expired."}` |
| `deactivated` | `403 {"valid":false,"code":"deactivated","error":"This key has been deactivated."}` |
| `invalid` | `404 {"valid":false,"code":"invalid_key","error":"Invalid access key."}` |
| `unknown` | `503 {"valid":false,"code":"verification_unavailable","error":"Verification temporarily unavailable."}` |

On `valid`: upsert into `access_keys` (`onConflict:"key"`, `ignoreDuplicates:true`):
```json
{ "key": normalizedKey, "label": lj.label || "Migrated", "active": true,
  "expires_at": lj.expiresAt, "max_devices": Math.max(1, lj.maxDevices || 1),
  "device_fingerprints": [], "last_seen_at": nowIso, "legacy": true, "legacy_checked_at": nowIso }
```
Import error → 503 verification_unavailable (as step 6). Then RPC bind as step 11
(200/403 by `data.valid`; RPC error/null → 503). ⚠️ Because `ignoreDuplicates`, a race where the row
was created concurrently keeps the existing row; bind still proceeds.

### 1.2 Legacy recheck (existing row with `legacy=true`)
Only if `legacy_checked_at` is null or older than `15 * 60 * 1000` ms. Calls legacy backend with
fp = caller's fp if already in `device_fingerprints`, else `device_fingerprints[0] || callerFp`
(so a new device doesn't consume a legacy slot during recheck).
- `expired`/`deactivated`: update row `{active:false, legacy_checked_at:nowIso, updated_at:nowIso,
  expires_at: expired ? (lj.expiresAt || nowIso) : row.expires_at}` (by `id`; update result **not checked**),
  then `403 {"valid":false,"code":"expired"|"deactivated","error":"This key has expired."|"This key has been deactivated."}`
- `invalid`: `404 {"valid":false,"code":"invalid_key","error":"The original key is no longer valid."}`
  (⚠️ different error string from §1.1 invalid; row **not** deactivated).
- `valid`/`device_limit` (any non-`unknown` not handled above): patch row
  `{legacy_checked_at:nowIso}` plus `expires_at` if `lj.expiresAt` truthy, plus `max_devices` if
  `lj.maxDevices` truthy (also applied to in-memory `row.max_devices`, though unused afterwards).
  Update result not checked. Then falls through to RPC bind. ⚠️ So legacy `device_limit` on recheck
  does **not** block; the local RPC slot check decides.
- `unknown`: no patch, falls through to RPC bind (temporary legacy failure ≠ revocation).

### 1.3 DB access
- `access_keys` SELECT columns: `id, active, expires_at, device_fingerprints, max_devices, label,
  last_seen_at, legacy, legacy_checked_at` WHERE `key = normalizedKey`, `maybeSingle`.
- `access_keys` UPSERT (legacy import, §1.1), UPDATE by `id` (§1.2).
- RPC `validate_and_bind_access_key(p_key text, p_device_fp text) → jsonb`, SECURITY DEFINER,
  service_role only. Logic (migration 0011), all under `SELECT ... FOR UPDATE` row lock:
  1. fp empty after trim or length >128 → `device_required` (above). ⚠️ RPC checks `length(p_device_fp)`
     untrimmed for >128 but emptiness trimmed; caller already trimmed.
  2. Row not found (`key = upper(trim(p_key))`) → `invalid_key`.
  3. `expires_at <= now()` → `expired`. 4. `NOT active` → `deactivated`/"revoked" wording.
  5. `fps = coalesce(device_fingerprints, [])`. If fp not in fps:
     - if `cardinality(fps) >= greatest(coalesce(max_devices,1),1)` → `device_limit` (no eviction, no slot increase);
     - else append fp, set `last_seen_at=now()`, `updated_at=now()`.
  6. If fp already bound and (`last_seen_at` null or < now−10min): update `last_seen_at=now()` only
     (⚠️ `updated_at` not touched in this branch).
  7. Return success shape above (`label`/`expires_at`/`max_devices` as stored, may be null except max_devices typed non-null).

---

## 2. `logout-device`

### Request
- `OPTIONS` → 200 `ok`. Non-`POST` → `405`, body plain text `Method not allowed`, corsHeaders only.
- Headers read: none.
- Body: raw text → proxy step first (§0.1; any upstream status passed through, fetch throw → the
  synthetic 503 with valid/found/ok). Then `JSON.parse` in try/catch — invalid JSON → body `{}` (→ 400 below).
  | Field | Type | Required | Normalization |
  |---|---|---|---|
  | `device_fp` | string coerced | yes | `.trim()` (no length limit here) |
  | `key` | string coerced | yes | `.trim().toUpperCase()` (⚠️ no format validation) |

### Responses
- Missing/empty either → `400 {"ok":false,"error":"key and device_fp required"}` (no `code`).
- `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` missing →
  `503 {"ok":false,"code":"verification_unavailable"}` (no `error`; ⚠️ headers = corsHeaders only,
  **no Content-Type: application/json**).
- RPC `logout_access_key_device(p_key, p_device_fp)`:
  - RPC error or null data → `503 {"ok":false,"code":"verification_unavailable","error":"Logout temporarily unavailable."}`
  - Else RPC JSON verbatim, status `200` if `data.ok` else `401`.
    RPC shapes (migration 0012, row lock `FOR UPDATE`):
    - Success: `{"ok":true}` — side effect: `device_fingerprints = array_remove(..., fp)`,
      `last_seen_at = NULL`, `updated_at = now()`.
    - Failure: `{"ok":false,"code":"device_not_bound","error":"Device is not signed in with this key."}`
      when **any** of: key row not found, `NOT active`, fp empty, fp not in `device_fingerprints`.
      (All collapsed into one response — no distinction, no expiry check.)
- Uncaught exception → `500 {"ok":false,"error":String(e)}` ⚠️ leaks exception text; also `console.error("logout-device error", e)`.

### DB
Only the RPC; no direct table access in the function. RPC touches `access_keys`
(`key, active, device_fingerprints, last_seen_at, updated_at, id`).

---

## 3. `claim-key-by-phone`

⚠️ Despite the name, **phone/email lookup was removed** (comment: "they allowed unauthenticated key
theft"). `normalizePhone()` is defined but **never called** — dead code; do not implement phone claim.
Only device-fingerprint matching remains.

### Request
- `OPTIONS` → 200 `ok`. Non-`POST` → `405` plain text `Method not allowed`, corsHeaders only.
- Headers read: none.
- Body: raw → proxy step (§0.1) → `JSON.parse(raw || '{}')` **without** try/catch
  (invalid JSON → 500 below).
  | Field | Type | Required | Normalization |
  |---|---|---|---|
  | `device_fp` | string coerced | yes | `.trim()` |
  | `created_after` | string coerced | no | `.trim()`; if non-empty and `Date.parse` valid → re-serialized `new Date(...).toISOString()`; if invalid → treated as absent (`""`) |

### Responses
- `device_fp` empty → `400 {"found":false,"error":"device_fp required"}`.
- Found (either path) → `200 {"found":true,"key":<key>,"expires_at":<string|null>}` (no `label`).
- Not found → `200 {"found":false}` (no `error`).
- Uncaught exception → `500 {"found":false,"error":String(e)}` + `console.error("claim-key-by-phone error", e)`.
  ⚠️ Missing env vars: `createClient(Deno.env.get(...)!, ...)` with non-null assertion — no graceful
  503; behavior depends on supabase-js throwing → caught → 500 above.

### Logic / DB (read-only; no writes)
`isUsableKey(row)`: `active` truthy AND (`expires_at` null OR `expires_at > now`).

Path A — direct device match:
```sql
SELECT key, expires_at, active, device_fingerprints, created_at FROM access_keys
WHERE device_fingerprints @> ARRAY[deviceFp]   -- .contains
  AND active = true
  AND (expires_at > nowIso OR expires_at IS NULL)
  [AND created_at >= createdAfterIso]          -- only if created_after valid
ORDER BY created_at DESC LIMIT 1
```
If row and `isUsableKey` → found response. (Query error ignored — `data` just null → falls to Path B.)

Path B — webhook-notes fallback:
```sql
SELECT generated_key, payment_id, raw, created_at FROM webhook_logs
WHERE created_at >= (createdAfterIso OR now-24h)
  AND status IN ('success_no_chat','success')
  AND generated_key IS NOT NULL
ORDER BY created_at DESC LIMIT 200
```
For each log in order: `notes = raw?.payload?.payment?.entity?.notes || raw?.payload?.order?.entity?.notes || {}`;
if `String(notes.device_fp || "").trim() === deviceFp`, then:
```sql
SELECT key, expires_at, active FROM access_keys WHERE razorpay_payment_id = log.payment_id  -- maybeSingle
```
If usable → found response (key from `access_keys`, not `generated_key`). ⚠️ If that key is
unusable/missing, scanning **continues** to older logs. Exhausted → `{"found":false}`.

---

## 4. `tg-get-key`

### Request
- `OPTIONS` → 200 `ok`. ⚠️ No method check (any non-OPTIONS processed).
- Headers read: none.
- Body: raw → proxy step (§0.1) → `JSON.parse(raw || '{}')` without try/catch (invalid JSON → 500).
  | Field | Type | Required | Notes |
  |---|---|---|---|
  | `init_data` | string coerced | yes | Telegram WebApp `initData` query string, `.trim()` |

### Telegram initData verification (exact algorithm)
1. `params = new URLSearchParams(initData)`; `hash = params.get("hash")`;
   `authDate = Number(params.get("auth_date") || "0")`. Missing hash or authDate 0/NaN → invalid.
2. Age: `Date.now()/1000 - authDate > 86400` (24h) → invalid. ⚠️ Future auth_date not rejected.
3. Delete `hash`; sort remaining entries by key (`localeCompare`); data-check-string = `k=v` joined by `"\n"`.
4. `secretKey = HMAC-SHA256(key="WebAppData", msg=botToken)`;
   `computed = HMAC-SHA256(key=secretKey, msg=dataCheckString)`; hex-compare to `hash`
   (⚠️ plain `!==` string compare, not constant-time; hash must be lowercase hex to match).
5. `user` param JSON-parsed; `userId = String(user?.id || "")`. Missing user / parse error → invalid.
   ⚠️ `userId` could be `""` with `ok:true` if id missing — caller then rejects on `!verified.userId`.

### Responses
- `init_data` empty **or** `TELEGRAM_BOT_TOKEN` unset/empty →
  `400 {"found":false,"error":"Missing Telegram initData"}` (same for both causes).
- Verification fails or empty userId → `401 {"found":false,"error":"Invalid Telegram signature"}`.
- DB query error → `500 {"found":false,"error":<error.message>}` + `console.error("query error", error)`.
- No matching key → `200 {"found":false}`.
- Found → `200 {"found":true,"key":<key>,"expires_at":<string|null>,"label":<string|null>}`.
- Uncaught exception → `500 {"found":false,"error":String(e)}`.
  Missing `SUPABASE_URL`/service key: non-null-asserted `createClient` → likely throw → 500 (no graceful 503).

### DB (read-only)
```sql
SELECT key, label, expires_at, active FROM access_keys
WHERE telegram_chat_id = <userId as string> AND active = true
  AND (expires_at > nowIso OR expires_at IS NULL)
ORDER BY created_at DESC LIMIT 1
```
Note: newest usable key wins; expired/inactive keys are invisible (→ `found:false`, no expired signal).

---

## 5. Shared modules

### 5.1 `access-key-format.ts` — key format
```ts
/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/
```
Three groups of 4, charset `A-Z0-9` (uppercase only — callers uppercase first), hyphen-separated,
total length 14. Comment: "Admin and paid issuers both use four-character alphanumeric groups."
⚠️ **No key generation in any of these files** — only validation. Generation (charset sampling,
excluded characters, collision handling) lives in issuer functions outside this scope; the format
above is the only contract visible here. Frontend duplicates the check via importing this same file.

### 5.2 `legacy-license-response.ts` — legacy response classifier
`legacyLicenseResponse(status, data) → {status, label?, expiresAt, maxDevices?}` where
status ∈ `valid|device_limit|expired|deactivated|invalid|unknown`. Rules in order:
1. `status >= 500 || status === 429` → `unknown`.
2. `code = lower(data.code||"")`, `msg = lower(data.error||"")`. If code ∉
   {expired, deactivated, invalid_key, device_limit, device_limit_reached} AND
   `/\b(jwt|token|authorization|credential|api)\b/` matches msg → `unknown`
   (expired gateway JWT ≠ expired license).
3. Expiry: `hasExpiry` = own-property `expires_at` or `expiresAt`; `rawExpiry = data.expires_at ?? data.expiresAt ?? null`.
   If rawExpiry non-null and (not string or unparseable date) → `unknown`.
4. `maxRaw = Number(data.max_devices ?? data.maxDevices ?? 0)`;
   `maxDevices` kept only if safe integer > 0, else `undefined`.
   `label` kept only if string. `base = {expiresAt: rawExpiry, label, maxDevices}`.
5. `2xx && data.valid === true` → `valid` **only if hasExpiry**, else `unknown`
   (⚠️ a legacy success without an expiry field — even lifetime `expires_at:null` must be present as a key).
6. If `data.valid !== false && !code` → `unknown`.
7. `code ∈ {device_limit, device_limit_reached}` OR `/device/` in msg → `device_limit`.
8. `code === expired` OR `/expired/` in msg → `expired`.
9. `code === deactivated` OR `/deactivat|revok/` in msg → `deactivated`.
10. `code === invalid_key` OR (`status === 404` AND `/invalid/` in msg) → `invalid`.
11. Else `unknown`. (Note ordering: device beats expired beats deactivated beats invalid;
    message-regex matches apply even with unrelated/absent code, subject to rule 6.)

### 5.3 `legacy-plan-terms.ts` — plan pricing/terms (not used by the 4 functions; used by payment issuers)
`LEGACY_DAYS` (rupees → days): 50→1, 100→1, 149→1, 199→1, 500→7, 599→7, 999→7,
1000→30, 1199→30, 2999→30, 3499→null (lifetime), 5999→null (lifetime).
- `legacyPlanFromAmount(amountPaise)`: null unless safe integer >0 and `% 100 === 0` and rupees in table.
  Returns `{days, label}`; label: lifetime→`"Lifetime"`, 1d→`"1 Day"` (₹50→`"1 Day (Test)"`),
  7d→`"Weekly"`, 30d→`"Monthly"`.
- `legacySourcePlanMatchesAmount(planId, amountPaise)`: planId map `'1'→1,'7'→7,'30'→30,'lifetime'→null`;
  true iff amount's plan days equal planId's days.
- `purchasedExpiry(days, now)`: `days===null ? null : new Date(now + days*86400000).toISOString()`.
- `requestedDeviceLimit(input='1')`: `/^\d+$/` and safe integer ≥1 → number, else null. (No upper bound.)

### 5.4 `deployment-config.ts`
`paymentCallbackUrl(backendUrl, configured?)`: `configured || backendUrl.replace(/\/$/,'') + '/functions/v1/oxapay-callback'`;
throws `Error('Secure payment callback URL required')` unless https and no username/password.
Not used by the 4 key functions. ⚠️ Note the `/functions/v1/` path segment is baked in — if the local
backend changes route shape, payment callbacks and frontend base URL must change consistently.

### 5.5 `key-authority.ts` extras
- `checkPrimaryDevice(key, fp)` — used by other functions (scraper/upload), not these 4, but defines
  how check-key-status responses are consumed server-side:
  - empty key/fp → `{ok:false,status:401,code:'missing_credentials',error:'Login required.'}` (no HTTP call)
  - POSTs `{key, deviceFingerprint:fp}` to primary check-key-status, 10s timeout.
  - `response.ok && data.valid===true` → `{ok:true, label: data.label||'User', expiresAt: data.expires_at ? Date.parse(...) : Infinity}`
  - `status>=500 || status===429 || !data.code || response.ok` (i.e. 2xx-but-not-valid, or codeless
    failure) → `{ok:false,status:503,code:'verification_unavailable',error:'Verification temporarily unavailable. Please try again.'}`
  - else → `{ok:false,status:response.status,code:String(data.code),error:String(data.error||'Access verification failed.')}`
  - fetch throw → same 503 verification_unavailable object.
  ⚠️ Implication: definitive rejections **must** carry a `code` and non-2xx/non-5xx status, or
  downstream functions treat them as temporary unavailability.

---

## 6. Frontend call sites (exact requests sent / fields read)

Base URL everywhere: `` `${VITE_SUPABASE_URL}/functions/v1/<name>` ``. No `supabase.functions.invoke`
anywhere in `src/`. Every call sends headers `Content-Type: application/json` and
`apikey: VITE_SUPABASE_PUBLISHABLE_KEY`. No `authorization` header, no `x-access-key`/`x-device-fp`
on these four (those headers exist only for `instagram-scraper`/`upload-media`).

### 6.1 check-key-status — 4 callers, all `POST {key, deviceFingerprint}`
- `src/lib/auth.ts validateAndLogin` (timeout 15000ms): key pre-validated client-side with same regex
  (failure → local error `"Please enter your access key."`, no HTTP call). Reads `data.valid`,
  `data.error` (fallback `"Login failed. Please try again."`); non-JSON body → `result.json()` throws
  → `"Server error. Please try again."`. Success requires `result.ok && data.valid === true`.
- `src/lib/auth.ts validateStoredSession` / `revalidateStoredSession` (10000ms): read `valid`, and
  `shouldEndKeySession(status, data)` = status ∈ {400,401,403,404} && `valid===false` &&
  `code ∈ {invalid_key, deactivated, expired}` → only then clear session. Everything else
  (device_limit, verification_unavailable, 5xx, network) keeps the session.
- `src/components/KeyGuard.tsx` (15000ms, every 60s + on visibility + forced at mount): reads
  `valid`, `expires_at` (schedules a recheck at expiry+1s if within `2**31-1` ms), `code` via
  shouldEndKeySession as above.
- Device fingerprint (`getDeviceFingerprint`): persisted id `DX-` + ≥8-char base36 uppercase hash
  (localStorage `darksidex_device_id` + 10-year cookie), generated from UA/language/screen/etc.
  Typically ~11 chars, well under the 128 cap.

### 6.2 logout-device — `src/lib/auth.ts logoutCurrentDevice`
`POST {device_fp, key}` (note field order/names), timeout 8000ms. **Response body/status never read**;
local session cleared in `finally` regardless. So logout response shape is contract-irrelevant to
the current frontend (keep anyway for other clients).

### 6.3 claim-key-by-phone — `src/components/PaymentModal.tsx`
Polls while on pay step: first after 2s, then every 3s, max 100 attempts.
`POST {device_fp: fp, created_after: paymentStartedRef.current}` where created_after is an ISO string
set when plan selected (may be `""` if unset — server treats invalid/empty as absent).
Reads: `!res.ok` → throw `data?.error || 'Key verification temporarily unavailable. Do not pay again.'`
(shown, polling continues); `data.found && data.key` → `validateAndLogin(data.key)`.
`expires_at` in response is **not read** by frontend.

### 6.4 tg-get-key — `src/pages/PaymentPage.tsx checkMyKey`
`POST {init_data: window.Telegram.WebApp.initData}`. Reads: `!res.ok` → throw
`data?.error || 'Key verification temporarily unavailable. Do not pay again.'` (but catch shows generic
`"Network issue. Thodi der baad try karo."`); `data.found && data.key` → `validateAndLogin(data.key)`;
else "not found" UI. `expires_at`/`label` not read.

### 6.5 Related (out of scope, for context)
Frontend separately POSTs `{action, username, key, device_fp, ip, location}` to `functions/v1/telegram`
for LOGIN/LOGOUT alerts (`sendTelegramAlert`). Not part of these 4 functions.

---

## 7. Inferred schema (SQLite mapping notes)

### `access_keys` (from types.ts Row; ⚠️ defaults/constraints not in these files)
| Column | Postgres type (inferred) | Null | Used here |
|---|---|---|---|
| `id` | uuid/string PK | no | updates by id |
| `key` | text, unique (upsert onConflict) | no | lookup, format §5.1 |
| `label` | text | yes | returned on valid / tg-get-key |
| `active` | boolean | no | deactivation flag |
| `expires_at` | timestamptz | yes (null = lifetime) | expiry checks `<= now` / `> now` |
| `max_devices` | integer | no | slot limit, effective `greatest(coalesce(max_devices,1),1)` |
| `device_fingerprints` | text[] | yes (treated as []) | bound devices; contains-check in claim |
| `last_seen_at` | timestamptz | yes | set on bind/import; throttled 10-min refresh; NULLed on logout |
| `legacy` | boolean | no | migrated-from-old-backend flag |
| `legacy_checked_at` | timestamptz | yes | 15-min recheck throttle |
| `razorpay_payment_id` | text | yes | claim Path B join |
| `telegram_chat_id` | text | yes | tg-get-key lookup (string compare) |
| `created_at` | timestamptz | no | ordering / created_after filter |
| `updated_at` | timestamptz | no | set on bind-new-device, logout, legacy deactivation (not on last_seen refresh or legacy patch) |

SQLite: `device_fingerprints` → JSON text array (contains = json_each / LIKE with care);
booleans → 0/1; timestamps → ISO-8601 UTC text (lexicographic compare works if uniformly `...Z`
with same precision — ⚠️ Postgres returns `+00:00` style via PostgREST; frontend only does
`new Date(expires_at)`, so any ISO format parses; keep `toISOString()` `Z` format).
Row-lock semantics (`FOR UPDATE`) → wrap bind/logout in a transaction (`BEGIN IMMEDIATE`) to preserve
atomic slot claim/release.

### `webhook_logs` (read-only here)
Columns used: `generated_key` (text|null), `payment_id` (text|null), `raw` (jsonb|null),
`created_at` (timestamptz), `status` (text; values seen: `"success"`, `"success_no_chat"`).
Full Row also has `id, amount_paise, error, expires_at, plan_label, rupees, telegram_chat_id, telegram_sent`.
`raw` shape relied on: `raw.payload.payment.entity.notes.device_fp` or
`raw.payload.order.entity.notes.device_fp` (Razorpay webhook shape).

---

## 8. Ambiguities / decisions for the rebuild
1. Proxy-to-primary (§0.1): drop if local service is authoritative; otherwise replicate asymmetry.
2. Legacy backend (`phtlqnljsnwzzqcnmnoz...`) migration/recheck: keep only if old keys must still work;
   it is an external dependency with 8s timeout on the login path for unknown/legacy keys.
3. Method enforcement inconsistent: logout/claim 405 on non-POST; check-key-status/tg-get-key accept any method.
4. Error-string inconsistencies to preserve verbatim if byte-exact: `"Verification temporarily unavailable"`
   (no period, check-key-status missing-env) vs `"...unavailable."` vs `"...unavailable. Please try again."`
   (proxy/checkPrimaryDevice); deactivated = `"This key has been deactivated."` (function) vs
   `"This key has been revoked."` (RPC); invalid legacy = `"Invalid access key."` vs
   `"The original key is no longer valid."`.
5. `String(e)` exception leakage in logout/claim/tg 500s; check-key-status hides as `"Server error"`.
6. No rate limiting, no request-size limit, no auth header check in any of the four.
7. Key generation not present here — issuer functions must be specced separately for charset sampling.
8. `normalizePhone` dead code in claim-key-by-phone; phone claim intentionally removed (security).
9. tg-get-key: future `auth_date` accepted; non-constant-time hash compare.
10. check-key-status success body comes solely from RPC: `{valid,label,expires_at,max_devices}` —
    no `key`/`code`/`error` fields on success; failure bodies from function layer have no
    `label`/`expires_at`/`max_devices`.
