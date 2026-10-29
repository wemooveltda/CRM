#!/usr/bin/env bash
# Testa as migrations e as regras de segurança (RLS) num PostgreSQL
# temporário, com uma réplica mínima do ambiente do Supabase.
# Cada arquivo de supabase/tests/*.test.sql roda num banco novo.
# Requer os binários do PostgreSQL (initdb, pg_ctl, psql) instalados.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PATH="$PG_BIN:$PATH"
command -v initdb >/dev/null || { echo "PostgreSQL não encontrado (defina PG_BIN)."; exit 1; }

TMP="$(mktemp -d)"
RUN=()
if [ "$(id -u)" = "0" ]; then
  # O PostgreSQL não roda como root.
  chown postgres "$TMP"
  RUN=(runuser -u postgres --)
fi
cleanup() { "${RUN[@]}" pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT

"${RUN[@]}" initdb -D "$TMP/data" -U postgres --auth=trust >/dev/null
"${RUN[@]}" pg_ctl -D "$TMP/data" -o "-k $TMP -c listen_addresses=''" -l "$TMP/pg.log" -w start >/dev/null

# Copia os arquivos para uma pasta que o usuário postgres consegue ler.
cp -r "$ROOT/supabase" "$TMP/supabase"
chmod -R a+rX "$TMP/supabase"

psql_run() { "${RUN[@]}" psql -h "$TMP" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

for test_file in "$TMP"/supabase/tests/*.test.sql; do
  db="test_$(basename "$test_file" .test.sql)"
  "${RUN[@]}" createdb -h "$TMP" -U postgres "$db"
  psql_run -d "$db" -f "$TMP/supabase/tests/support/supabase-stub.sql"
  for migration in "$TMP"/supabase/migrations/*.sql; do
    psql_run -d "$db" -f "$migration"
  done
  psql_run -d "$db" -f "$TMP/supabase/tests/support/test-helpers.sql"
  echo
  echo "### $(basename "$test_file")"
  psql_run -d "$db" -f "$test_file" 2>&1 >/dev/null | sed -e 's/^psql:[^ ]* NOTICE:  //' -e 's/^NOTICE:  //'
done
