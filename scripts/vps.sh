#!/usr/bin/env bash
# Ads2Pub on a single Ubuntu 24.04 VPS: nginx -> next start (systemd) -> Supabase.
#
#   bash vps.sh setup      once, as root. Needs these files in /root first:
#                            ads2pub.env   production env (same keys as .env.example)
#                            origin.pem    Cloudflare Origin Certificate (optional, see below)
#                            origin.key    its private key
#                          Without a certificate it makes a self-signed one: Cloudflare SSL mode
#                          "Full" accepts that, "Full (strict)" needs the Origin Certificate.
#   ads2pub deploy         build the latest main, then switch to it (old version serves meanwhile)
#   ads2pub rollback       go back to the previous release
#   ads2pub cron           run the leaderboard reward job now
#
# The domain must be proxied by Cloudflare: country targeting reads CF-IPCountry, and the firewall
# only accepts web traffic from Cloudflare so visitors cannot forge that header or their IP.
set -euo pipefail

DOMAIN=ads2pub.com
REPO=https://github.com/Samirsain/ads20.git
BRANCH=main
BASE=/var/www/ads2pub
APP_USER=ads2pub
PORT=3000
SELF=$(readlink -f "$0")

say() { printf '\n== %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
as_app() { runuser -u "$APP_USER" -- env HOME="$BASE" "$@"; }

# 404 = app is up AND the database answered; a database failure gives 500.
healthy() {
  local code=none
  for _ in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "http://127.0.0.1:$PORT/t/vps-health-check" || true)
    [ "$code" = 404 ] && return 0
    sleep 1
  done
  echo "health check: last status was $code"
  return 1
}

activate() { # $1 = release directory
  ln -sfn "$1" "$BASE/current.new"
  mv -T "$BASE/current.new" "$BASE/current"
  systemctl restart ads2pub
}

setup() {
  local f k cf range
  [ -s /root/ads2pub.env ] || [ -s "$BASE/shared/ads2pub.env" ] || die "/root/ads2pub.env is missing"

  say "Packages"
  export DEBIAN_FRONTEND=noninteractive
  timedatectl set-timezone UTC # the cron time below is UTC
  apt-get update -qq
  apt-get upgrade -y -qq -o Dpkg::Options::=--force-confold
  apt-get install -y -qq curl ca-certificates git nginx ufw cron unattended-upgrades
  if [[ "$(node -v 2>/dev/null || true)" != v24* ]]; then
    curl -fsSL https://deb.nodesource.com/setup_24.x -o /root/nodesource.sh
    bash /root/nodesource.sh
    apt-get install -y -qq nodejs
  fi

  say "2 GB swap, so next build does not run out of memory"
  if [[ "$(swapon --show)" != */swapfile* ]]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi

  say "User, folders, secrets"
  id "$APP_USER" &>/dev/null || useradd --system --home-dir "$BASE" --shell /usr/sbin/nologin "$APP_USER"
  mkdir -p "$BASE/releases" "$BASE/shared"
  chown "$APP_USER:$APP_USER" "$BASE" "$BASE/releases"
  for f in ads2pub.env origin.pem origin.key; do
    if [ -s "/root/$f" ]; then mv "/root/$f" "$BASE/shared/$f"; fi
  done
  if [ ! -s "$BASE/shared/origin.pem" ]; then
    openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=$DOMAIN" \
      -addext "subjectAltName=DNS:$DOMAIN,DNS:www.$DOMAIN" \
      -keyout "$BASE/shared/origin.key" -out "$BASE/shared/origin.pem" 2>/dev/null
  fi
  sed -i 's/\r$//' "$BASE/shared/ads2pub.env"
  chown root:root "$BASE"/shared/*
  chmod 600 "$BASE"/shared/*
  chown "$APP_USER:$APP_USER" "$BASE/shared/ads2pub.env"
  for k in DATABASE_URL JWT_SECRET_ADMIN JWT_SECRET_PUBLISHER JWT_SECRET_TRAFFIC CRON_SECRET NEXT_PUBLIC_APP_URL; do
    grep -qE "^$k=.+" "$BASE/shared/ads2pub.env" || die "$k is not set in $BASE/shared/ads2pub.env"
  done

  say "App service"
  cat > /etc/systemd/system/ads2pub.service <<EOF
[Unit]
Description=Ads2Pub (Next.js)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$BASE/current
Environment=NODE_ENV=production
ExecStart=/usr/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p $PORT
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
  mkdir -p /etc/systemd/journald.conf.d
  printf '[Journal]\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/ads2pub.conf
  systemctl restart systemd-journald
  systemctl daemon-reload
  systemctl enable ads2pub

  say "Reward cron: 18:40 UTC = 00:10 IST, same as vercel.json"
  if [ "$SELF" != /usr/local/sbin/ads2pub ]; then install -m 755 "$SELF" /usr/local/sbin/ads2pub; fi
  echo '40 18 * * * root /usr/local/sbin/ads2pub cron 2>&1 | logger -t ads2pub-cron' > /etc/cron.d/ads2pub

  say "nginx"
  cf=$(curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6)
  cf=$(grep -E '^[0-9a-f.:]+/[0-9]+$' <<< "$cf")
  [ "$(wc -l <<< "$cf")" -ge 10 ] || die "could not read Cloudflare's IP list"
  {
    sed 's/.*/set_real_ip_from &;/' <<< "$cf"
    echo 'real_ip_header CF-Connecting-IP;'
  } > /etc/nginx/conf.d/cloudflare.conf
  cat > /etc/nginx/sites-available/ads2pub <<EOF
# No query string in the log: postbacks can carry the secret in it.
log_format noquery '\$remote_addr [\$time_iso8601] "\$request_method \$uri" \$status \$body_bytes_sent \$request_time';

server {
    listen 80 default_server;
    listen [::]:80 default_server;
    access_log off;
    return 308 https://www.$DOMAIN\$request_uri;
}
server {
    listen 443 ssl http2 default_server;
    listen [::]:443 ssl http2 default_server;
    ssl_reject_handshake on;
}
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name $DOMAIN;
    ssl_certificate $BASE/shared/origin.pem;
    ssl_certificate_key $BASE/shared/origin.key;
    access_log off;
    return 308 https://www.$DOMAIN\$request_uri;
}
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name www.$DOMAIN;
    ssl_certificate $BASE/shared/origin.pem;
    ssl_certificate_key $BASE/shared/origin.key;
    access_log /var/log/nginx/access.log noquery;
    add_header Strict-Transport-Security "max-age=63072000" always;
    server_tokens off;
    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Forwarded-Proto https;
        # Overwritten, not appended: the app trusts the first address.
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Real-IP \$remote_addr;
        # Visitors could forge these; the app reads the first one before CF-IPCountry.
        proxy_set_header X-Vercel-IP-Country "";
        proxy_set_header X-Country-Code "";
    }
}
EOF
  rm -f /etc/nginx/sites-enabled/default
  ln -sfn /etc/nginx/sites-available/ads2pub /etc/nginx/sites-enabled/ads2pub
  nginx -t
  systemctl enable nginx
  systemctl restart nginx

  say "Firewall: SSH open, web only from Cloudflare"
  ufw allow 22/tcp
  while read -r range; do
    ufw allow proto tcp from "$range" to any port 80,443
  done <<< "$cf"
  ufw --force enable

  say "SSH"
  if [ -s /root/.ssh/authorized_keys ]; then
    # 00-: sshd keeps the first value it reads, so this must come before cloud-init's file
    printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin prohibit-password\n' \
      > /etc/ssh/sshd_config.d/00-ads2pub.conf
    sshd -t
    systemctl reload ssh
    echo "password login is now off, key login only"
  else
    echo "WARNING: no SSH key in /root/.ssh/authorized_keys, so password login stays ON"
  fi

  deploy
}

deploy() {
  local rel previous d
  exec 9> /run/lock/ads2pub-deploy
  flock -n 9 || die "another deploy is running"
  rel=$BASE/releases/$(date +%Y%m%d-%H%M%S)
  previous=$(readlink -f "$BASE/current" || true)

  say "Building $BRANCH in $rel"
  as_app git clone -q --depth 1 -b "$BRANCH" "$REPO" "$rel"
  # A failed build must not fill the disk; the live release is not touched before activate.
  # shellcheck disable=SC2064
  trap "rm -rf '$rel'; echo 'Build failed, the live release was not changed' >&2" ERR
  as_app ln -s "$BASE/shared/ads2pub.env" "$rel/.env"
  (
    cd "$rel"
    as_app npm ci --no-audit --no-fund
    as_app nice -n 10 env NODE_OPTIONS=--max-old-space-size=2048 npm run build
    rm -rf .next/cache/webpack
  )
  trap - ERR

  say "Switching"
  activate "$rel"
  if ! healthy; then
    journalctl -u ads2pub -n 40 --no-pager
    if [ -d "$previous/.next" ]; then
      activate "$previous"
      rm -rf "$rel"
      die "new release is unhealthy, went back to $previous"
    fi
    die "app is unhealthy (log above)"
  fi

  # Keep only the new release and the one that was live before it (15 GB disk).
  for d in "$BASE"/releases/*/; do
    d=${d%/}
    if [ "$d" != "$rel" ] && [ "$d" != "$previous" ]; then rm -rf "$d"; fi
  done
  install -m 755 "$rel/scripts/vps.sh" /usr/local/sbin/ads2pub.new
  mv /usr/local/sbin/ads2pub.new /usr/local/sbin/ads2pub
  say "Live: $(as_app git -C "$rel" log -1 --format='%h %s')"
}

rollback() {
  local live d previous=
  live=$(readlink -f "$BASE/current")
  for d in "$BASE"/releases/*/; do
    d=${d%/}
    if [ "$d" != "$live" ] && [ -f "$d/.next/BUILD_ID" ]; then previous=$d; fi
  done
  [ -n "$previous" ] || die "no other release to go back to"
  activate "$previous"
  healthy || die "$previous is unhealthy too: journalctl -u ads2pub -n 50"
  say "Live: $previous"
}

run_cron() {
  local secret
  secret=$(sed -nE 's/^CRON_SECRET=//p' "$BASE/shared/ads2pub.env" | tail -n 1 | sed -E "s/^[\"']//; s/[\"']\$//")
  # Header comes from stdin so the secret never shows in the process list.
  printf 'Authorization: Bearer %s\n' "$secret" |
    curl -fsS --max-time 300 -H @- "http://127.0.0.1:$PORT/api/cron/leaderboard-rewards"
  echo
}

case "${1:-}" in
  setup | deploy | rollback | cron) ;;
  *) sed -n '2,15p' "$SELF"; exit 1 ;;
esac
[ "$(id -u)" = 0 ] || die "run as root"
cd / # the app user cannot read /root, and git refuses to run from an unreadable directory
case "$1" in
  cron) run_cron ;;
  *) "$1" ;;
esac
