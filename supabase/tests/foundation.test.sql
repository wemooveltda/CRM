-- Testes de segurança da fundação: perfis, papéis, auditoria e configurações.
-- Rodar com: npm run test:db
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

-- admin       aaaaaaaa-...   (vira administrador pelo bootstrap)
-- vendedor 1  11111111-...
-- vendedor 2  22222222-...
-- sem papel   44444444-...   (convidado, ainda sem papel atribuído)

\warn
\warn '== Convite cria o perfil, sem papel =='
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.com', '{"full_name": "  Admin Master "}'),
  ('11111111-1111-1111-1111-111111111111', 'vendedor1@example.com', '{"full_name": "Vendedor Um"}'),
  ('22222222-2222-2222-2222-222222222222', 'vendedor2@example.com', '{}'),
  ('44444444-4444-4444-4444-444444444444', 'novo@example.com', '{"role": "admin", "full_name": "Novo"}');
select tests.ok((select full_name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') = 'Admin Master',
  'perfil criado com o nome do convite (sem espaços nas pontas)');
select tests.ok((select count(*) from public.user_roles) = 0,
  'ninguém recebe papel automaticamente, nem pedindo "role" nos metadados');

\warn
\warn '== Primeiro administrador =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', false);
select tests.fails($$select public.bootstrap_first_admin('novo@example.com')$$, '42501',
  'usuário logado não consegue se promover pelo bootstrap');
reset role;
select tests.fails($$select public.bootstrap_first_admin('ninguem@example.com')$$, 'P0002',
  'bootstrap recusa e-mail que não foi convidado');
select tests.ok(public.bootstrap_first_admin('ADMIN@example.com') = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'bootstrap (SQL Editor) cria o primeiro administrador');
select tests.fails($$select public.bootstrap_first_admin('novo@example.com')$$, 'P0001',
  'bootstrap não roda de novo quando já existe administrador');

\warn
\warn '== Visitante sem login =='
set role anon;
select set_config('request.jwt.claims', '', false);
select tests.fails('select count(*) from public.profiles', '42501', 'anon não lê perfis');
select tests.fails('select count(*) from public.user_roles', '42501', 'anon não lê papéis');
select tests.fails('select count(*) from public.app_settings', '42501', 'anon não lê configurações');
select tests.fails('select public.is_admin()', '42501', 'anon não executa funções do CRM');
reset role;

\warn
\warn '== Administrador define os papéis =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', false);
select tests.ok(public.is_admin(), 'admin é reconhecido como administrador');
select tests.ok((select count(*) from public.profiles) = 4, 'admin vê todos os usuários');
select public.admin_set_user_role('11111111-1111-1111-1111-111111111111', 'seller');
select public.admin_set_user_role('22222222-2222-2222-2222-222222222222', 'seller');
select tests.ok((select count(*) from public.user_roles where role = 'seller') = 2, 'admin cadastra dois vendedores');
select tests.fails($$select public.admin_set_user_role('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'seller')$$, 'P0001',
  'o último administrador ativo não pode ser rebaixado');
select tests.fails($$select public.admin_set_user_active('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false)$$, 'P0001',
  'admin não desativa a própria conta');
select tests.fails($$select public.admin_set_user_role('99999999-9999-9999-9999-999999999999', 'seller')$$, 'P0002',
  'papel para usuário inexistente é recusado');
select public.admin_update_profile('22222222-2222-2222-2222-222222222222', ' Vendedor Dois ', ' (11) 90000-0000 ');
select tests.ok((select full_name from public.profiles where id = '22222222-2222-2222-2222-222222222222') = 'Vendedor Dois',
  'admin edita o nome de um vendedor');
select tests.ok((select count(*) from public.audit_logs where table_name = 'user_roles'
                 and actor_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') = 2,
  'as atribuições de papel ficam na auditoria com o autor');
select tests.ok(tests.rows($$update public.app_settings set value = '"America/Sao_Paulo"' where key = 'timezone'$$) = 1,
  'admin altera configurações');
select tests.fails($$update public.audit_logs set action = 'delete'$$, '42501', 'admin não altera a auditoria');
select tests.fails($$delete from public.audit_logs$$, '42501', 'admin não apaga a auditoria');
reset role;

\warn
\warn '== Vendedor não ganha privilégios =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);
select tests.ok(public.current_app_role() = 'seller', 'vendedor é reconhecido como vendedor');
select tests.ok(not public.is_admin(), 'vendedor não é administrador');
select tests.ok((select count(*) from public.profiles) = 1, 'vendedor vê só o próprio perfil');
select tests.ok((select count(*) from public.user_roles) = 1, 'vendedor vê só o próprio papel');
select tests.fails($$insert into public.user_roles (user_id, role) values ('44444444-4444-4444-4444-444444444444', 'admin')$$,
  '42501', 'vendedor não grava papéis');
select tests.fails($$update public.user_roles set role = 'admin' where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', 'vendedor não se promove a administrador');
select tests.fails($$select public.admin_set_user_role('11111111-1111-1111-1111-111111111111', 'admin')$$, '42501',
  'vendedor não usa a função de papéis');
select tests.fails($$select public.admin_set_user_active('22222222-2222-2222-2222-222222222222', false)$$, '42501',
  'vendedor não desativa outros usuários');
select tests.fails($$select public.admin_update_profile('22222222-2222-2222-2222-222222222222', 'x', null)$$, '42501',
  'vendedor não edita outros usuários');
select tests.fails($$update public.profiles set is_active = true where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', 'vendedor não altera o próprio status');
select tests.fails($$update public.profiles set email = 'outro@example.com' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', 'vendedor não altera o próprio e-mail pelo perfil');
select tests.ok(tests.rows($$update public.profiles set full_name = 'Vendedor 1', phone = '11999990000' where id = '11111111-1111-1111-1111-111111111111'$$) = 1,
  'vendedor edita o próprio nome e telefone');
select tests.ok(tests.rows($$update public.profiles set full_name = 'Hackeado' where id = '22222222-2222-2222-2222-222222222222'$$) = 0,
  'vendedor não edita o perfil de outro vendedor');
select tests.ok((select count(*) from public.audit_logs) = 0, 'vendedor não lê a auditoria');
select tests.ok((select count(*) from public.app_settings) = 1, 'vendedor lê as configurações gerais');
select tests.ok(tests.rows($$update public.app_settings set value = '"UTC"' where key = 'timezone'$$) = 0,
  'vendedor não altera configurações');
select tests.fails($$insert into public.app_settings (key, value) values ('x', '1')$$, '42501',
  'vendedor não cria configurações');
select tests.fails($$select public.bootstrap_first_admin('vendedor1@example.com')$$, '42501',
  'vendedor não executa o bootstrap');
select tests.fails($$select public.active_admin_count()$$, '42501', 'funções internas não ficam expostas');
reset role;

\warn
\warn '== Usuário convidado sem papel =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}', false);
select tests.ok(public.current_app_role() is null, 'sem papel atribuído, não há papel efetivo');
select tests.ok((select count(*) from public.app_settings) = 0, 'sem papel, não lê configurações');
select tests.ok((select count(*) from public.profiles) = 1, 'sem papel, vê apenas o próprio perfil');
reset role;

\warn
\warn '== Desativação =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', false);
select public.admin_set_user_active('22222222-2222-2222-2222-222222222222', false);
select tests.ok((select deactivated_at is not null and not is_active from public.profiles
                 where id = '22222222-2222-2222-2222-222222222222'), 'admin desativa um vendedor');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);
select tests.ok(public.current_app_role() is null, 'vendedor desativado perde o papel efetivo, mesmo com sessão válida');
select tests.ok((select count(*) from public.app_settings) = 0, 'vendedor desativado não lê dados do CRM');
select tests.ok(tests.rows($$update public.profiles set full_name = 'x' where id = '22222222-2222-2222-2222-222222222222'$$) = 0,
  'vendedor desativado não edita o perfil');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', false);
select public.admin_set_user_active('22222222-2222-2222-2222-222222222222', true);
select tests.ok((select is_active and deactivated_at is null from public.profiles
                 where id = '22222222-2222-2222-2222-222222222222'), 'admin reativa o vendedor');
select tests.ok((select role from public.user_roles where user_id = '22222222-2222-2222-2222-222222222222') = 'seller',
  'o papel volta junto com a reativação');
-- Segundo administrador: agora o primeiro pode ser rebaixado.
select public.admin_set_user_role('44444444-4444-4444-4444-444444444444', 'admin');
select public.admin_set_user_role('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'seller');
select tests.ok(not public.is_admin(), 'com outro administrador ativo, o papel pode ser trocado');
reset role;

\warn
\warn '== Usuários não são apagados =='
select tests.fails($$delete from auth.users where id = '11111111-1111-1111-1111-111111111111'$$, '23503',
  'apagar o usuário no Auth é bloqueado: o histórico é preservado (use a desativação)');
select tests.fails($$delete from public.audit_logs$$, '42501', 'nem o dono do banco apaga a auditoria');

\warn
\warn 'Todos os testes da fundação passaram.'
