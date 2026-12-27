#!/bin/sh
# Daily database backup. Keeps the newest 30 files (change KEEP).
#   Docker:      ./scripts/backup.sh               (uses the "db" service of docker-compose.yml)
#   Plain host:  DATABASE_URL=postgres://... ./scripts/backup.sh
# Schedule it, for example with cron:   15 2 * * *  cd /opt/chereta && ./scripts/backup.sh
# Copy the backups to ANOTHER machine or storage as well: a backup on the same disk is not a backup.
set -eu
DIR="${BACKUP_DIR:-./backups}"; KEEP="${KEEP:-30}"
mkdir -p "$DIR"; F="$DIR/chereta-$(date +%Y%m%d-%H%M%S).sql.gz"
if [ -n "${DATABASE_URL:-}" ]; then pg_dump --no-owner --clean --if-exists "$DATABASE_URL" | gzip > "$F"
else docker compose exec -T db pg_dump -U chereta --no-owner --clean --if-exists chereta | gzip > "$F"; fi
[ -s "$F" ] || { echo "Backup is empty, something went wrong" >&2; rm -f "$F"; exit 1; }
ls -1t "$DIR"/chereta-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "Backup written: $F"
