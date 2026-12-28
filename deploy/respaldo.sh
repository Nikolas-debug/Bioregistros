#!/bin/bash
# Copia de cada base en backups/. La corre cron cada noche; se guardan 14 días.
set -euo pipefail
cd "$(dirname "$0")"

trap 'rm -f "${archivo:-}.tmp"' EXIT
for base in bioregistros cargo; do
  archivo="backups/${base}_$(date +%Y-%m-%d_%H%M%S).dump"
  docker compose exec -T postgres pg_dump -U postgres -Fc --no-owner --no-privileges "$base" < /dev/null > "$archivo.tmp"
  # Un respaldo que no se puede leer no es respaldo.
  docker compose exec -T postgres pg_restore --list < "$archivo.tmp" > /dev/null
  mv "$archivo.tmp" "$archivo"

  find backups -name "${base}_*.dump" -mtime +14 -delete
  echo "$(date '+%F %T') $archivo ($(du -h "$archivo" | cut -f1))"
done
