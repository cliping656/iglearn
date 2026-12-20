#!/usr/bin/env bash
set -euo pipefail
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || fail 'Run as root on the destination VPS.'
[[ $# -ge 3 && $# -le 4 ]] || fail 'Usage: deploy.sh instagram|tiktok EXTRACTED_DIRECTORY DOMAIN [PRIVATE_ENV_FILE]'
app=$1; source=$(realpath "$2"); domain=$3; env_file=${4:-}
[[ $app == instagram || $app == tiktok ]] || fail 'Unknown editor.'
[[ $domain =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ && $domain == *.* && $domain != *..* ]] || fail 'Use a lowercase domain name only.'
[[ -d $source ]] || fail 'Staging directory missing.'
command -v nginx >/dev/null || fail 'Install Nginx first.'
command -v systemctl >/dev/null || fail 'systemd is required.'
command -v curl >/dev/null || fail 'Install curl first.'
nginx -t
site=/etc/nginx/sites-available/${app}-editor
enabled=/etc/nginx/sites-enabled/${app}-editor
if [[ $app == instagram ]]; then
  dest=/var/www/instagram-editor
  [[ -f $source/index.html ]] || fail 'Instagram index.html missing.'
else
  dest=/opt/tiktok-editor
  [[ -f $source/server.mjs && -f $source/server/index.mjs && -d $source/client ]] || fail 'TikTok runtime files missing.'
  node_bin=$(command -v node) || fail 'Install Node.js 22+ first.'
  [[ $(node -p 'Number(process.versions.node.split(".")[0])') -ge 22 ]] || fail 'Node.js 22+ required.'
  [[ -n $env_file && -f $env_file ]] || fail 'Private TikTok environment file required.'
  for key in SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY; do
    grep -Eq "^${key}=.+" "$env_file" || fail "Missing private setting: $key"
  done
  if ! systemctl is-active --quiet tiktok-editor && ss -ltnH 'sport = :3100' | grep -q .; then
    fail 'Port 3100 is occupied; do not change another app.'
  fi
fi
[[ $source != "$dest" && $source != "$dest/"* ]] || fail 'Use a separate staging directory.'
if [[ -e $dest && ! -f $dest/.editor-deploy-managed ]]; then
  fail 'Destination is not managed by this installer; refusing overwrite.'
fi
if [[ -e $site ]] && ! grep -q '^# editor-portable-managed$' "$site"; then
  fail 'Existing site is not managed by this installer.'
fi
# Refuse another enabled site claiming this hostname.
for conf in /etc/nginx/sites-enabled/*; do
  [[ -e $conf ]] || continue
  [[ $(realpath "$conf") == "$site" ]] && continue
  if grep -E '^[[:space:]]*server_name[[:space:]]' "$conf" | grep -Fwq "$domain"; then
    fail 'Hostname already belongs to another Nginx site.'
  fi
done
stamp=$(date -u +%Y%m%dT%H%M%S)-$$
backup=/var/backups/editor-deployments/${app}-${stamp}
mkdir -p "$backup" "$dest"
chmod 700 "$backup"
if [[ -f $dest/.editor-deploy-managed ]]; then cp -a "$dest" "$backup/app"; fi
if [[ -f $site ]]; then cp -a "$site" "$backup/nginx.conf"; fi
# Copy only eligible regular editor files, never symlinks or private settings.
python3 - "$source" "$dest" <<'PY'
import shutil, sys
from pathlib import Path
src, dst = map(Path, sys.argv[1:])
excluded = {'.git', 'node_modules', '__pycache__', '.cache', 'logs', 'backups'}
for p in src.rglob('*'):
    rel = p.relative_to(src)
    if any(part.startswith('.env') for part in rel.parts) or set(rel.parts) & excluded:
        continue
    if not p.is_file() or p.is_symlink() or any(x.is_symlink() for x in p.parents if x != src):
        continue
    if p.name.endswith(('.env', '.pem', '.key', '.log', '.zip', '.tgz')) or p.name in {'credentials.json', 'service-account.json', '.editor-deploy-managed'}:
        continue
    target = dst / rel
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(p, target)
    target.chmod(0o644)
PY
touch "$dest/.editor-deploy-managed"
if [[ $app == tiktok ]]; then
  id tiktok-editor >/dev/null 2>&1 || useradd --system --home /opt/tiktok-editor --shell /usr/sbin/nologin tiktok-editor
  mkdir -p /etc/tiktok-editor
  chmod 700 /etc/tiktok-editor
  tmp_env=$(mktemp /etc/tiktok-editor/.env.XXXXXX)
  grep -Ev '^(PORT|NODE_ENV)=' "$env_file" > "$tmp_env"
  printf '\nNODE_ENV=production\nPORT=3100\n' >> "$tmp_env"
  chmod 600 "$tmp_env"
  mv "$tmp_env" /etc/tiktok-editor/app.env
  chown -R tiktok-editor:tiktok-editor "$dest"
  cat > /etc/systemd/system/tiktok-editor.service <<EOF
[Unit]
Description=TikTok editor (independent deployment)
After=network.target
[Service]
User=tiktok-editor
WorkingDirectory=/opt/tiktok-editor
EnvironmentFile=/etc/tiktok-editor/app.env
ExecStart=$node_bin --max-old-space-size=384 server.mjs
Restart=always
NoNewPrivileges=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable tiktok-editor
  systemctl restart tiktok-editor
fi
# Retain an existing managed site on update, including its HTTPS certificate settings.
if [[ ! -f $site ]]; then
  if [[ $app == instagram ]]; then
    cat > "$site" <<EOF
# editor-portable-managed
server {
  listen 80;
  server_name $domain;
  root /var/www/instagram-editor;
  index index.html;
  location = /payments/oxapay/callback { proxy_pass https://xkgjifugwislpbczoduy.supabase.co/functions/v1/oxapay-callback; proxy_ssl_server_name on; proxy_set_header Host xkgjifugwislpbczoduy.supabase.co; }
  location /__l5e/assets-v1/ { proxy_pass https://repo-clone-buddy-16.lovable.app; proxy_ssl_server_name on; proxy_set_header Host repo-clone-buddy-16.lovable.app; }
  location = /sw.js { add_header Cache-Control "no-cache"; add_header Service-Worker-Allowed /; }
  location = /manifest.webmanifest { default_type application/manifest+json; add_header Cache-Control "no-cache"; }
  location = /.well-known/assetlinks.json { default_type application/json; }
  location / { try_files \$uri \$uri/ /index.html; add_header Cache-Control "no-cache"; }
}
EOF
  else
    cat > "$site" <<EOF
# editor-portable-managed
server {
  listen 80;
  server_name $domain;
  location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_http_version 1.1;
    proxy_set_header Host \$host;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_set_header Upgrade \$http_upgrade;
    proxy_set_header Connection "upgrade";
  }
}
EOF
  fi
fi
ln -sfn "$site" "$enabled"
nginx -t || { rm -f "$enabled"; fail "Nginx check failed. Rollback copy: $backup"; }
systemctl reload nginx
curl --retry 5 --retry-connrefused --retry-delay 1 --fail --silent --output /dev/null -H "Host: $domain" http://127.0.0.1/
printf '%s\n' "Installed $app. Rollback copy: $backup. Configure DNS and HTTPS, then test real access-key sign-in."