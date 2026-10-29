#!/usr/bin/env bash
# Roda as migrations e os testes de RLS contra um PostgreSQL do Supabase de
# verdade (imagem supabase/postgres ou um banco local do CLI), sem a réplica
# simplificada. Cada arquivo de teste roda numa transação desfeita no fim:
# nada fica gravado no banco.
#
#   SUPABASE_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:db:supabase
#
# NUNCA aponte para o banco de produção.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
URL="${SUPABASE_TEST_DB_URL:?Defina SUPABASE_TEST_DB_URL (banco local de testes).}"

case "$URL" in
  *127.0.0.1*|*localhost*) ;;
  *) echo "Recusado: SUPABASE_TEST_DB_URL precisa ser um banco local."; exit 1 ;;
esac

if [ "$(psql "$URL" -Atc "select to_regtype('public.app_role') is not null")" = "t" ]; then
  echo "Este banco já tem as migrações do CRM aplicadas. Use um banco local limpo (ex.: um contêiner novo)."
  exit 1
fi

# A imagem supabase/postgres traz o auth.uid() antigo (só request.jwt.claim.sub).
# O serviço de Auth (GoTrue) o atualiza nas próprias migrations para ler
# request.jwt.claims, como no Supabase hospedado. Sem o contêiner do Auth,
# aplicamos a mesma atualização com o superusuário (SUPABASE_TEST_ADMIN_URL).
if ! psql "$URL" -Atc "select pg_get_functiondef('auth.uid'::regproc)" | grep -q "request.jwt.claims"; then
  ADMIN_URL="${SUPABASE_TEST_ADMIN_URL:?auth.uid() desatualizado: defina SUPABASE_TEST_ADMIN_URL (superusuário supabase_admin do banco local).}"
  psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
SQL
fi

for test_file in "$ROOT"/supabase/tests/*.test.sql; do
  echo
  echo "### $(basename "$test_file") (Supabase real)"
  {
    echo "begin;"
    for migration in "$ROOT"/supabase/migrations/*.sql; do cat "$migration"; echo; done
    cat "$ROOT/supabase/tests/support/test-helpers.sql"; echo
    cat "$test_file"; echo
    echo "rollback;"
  } | psql "$URL" -v ON_ERROR_STOP=1 -q -f - 2>&1 >/dev/null | sed -e 's/^psql:[^ ]* NOTICE:  //' -e 's/^NOTICE:  //'
done
