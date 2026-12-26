#!/bin/bash
# REEMPLAZA la base del servidor por la copia que llega por la entrada:
#   ssh deploy@IP /opt/stonemills/restaurar.sh < railway.dump
# Si ya había base, antes guarda una copia en backups/. Deja la aplicación
# detenida: se enciende después de comparar los conteos.
set -euo pipefail
cd "$(dirname "$0")"

pg() { docker compose exec -T postgres "$@"; }

entrada=$(mktemp backups/entrada.XXXXXX)
trap 'rm -f "$entrada"' EXIT
cat > "$entrada"
pg pg_restore --list < "$entrada" | grep -q 'TABLE DATA public mantenimientos' ||
  { echo "La copia no trae la tabla mantenimientos. No se tocó nada." >&2; exit 1; }

clave=$(sed -n 's/^DB_PASSWORD=//p' bioregistros.env)
[[ $clave =~ ^[0-9a-f]{32,}$ ]] ||
  { echo "DB_PASSWORD en bioregistros.env debe salir de: openssl rand -hex 24" >&2; exit 1; }

docker compose stop bioregistros < /dev/null

existe=$(pg psql -U postgres -tAc "select 1 from pg_database where datname = 'bioregistros'" < /dev/null)
if [ "$existe" = 1 ]; then ./respaldo.sh; fi

pg psql -U postgres -q -v ON_ERROR_STOP=1 <<EOF
select 'create role bioregistros' where not exists (select from pg_roles where rolname = 'bioregistros') \gexec
alter role bioregistros login password '$clave';
drop database if exists bioregistros with (force);
create database bioregistros owner bioregistros;
EOF
pg pg_restore -U postgres --no-owner --no-privileges --role=bioregistros \
  --exit-on-error --single-transaction -d bioregistros < "$entrada"

echo "==> Restaurado. Compare con Railway:"
pg psql -U postgres -d bioregistros < contar.sql
