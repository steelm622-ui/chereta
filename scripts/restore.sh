#!/bin/sh
# Restore a backup made by backup.sh. This REPLACES the data in the database.
#   ./scripts/restore.sh backups/chereta-20260101-021500.sql.gz
set -eu
[ $# -eq 1 ] || { echo "Usage: $0 <backup.sql.gz>" >&2; exit 1; }
printf 'This replaces ALL current data with %s. Type YES to continue: ' "$1"; read -r a; [ "$a" = "YES" ] || { echo cancelled; exit 1; }
if [ -n "${DATABASE_URL:-}" ]; then gunzip -c "$1" | psql -v ON_ERROR_STOP=1 "$DATABASE_URL"
else docker compose stop app; gunzip -c "$1" | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U chereta chereta; docker compose start app; fi
echo "Restore finished."
