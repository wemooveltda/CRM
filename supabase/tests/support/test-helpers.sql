-- Funções de apoio dos testes de banco.
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.ok(condition boolean, label text) returns void
language plpgsql as $$
begin
  if condition is not true then
    raise exception 'FALHOU: %', label;
  end if;
  raise notice '✓ %', label;
end $$;

-- Executa o SQL e exige que ele falhe com o código esperado.
create function tests.fails(statement text, expected_state text, label text) returns void
language plpgsql as $$
begin
  execute statement;
  raise exception 'FALHOU: % (deveria ter sido bloqueado)', label;
exception when others then
  if sqlstate = expected_state then
    raise notice '✓ %', label;
  elsif sqlerrm like 'FALHOU:%' then
    raise;
  else
    raise exception 'FALHOU: % (erro inesperado % - %)', label, sqlstate, sqlerrm;
  end if;
end $$;

-- Executa o SQL e devolve quantas linhas ele afetou.
create function tests.rows(statement text) returns integer
language plpgsql as $$
declare
  affected integer;
begin
  execute statement;
  get diagnostics affected = row_count;
  return affected;
end $$;

grant execute on all functions in schema tests to anon, authenticated;


-- Usuários usados nos testes (criados como postgres, fora da API).
create function tests.create_user(user_id uuid, user_email text, user_role public.app_role default null)
returns void
language plpgsql as $$
begin
  insert into auth.users (id, email, raw_user_meta_data)
  values (user_id, user_email, jsonb_build_object('full_name', split_part(user_email, '@', 1)));
  if user_role is not null then
    insert into public.user_roles (user_id, role) values (user_id, user_role);
  end if;
end $$;
