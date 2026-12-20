# Instagram Editor App — Deploy Guide

Ye package Instagram editor app ko kisi bhi naye VPS/server par chalane ke liye hai.
Isme sab kuch hai: frontend, backend, design overlay, server settings.
Secret values isme NAHI hain — wo naye server par khud dalni hongi (env.example dekho).

## Package me kya hai
- `frontend/` — website ki files (jo browser me khulti hai)
- `backend/` — peeche wala hissa (key check, search, Telegram bot, Larpfy mint endpoint)
- `deploy/` — server settings ke template + design/perf script

## Chahiye kya
- Ek Linux VPS (Debian/Ubuntu), Node.js 22, Nginx
- Ek domain/subdomain jo VPS par point kare (jaise instagram.example.com)
- HTTPS certificate (certbot se free milta hai)

## Steps
1. `frontend/` ki files server par `/var/www/instagram-editor/` me rakho.
2. `backend/` ki files `/opt/instagram-editor-api/` me rakho.
3. User banao: `useradd --system --home /opt/instagram-editor-api instagram-editor`
   Data folder: `mkdir -p /var/lib/instagram-editor/uploads && chown -R instagram-editor:instagram-editor /var/lib/instagram-editor /opt/instagram-editor-api`
4. Env file banao: `deploy/env.example` ko `/etc/instagram-editor/api.env` par copy karke
   apni values bharo (bot token, Zyla key, BOT_INTERNAL_SECRET, admin chat IDs).
   Permission: `chown root:instagram-editor /etc/instagram-editor/api.env && chmod 640 /etc/instagram-editor/api.env`
5. Service lagao: `deploy/instagram-editor-api.service` ko `/etc/systemd/system/` me rakho, phir
   `systemctl daemon-reload && systemctl enable --now instagram-editor-api`
   Check: `curl http://127.0.0.1:3200/api/health` → `{"ok":true,...}` aana chahiye.
6. Nginx: `deploy/nginx-instagram.conf` ko `/etc/nginx/sites-enabled/` me rakho,
   usme apna domain likho, phir `nginx -t && systemctl reload nginx`.
   HTTPS ke liye: `certbot --nginx -d tumhara-domain`
7. Telegram bot webhook set karo:
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://tumhara-domain/api/telegram-webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>`
8. Browser me domain kholo — key page pink design ke saath aana chahiye.
   Key bot se `/gen naam din` bhej kar banti hai.

## Notes
- Database apne aap ban jata hai: `/var/lib/instagram-editor/instagram.db`
- Purani keys laani hain to purane server se yehi db file copy kar do (service band karke).
- Larpfy bot connect: `POST /api/public/bot/instagram-key`, header `x-bot-internal-secret`.
- Design badalna ho to `deploy/key-ui-08.js` edit karke naya naam do (key-ui-06.js)
  aur frontend/index.html me naam badal do.
