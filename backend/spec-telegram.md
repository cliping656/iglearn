# Telegram admin bot webhook — exact behavior spec

Source analyzed (read-only):

- `~/workspace/instagram-fix-src/supabase/functions/telegram-webhook/index.ts` (696 lines)
- `~/workspace/instagram-fix-src/supabase/functions/_shared/telegram-security.ts`
- `~/workspace/instagram-fix-src/supabase/functions/_shared/public-bot-notifications.ts`
- `~/workspace/instagram-fix-src/supabase/functions/_shared/access-key-format.ts`
- `~/workspace/instagram-fix-src/supabase/functions/_shared/key-authority.ts`
- `~/workspace/instagram-fix-src/supabase/functions/_shared/public-broadcast.ts`
- `~/workspace/instagram-fix-src/supabase/functions/_shared/deployment-config.ts`
- Additional imports actually used by `telegram-webhook/index.ts`:
  - `~/workspace/instagram-fix-src/supabase/functions/_shared/legacy-plan-terms.ts` (`requestedDeviceLimit`)
  - `~/workspace/instagram-fix-src/supabase/functions/_shared/public-bot-menu.ts` (`accessIsUsable`, `accessFailureReason`)

Important scope note: of the requested `_shared` files, `telegram-webhook/index.ts` imports only `telegram-security.ts` (plus `legacy-plan-terms.ts` and `public-bot-menu.ts`). It does **not** import `public-bot-notifications.ts`, `access-key-format.ts`, `key-authority.ts`, `public-broadcast.ts`, or `deployment-config.ts`. Those five are summarized in Appendix A so their behavior is not mistakenly attributed to this webhook. In particular, the broadcast implementation inside `telegram-webhook/index.ts` differs from `_shared/public-broadcast.ts`.

All reply texts below are quoted verbatim from the source, including emoji, HTML tags, and line breaks. `${...}` marks runtime interpolation. Unless stated otherwise, Telegram messages are sent with:

```http
POST https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/sendMessage
Content-Type: application/json
```

No command in this webhook sends inline keyboards/buttons, reply keyboards, photos, documents, or callback answers.

---

## 1. Webhook auth and HTTP method handling

Order of checks in `Deno.serve`:

1. `OPTIONS` request:
   - Returns body `ok`.
   - Status defaults to `200`.
   - Includes `corsHeaders` from `npm:@supabase/supabase-js@2/cors`.
   - No auth check.
2. Any non-`POST`, non-`OPTIONS` method:
   - Returns status `405`.
   - Body exactly: `POST required`
   - Includes `corsHeaders`.
   - No auth check.
3. `POST` request:
   - Reads bot token from env var `TELEGRAM_BOT_TOKEN`; missing becomes `''`.
   - Computes expected secret via `adminWebhookSecret(botToken, Deno.env.get('TELEGRAM_WEBHOOK_SECRET'))`:
     - If env var `TELEGRAM_WEBHOOK_SECRET` is truthy, expected secret is that value verbatim.
     - Else if `TELEGRAM_BOT_TOKEN` is non-empty, expected secret is lowercase hex SHA-256 of the exact string:
       ```text
       admin-telegram-webhook:<TELEGRAM_BOT_TOKEN>
       ```
     - Else expected secret is `''`.
   - Reads request header exactly named:
     ```text
     X-Telegram-Bot-Api-Secret-Token
     ```
     HTTP header lookup is case-insensitive in the runtime, but this is the name in code.
   - Compares with `secureTelegramSecret(actual, expected)`:
     - Fails if expected is empty.
     - Fails if actual header is missing/null/empty.
     - Fails if lengths differ.
     - Otherwise XOR-accumulates char codes and succeeds only if total difference is `0` (constant-time-ish for equal-length strings).
   - Missing/wrong/length-mismatched secret:
     - Status `401`.
     - Body exactly: `Unauthorized`
     - Includes `corsHeaders`.
     - No Telegram message is sent.
   - Consequence: if neither `TELEGRAM_WEBHOOK_SECRET` nor `TELEGRAM_BOT_TOKEN` is configured, every POST fails auth with `401 Unauthorized`, because expected secret is `''`.
   - Consequence: if `TELEGRAM_WEBHOOK_SECRET` is configured but `TELEGRAM_BOT_TOKEN` is missing, auth can pass; then the handler returns `200 ok` silently (see §9).

Auth computation happens before the main `try/catch`. If `crypto.subtle.digest` were to throw, that exception is not caught by this function; platform behavior is not specified in source.

---

## 2. Update parsing

After auth:

1. Admin chat IDs are loaded (see §3).
2. Inside `try`:
   - If `TELEGRAM_BOT_TOKEN` is empty **or** admin chat ID list is empty:
     - Logs `Telegram bot is not configured with admin chat IDs`.
     - Returns `200` with body `ok`.
     - Does not parse the update body.
   - Parses request JSON: `const update = await req.json()`.
   - Reads only:
     - `update.update_id`
     - `update.message`
     - `update.message.text`
     - `update.message.chat.type`
     - `update.message.chat.id`
     - `update.message.from.id`
   - Silently returns `200 ok` unless **all** are true:
     - `Number.isSafeInteger(update.update_id)` is true.
     - `update.message.text` is truthy.
     - `update.message.chat.type === 'private'`.
     - `update.message.from.id === update.message.chat.id` (strict equality; types must match).
   - Therefore ignored silently: group/supergroup/channel messages, `edited_message`, `callback_query`, inline queries, photos/media without text, service messages, malformed updates missing those fields.
   - `chatId = message.chat.id` (kept as the JSON value, normally a number).
   - `text = message.text.trim()` — only leading/trailing whitespace is removed.
   - No use of Telegram `entities` / `bot_command` metadata.
   - No update deduplication/idempotency: `update_id` is validated but never stored or compared. A redelivered update is processed again.
   - Command dispatch is a sequential chain of exact/prefix string checks on trimmed `text`, in the order documented in §4. Most admin commands use `startsWith`, so e.g. `/genfoo`, `/listfoo`, `/helpfoo` also match their prefixes. There is generally no `@BotUsername` stripping except in `/broadcast` body extraction.

Any exception inside the main `try` (invalid JSON, invalid `PAYMENT_PAGE_URL`, Telegram `fetch` network throw, unexpected DB client throw, etc.) is caught, logged as `Webhook error:`, and returns `200 ok`. See §9.

---

## 3. Admin authorization

Admin chat IDs are built by `getAdminChatIds()` from env vars, in this order:

1. `TELEGRAM_ADMIN_CHAT_ID_1`
2. `TELEGRAM_ADMIN_CHAT_ID_2`
3. `TELEGRAM_ADMIN_CHAT_ID_3`
4. `TELEGRAM_CHAT_ID` split on `,`

Then: each value is trimmed, empty values removed, duplicates removed preserving first occurrence order (`Array.from(new Set(...))`).

Notes:

- Values are not validated as numeric.
- Authorization check is `adminChatIds.includes(String(chatId))` — exact string match against `String(message.chat.id)`.
- Public commands are handled **before** the admin gate (§4.1–§4.3): `/start` (exact), `/buy*`, `/pay*`, `/mykey`, `/key`, `/claim*` work for any private-chat user, including admins.
- After public commands, if sender is not an admin, **any** remaining text (admin command, unknown command, or plain non-command text) gets this reply, sent only to the requesting chat, `parse_mode: "HTML"`:

```text
⛔ Ye admin command hai.

Key lene ke liye /buy bhejo.
```

Then returns `200 ok`. It also logs `Unauthorized - chatId not in adminChatIds` (without the ID).

- Admin-command replies are almost always sent via `sendToAllAdmins(botToken, adminChatIds, text)`, i.e. to **every** configured admin, not only the requesting admin:
  - `POST https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/sendMessage`
  - Body: `{ chat_id: <trimmed admin id string>, text, parse_mode: "HTML" }`
  - Sent concurrently with `Promise.allSettled`; individual failures are ignored.
  - No `disable_web_page_preview`, no buttons.

---

## 4. Commands

Dispatch order (first match wins):

| # | Match condition on trimmed `text` | Who |
|---|---|---|
| 1 | `text === "/start"` OR `text.startsWith("/buy")` OR `text.startsWith("/pay")` | anyone |
| 2 | `text === "/mykey"` OR `text === "/key"` | anyone |
| 3 | `text.startsWith("/claim")` | anyone |
| — | admin gate | — |
| 4 | `text.startsWith("/broadcast")` OR `text.startsWith("/bc")` | admin |
| 5 | `text.startsWith("/gen")` OR `text.startsWith("/generate")` | admin |
| 6 | `text.startsWith("/list")` | admin |
| 7 | `text.startsWith("/revoke")` — usage check only (see §4.7) | admin |
| 8 | `text.startsWith("/deliver")` OR `text.startsWith("/send")` | admin |
| 9 | `text.startsWith("/revoke")` — actual revoke (see §4.7) | admin |
| 10 | `text.startsWith("/setapi")` | admin |
| 11 | `text.startsWith("/quota")` OR `text.startsWith("/status")` | admin |
| 12 | `text.startsWith("/start")` OR `text.startsWith("/help")` | admin |
| 13 | anything else | admin → unknown-command reply |

Prefix-matching consequences to preserve or consciously fix:

- `/buyfoo`, `/payment`, `/payanything` trigger the payment-link reply. Arguments are ignored.
- `/claimfoo pay_...` triggers claim parsing.
- `/bchello` triggers broadcast with body `hello` (the strip regex removes `/bc`).
- `/genfoo name 7` triggers key generation; `/generate` is redundant because `/gen` prefix already matches it.
- `/listfoo`, `/revokefoo KEY`, `/sendfoo ...`, `/quotafoo`, `/statusfoo`, `/helpfoo` similarly match.
- Exact `/start` is captured by the public branch even for admins, so an admin sending exactly `/start` gets the public payment message, **not** the admin welcome/help message. An admin sending `/startfoo` or `/start anything` falls through to branch 12 and gets the admin welcome message. A non-admin sending `/startfoo` or `/start anything` gets the ⛔ admin-command message.
- Case-sensitive: `/GEN`, `/Start`, etc. do not match; for admins they hit unknown-command, for non-admins the ⛔ message.

### 4.1 Public: `/start`, `/buy*`, `/pay*` — payment link

- Syntax: exact `/start`, or any text starting `/buy` or `/pay`. Arguments ignored.
- DB: none.
- Builds `payUrl`:
  - Base: env `PAYMENT_PAGE_URL`, default `https://repo-clone-buddy-16.lovable.app/pay`.
  - `new URL(...)`; sets/overwrites query param `chat_id` to `String(chatId)`.
  - If `PAYMENT_PAGE_URL` is not a valid URL, `new URL` throws → caught → `200 ok`, no reply.
- Sends to requesting chat only, `parse_mode: "HTML"`, `disable_web_page_preview: true`, exact text template:

```text
👋 <b>Welcome!</b>

Apna plan choose karke payment karo. Payment successful hote hi <b>Access Key</b> yahi pe mil jayegi.

💰 <b>Plans:</b>
• ₹100 → 1 Day
• ₹500 → 7 Days
• ₹1000 → 30 Days

🔗 <b>Pay Here:</b>
${payUrl}

<i>Link sirf aapke account ke liye hai. Payment ke baad key automatic deliver hogi.</i>
```

- Telegram send result is not checked.
- Returns `200 ok`.

### 4.2 Public: `/mykey`, `/key` — show own keys

- Syntax: exact `/mykey` or exact `/key` only (after trim). `/mykey foo` does not match here; non-admins then get ⛔, admins unknown-command.
- DB query:
  - Table `access_keys`.
  - Select `key, expires_at, active`.
  - Where `telegram_chat_id = String(chatId)`.
  - Order by `created_at` descending, limit `5`.
  - Query error is ignored (`error` not destructured); on error `keys` is null and the “no key” branch runs.
- If no rows, sends to requesting chat only, `parse_mode: "HTML"`:

```text
❌ Aapke paas koi key nahi hai.

Key lene ke liye /buy command bhejo.
```

- Else sends to requesting chat only, `parse_mode: "HTML"`, template:

```text
🔑 <b>Your Keys</b>

${list}
```

where each item is:

```text
${i + 1}. ${status} <code>${k.key}</code>
   📅 ${exp}
```

items joined by `\n\n`; `status` is `✅` if `k.active` is truthy else `🚫` (expiry is **not** considered — an expired but `active=true` key shows ✅); `exp` is `Lifetime` if `expires_at` is null, else `new Date(expires_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })`.

- Returns `200 ok`.

### 4.3 Public: `/claim <payment_id>` — link Razorpay payment to Telegram

- Syntax: any text starting `/claim`. Split on `/\s+/`; `paymentId = parts[1]?.trim()`. Extra parts ignored.
- If `paymentId` missing or does not start with exact lowercase `pay_`:
  - Sends to requesting chat only, `parse_mode: "HTML"`:

```text
❌ Usage:
<code>/claim pay_XXXXXXXX</code>

Razorpay receipt me jo Payment ID hai woh bhejo.
```

  - Returns `200 ok`.
- DB lookup:
  - Table `access_keys`, select `key, label, expires_at, telegram_chat_id, razorpay_payment_id`, where `razorpay_payment_id = paymentId`, `maybeSingle()`.
  - Query error ignored; error ⇒ `row` null ⇒ “not found” branch.
- If no row, sends to requesting chat only, `parse_mode: "HTML"`:

```text
❌ Payment ID nahi mili: <code>${paymentId}</code>

Payment successful hai to admin ko receipt bhejo.
```

- If `row.telegram_chat_id` is truthy and `!== String(chatId)`, sends to requesting chat only, `parse_mode: "HTML"`:

```text
⚠️ Ye payment already kisi Telegram account se linked hai. Admin ko contact karo.
```

  No DB write in this branch.
- Otherwise (unlinked, or already linked to same chat):
  - DB update on `access_keys`: set `telegram_chat_id = String(chatId)`, `updated_at = new Date().toISOString()`, where `razorpay_payment_id = paymentId`.
  - Update result/error is **not checked**; success message is sent regardless.
  - `expFmt`: `Lifetime` if `expires_at` null, else `en-IN` / `Asia/Kolkata` format as in §4.2.
  - Sends to requesting chat only, `parse_mode: "HTML"`:

```text
✅ <b>Payment linked successfully!</b>

🔑 <code>${row.key}</code>
📅 <b>Valid till:</b> ${expFmt} IST

<i>👆 Tap key to copy, app me paste karke login karo.</i>
```

    Note: for lifetime keys this literally renders `📅 <b>Valid till:</b> Lifetime IST`.
  - Then notifies **all admins** via `sendToAllAdmins` (`parse_mode: "HTML"`):

```text
✅ <b>User claimed payment</b>

👤 Chat ID: <code>${chatId}</code>
🧾 Payment: <code>${paymentId}</code>
🔑 <code>${row.key}</code>
```

- Returns `200 ok` in all sub-branches.

### 4.4 Admin: `/broadcast <message>`, `/bc <message>` — message all public-bot users

- Syntax: text starting `/broadcast` or `/bc`.
- Body extraction: `text.replace(/^\/(broadcast|bc)(@\w+)?/, "").trim()`.
  - So `/broadcast@SomeBot hello` → body `hello`; newlines inside body are preserved.
  - Case-sensitive command; `/Broadcast` does not match.
- If body empty:
  - Sends to **all admins** (`parse_mode: "HTML"`):

```text
📢 <b>Usage:</b>
<code>/broadcast Your message here</code>

Ye message @Insightseditorall_bot ke sabhi users ko jayega.
```

  - Returns `200 ok`.
- Else reads env `PUBLIC_TELEGRAM_BOT_TOKEN` (default `''`). If empty:
  - Sends to all admins:

```text
❌ Public bot token configured nahi hai.
```

  - Returns `200 ok`.
- Else starts an async job:
  1. Loads recipient IDs from table `public_bot_users`, select `telegram_chat_id`, paginated with `.range(from, from + 999)` in steps of 1000 until a page returns fewer than 1000 rows. No ordering, no deduplication, no filtering.
  2. If a page query errors: sends to all admins `❌ Users load nahi hue: ${error.message}` and aborts job (no broadcast, no completion message).
  3. Sends to all admins: `📢 Broadcast shuru: <b>${ids.length}</b> users`.
  4. Sends body to each recipient **using the public bot token**, in batches of 25 concurrent `sendMessage` calls:
     - Body: `{ chat_id: id, text: body, disable_web_page_preview: false }`.
     - **No `parse_mode`** — body is delivered as plain text; HTML/Markdown in body is not parsed.
     - A recipient counts as success iff HTTP response `r.ok`; network throw / non-2xx counts as failed.
     - After **every** batch (including the last), sleeps 1100 ms.
  5. Sends to all admins:

```text
✅ <b>Broadcast complete</b>

📨 Sent: <b>${ok}</b>
🚫 Failed/blocked: <b>${failed}</b>
```

- Execution/response:
  - If `globalThis.EdgeRuntime.waitUntil` exists, job is passed to `waitUntil` and webhook returns `200 ok` immediately (admin start/complete messages arrive asynchronously).
  - Otherwise job is awaited before returning `200 ok`.
  - With zero users: admins get `📢 Broadcast shuru: <b>0</b> users` then completion with `Sent: 0`, `Failed/blocked: 0`.
- This differs from `_shared/public-broadcast.ts` (batch 20, dedup, media copy) — that helper is not used here. See Appendix A.

### 4.5 Admin: `/gen <name> <duration> [devices]` — mint access key

Also matches `/generate ...` and any `/gen*` prefix.

- Argument parsing: `parts = text.split(/\s+/)`.
  - `parts[0]` command token (ignored beyond prefix match).
  - `parts[1]` = `userName` — single whitespace-delimited token; names with spaces are not supported (second word would be parsed as duration).
  - `parts[2]` = `durationInput`.
  - `parts[3]` = optional device count, default `"1"`.
  - `parts[4+]` ignored.
- If `parts.length < 3`, sends to all admins:

```text
❌ <b>Usage:</b>
<code>/gen &lt;name&gt; &lt;days&gt;</code>

<b>Examples:</b>
<code>/gen Ahmed 7</code> → 7 din
<code>/gen Ali 30</code> → 30 din
<code>/gen VIP lifetime</code> → permanent
```

  Returns `200 ok`.
- Device-count validation happens **before** duration validation:
  - `requestedDeviceLimit(parts[3] || "1")` from `legacy-plan-terms.ts`:
    - Must match `/^\d+$/` (leading zeros allowed; `+2`, `-1`, `1.5`, `2.0` invalid).
    - `Number(input)` must be a safe integer `>= 1`. No upper bound in code.
    - Note: `parts[3]` of `"0"` is truthy string, so it is validated and rejected; missing/empty defaults to `1`.
  - If invalid, sends to all admins exactly:
    ```text
    ❌ Device count must be a positive whole number.
    ```
    Returns `200 ok`. No DB write.
- Duration parsing `parseDuration(durationInput)`:
  - Pure digits `/^\d+$/`: `days = parseInt(input)`; if `days <= 0` invalid; label `${days} day` / `${days} days` (plural if `> 1`). Leading zeros accepted (`007` → 7 days). No upper bound / safe-integer check in code.
  - `lifetime` or `lt` (case-insensitive): `{ days: 0, label: "Lifetime" }`.
  - `^(\d+)d$` after lowercasing (so `7d` and `7D` both work): days must be `> 0`; label as above.
  - Everything else invalid: `0`, `0d`, `-7`, `1w`, `30days`, `1.5`, `month`, etc.
  - If invalid, sends to all admins:

```text
❌ Invalid: <code>${durationInput}</code>

Sirf number daalo (1, 2, 7, 30...) ya "lifetime"
```

    Returns `200 ok`. No DB write.
- Key generation: see §5.
- Expiry: `duration.days > 0 ? new Date(now.getTime() + duration.days * 24 * 60 * 60 * 1000).toISOString() : null`. Lifetime ⇒ `expires_at = null`.
- DB insert into `access_keys` with exactly these fields:
  ```json
  {
    "key": "<generated>",
    "label": "<userName>",
    "active": true,
    "expires_at": "<ISO string or null>",
    "max_devices": <maxDevices>
  }
  ```
  No `telegram_chat_id`, `razorpay_payment_id`, `device_fingerprints`, `created_at`, `updated_at` are set by this code; those depend on DB defaults (not in source — see §6/§10).
- If insert returns error, sends to all admins: `❌ DB Error: ${error.message}`. Returns `200 ok`. No retry, including for possible duplicate-key collisions.
- On success, sends to **all admins**:

```text
✅ <b>Key Generated for [${userName}]</b>

🔑 <code>${key}</code>
⏳ <b>Duration:</b> ${duration.label}
${expLine}
📱 <b>Max Devices:</b> ${maxDevices}

<i>Key is ready to use!</i>
```

where `expLine` is either:

```text
📅 <b>Exp:</b> ${new Date(expiresAt).toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "short", day: "numeric" })}
```

(server-local timezone; no `timeZone` option) or, for lifetime:

```text
📅 <b>Exp:</b> Never (Lifetime)
```

- `userName` is interpolated into HTML without escaping.
- Returns `200 ok`.

### 4.6 Admin: `/list` — list recent keys

- Syntax: any text starting `/list`; arguments ignored.
- DB query: table `access_keys`, select `key, label, active, expires_at, device_fingerprints`, order `created_at` descending, limit `30`.
- If query error: sends to all admins `❌ Error: ${error.message}`; returns `200 ok`.
- If zero rows: sends to all admins `📭 No keys found.`; returns `200 ok`.
- Classification (from `public-bot-menu.ts`, evaluated against `Date.now()`):
  - Usable/active: `accessIsUsable(k)` = `k.active && (k.expires_at === null || Date.parse(k.expires_at) > now)`.
  - Expired: `accessFailureReason(k) === 'expired'` = `k.expires_at` truthy and `Date.parse(k.expires_at) <= now` (regardless of `active`).
  - Revoked: `accessFailureReason(k) === 'revoked'` = not expired and `!k.active`.
  - Every row falls into exactly one of the three buckets.
- Message assembly:
  - Header: `📋 <b>All Keys (${keys.length})</b>\n\n` — count is number returned (max 30), not total in DB.
  - If any active: `<b>✅ Active (${activeKeys.length})</b>\n\n` + items joined `\n\n` + `\n\n`.
  - If any revoked: `<b>🚫 Revoked (${revokedKeys.length})</b>\n\n` + items joined `\n\n`.
  - If any expired: `\n\n<b>⌛ Expired (${expiredKeys.length})</b>\n\n` + items joined `\n\n`.
  - Whole message `.trim()`ed, sent to all admins.
  - Section order is Active, Revoked, Expired. Numbering restarts at 1 within each section.
- Each item format:

```text
${i + 1}. ${status} <b>${k.label}</b>
   <code>${k.key}</code>
   📅 ${exp} | 📱 ${devices} device(s)
```

  - `devices = k.device_fingerprints?.length || 0`.
  - `exp = k.expires_at ? new Date(k.expires_at).toLocaleDateString() : "Lifetime"` (runtime default locale/timezone).
  - `status`: `✅` if usable, else `⌛` if expired, else `🚫`.
  - `k.label` interpolated into HTML without escaping.
- Returns `200 ok`.

### 4.7 Admin: `/revoke <key>` — deactivate key

Implemented in two separated blocks with `/deliver` in between; net behavior:

- Syntax: any text starting `/revoke`. `parts = text.split(/\s+/)`.
- If `parts.length < 2` (i.e. bare `/revoke`): sends to all admins:
  ```text
  ❌ Usage: <code>/revoke KEY-CODE</code>
  ```
  Returns `200 ok`.
- Else falls through past the `/deliver` check (which won't match `/revoke...`) to the second revoke block:
  - `targetKey = parts[1].toUpperCase()`. Extra parts ignored. No format validation, no trimming beyond split.
  - DB lookup: `access_keys` select `key, label, active, expires_at` where `key = targetKey`, `maybeSingle()`. Query error ignored ⇒ treated as not found.
  - If not found, sends to all admins:
    ```text
    ❌ Key <code>${targetKey}</code> not found.
    ```
    Returns `200 ok`.
  - If found but `!existing.active`, sends to all admins:
    ```text
    ⚠️ Key <code>${targetKey}</code> (${existing.label}) is already ${accessFailureReason(existing)}.
    ```
    where reason is `expired` if `expires_at` is in the past, else `revoked`. No DB write. Returns `200 ok`.
    - Note: an expired key with `active=true` does **not** hit this branch; it proceeds to revoke below.
  - DB update: `access_keys` set `active = false`, `updated_at = new Date().toISOString()` where `key = targetKey`.
  - If update error: sends to all admins `❌ Error: ${error.message}`.
  - Else sends to all admins:

```text
🚫 <b>Key Revoked!</b>

🔑 <code>${targetKey}</code>
👤 ${existing.label}
${expLine}

<i>This key is now deactivated.</i>
```

    where `expLine` is `📅 Expiry: ${new Date(existing.expires_at).toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "short", day: "numeric" })}` or `📅 Expiry: Lifetime`.
  - Key row is not deleted; `device_fingerprints` etc. are untouched. Key holder is not notified.
- Returns `200 ok`.

### 4.8 Admin: `/deliver <payment_id|key> <user_chat_id>`, `/send ...` — re-send key to user

- Syntax: text starting `/deliver` or `/send`. `parts = text.split(/\s+/)`; `ref = parts[1]`, `targetChat = parts[2]`; extra parts ignored.
- If `parts.length < 3`, sends to all admins:

```text
❌ <b>Usage:</b>
<code>/deliver pay_XXXX 123456789</code>
<code>/deliver KEY-CODE-HERE 123456789</code>

User ka chat_id /admin/logs me Chat ID column me bhi dikhta hai jab user /start karta hai.
```

  Returns `200 ok`.
- Lookup:
  - `isPayment = ref.startsWith("pay_")` (case-sensitive).
  - Table `access_keys`, select `key, label, expires_at, telegram_chat_id, razorpay_payment_id`.
  - Where `razorpay_payment_id = ref` if payment, else `key = ref.toUpperCase()`. `maybeSingle()`.
  - Query error ignored ⇒ treated as not found.
  - `targetChat` is not validated (any token; passed to Telegram as string `chat_id` and stored as-is).
- If not found, sends to all admins: `❌ Not found: <code>${ref}</code>` (original case of `ref`). Returns `200 ok`.
- If found:
  - DB update: `access_keys` set `telegram_chat_id = targetChat`, `updated_at = now ISO`, where `key = row.key`. Result/error not checked. This overwrites any previous `telegram_chat_id` without warning.
  - `expFmt`: `Lifetime` or `en-IN`/`Asia/Kolkata` format as in §4.2.
  - Sends to target user **via the admin bot token** (`TELEGRAM_BOT_TOKEN`), `parse_mode: "HTML"`:

```text
✅ <b>Your Access Key</b>

🔑 <code>${row.key}</code>
📅 <b>Valid till:</b> ${expFmt} IST

<i>👆 Tap the key to copy. App me paste karke login karo.</i>
```

    (Lifetime again renders `Valid till: Lifetime IST`.)
  - Then reports to all admins based on HTTP `sendRes.ok`:
    - Success:
      ```text
      📨 <b>Delivered to user</b> <code>${targetChat}</code>

      🔑 <code>${row.key}</code>
      📅 ${expFmt}
      ```
    - Failure:
      ```text
      ❌ Send failed (${sendRes.status}). User ne shayad bot /start nahi kiya. Bolo: pehle bot pe /start bhejo, phir dobara try.
      ```
  - If the Telegram `fetch` itself throws (network), the outer catch returns `200 ok` and no admin report is sent (but DB update already happened).
  - No check that key is active/unexpired before delivering.
- Returns `200 ok`.

### 4.9 Admin: `/setapi <NEW_RAPIDAPI_KEY>` — replace stored RapidAPI key

- Syntax: text starting `/setapi`. `parts = text.split(/\s+/)`.
- If `parts.length < 2` or `parts[1]` empty, sends to all admins:

```text
❌ <b>Usage:</b>
<code>/setapi YOUR_NEW_RAPIDAPI_KEY</code>

📌 New Gmail se RapidAPI account banao, Instagram120 API subscribe karo, key copy karke yahan bhejo.
```

  Returns `200 ok`.
- `newKey = parts.slice(1).join("").trim()` — all whitespace between tokens is removed, so a key pasted with spaces is concatenated.
- If `newKey.length < 20`, sends to all admins:
  ```text
  ❌ Key bahut chhoti lag rahi hai. Sahi RapidAPI key bhejo.
  ```
  Returns `200 ok`. No other format validation.
- DB update: table `api_settings`, where `id = 1`, set:
  ```json
  {
    "current_key": "<newKey>",
    "used_count": 0,
    "alerted_warning": false,
    "alerted_urgent": false,
    "period_start": "<now ISO>",
    "updated_at": "<now ISO>"
  }
  ```
  `monthly_limit` is not changed. If no row with `id=1` exists, Supabase update affects zero rows without error (inferred client behavior; source does not check row count), and success message is still sent.
- If update error: sends to all admins `❌ DB Error: ${error.message}`; returns `200 ok`.
- On success, masked key = `${newKey.slice(0, 6)}••••${newKey.slice(-4)}` (the `length > 10` fallback `"••••"` is unreachable given the ≥20 check). Sends to all admins:

```text
✅ <b>NEW RAPIDAPI KEY ACTIVATED!</b>

🔑 <b>Key:</b> <code>${masked}</code>
📊 <b>Quota:</b> Reset to 0 / 500
🚀 <b>Status:</b> Live — users ab bina ruke search kar sakte hain.

<i>Purani key automatically replace ho gayi. Within ~30 sec sab edge instances naya key use karenge.</i>
```

  Note `0 / 500` is hardcoded text, independent of `api_settings.monthly_limit`.
- Returns `200 ok`.

### 4.10 Admin: `/quota`, `/status` — API usage status

Both prefixes run identical code.

- Syntax: text starting `/quota` or `/status`; arguments ignored.
- DB query: table `api_settings`, select `monthly_limit, used_count, period_start, current_key, alerted_warning, alerted_urgent, updated_at`, where `id = 1`, `maybeSingle()`.
- If error or no row: sends to all admins `❌ Status fetch failed.`; returns `200 ok`.
- Computations:
  - `remaining = max(0, (monthly_limit || 0) - (used_count || 0))`
  - `hasCustom = !!(current_key && current_key.length > 0)`
  - `keyMasked = hasCustom ? current_key.slice(0,6) + "••••" + current_key.slice(-4) : "Default (env)"` (no length guard here; a short stored key would show overlapping slices).
  - `pct = round(((used_count || 0) / (monthly_limit || 1)) * 100)`
  - `barFilled = min(10, round(pct / 10))`; `bar = "█" * barFilled + "░" * (10 - barFilled)`
  - `warnFlag = alerted_urgent ? "🚨 URGENT SENT" : alerted_warning ? "⚠️ WARNING SENT" : "✅ Normal"`
- Sends to all admins exactly:

```text
📊 <b>DARKSIDEX • API STATUS</b>
━━━━━━━━━━━━━━━━━━━━
🔑 <b>Active Key:</b> <code>${keyMasked}</code>
📦 <b>Source:</b> ${hasCustom ? "Custom (via /setapi)" : "Default env"}

🔢 <b>Used:</b> ${data.used_count} / ${data.monthly_limit} (${pct}%)
🟢 <b>Remaining:</b> ${remaining} searches
📈 <code>${bar}</code>

🚦 <b>Alert State:</b> ${warnFlag}
   • Warning flag: ${data.alerted_warning ? "🟡 ON" : "⚪ OFF"}
   • Urgent flag:  ${data.alerted_urgent ? "🔴 ON" : "⚪ OFF"}

📅 <b>Period start:</b> ${new Date(data.period_start).toLocaleString()}
🕒 <b>Last update:</b> ${new Date(data.updated_at).toLocaleString()}
━━━━━━━━━━━━━━━━━━━━
<i>Naya key bhejne ke liye:</i> <code>/setapi NEW_KEY</code>
```

  Dates use runtime default locale/timezone. Note two spaces after `Urgent flag:` in source.
- Returns `200 ok`.

### 4.11 Admin: `/help`, `/start*` (non-exact) — welcome/help

- Reached only by admins, and only if earlier branches didn't match. Exact `/start` never reaches here (public branch). `/help`, `/helpfoo`, `/startfoo`, `/start anything` reach here.
- DB: none.
- Sends to **all admins** (`parse_mode: "HTML"`) exactly:

```text
🚀🚀🚀 <b>WELCOME TO DARKSIDEX</b> 🚀🚀🚀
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
━━━━━━━━━━━━━━━━━━━━
```

- Note help text does not mention `/deliver`, `/claim`, `/mykey`, `/buy`.
- Returns `200 ok`.

### 4.12 Admin: unknown text

Any admin text not matching above (including plain non-command text) sends to all admins:

```text
🤔 Unknown command. Send /help for usage.
```

Returns `200 ok`.

---

## 5. Key minting details (`/gen`)

- Generator (`generateKey` in `telegram-webhook/index.ts`):
  ```ts
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part = () => Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `${part()}-${part()}-${part()}`;
  ```
- Format: `XXXX-XXXX-XXXX`, 12 chars + 2 hyphens.
- Charset: 32 symbols — uppercase letters excluding `I` and `O`, digits `2`–`9` excluding `0` and `1`:
  `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`
- Randomness: `Math.random()` (not cryptographic).
- Duplicate handling: none in code. No existence check, no retry loop. If DB has a unique constraint on `key` (schema not in source), a collision surfaces as `❌ DB Error: ${error.message}` to all admins and no key is issued. If no unique constraint, duplicate rows could be inserted.
- Stored row: `key`, `label = userName` (single token, case preserved), `active = true`, `expires_at`, `max_devices`.
- Owner/name: only `label`; no admin chat ID / creator is recorded by this code. `telegram_chat_id` is not set at mint time.
- Device slots: `max_devices` from optional 4th token, default `1`, positive integer, no upper bound (see §4.5).
- Expiry computation: `now + days * 86_400_000 ms`, stored as ISO string. It is a rolling 24h×days expiry from mint instant, not end-of-day.
- Lifetime: duration `lifetime`/`lt` ⇒ internal `days = 0` ⇒ `expires_at = null`, label `Lifetime`. Numeric `0`/`0d` is invalid, not lifetime. Very large day counts are accepted by parsing; expiry date arithmetic may overflow `Date` range for absurd values (not guarded) — resulting `toISOString()` on invalid date would throw and be caught as `200 ok` with no reply/DB insert. Exact threshold not specified in code.
- Related format helper (not imported by this webhook): `_shared/access-key-format.ts` validates `/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/` — broader than the generator charset (allows `I`, `O`, `0`, `1`).

---

## 6. Supabase tables/columns touched by this webhook

Client: `createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!)`, created fresh per command that needs DB. Service-role key ⇒ RLS bypass assumed. Non-null assertions mean missing env vars pass `undefined` into `createClient`; resulting error behavior is client-defined, then caught as `200 ok` (or surfaced per-command if returned as `error`).

Inferred schema (types inferred from usage only; DDL not in analyzed files):

### `access_keys`

| Column | Used as | Operations |
|---|---|---|
| `key` | text, `XXXX-XXXX-XXXX` | insert (`/gen`); select; where-eq (`/deliver` by key uppercased, `/revoke` uppercased) |
| `label` | text (owner name) | insert (`/gen`); select (`/claim`, `/list`, `/deliver`, `/revoke`) |
| `active` | boolean | insert `true`; select (`/mykey`, `/list`, `/revoke`); update `false` (`/revoke`) |
| `expires_at` | timestamptz / ISO string, nullable (`null` = lifetime) | insert; select |
| `max_devices` | integer | insert (`/gen`) |
| `telegram_chat_id` | text (compared/stored as string) | select; where-eq `String(chatId)` (`/mykey`); update (`/claim`, `/deliver`) |
| `razorpay_payment_id` | text, nullable | select; where-eq (`/claim`, `/deliver`) |
| `device_fingerprints` | array-like (`.length` read; JSON/array column) | select (`/list`) |
| `created_at` | timestamp | order-by desc (`/mykey`, `/list`); never written here |
| `updated_at` | timestamp/ISO string | update (`/claim`, `/deliver`, `/revoke`) |

Not written by `/gen`: `telegram_chat_id`, `razorpay_payment_id`, `device_fingerprints`, `created_at`, `updated_at` — defaults/triggers unknown from source.

### `public_bot_users`

| Column | Used as | Operations |
|---|---|---|
| `telegram_chat_id` | number \| string | select all, paginated (`/broadcast`) |

### `api_settings`

Single-row table addressed by `id = 1`.

| Column | Used as | Operations |
|---|---|---|
| `id` | integer, `1` | where-eq (`/setapi`, `/quota`) |
| `current_key` | text, nullable/empty = default env key | update (`/setapi`); select (`/quota`) |
| `used_count` | integer | update `0` (`/setapi`); select (`/quota`) |
| `monthly_limit` | integer | select (`/quota`); never written here |
| `alerted_warning` | boolean | update `false`; select |
| `alerted_urgent` | boolean | update `false`; select |
| `period_start` | timestamp/ISO | update; select |
| `updated_at` | timestamp/ISO | update; select |

No RPCs, storage buckets, or other tables are used by `telegram-webhook/index.ts`.

---

## 7. Env vars used

All `Deno.env.get` names in `telegram-webhook/index.ts` (the imported `_shared` helpers it uses read no env vars):

| Env var | Required for | Default / behavior if missing |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | auth secret derivation; all sends via admin bot | `''`; auth then requires `TELEGRAM_WEBHOOK_SECRET`, and handler returns silent `200 ok` after auth |
| `TELEGRAM_WEBHOOK_SECRET` | webhook auth expected secret | if unset/empty, derived as SHA-256 hex of `admin-telegram-webhook:<TELEGRAM_BOT_TOKEN>` |
| `TELEGRAM_ADMIN_CHAT_ID_1` | admin list | `''` → filtered out |
| `TELEGRAM_ADMIN_CHAT_ID_2` | admin list | `''` → filtered out |
| `TELEGRAM_ADMIN_CHAT_ID_3` | admin list | `''` → filtered out |
| `TELEGRAM_CHAT_ID` | admin list, comma-separated | `''` → filtered out |
| `PAYMENT_PAGE_URL` | `/start`/`/buy`/`/pay` link base | `https://repo-clone-buddy-16.lovable.app/pay` |
| `PUBLIC_TELEGRAM_BOT_TOKEN` | `/broadcast` sending bot | `''` → admins get `❌ Public bot token configured nahi hai.` |
| `SUPABASE_URL` | DB client | non-null asserted; undefined passed to client if missing |
| `SUPABASE_SERVICE_ROLE_KEY` | DB client | non-null asserted; undefined passed to client if missing |

For local rebuild, `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` are the values to replace with local SQLite access; the rest should keep names/semantics.

---

## 8. Notifications

Within this webhook, notifications are:

1. **All-admin fan-out** (`sendToAllAdmins`, HTML): every admin command reply (usage errors, `/gen` success/failure, `/list`, `/revoke`, `/deliver` report, `/setapi`, `/quota`, `/help`, unknown command, broadcast usage/start/complete/errors) goes to every configured admin chat ID. Exact texts in §4.
2. **Claim notification** to all admins on successful `/claim` (§4.3):
   ```text
   ✅ <b>User claimed payment</b>

   👤 Chat ID: <code>${chatId}</code>
   🧾 Payment: <code>${paymentId}</code>
   🔑 <code>${row.key}</code>
   ```
3. **Key delivery to a user** via `/deliver` (§4.8), sent with admin bot token to `targetChat`, plus admin report.
4. **Broadcast to public-bot users** via `/broadcast` (§4.4), sent with `PUBLIC_TELEGRAM_BOT_TOKEN`, plain text (no parse mode), `disable_web_page_preview: false`.
5. Direct replies to requesting user for public commands and non-admin rejection (§4.1–§4.3, §3).

No notifications are sent on `/gen` to the key owner (no owner chat known), none on `/revoke` to key holder, none on login/search events from this file.

`_shared/public-bot-notifications.ts` defines a separate sale/new-user reporting flow not invoked by this webhook; see Appendix A.2 for its exact format in case the rebuild needs it where it is actually called from (public bot / payment callback — caller not in analyzed files).

---

## 9. HTTP response returned to Telegram

| Case | Status | Body | Headers |
|---|---|---|---|
| `OPTIONS` | 200 | `ok` | `corsHeaders` |
| Non-POST (not OPTIONS) | 405 | `POST required` | `corsHeaders` |
| POST, missing/wrong secret header | 401 | `Unauthorized` | `corsHeaders` |
| POST, auth OK but bot token missing or zero admins | 200 | `ok` | none set |
| POST, auth OK, update shape not accepted (non-private, no text, bad `update_id`, `from.id !== chat.id`) | 200 | `ok` | none set |
| POST, any command handled (public, admin, unknown, usage errors, DB errors reported via Telegram) | 200 | `ok` | none set |
| POST, exception in main try (bad JSON, invalid `PAYMENT_PAGE_URL`, Telegram fetch throw, etc.) | 200 | `ok` | none set |
| POST, `/broadcast` with `EdgeRuntime.waitUntil` | 200 immediately | `ok` | none set; job continues async |

Bodies are plain text (`new Response("ok", ...)`), no JSON webhook reply method (`sendMessage` via response body is not used); all Telegram messages go through Bot API `fetch` calls.

Telegram send failures: ignored everywhere except `/deliver` (checks `sendRes.ok`/status for admin report) and `/broadcast` recipient counting. `sendToAllAdmins` uses `Promise.allSettled`, so one admin blocking the bot does not affect others or the HTTP response.

---

## 10. Ambiguities / things not determinable from source

- DB DDL: column types, defaults (`created_at`, `updated_at`, `device_fingerprints`, `telegram_chat_id`, `razorpay_payment_id` on insert), unique constraint on `access_keys.key`, and whether `api_settings` row `id=1` is seeded. Local SQLite schema must choose; behavior differences flagged in §4.5/§4.9/§5.
- `corsHeaders` exact values come from `npm:@supabase/supabase-js@2/cors`, not defined in repo files analyzed.
- Date/time rendering for `/gen`, `/revoke`, `/list`, `/quota` uses runtime default timezone/locale (Supabase Edge = UTC, `en-US`-ish); local Node host timezone/locale will change rendered dates unless explicitly pinned. `/mykey`, `/claim`, `/deliver` explicitly use `en-IN` + `Asia/Kolkata`.
- Whether live deployment sets `TELEGRAM_WEBHOOK_SECRET` explicitly or relies on token-derived secret cannot be determined from code; both paths must be supported to match.
- Which bot username `TELEGRAM_BOT_TOKEN` corresponds to in deployment is not in code (task context says @fytyftf_bot). Broadcast usage text hardcodes `@Insightseditorall_bot` as the public bot.
- Help/welcome branding says `DARKSIDEX`; quota header also `DARKSIDEX`. Preserved verbatim above.
- `label`/`userName` and broadcast body are interpolated without HTML escaping; a label containing `<`/`>` can break Telegram HTML parsing and cause send failure (silently ignored via `allSettled`). Preserve or fix consciously.
- No rate limiting, no command audit log table, no update dedup in this file.

---

## Appendix A. Requested `_shared` files not imported by this webhook

### A.1 `access-key-format.ts`

```ts
export function isInstagramAccessKey(value: string): boolean {
  return /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value);
}
```

Comment: “Admin and paid issuers both use four-character alphanumeric groups.”

### A.2 `public-bot-notifications.ts`

Not called by `telegram-webhook`. Exported behavior:

- `purchaseDuration(plan)`: `day → '1 day'`, `week → '7 days'`, `month → '30 days'`, `lifetime → 'Lifetime'`, else `'Unknown'`.
- `notificationText(event, totals, buyer)` exact template (plain text, no HTML):
  - Sale heading: `💰 Verified sale\n${product === 'tiktok' ? 'TikTok' : 'Instagram'} · ${purchaseDuration(plan)} · $${amount.toFixed(2)} USD`
  - User heading: `👤 New bot user`
  - Then:
    ```text
    \nName: ${buyer.name || 'Not available'}\nUsername: ${buyer.username ? '@' + buyer.username : 'Not set'}\nUser ID: ${chat_id}
    ```
  - Sale only: `\n🔑 Key: ${buyer.key || 'Fulfillment pending'}\n📅 Expiry (UTC): ${buyer.key ? (buyer.expires_at || 'Never (Lifetime)') : 'Pending'}`
  - Footer:
    ```text
    \n\n👥 Total users: ${totals.users}\n🛍 Verified sales: ${totals.sales}\n💵 Total revenue: $${totals.revenue.toFixed(2)} USD\nInstagram: ${totals.instagram} | TikTok: ${totals.tiktok}
    ```
- `reportBotEvent(db, call, recipient, kind, id, identity)`:
  - No-op if `recipient` falsy. All errors swallowed with `console.error('Public bot reporting unavailable')` / `'Public bot notification pending'`.
  - RPC `record_public_bot_event` with `{ p_kind: kind, p_id: id }`.
  - For `kind === 'user'` with identity: update `public_bot_users` set `telegram_name`, `telegram_username` where `telegram_chat_id = id`.
  - RPC `claim_public_bot_notifications` → claimed events; one RPC `public_bot_totals` snapshot for the batch.
  - Per event: load buyer name/username from `public_bot_users`; for sales load `oxapay_orders` (`product, access_key_id, external_key_code, external_key_expires_at`) where `id = event.payload.order_id` and `status = 'paid'`; TikTok key from `external_key_code`/`external_key_expires_at`, Instagram key from `access_keys` (`key, expires_at`) where `id = order.access_key_id`.
  - Sends via injected `call('sendMessage', { chat_id: recipient, text: notificationText(...), protect_content: true })` — note `protect_content: true`, no `parse_mode`.
  - On success updates `public_bot_notifications` set `delivered_at = now ISO` where `event_id` and `claim_token` match; on per-event failure resets `claimed_at = null, claim_token = null` for retry.
  - Additional inferred columns: `access_keys.id`, `public_bot_users.telegram_name`, `public_bot_users.telegram_username`, `oxapay_orders.id/product/access_key_id/external_key_code/external_key_expires_at/status`, `public_bot_notifications.event_id/claim_token/claimed_at/delivered_at`.

### A.3 `key-authority.ts`

Not Telegram-related; not imported here.

- `PRIMARY_KEY_SERVER = 'https://xkgjifugwislpbczoduy.supabase.co/functions/v1/'`
- `isPrimaryKeyServer(url)`: origin equality check, false on parse error.
- `proxyPrimaryKeyRequest(name, raw, primary, request=fetch)`: returns `null` if primary; else POSTs raw body as JSON to `PRIMARY_KEY_SERVER + name` (`check-key-status` | `logout-device` | `claim-key-by-phone` | `tg-get-key`) with 10s timeout; on fetch throw returns `503` JSON `{ valid:false, found:false, ok:false, code:'verification_unavailable', error:'Verification temporarily unavailable. Please try again.' }`.
- `checkPrimaryDevice(key, fp, request=fetch)`: missing key/fp → `{ ok:false, status:401, code:'missing_credentials', error:'Login required.' }`; POSTs `{ key, deviceFingerprint: fp }` to `check-key-status`; valid → `{ ok:true, label: data.label || 'User', expiresAt: data.expires_at ? Date.parse(...) : Infinity }`; 5xx/429/missing code/ok-but-invalid → 503 `verification_unavailable`; else passes through status/code/error.

### A.4 `public-broadcast.ts`

Not used by this webhook; different broadcast semantics (presumably for public bot webhook):

- `broadcastRequest(chat, adminIds, message)`: returns `null` unless `chat` is in trimmed admin IDs. Text matching `/^\/(?:broadcast|bc)(?:@\w+)?(?:\s+([\s\S]+))?$/i` (case-insensitive) → `{ text: captured?.trim() ?? '', copy: false }`. Other texts starting `/` or all-digits → `null`. Otherwise if text or media (`photo|video|document|animation|voice|audio|sticker`) present → `{ text: text ?? '', copy: true }`.
- `sendBroadcast(ids, send, pause)`: dedupes IDs, batches of **20**, `Promise.allSettled`, counts fulfilled as sent, pauses 1100 ms between batches (not after last), returns `{ sent, failed }`.

Contrast with §4.4: batch 25, no dedup, pause after every batch including last, plain-text body only, no media copy.

### A.5 `deployment-config.ts`

Not used by this webhook.

```ts
export function paymentCallbackUrl(backendUrl: string, configured?: string): string
```

Returns `configured` or `${backendUrl without trailing slash}/functions/v1/oxapay-callback`; throws `Error('Secure payment callback URL required')` unless protocol is `https:` and no username/password.

### A.6 Helpers actually imported by the webhook

- `telegram-security.ts`: see §1.
- `legacy-plan-terms.ts::requestedDeviceLimit(input = '1')`: `/^\d+$/`, safe integer, `>= 1`, else `null`. (File also contains legacy Razorpay plan-price mapping not used by this webhook.)
- `public-bot-menu.ts::accessIsUsable / accessFailureReason`: see §4.6. (File otherwise contains public sales-bot menus for `@Insightseditorall_bot`, not used by this webhook.)
