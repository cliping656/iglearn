# Frontend patch — PREPARED, NOT DEPLOYED

Goal: point the live Instagram editor frontend at the local backend
(`https://instagram.ebhedhhe.online/api/...`, same origin) instead of
Supabase Edge Functions (`https://xkgjifugwislpbczoduy.supabase.co/functions/v1/...`).

## Files (this directory)

Live copies fetched from the VPS `/var/www/instagram-editor/assets/` on 2026-12-15
(`*-live.js`, `index-live.html`) and patched copies ready to deploy:

| Deploy as | Built from | Replacements |
|---|---|---|
| `index-ImgSize07.js` | `index-ImgSize06-live.js` | base URL ×4 → ``, `/functions/v1/` ×10 → `/api/`, chunk renames ×2+×2 |
| `ReelInsightsScreen-ImgSize07.js` | `ReelInsightsScreen-ImgSize06-live.js` | base URL ×3 → ``, `/functions/v1/` ×6 → `/api/` |
| `AdminLogsPage-Local01.js` | `AdminLogsPage-DN727hqM-live.js` | base URL ×1, `/functions/v1/` ×1 |
| `PaymentPage-Local01.js` | `PaymentPage-CDHP0FZp-live.js` | base URL ×2, `/functions/v1/` ×2 |

Regenerate any time with `python3 make-patch.py` (deterministic string
replacements; verifies zero `supabase.co` / `/functions/v1/` leftovers).
All four patched files pass `node --check` as ES modules.

## Why this works

- Every backend call in the live bundle is built as
  `` `${BASE}/functions/v1/<name>` `` where BASE is the Supabase origin
  literal. Verified: no `/rest/v1`, `/auth/v1`, `/storage/v1` or
  `/realtime/v1` usage in the live bundle; the base constants are used
  only for function URLs.
- After replacement, calls become same-origin `/api/<name>`:
  `check-key-status`, `logout-device`, `telegram` (alerts),
  `claim-key-by-phone`, `tg-get-key`, `instagram-scraper`,
  `ig-image-proxy?url=...`, `upload-media`, `admin-logs`,
  `register-payment-contact` (endpoint NOT implemented locally — see below).
- The `.includes("/functions/v1/ig-image-proxy?url=")` guards become
  `.includes("/api/ig-image-proxy?url=")`, matching the new proxied URLs.
- Anon-key JWT literals remain in the bundle and are still sent as
  `apikey`/`Authorization` headers; the local backend ignores them, exactly
  like the old functions did.
- New filenames (ImgSize07 / Local01) are required because the service
  worker caches `/assets/*` CacheFirst for 30 days.

## Go-live steps (do NOT do yet — waiting on env token confirmation)

1. Copy the four patched files to `/var/www/instagram-editor/assets/`
   (chmod 644). Keep the ImgSize06 files in place for rollback.
2. Back up `index.html`, then update it:
   - importmap: `"/assets/index-BGngCqsG.js":"/assets/index-ImgSize07.js"`,
     `"/assets/ReelInsightsScreen-BYrNgIlb.js":"/assets/ReelInsightsScreen-ImgSize07.js"`
   - entry script: `<script type="module" crossorigin src="/assets/index-ImgSize07.js">`
3. Verify https://instagram.ebhedhhe.online/ loads, login with a locally
   minted key works, search works, images proxy.
4. Rollback: restore backed-up `index.html` (ImgSize06 files never removed).

## Known caveats

- `register-payment-contact` (PaymentPage) has no local endpoint yet —
  the Razorpay payment-contact step will fail until it is mirrored.
  Key purchase flow is out of scope for this rebuild.
- Media URLs already stored in users' localStorage/IndexedDB that point at
  `https://xkgjifugwislpbczoduy.supabase.co/functions/v1/ig-image-proxy?url=...`
  or Supabase storage public URLs will stop loading (402/dead backend).
  Fresh clones/searches generate `/api/...` URLs. No automatic rewrite of
  stored data is included in this patch.
- `ReelInsightsScreen-ImgSize06.js` imports `./instagram-image-sizing-v1.js`
  (hand-added module on the VPS, not in the Dec 7 source zip) — untouched
  by this patch, stays as-is.
