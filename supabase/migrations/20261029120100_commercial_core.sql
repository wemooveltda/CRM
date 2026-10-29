-- Núcleo comercial: etapas do funil, formulários, leads, respostas originais,
-- histórico (etapas, responsáveis, atividades) e tarefas.
--
-- Regras de segurança:
-- * Vendedor vê e altera apenas os leads em que é o responsável (owner_id);
--   tudo que pertence a um lead (respostas, atividades, tarefas, históricos)
--   segue a mesma regra por meio de can_access_lead().
-- * Etapa, status, responsável e valores de fechamento não são alterados por
--   UPDATE direto da API: passam por move_lead_stage() / reassign_lead() (e,
--   na fase de vendas, pelo registro da venda). O histórico de etapas e de
--   responsáveis é gravado por gatilho, qualquer que seja o caminho.
-- * Respostas de formulário são imutáveis; atividades e históricos são
--   somente inclusão.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------

create type public.lead_source as enum (
  'meta_lead_ads',
  'google_ads_lead_form',
  'website',
  'manual',
  'import',
  'other'
);

create type public.lead_status as enum ('open', 'won', 'lost', 'canceled');

create type public.activity_type as enum (
  -- registradas pelo vendedor
  'call', 'whatsapp', 'email', 'meeting', 'note',
  -- registradas pelo sistema
  'stage_change', 'owner_change', 'task', 'quote', 'sale', 'loss', 'reopen', 'system'
);

create type public.task_status as enum ('pending', 'done', 'canceled');

-- ---------------------------------------------------------------------------
-- Etapas do funil
-- ---------------------------------------------------------------------------

create table public.pipeline_stages (
  key        text primary key check (key ~ '^[a-z][a-z0-9_]*$'),
  name       text not null check (char_length(name) between 1 and 60),
  position   integer not null unique,
  is_won     boolean not null default false,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger pipeline_stages_updated_at before update on public.pipeline_stages
  for each row execute function public.set_updated_at();
create trigger pipeline_stages_audit after insert or update or delete on public.pipeline_stages
  for each row execute function public.audit_row('key');

insert into public.pipeline_stages (key, name, position, is_won) values
  ('pending',    'Pendentes',       10, false),
  ('qualified',  'Qualificado',     20, false),
  ('quote_sent', 'Cotação enviada', 30, false),
  ('won',        'Venda',           40, true);

-- ---------------------------------------------------------------------------
-- Formulários de origem
-- ---------------------------------------------------------------------------

create table public.lead_forms (
  id               uuid primary key default gen_random_uuid(),
  platform         public.lead_source not null,
  external_form_id text not null,
  name             text,
  page_id          text,
  -- Snapshot das perguntas do formulário, como a plataforma devolveu.
  questions        jsonb not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (platform, external_form_id)
);

create trigger lead_forms_updated_at before update on public.lead_forms
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Leads
-- ---------------------------------------------------------------------------

create table public.leads (
  id                   uuid primary key default gen_random_uuid(),

  -- Dados cadastrais (nenhum é obrigatório individualmente: depende da origem)
  full_name            text check (char_length(full_name) <= 200),
  email                text check (char_length(email) <= 320),
  phone_raw            text check (char_length(phone_raw) <= 40),
  phone_e164           text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  document             text check (document ~ '^[0-9]{11}$|^[0-9]{14}$'),
  person_type          text check (person_type in ('pf', 'pj')),
  city                 text check (char_length(city) <= 120),
  state                text check (char_length(state) <= 60),

  -- Origem e rastreamento
  source               public.lead_source not null,
  external_id          text,
  form_id              uuid references public.lead_forms (id),
  campaign_external_id text,
  campaign_name        text,
  adset_external_id    text,
  adset_name           text,
  ad_external_id       text,
  ad_name              text,
  gclid                text,
  gbraid               text,
  wbraid               text,
  fbclid               text,
  utm_source           text,
  utm_medium           text,
  utm_campaign         text,
  utm_term             text,
  utm_content          text,
  received_at          timestamptz not null default now(),

  -- Funil
  owner_id             uuid references public.profiles (id),
  stage_key            text not null default 'pending' references public.pipeline_stages (key),
  status               public.lead_status not null default 'open',
  estimated_value      numeric(14, 2) check (estimated_value >= 0),
  won_value            numeric(14, 2) check (won_value >= 0),
  closed_at            timestamptz,
  last_contact_at      timestamptz,
  next_action          text check (char_length(next_action) <= 500),
  next_action_at       timestamptz,
  lost_reason          text check (char_length(lost_reason) <= 500),
  notes                text check (char_length(notes) <= 10000),

  -- Campos normalizados a partir das respostas (as originais ficam em
  -- lead_form_answers). Opcionais: preenchidos só quando há a informação.
  vehicle_category     text,
  desired_km           text,
  contract_term        text,
  contract_type        text,
  intended_timeframe   text,
  is_app_driver        boolean,

  -- Qualidade
  is_valid             boolean not null default true,
  duplicate_of         uuid references public.leads (id),

  created_by           uuid references public.profiles (id) default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  unique (source, external_id),
  check (full_name is not null or email is not null or phone_raw is not null),
  check (duplicate_of is null or duplicate_of <> id)
);

create index leads_owner_stage_idx on public.leads (owner_id, stage_key) where status = 'open';
create index leads_owner_received_idx on public.leads (owner_id, received_at desc);
create index leads_received_idx on public.leads (received_at desc);
create index leads_stage_idx on public.leads (stage_key, received_at desc);
create index leads_phone_idx on public.leads (phone_e164) where phone_e164 is not null;
create index leads_email_idx on public.leads (lower(email)) where email is not null;
create index leads_form_idx on public.leads (form_id) where form_id is not null;
create index leads_next_action_idx on public.leads (owner_id, next_action_at) where next_action_at is not null;

create trigger leads_updated_at before update on public.leads
  for each row execute function public.set_updated_at();
create trigger leads_audit after insert or update on public.leads
  for each row execute function public.audit_row('id');

-- Quem pode ver/alterar o lead (e tudo o que pertence a ele).
create function public.can_access_lead(target_lead uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (public.is_active_member()
          and exists (select 1 from public.leads l
                      where l.id = target_lead and l.owner_id = auth.uid()))
$$;

-- Campos que só mudam pelas funções do funil (nunca por UPDATE direto da API).
create function public.lead_workflow_fields(row_data jsonb) returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'owner_id', row_data -> 'owner_id',
    'stage_key', row_data -> 'stage_key',
    'status', row_data -> 'status',
    'won_value', row_data -> 'won_value',
    'closed_at', row_data -> 'closed_at',
    'source', row_data -> 'source',
    'external_id', row_data -> 'external_id',
    'received_at', row_data -> 'received_at',
    'created_by', row_data -> 'created_by',
    'created_at', row_data -> 'created_at'
  )
$$;

-- Campos que o vendedor pode editar diretamente no próprio lead.
create function public.lead_seller_editable_fields() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'full_name', 'email', 'phone_raw', 'phone_e164', 'document', 'person_type', 'city', 'state',
    'estimated_value', 'last_contact_at', 'next_action', 'next_action_at', 'notes',
    'vehicle_category', 'desired_km', 'contract_term', 'contract_type', 'intended_timeframe',
    'is_app_driver', 'updated_at'
  ]
$$;

-- Validação de INSERT/UPDATE feitos diretamente pela API (papel authenticated).
-- Dentro das funções SECURITY DEFINER do funil, current_user é o dono da
-- função, e esta validação não se aplica.
create function public.leads_guard() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  admin boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  admin := public.is_admin();

  if tg_op = 'INSERT' then
    if new.status <> 'open' or new.won_value is not null or new.closed_at is not null
       or exists (select 1 from public.pipeline_stages s where s.key = new.stage_key and s.is_won) then
      raise exception 'Um lead novo entra aberto e fora da etapa de venda.' using errcode = '42501';
    end if;
    if not admin then
      if new.source <> 'manual' or new.external_id is not null or new.stage_key <> 'pending'
         or new.is_valid is not true or new.duplicate_of is not null then
        raise exception 'Vendedor só cadastra leads manuais, na etapa Pendentes.' using errcode = '42501';
      end if;
    end if;
    new.created_by := auth.uid();
    new.received_at := coalesce(new.received_at, now());
    return new;
  end if;

  -- UPDATE
  if public.lead_workflow_fields(to_jsonb(new)) is distinct from public.lead_workflow_fields(to_jsonb(old)) then
    raise exception 'Etapa, status, responsável e fechamento só mudam pelas ações do funil.'
      using errcode = '42501';
  end if;
  if not admin
     and (to_jsonb(new) - public.lead_seller_editable_fields())
         is distinct from (to_jsonb(old) - public.lead_seller_editable_fields()) then
    raise exception 'Vendedor não pode alterar a origem ou a classificação do lead.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger leads_guard before insert or update on public.leads
  for each row execute function public.leads_guard();

-- ---------------------------------------------------------------------------
-- Respostas dos formulários (originais e imutáveis)
-- ---------------------------------------------------------------------------

create table public.lead_form_submissions (
  id                 uuid primary key default gen_random_uuid(),
  lead_id            uuid not null references public.leads (id) on delete cascade,
  platform           public.lead_source not null,
  external_lead_id   text,
  form_id            uuid references public.lead_forms (id),
  form_name          text,
  submitted_at       timestamptz,
  campaign_external_id text,
  adset_external_id  text,
  ad_external_id     text,
  tracking           jsonb not null default '{}'::jsonb,
  -- Corpo recebido da plataforma, sem alterações.
  raw_payload        jsonb not null,
  -- Lista [{question_key, question_label, values: [...]}] na ordem recebida.
  answers            jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  received_at        timestamptz not null default now(),
  unique (platform, external_lead_id)
);

create index lead_form_submissions_lead_idx on public.lead_form_submissions (lead_id, submitted_at desc);

create table public.lead_form_answers (
  id                bigint generated always as identity primary key,
  submission_id     uuid not null references public.lead_form_submissions (id) on delete cascade,
  position          integer not null check (position >= 0),
  question_key      text not null,
  question_label    text,
  -- Valores exatamente como recebidos (campos de múltipla escolha têm mais de um).
  answer_values     text[] not null,
  -- Valor padronizado para filtros e relatórios; nunca substitui o original.
  answer_normalized text,
  unique (submission_id, position)
);

create index lead_form_answers_question_idx on public.lead_form_answers (question_key);

-- O envio só pode ser religado a outro lead (fusão de duplicados); o resto é imutável.
create function public.lead_form_submissions_immutable() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'lead_id') is distinct from (to_jsonb(old) - 'lead_id') then
    raise exception 'As respostas originais do formulário não podem ser alteradas.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger lead_form_submissions_immutable before update on public.lead_form_submissions
  for each row execute function public.lead_form_submissions_immutable();

create function public.lead_form_answers_immutable() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (to_jsonb(new) - 'answer_normalized') is distinct from (to_jsonb(old) - 'answer_normalized') then
    raise exception 'As respostas originais do formulário não podem ser alteradas.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger lead_form_answers_immutable before update on public.lead_form_answers
  for each row execute function public.lead_form_answers_immutable();

-- ---------------------------------------------------------------------------
-- Histórico
-- ---------------------------------------------------------------------------

create table public.lead_stage_history (
  id         bigint generated always as identity primary key,
  lead_id    uuid not null references public.leads (id) on delete cascade,
  from_stage text references public.pipeline_stages (key),
  to_stage   text not null references public.pipeline_stages (key),
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now(),
  reason     text check (char_length(reason) <= 500)
);

create index lead_stage_history_lead_idx on public.lead_stage_history (lead_id, changed_at);

create table public.lead_assignments (
  id          bigint generated always as identity primary key,
  lead_id     uuid not null references public.leads (id) on delete cascade,
  from_user   uuid references public.profiles (id),
  to_user     uuid references public.profiles (id),
  assigned_by uuid references public.profiles (id),
  method      text not null check (method in ('initial', 'round_robin', 'manual', 'deactivation')),
  reason      text check (char_length(reason) <= 500),
  assigned_at timestamptz not null default now()
);

create index lead_assignments_lead_idx on public.lead_assignments (lead_id, assigned_at);
create index lead_assignments_to_user_idx on public.lead_assignments (to_user, assigned_at desc);

create table public.lead_activities (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  actor_id    uuid references public.profiles (id) default auth.uid(),
  type        public.activity_type not null,
  body        text check (char_length(body) <= 10000),
  payload     jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index lead_activities_lead_idx on public.lead_activities (lead_id, occurred_at desc);

create trigger lead_stage_history_append_only before update or delete on public.lead_stage_history
  for each row execute function public.prevent_change();
create trigger lead_assignments_append_only before update or delete on public.lead_assignments
  for each row execute function public.prevent_change();
create trigger lead_activities_append_only before update or delete on public.lead_activities
  for each row execute function public.prevent_change();

-- Grava o histórico de etapa e de responsável em qualquer caminho de alteração.
-- Motivo e método podem ser informados pelas funções do funil via set_config.
create function public.leads_record_history() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reason text := nullif(current_setting('crm.change_reason', true), '');
  method text := coalesce(nullif(current_setting('crm.assignment_method', true), ''), 'manual');
begin
  if tg_op = 'INSERT' then
    insert into public.lead_stage_history (lead_id, from_stage, to_stage, changed_by, reason)
    values (new.id, null, new.stage_key, auth.uid(), 'Entrada do lead');
    if new.owner_id is not null then
      insert into public.lead_assignments (lead_id, from_user, to_user, assigned_by, method)
      values (new.id, null, new.owner_id, auth.uid(),
              case when method = 'round_robin' then 'round_robin' else 'initial' end);
    end if;
    return null;
  end if;

  if new.stage_key is distinct from old.stage_key then
    insert into public.lead_stage_history (lead_id, from_stage, to_stage, changed_by, reason)
    values (new.id, old.stage_key, new.stage_key, auth.uid(), reason);
    insert into public.lead_activities (lead_id, actor_id, type, body, payload)
    values (new.id, auth.uid(), 'stage_change', reason,
            jsonb_build_object('from', old.stage_key, 'to', new.stage_key));
  end if;

  if new.owner_id is distinct from old.owner_id then
    insert into public.lead_assignments (lead_id, from_user, to_user, assigned_by, method, reason)
    values (new.id, old.owner_id, new.owner_id, auth.uid(), method, reason);
    insert into public.lead_activities (lead_id, actor_id, type, body, payload)
    values (new.id, auth.uid(), 'owner_change', reason,
            jsonb_build_object('from', old.owner_id, 'to', new.owner_id, 'method', method));
    -- Tarefas pendentes acompanham o lead.
    update public.tasks set assignee_id = new.owner_id
    where lead_id = new.id and status = 'pending' and new.owner_id is not null;
  end if;

  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Tarefas e retornos
-- ---------------------------------------------------------------------------

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid not null references public.leads (id) on delete cascade,
  assignee_id  uuid not null references public.profiles (id) default auth.uid(),
  title        text not null check (char_length(title) between 1 and 200),
  description  text check (char_length(description) <= 5000),
  due_at       timestamptz,
  status       public.task_status not null default 'pending',
  completed_at timestamptz,
  completed_by uuid references public.profiles (id),
  created_by   uuid references public.profiles (id) default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((status = 'done') = (completed_at is not null))
);

create index tasks_assignee_due_idx on public.tasks (assignee_id, due_at) where status = 'pending';
create index tasks_lead_idx on public.tasks (lead_id, created_at desc);

create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

create function public.tasks_before_write() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and current_user in ('authenticated', 'anon') then
    new.created_by := auth.uid();
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.completed_at := now();
    new.completed_by := auth.uid();
  elsif new.status <> 'done' then
    new.completed_at := null;
    new.completed_by := null;
  end if;
  if tg_op = 'UPDATE' and current_user in ('authenticated', 'anon')
     and (new.lead_id is distinct from old.lead_id or new.created_by is distinct from old.created_by) then
    raise exception 'Não é possível mover a tarefa para outro lead.' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger tasks_before_write before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

-- O gatilho de histórico usa a tabela de tarefas, por isso é criado depois dela.
create trigger leads_record_history after insert or update of stage_key, owner_id on public.leads
  for each row execute function public.leads_record_history();

-- ---------------------------------------------------------------------------
-- Ações do funil
-- ---------------------------------------------------------------------------

create function public.move_lead_stage(target_lead uuid, new_stage text, change_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lead_row public.leads%rowtype;
  stage_row public.pipeline_stages%rowtype;
begin
  if not public.can_access_lead(target_lead) then
    raise exception 'Lead não encontrado.' using errcode = 'P0002';
  end if;

  select * into lead_row from public.leads where id = target_lead for update;
  select * into stage_row from public.pipeline_stages where key = new_stage;

  if stage_row.key is null or not stage_row.is_active then
    raise exception 'Etapa inválida.' using errcode = '22023';
  end if;
  if stage_row.is_won then
    raise exception 'Para mover para Venda, registre a venda do lead.' using errcode = 'P0001';
  end if;
  if lead_row.status <> 'open' then
    raise exception 'Este lead está encerrado. Reabra-o antes de movê-lo.' using errcode = 'P0001';
  end if;
  if lead_row.stage_key = new_stage then
    return;
  end if;

  perform set_config('crm.change_reason', coalesce(left(btrim(change_reason), 500), ''), true);
  update public.leads set stage_key = new_stage where id = target_lead;
  perform set_config('crm.change_reason', '', true);
end $$;

create function public.reassign_lead(target_lead uuid, new_owner uuid, change_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas o administrador pode alterar o responsável.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles p join public.user_roles r on r.user_id = p.id
    where p.id = new_owner and p.is_active
  ) then
    raise exception 'O novo responsável precisa ser um usuário ativo.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.leads where id = target_lead) then
    raise exception 'Lead não encontrado.' using errcode = 'P0002';
  end if;

  perform set_config('crm.change_reason', coalesce(left(btrim(change_reason), 500), ''), true);
  perform set_config('crm.assignment_method', 'manual', true);
  update public.leads set owner_id = new_owner where id = target_lead and owner_id is distinct from new_owner;
  perform set_config('crm.change_reason', '', true);
  perform set_config('crm.assignment_method', '', true);
end $$;

-- ---------------------------------------------------------------------------
-- Privilégios e RLS
-- ---------------------------------------------------------------------------

alter table public.pipeline_stages enable row level security;
alter table public.lead_forms enable row level security;
alter table public.leads enable row level security;
alter table public.lead_form_submissions enable row level security;
alter table public.lead_form_answers enable row level security;
alter table public.lead_stage_history enable row level security;
alter table public.lead_assignments enable row level security;
alter table public.lead_activities enable row level security;
alter table public.tasks enable row level security;

revoke all on
  public.pipeline_stages, public.lead_forms, public.leads, public.lead_form_submissions,
  public.lead_form_answers, public.lead_stage_history, public.lead_assignments,
  public.lead_activities, public.tasks
from anon, authenticated;

grant select, insert, update on public.pipeline_stages to authenticated;
grant select, insert, update on public.lead_forms to authenticated;
grant select, insert, update on public.leads to authenticated;
grant select, insert on public.lead_form_submissions to authenticated;
grant select, insert on public.lead_form_answers to authenticated;
grant update (answer_normalized) on public.lead_form_answers to authenticated;
grant select on public.lead_stage_history, public.lead_assignments to authenticated;
grant select, insert on public.lead_activities to authenticated;
grant select, insert, update on public.tasks to authenticated;

-- Etapas e formulários: leitura para membros ativos; escrita do administrador.
create policy pipeline_stages_select on public.pipeline_stages for select to authenticated
  using ((select public.is_active_member()));
create policy pipeline_stages_insert on public.pipeline_stages for insert to authenticated
  with check ((select public.is_admin()));
create policy pipeline_stages_update on public.pipeline_stages for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy lead_forms_select on public.lead_forms for select to authenticated
  using ((select public.is_active_member()));
create policy lead_forms_insert on public.lead_forms for insert to authenticated
  with check ((select public.is_admin()));
create policy lead_forms_update on public.lead_forms for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Leads
create policy leads_select on public.leads for select to authenticated
  using ((select public.is_admin())
         or ((select public.is_active_member()) and owner_id = (select auth.uid())));
create policy leads_insert on public.leads for insert to authenticated
  with check ((select public.is_admin())
              or ((select public.is_active_member()) and owner_id = (select auth.uid())));
create policy leads_update on public.leads for update to authenticated
  using ((select public.is_admin())
         or ((select public.is_active_member()) and owner_id = (select auth.uid())))
  with check ((select public.is_admin())
              or ((select public.is_active_member()) and owner_id = (select auth.uid())));

-- Respostas: leitura de quem acessa o lead; inclusão manual só do administrador
-- (as integrações gravam pelo servidor, com a chave secreta).
create policy lead_form_submissions_select on public.lead_form_submissions for select to authenticated
  using (public.can_access_lead(lead_id));
create policy lead_form_submissions_insert on public.lead_form_submissions for insert to authenticated
  with check ((select public.is_admin()));

create policy lead_form_answers_select on public.lead_form_answers for select to authenticated
  using (exists (select 1 from public.lead_form_submissions s
                 where s.id = submission_id and public.can_access_lead(s.lead_id)));
create policy lead_form_answers_insert on public.lead_form_answers for insert to authenticated
  with check ((select public.is_admin()));
create policy lead_form_answers_update on public.lead_form_answers for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Históricos: leitura de quem acessa o lead; gravação só pelos gatilhos.
create policy lead_stage_history_select on public.lead_stage_history for select to authenticated
  using (public.can_access_lead(lead_id));
create policy lead_assignments_select on public.lead_assignments for select to authenticated
  using (public.can_access_lead(lead_id));

-- Atividades: o vendedor registra contatos e observações nos próprios leads.
create policy lead_activities_select on public.lead_activities for select to authenticated
  using (public.can_access_lead(lead_id));
create policy lead_activities_insert on public.lead_activities for insert to authenticated
  with check (public.can_access_lead(lead_id)
              and actor_id = (select auth.uid())
              and type in ('call', 'whatsapp', 'email', 'meeting', 'note'));

-- Tarefas
create policy tasks_select on public.tasks for select to authenticated
  using (public.can_access_lead(lead_id));
create policy tasks_insert on public.tasks for insert to authenticated
  with check (public.can_access_lead(lead_id)
              and ((select public.is_admin()) or assignee_id = (select auth.uid())));
create policy tasks_update on public.tasks for update to authenticated
  using (public.can_access_lead(lead_id))
  with check (public.can_access_lead(lead_id)
              and ((select public.is_admin()) or assignee_id = (select auth.uid())));

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.current_app_role(),
  public.is_admin(),
  public.is_active_member(),
  public.admin_set_user_role(uuid, public.app_role),
  public.admin_set_user_active(uuid, boolean),
  public.admin_update_profile(uuid, text, text),
  public.can_access_lead(uuid),
  public.lead_workflow_fields(jsonb),
  public.lead_seller_editable_fields(),
  public.move_lead_stage(uuid, text, text),
  public.reassign_lead(uuid, uuid, text)
to authenticated;
