#!/usr/bin/env bash
# Деректер базасы мен файл қоймасының резервтік көшірмесі. 14 күннен ескі көшірмелер өшіріледі.
# Docker сыртында қолмен: PGPASSWORD=... DB_HOST=localhost STORAGE=/path/to/storage bash deploy/backup.sh
set -euo pipefail
DIR=${BACKUP_DIR:-/backups}
HOST=${DB_HOST:-db}
STORAGE=${STORAGE:-/data/storage}
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$DIR"
pg_dump -h "$HOST" -U qorgau -d qorgau -Fc -f "$DIR/qorgau-$STAMP.dump"
tar -czf "$DIR/files-$STAMP.tar.gz" -C "$STORAGE" .
find "$DIR" -name 'qorgau-*.dump' -mtime +14 -delete
find "$DIR" -name 'files-*.tar.gz' -mtime +14 -delete
echo "[backup] $STAMP дайын"
