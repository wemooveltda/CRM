-- Fundação do CRM: perfis, papéis, auditoria e configurações.
--
-- Regras de segurança:
-- * O papel (admin/vendedor) fica em user_roles, que nenhum usuário grava
--   diretamente: só pelas funções de administrador abaixo.
-- * Usuário desativado perde o papel efetivo (current_app_role() = null) e,
--   com ele, todo acesso aos dados, mesmo que ainda tenha uma sessão válida.
-- * anon não acessa nada.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

-- Novos perfis (gerente, supervisor) entram com ALTER TYPE ... ADD VALUE e
-- políticas próprias; nenhum privilégio é concedido a um papel sem política.
create type public.app_role as enum ('admin', 'seller');

-- ---------------------------------------------------------------------------
-- Funções utilitárias
-- ---------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------------

create table public.profiles (
  id             uuid primary key references auth.users (id) on delete restrict,
  email          text not null,
  full_name      text not null default '' check (char_length(full_name) <= 120),
  phone          text check (phone is null or char_length(phone) <= 30),
  is_active      boolean not null default true,
  deactivated_at timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (is_active or deactivated_at is not null)
);

comment on table public.profiles is
  'Usuários do CRM. Não são apagados: desativar preserva o histórico comercial (on delete restrict).';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o perfil quando o Supabase Auth cria o usuário (convite do administrador).
-- O papel NÃO vem dos metadados do usuário: é atribuído pelo administrador.
create function public.handle_new_auth_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_auth_user();

create function public.handle_auth_user_email_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;

create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.handle_auth_user_email_change();

-- ---------------------------------------------------------------------------
-- Papéis
-- ---------------------------------------------------------------------------

create table public.user_roles (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles (id),
  granted_at timestamptz not null default now()
);

comment on table public.user_roles is
  'Papel de cada usuário. Gravado apenas por admin_set_user_role() e bootstrap_first_admin().';

-- Papel efetivo de quem faz a requisição: null se não tem papel ou está desativado.
create function public.current_app_role() returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select r.role
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.user_id = auth.uid() and p.is_active
$$;

create function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() = 'admin', false)
$$;

create function public.is_active_member() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() is not null
$$;

create function public.active_admin_count() returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.user_roles r
  join public.profiles p on p.id = r.user_id
  where r.role = 'admin' and p.is_active
$$;

-- ---------------------------------------------------------------------------
-- Auditoria (somente inclusão)
-- ---------------------------------------------------------------------------

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,
  action      text not null check (action in ('insert', 'update', 'delete')),
  table_name  text not null,
  record_id   text,
  old_data    jsonb,
  new_data    jsonb
);

create index audit_logs_table_record_idx on public.audit_logs (table_name, record_id);
create index audit_logs_occurred_at_idx on public.audit_logs (occurred_at desc);

-- Uso: execute function public.audit_row('<coluna da chave>'); padrão 'id'.
create function public.audit_row() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  pk_column text := coalesce(tg_argv[0], 'id');
  old_json  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_json  jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and old_json = new_json then
    return null;
  end if;
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(new_json, old_json) ->> pk_column,
    old_json,
    new_json
  );
  return null;
end $$;

create function public.prevent_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Registros de % não podem ser alterados nem apagados.', tg_table_name
    using errcode = '42501';
end $$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function public.prevent_change();

create trigger profiles_audit after insert or update on public.profiles
  for each row execute function public.audit_row('id');
create trigger user_roles_audit after insert or update or delete on public.user_roles
  for each row execute function public.audit_row('user_id');

-- ---------------------------------------------------------------------------
-- Configurações gerais
-- ---------------------------------------------------------------------------

create table public.app_settings (
  key         text primary key check (key ~ '^[a-z][a-z0-9_.]*$'),
  value       jsonb not null,
  description text,
  updated_by  uuid references public.profiles (id) default auth.uid(),
  updated_at  timestamptz not null default now()
);

create trigger app_settings_updated_at before update on public.app_settings
  for each row execute function public.set_updated_at();
create trigger app_settings_audit after insert or update or delete on public.app_settings
  for each row execute function public.audit_row('key');

insert into public.app_settings (key, value, description) values
  ('timezone', '"America/Sao_Paulo"', 'Fuso horário usado em datas, filtros e indicadores.');

-- ---------------------------------------------------------------------------
-- Funções administrativas
-- ---------------------------------------------------------------------------

create function public.admin_set_user_role(target_user uuid, new_role public.app_role) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_is_active_admin boolean;
begin
  if not public.is_admin() then
    raise exception 'Apenas o administrador pode alterar papéis.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from public.user_roles r join public.profiles p on p.id = r.user_id
    where r.user_id = target_user and r.role = 'admin' and p.is_active
  ) into target_is_active_admin;

  if target_is_active_admin and new_role <> 'admin' and public.active_admin_count() <= 1 then
    raise exception 'Não é possível remover o último administrador ativo.' using errcode = 'P0001';
  end if;

  insert into public.user_roles (user_id, role, granted_by)
  values (target_user, new_role, auth.uid())
  on conflict (user_id) do update
    set role = excluded.role, granted_by = excluded.granted_by, granted_at = now()
    where public.user_roles.role is distinct from excluded.role;
end $$;

create function public.admin_set_user_active(target_user uuid, active boolean) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas o administrador pode ativar ou desativar usuários.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;
  if not active and target_user = auth.uid() then
    raise exception 'Você não pode desativar a própria conta.' using errcode = 'P0001';
  end if;

  update public.profiles
  set is_active = active,
      deactivated_at = case when active then null else coalesce(deactivated_at, now()) end
  where id = target_user and is_active is distinct from active;
end $$;

create function public.admin_update_profile(target_user uuid, new_full_name text, new_phone text) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas o administrador pode editar outros usuários.' using errcode = '42501';
  end if;
  update public.profiles
  set full_name = left(btrim(coalesce(new_full_name, '')), 120),
      phone = nullif(btrim(coalesce(new_phone, '')), '')
  where id = target_user;
  if not found then
    raise exception 'Usuário não encontrado.' using errcode = 'P0002';
  end if;
end $$;

-- Cria o primeiro administrador. Executar UMA vez no SQL Editor do Supabase,
-- depois de convidar o usuário pelo painel (Authentication > Users > Invite).
-- Não é acessível pela API e recusa rodar se já existir um administrador.
create function public.bootstrap_first_admin(admin_email text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid;
begin
  if exists (select 1 from public.user_roles where role = 'admin') then
    raise exception 'Já existe um administrador. Use a tela de usuários do CRM.' using errcode = 'P0001';
  end if;
  select id into target from public.profiles where lower(email) = lower(btrim(admin_email));
  if target is null then
    raise exception 'Nenhum usuário com o e-mail %. Convide-o primeiro em Authentication > Users.', admin_email
      using errcode = 'P0002';
  end if;
  insert into public.user_roles (user_id, role) values (target, 'admin');
  return target;
end $$;

-- ---------------------------------------------------------------------------
-- Privilégios e RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

revoke all on public.profiles, public.user_roles, public.audit_logs, public.app_settings
  from anon, authenticated;

grant select on public.profiles to authenticated;
-- Cada usuário edita só o próprio nome e telefone; o resto passa pelas funções.
grant update (full_name, phone) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.audit_logs to authenticated;
grant select, insert, update on public.app_settings to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and is_active)
  with check (id = (select auth.uid()));

create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.is_admin()));

create policy app_settings_select on public.app_settings for select to authenticated
  using ((select public.is_active_member()));
create policy app_settings_insert on public.app_settings for insert to authenticated
  with check ((select public.is_admin()));
create policy app_settings_update on public.app_settings for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- Funções: por padrão o PostgreSQL concede EXECUTE a PUBLIC.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.current_app_role(),
  public.is_admin(),
  public.is_active_member(),
  public.admin_set_user_role(uuid, public.app_role),
  public.admin_set_user_active(uuid, boolean),
  public.admin_update_profile(uuid, text, text)
to authenticated;
-- bootstrap_first_admin, active_admin_count, audit_row e os gatilhos ficam sem
-- acesso pela API.
