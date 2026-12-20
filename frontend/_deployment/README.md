# Instagram and TikTok — VPS restore / AI handoff

Give your AI this folder link (access must be granted in Google Drive):
https://drive.google.com/drive/folders/1unewqzvtpyg6njguh9_p8a-Buu6vFE6F

Suggested request: “These are my Instagram and TikTok editor backups. Read README-DEPLOY.md, download the newest ZIP from each folder, and deploy them on my VPS with separate domains. Preserve existing bots, payments and other apps. Ask for secrets through a secure channel only.”

## What these backups contain

- Instagram is a static, already-built site. Its ZIP contains index.html, assets and deployment instructions.
- TikTok is an already-built Node app. Its ZIP contains client/, server/, server.mjs and deployment instructions. It does not need npm install or a build.
- These are deployable code backups, not Git repositories or full editable source projects. “Clone” here means download and extract, not git clone.
- No passwords, app.env, bot tokens, database exports, user sessions, SSL certificates or private keys are included. Existing remote database/services are still required. Some Instagram assets and payment callback routes depend on existing external services.
- Each ZIP includes _deployment/ with this guide, deploy.sh and a blank TikTok environment template. New code backups keep those files.

## Supported target

Debian 12 / Ubuntu 22.04+ Linux VPS using systemd and Nginx, root access, two distinct domain names. TikTok requires Node.js 22 or newer, with `node` in PATH. Other VPS operating systems need adaptation; this is not a universal one-click installer.

## Restore

1. Download the latest timestamped ZIP from Instagram/ and TikTok/. Drive is private: use an authorized Drive connector or the account owner’s download; a folder link alone is not permission. Never make backups public just to download them.
2. Extract each ZIP into its own staging directory, not directly over an existing app. Inspect the archive first; reject absolute paths, traversal paths and symlinks. Do not extract repository metadata.
3. Install Nginx, unzip, curl and certbot (including python3-certbot-nginx). Install Node.js 22+ for TikTok. Do not change other app/bot services.
4. For TikTok, prepare a private environment file from _deployment/tiktok.env.example. Obtain the real values through secure secret entry or transfer; never paste them in chat or upload them to Drive. The required database settings must match the backend used by the bundled app. Never copy Telegram secrets from another app or start/migrate bots.
5. Inspect the installer, then run as root:

```sh
bash /staging/instagram/_deployment/deploy.sh instagram /staging/instagram instagram.example.com
bash /staging/tiktok/_deployment/deploy.sh tiktok /staging/tiktok tiktok.example.com /root/private-tiktok.env
```

The installer uses new independent paths /var/www/instagram-editor and /opt/tiktok-editor, a separate tiktok-editor service, and TikTok loopback port 3100. It refuses conflicting hostnames, unmanaged destination folders and occupied ports instead of overwriting existing apps. Re-running it updates only the editor it previously installed; a dated local rollback copy is created first.

6. Add DNS A records for both names pointing to the new VPS. After DNS resolves, obtain HTTPS:

```sh
certbot --nginx -d instagram.example.com
certbot --nginx -d tiktok.example.com
```

7. Verify Nginx configuration, both public access-key screens, actual access-key sign-in, one saved reel, graphs, uploaded images, protected actions, and any required external service. Public HTTP success alone does not verify sign-in or bots. Test through HTTPS; plain HTTP is only for initial setup.
8. Add any new domains to the existing auth provider’s allowed origins/redirect URLs when required. Do not move production DNS until the new VPS has been tested.

## Updating and rollback

Download the newest ZIP, inspect/extract to fresh staging, and run the same installer with the same app/domain. For TikTok use the existing private environment file again. Rollback copies are at /var/backups/editor-deployments/; restore only the relevant editor directory and restart tiktok-editor for TikTok. Private settings remain separately at /etc/tiktok-editor/app.env (mode 600).

## Automatic Drive backup on the new VPS

The current VPS already checks changes every minute and uploads separate daily ZIPs. Moving the editors does NOT automatically move that timer. To enable backup on a new VPS, securely provision Drive connector credentials, install Python requests, copy ops/drive_backup.py and configure its app paths to the new destinations. Keep its two Drive folder IDs, a private environment file and a systemd timer; never embed keys in this guide or archives. Ensure only the intended VPS is writing backups, so timestamps do not mix independent deployments. Existing bots and payment systems remain separate and are not restored by these editor archives.