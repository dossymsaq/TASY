#!/usr/bin/env bash
# Көшірмеден қалпына келтіру: bash deploy/restore.sh backups/qorgau-YYYYMMDD-HHMM.dump backups/files-YYYYMMDD-HHMM.tar.gz
set -euo pipefail
DUMP=$1
FILES=${2:-}
docker compose stop app
docker compose exec -T db pg_restore -U qorgau -d qorgau --clean --if-exists < "$DUMP"
if [ -n "$FILES" ]; then
  docker compose run --rm -v "$(pwd)/$(dirname "$FILES"):/in" --entrypoint sh app -c "rm -rf /data/storage/* && tar -xzf /in/$(basename "$FILES") -C /data/storage"
fi
docker compose start app
echo "Қалпына келтірілді"
