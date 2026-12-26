#!/bin/bash
# Copia de la base en backups/. La corre cron cada noche; se guardan 14 días.
set -euo pipefail
cd "$(dirname "$0")"

archivo="backups/bioregistros_$(date +%Y-%m-%d_%H%M%S).dump"
trap 'rm -f "$archivo.tmp"' EXIT
docker compose exec -T postgres pg_dump -U postgres -Fc --no-owner --no-privileges bioregistros < /dev/null > "$archivo.tmp"
# Un respaldo que no se puede leer no es respaldo.
docker compose exec -T postgres pg_restore --list < "$archivo.tmp" > /dev/null
mv "$archivo.tmp" "$archivo"

find backups -name 'bioregistros_*.dump' -mtime +14 -delete
echo "$(date '+%F %T') $archivo ($(du -h "$archivo" | cut -f1))"
