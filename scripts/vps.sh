#!/usr/bin/env bash
# Ads2Pub on the shared Ubuntu 24.04 VPS "zenviq-bot": nginx -> next start (systemd) -> Supabase.
# The server also runs PaisaX (pm2, port 3000, nginx site "paisax") and a Telegram bot, so this
# only adds its own user, service, cron file and nginx site. It never touches system packages,
# SSH, the firewall or the other sites.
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
#   ads2pub backup         save the database to shared/backups and repeat that every night.
#                          Needs pg_dump of the database's version or newer; restoring: WEBSITE-ADS.md
#
# The domain must be proxied by Cloudflare: country targeting reads CF-IPCountry, so nginx refuses
# ads2pub.com requests that did not come through Cloudflare (they could forge that header).
set -euo pipefail

DOMAIN=ads2pub.com
REPO=https://github.com/Samirsain/ads20.git
BRANCH=main
BASE=/var/www/ads2pub
APP_USER=ads2pub
# The live version runs on one of these, the next one starts on the other. 3000 is PaisaX.
PORTS=(3001 3002)
UPSTREAM=$BASE/shared/upstream.conf
SITE=/etc/nginx/sites-available/ads2pub
SELF=$(readlink -f "$0")

say() { printf '\n== %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
as_app() { runuser -u "$APP_USER" -- env HOME="$BASE" "$@"; }
# Builds run at low priority with a memory cap, so PaisaX and the bot keep running.
limited() {
  systemd-run --quiet --scope -p CPUWeight=20 -p MemoryHigh=1200M -p MemoryMax=1400M \
    runuser -u "$APP_USER" -- env HOME="$BASE" "$@"
}

# 404 = app is up AND the database answered; a database failure gives 500.
healthy() { # $1 = port
  local code=none
  for _ in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "http://127.0.0.1:$1/t/vps-health-check" || true)
    [ "$code" = 404 ] && return 0
    sleep 1
  done
  echo "health check: last status was $code"
  return 1
}

live_port() {
  local p
  for p in "${PORTS[@]}"; do
    if systemctl is-active -q "ads2pub@$p"; then echo "$p"; return; fi
  done
}

point_current() { ln -sfn "$1" "$BASE/current.new" && mv -T "$BASE/current.new" "$BASE/current"; }

# Starts release $1 beside the live one, moves nginx over once it is healthy, then stops the old
# one. Until that point the old version keeps serving, so a bad release causes no downtime.
activate() {
  local old new=${PORTS[0]} before
  old=$(live_port)
  if [ "$old" = "$new" ]; then new=${PORTS[1]}; fi
  before=$(readlink -f "$BASE/current" || true)
  point_current "$1"
  systemctl restart "ads2pub@$new" || true
  if ! healthy "$new"; then
    journalctl -u "ads2pub@$new" -n 40 --no-pager
    systemctl stop "ads2pub@$new"
    if [ -d "$before/.next" ]; then point_current "$before"; fi
    return 1
  fi
  echo "server 127.0.0.1:$new;" > "$UPSTREAM"
  if ! nginx -t; then
    if [ -n "$old" ]; then echo "server 127.0.0.1:$old;" > "$UPSTREAM"; fi
    systemctl stop "ads2pub@$new"
    if [ -d "$before/.next" ]; then point_current "$before"; fi
    return 1
  fi
  systemctl reload nginx
  systemctl enable -q "ads2pub@$new"
  if [ -n "$old" ]; then
    sleep 5 # let requests nginx already sent to the old version finish
    systemctl disable -q --now "ads2pub@$old"
  fi
}

write_unit() {
  say "App service"
  cat > /etc/systemd/system/ads2pub@.service <<EOF
[Unit]
Description=Ads2Pub (Next.js) on port %i
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
WorkingDirectory=$BASE/current
Environment=NODE_ENV=production
# Uploaded ad pictures and videos, outside the releases so a deploy keeps them.
Environment=UPLOAD_DIR=$BASE/shared/uploads
# A power cut leaves 0-byte cached images; one is enough to disable Next's image cache until restart.
ExecStartPre=-/usr/bin/find .next/cache/images -type f -size 0 -delete
# Without a heap limit node lets garbage pile up past MemoryMax and is killed, which visitors
# see as an outage. With one it cleans up in time.
ExecStart=/usr/bin/node --max-old-space-size=640 node_modules/next/dist/bin/next start -H 127.0.0.1 -p %i
Restart=always
RestartSec=3
# Next can hang on shutdown while it waits for open connections.
TimeoutStopSec=20
# A leak here restarts Ads2Pub instead of starving PaisaX and the bot.
MemoryMax=1200M
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
}

write_site() {
  local cf
  say "nginx site"
  cf=$(curl -fsS https://www.cloudflare.com/ips-v4; echo; curl -fsS https://www.cloudflare.com/ips-v6)
  cf=$(grep -E '^[0-9a-f.:]+/[0-9]+$' <<< "$cf")
  [ "$(wc -l <<< "$cf")" -ge 10 ] || die "could not read Cloudflare's IP list"
  if [ -f "$SITE" ]; then cp "$SITE" "$SITE.old"; fi
  cat > "$SITE" <<EOF
# Written by scripts/vps.sh in the ads20 repo.
# No query string in the log: postbacks can carry the secret in it.
log_format ads2pub '\$remote_addr [\$time_iso8601] "\$request_method \$uri" \$status \$body_bytes_sent \$request_time';

# 1 = the connection itself came from Cloudflare (or from this server, for testing)
geo \$realip_remote_addr \$ads2pub_trusted {
    default 0;
    127.0.0.1 1;
$(sed 's/.*/    & 1;/' <<< "$cf")
}

upstream ads2pub {
    include $UPSTREAM;
}

server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN www.$DOMAIN;
    access_log off;
    return 308 https://www.$DOMAIN\$request_uri;
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name $DOMAIN;
    ssl_certificate $BASE/shared/origin.pem;
    ssl_certificate_key $BASE/shared/origin.key;
    access_log off;
    return 308 https://www.$DOMAIN\$request_uri;
}
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name www.$DOMAIN;
    ssl_certificate $BASE/shared/origin.pem;
    ssl_certificate_key $BASE/shared/origin.key;
    access_log /var/log/nginx/ads2pub.log ads2pub;
    add_header Strict-Transport-Security "max-age=63072000" always;
    server_tokens off;
    client_max_body_size 2m;
$(sed 's/.*/    set_real_ip_from &;/' <<< "$cf")
    real_ip_header CF-Connecting-IP;
    if (\$ads2pub_trusted = 0) { return 403; }

    proxy_http_version 1.1;
    # Visitors often leave before the redirect arrives. Dropping the request then loses the click,
    # because Next saves it only after the response ends.
    proxy_ignore_client_abort on;
    proxy_set_header Host \$host;
    proxy_set_header X-Forwarded-Host \$host;
    proxy_set_header X-Forwarded-Proto https;
    # Overwritten, not appended: the app trusts the first address.
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_set_header X-Real-IP \$remote_addr;
    # Visitors could forge these; the app reads the first one before CF-IPCountry.
    proxy_set_header X-Vercel-IP-Country "";
    proxy_set_header X-Country-Code "";

    location / {
        proxy_pass http://ads2pub;
    }
    # Ad videos are up to 50 MB (src/lib/uploads.ts); only an admin gets past the app's check.
    location = /api/admin/ads/upload {
        client_max_body_size 51m;
        proxy_pass http://ads2pub;
    }
}
EOF
  # zz-: loads after "paisax", which must stay the default site for unknown hosts on port 443.
  ln -sfn "$SITE" /etc/nginx/sites-enabled/zz-ads2pub
  if ! nginx -t; then
    if [ -f "$SITE.old" ]; then
      mv "$SITE.old" "$SITE"
      die "nginx config is invalid, the previous one was put back"
    fi
    rm /etc/nginx/sites-enabled/zz-ads2pub
    die "nginx config is invalid, so the Ads2Pub site was not enabled"
  fi
  systemctl reload nginx
}

setup() {
  local f k
  for f in node npm git nginx openssl flock; do
    command -v "$f" >/dev/null || die "$f is not installed"
  done
  [ -s /root/ads2pub.env ] || [ -s "$BASE/shared/ads2pub.env" ] || die "/root/ads2pub.env is missing"
  [ "$(date +%Z)" = UTC ] || die "the cron time below expects the server clock to be UTC"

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
  for f in "$BASE"/shared/*; do
    if [ -f "$f" ]; then chown root:root "$f"; chmod 600 "$f"; fi
  done
  chown "$APP_USER:$APP_USER" "$BASE/shared/ads2pub.env"
  for k in DATABASE_URL JWT_SECRET_ADMIN JWT_SECRET_PUBLISHER JWT_SECRET_TRAFFIC CRON_SECRET NEXT_PUBLIC_APP_URL; do
    grep -qE "^$k=.+" "$BASE/shared/ads2pub.env" || die "$k is not set in $BASE/shared/ads2pub.env"
  done

  write_unit
  if [ "$SELF" != /usr/local/sbin/ads2pub ]; then install -m 755 "$SELF" /usr/local/sbin/ads2pub; fi

  deploy

  say "Reward cron: 18:40 UTC = 00:10 IST, same as vercel.json"
  echo '40 18 * * * root /usr/local/sbin/ads2pub cron 2>&1 | logger -t ads2pub-cron' > /etc/cron.d/ads2pub

  write_site
}

deploy() {
  local rel previous d
  exec 9> /run/lock/ads2pub-deploy
  flock -n 9 || die "another deploy is running"
  # Service and site settings can change with a release. Neither touches the running version.
  install -d -o "$APP_USER" -g "$APP_USER" -m 755 "$BASE/shared/uploads"
  write_unit
  if [ -e /etc/nginx/sites-enabled/zz-ads2pub ]; then write_site; fi

  rel=$BASE/releases/$(date +%Y%m%d-%H%M%S)
  previous=$(readlink -f "$BASE/current" || true)

  [ "$(df --output=avail -m "$BASE" | tail -n 1)" -gt 3000 ] || die "less than 3 GB of disk is free"

  say "Building $BRANCH in $rel"
  as_app git clone -q --depth 1 -b "$BRANCH" "$REPO" "$rel"
  # A failed build must not fill the disk; the live release is not touched before activate.
  # shellcheck disable=SC2064
  trap "rm -rf '$rel'; echo 'Build failed, the live release was not changed' >&2" ERR
  as_app ln -s "$BASE/shared/ads2pub.env" "$rel/.env"
  (
    cd "$rel"
    # Not npm ci: the lock file is written on Windows and lacks some Linux-only optional packages.
    limited npm install --no-audit --no-fund
    # Google Fonts now and then sends an answer next/font cannot read, so a failed build gets one more try.
    limited env NODE_OPTIONS=--max-old-space-size=2048 npm run build ||
      limited env NODE_OPTIONS=--max-old-space-size=2048 npm run build
    rm -rf .next/cache/webpack
  )
  trap - ERR

  say "Switching"
  if ! activate "$rel"; then
    rm -rf "$rel"
    die "the new release is unhealthy (log above), the live one was not changed"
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
  activate "$previous" || die "$previous is unhealthy too, the live one was not changed"
  say "Live: $previous"
}

run_cron() {
  local secret
  secret=$(sed -nE 's/^CRON_SECRET=//p' "$BASE/shared/ads2pub.env" | tail -n 1 | sed -E "s/^[\"']//; s/[\"']\$//")
  # Header comes from stdin so the secret never shows in the process list.
  printf 'Authorization: Bearer %s\n' "$secret" |
    curl -fsS --max-time 300 -H @- "http://127.0.0.1:$(live_port)/api/cron/leaderboard-rewards"
  echo
}

# Prints the connection as PG* variables, so the password never shows in the process list.
db_env() { # $1 = env file
  node -e '
    const line = (k) => require("fs").readFileSync(process.argv[1], "utf8").match(new RegExp("^" + k + "=(.+)$", "m"))
    const url = new URL((line("DIRECT_URL") || line("DATABASE_URL"))[1].trim().replace(/^["\x27]|["\x27]$/g, ""))
    const local = /^(localhost|127\.0\.0\.1)$/.test(url.hostname)
    const out = { PGHOST: url.hostname, PGPORT: url.port || "5432", PGUSER: decodeURIComponent(url.username),
      PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: url.pathname.slice(1), PGSSLMODE: local ? "prefer" : "require" }
    for (const k in out) console.log("export " + k + "=\x27" + out[k].replace(/\x27/g, "\x27\\\x27\x27") + "\x27")
  ' "$1"
}

backup() {
  local dir=$BASE/shared/backups file env
  command -v pg_dump >/dev/null || die "pg_dump is not installed (package postgresql-client, same major version as the database or newer)"
  [ "$(df --output=avail -m "$BASE" | tail -n 1)" -gt 1500 ] || die "less than 1.5 GB of disk is free"
  mkdir -p "$dir"
  chmod 700 "$dir"
  rm -f "$dir"/*.part # left by an interrupted run
  file=$dir/ads2pub-$(date +%Y%m%d-%H%M%S).dump
  env=$(db_env "$BASE/shared/ads2pub.env")
  # The raw ad log is deleted after a day anyway; its totals are in AdSlotDailyStat.
  if ! (umask 077; eval "$env"; nice pg_dump -Fc -n public --no-owner --no-privileges \
    --exclude-table-data='"AdRequest"' --exclude-table-data='"AdEvent"' -f "$file.part"); then
    rm -f "$file.part"
    die "the backup failed, older backups are untouched"
  fi
  pg_restore -l "$file.part" | grep 'TABLE DATA public Publisher ' >/dev/null || die "$file.part is incomplete, older backups are untouched"
  mv "$file.part" "$file"
  # Only after a good new one: keep the newest 7.
  find "$dir" -name 'ads2pub-*.dump' | sort -r | tail -n +8 | xargs -r rm --
  # 21:30 UTC = 03:00 IST. A systemd timer, because the server has no cron.
  if [ ! -e /etc/systemd/system/ads2pub-backup.timer ]; then
    printf '[Unit]\nDescription=Ads2Pub database backup\nWants=network-online.target\nAfter=network-online.target\n\n[Service]\nType=oneshot\nExecStart=/usr/local/sbin/ads2pub backup\nTimeoutStartSec=30min\n' > /etc/systemd/system/ads2pub-backup.service
    printf '[Unit]\nDescription=Nightly Ads2Pub database backup\n\n[Timer]\nOnCalendar=*-*-* 21:30:00 UTC\nPersistent=true\n\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/ads2pub-backup.timer
    systemctl daemon-reload
    systemctl enable -q --now ads2pub-backup.timer
  fi
  say "Saved $file ($(du -h "$file" | cut -f1)), repeated every night at 03:00 IST"
}

case "${1:-}" in
  setup | deploy | rollback | cron | backup) ;;
  *) sed -n '2,21p' "$SELF"; exit 1 ;;
esac
[ "$(id -u)" = 0 ] || die "run as root"
cd / # the app user cannot read /root, and git refuses to run from an unreadable directory
case "$1" in
  cron) run_cron ;;
  *) "$1" ;;
esac
