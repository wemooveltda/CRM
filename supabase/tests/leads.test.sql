-- Testes de segurança do núcleo comercial: isolamento entre vendedores,
-- ações do funil, histórico e respostas de formulário imutáveis.
-- Rodar com: npm run test:db
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

-- admin        aaaaaaaa-...
-- vendedor 1   11111111-...  (lead L1 = 10000000-...)
-- vendedor 2   22222222-...  (lead L2 = 20000000-...)
-- vendedor 3   33333333-...  (desativado, lead L3 = 30000000-...)

select tests.create_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'admin@example.com', 'admin');
select tests.create_user('11111111-1111-1111-1111-111111111111', 'vendedor1@example.com', 'seller');
select tests.create_user('22222222-2222-2222-2222-222222222222', 'vendedor2@example.com', 'seller');
select tests.create_user('33333333-3333-3333-3333-333333333333', 'vendedor3@example.com', 'seller');

-- Dados criados pelo servidor (como faria a integração, fora da API pública).
insert into public.lead_forms (id, platform, external_form_id, name)
values ('f0000000-0000-0000-0000-000000000000', 'meta_lead_ads', 'form-123', 'Assinatura - Leads');

insert into public.leads (id, full_name, phone_raw, phone_e164, city, source, external_id, form_id, owner_id, campaign_name) values
  ('10000000-0000-0000-0000-000000000000', 'Cliente Um',   '(11) 91111-1111', '+5511911111111', 'São Paulo', 'meta_lead_ads', 'lg-1', 'f0000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'Campanha A'),
  ('20000000-0000-0000-0000-000000000000', 'Cliente Dois', '(11) 92222-2222', '+5511922222222', 'Campinas',  'meta_lead_ads', 'lg-2', 'f0000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'Campanha A'),
  ('30000000-0000-0000-0000-000000000000', 'Cliente Três', '(11) 93333-3333', '+5511933333333', 'Santos',    'website',       null,   null,                                   '33333333-3333-3333-3333-333333333333', null);

insert into public.lead_form_submissions (id, lead_id, platform, external_lead_id, form_id, form_name, submitted_at, raw_payload, answers) values
  ('51000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000000', 'meta_lead_ads', 'lg-1', 'f0000000-0000-0000-0000-000000000000', 'Assinatura - Leads', now(),
   '{"id":"lg-1","field_data":[{"name":"vai_utilizar_o_carro_como_motorista_de_app?","values":["Não"]}]}',
   '[{"question_key":"vai_utilizar_o_carro_como_motorista_de_app?","question_label":"Vai utilizar o carro como motorista de app?","values":["Não"]}]'),
  ('52000000-0000-0000-0000-000000000000', '20000000-0000-0000-0000-000000000000', 'meta_lead_ads', 'lg-2', 'f0000000-0000-0000-0000-000000000000', 'Assinatura - Leads', now(),
   '{"id":"lg-2","field_data":[{"name":"categoria_de_carro","values":["SUV"]}]}',
   '[{"question_key":"categoria_de_carro","question_label":"Categoria de Carro","values":["SUV"]}]');

insert into public.lead_form_answers (submission_id, position, question_key, question_label, answer_values) values
  ('51000000-0000-0000-0000-000000000000', 0, 'vai_utilizar_o_carro_como_motorista_de_app?', 'Vai utilizar o carro como motorista de app?', '{Não}'),
  ('52000000-0000-0000-0000-000000000000', 0, 'categoria_de_carro', 'Categoria de Carro', '{SUV}');

insert into public.lead_activities (lead_id, actor_id, type, body) values
  ('20000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'note', 'Observação privada do vendedor 2');
insert into public.tasks (id, lead_id, assignee_id, title, created_by) values
  ('71000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'Ligar para o cliente 1', '11111111-1111-1111-1111-111111111111'),
  ('72000000-0000-0000-0000-000000000000', '20000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'Ligar para o cliente 2', '22222222-2222-2222-2222-222222222222');

update public.profiles set is_active = false, deactivated_at = now() where id = '33333333-3333-3333-3333-333333333333';

\warn
\warn '== Entrada do lead gera histórico =='
select tests.ok((select count(*) from public.lead_stage_history where to_stage = 'pending' and from_stage is null) = 3,
  'cada lead novo registra a entrada em Pendentes');
select tests.ok((select count(*) from public.lead_assignments where method = 'initial') = 3,
  'cada lead novo registra o responsável inicial');
select tests.fails($$insert into public.leads (source, external_id, full_name) values ('meta_lead_ads', 'lg-1', 'Repetido')$$,
  '23505', 'o mesmo lead externo não entra duas vezes');
select tests.fails($$insert into public.leads (source) values ('manual')$$, '23514',
  'lead precisa de nome, e-mail ou telefone');

\warn
\warn '== Visitante sem login =='
set role anon;
select set_config('request.jwt.claims', '', false);
select tests.fails('select count(*) from public.leads', '42501', 'anon não lê leads');
select tests.fails('select count(*) from public.lead_form_answers', '42501', 'anon não lê respostas');
select tests.fails($$insert into public.leads (source, full_name) values ('manual', 'x')$$, '42501', 'anon não cria leads');
reset role;

\warn
\warn '== Vendedor 1: isolamento =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);
select tests.ok((select count(*) from public.leads) = 1, 'vê apenas o próprio lead');
select tests.ok((select count(*) from public.leads where id = '20000000-0000-0000-0000-000000000000') = 0,
  'não lê o lead do vendedor 2 nem pedindo pelo id');
select tests.ok((select count(*) from public.leads where owner_id = '22222222-2222-2222-2222-222222222222') = 0,
  'não lê leads do vendedor 2 filtrando pelo responsável');
select tests.ok((select count(*) from public.lead_form_submissions) = 1, 'vê só os envios de formulário dos próprios leads');
select tests.ok((select count(*) from public.lead_form_answers) = 1, 'vê só as respostas dos próprios leads');
select tests.ok((select count(*) from public.lead_form_answers a
                 join public.lead_form_submissions s on s.id = a.submission_id
                 where s.lead_id = '20000000-0000-0000-0000-000000000000') = 0,
  'não lê as respostas do lead do vendedor 2');
select tests.ok((select count(*) from public.lead_activities where lead_id = '20000000-0000-0000-0000-000000000000') = 0,
  'não lê as observações do vendedor 2');
select tests.ok((select count(*) from public.tasks) = 1, 'vê só as próprias tarefas');
select tests.ok((select count(*) from public.lead_stage_history where lead_id = '20000000-0000-0000-0000-000000000000') = 0,
  'não lê o histórico de etapas do vendedor 2');
select tests.ok((select count(*) from public.lead_assignments where lead_id = '20000000-0000-0000-0000-000000000000') = 0,
  'não lê o histórico de atribuições do vendedor 2');
select tests.ok(not public.can_access_lead('20000000-0000-0000-0000-000000000000'), 'can_access_lead nega o lead alheio');
select tests.ok((select count(*) from public.profiles) = 1, 'não lê dados de outros vendedores');

\warn
\warn '== Vendedor 1: alterações proibidas =='
select tests.ok(tests.rows($$update public.leads set notes = 'invasão' where id = '20000000-0000-0000-0000-000000000000'$$) = 0,
  'não altera o lead do vendedor 2');
select tests.fails($$update public.leads set owner_id = '22222222-2222-2222-2222-222222222222' where id = '10000000-0000-0000-0000-000000000000'$$,
  '42501', 'não repassa o lead para outro vendedor');
select tests.fails($$update public.leads set stage_key = 'won' where id = '10000000-0000-0000-0000-000000000000'$$,
  '42501', 'não muda a etapa por UPDATE direto');
select tests.fails($$update public.leads set status = 'won', won_value = 1000 where id = '10000000-0000-0000-0000-000000000000'$$,
  '42501', 'não marca venda por UPDATE direto');
select tests.fails($$update public.leads set campaign_name = 'Outra' where id = '10000000-0000-0000-0000-000000000000'$$,
  '42501', 'não altera a origem do lead');
select tests.fails($$update public.leads set is_valid = false where id = '10000000-0000-0000-0000-000000000000'$$,
  '42501', 'não altera a classificação do lead');
select tests.ok(tests.rows($$update public.leads set notes = 'Prefere contato à tarde', next_action = 'Ligar', next_action_at = now() + interval '1 day' where id = '10000000-0000-0000-0000-000000000000'$$) = 1,
  'edita observações e próxima ação do próprio lead');
select tests.fails($$insert into public.leads (source, full_name, owner_id) values ('manual', 'Para o colega', '22222222-2222-2222-2222-222222222222')$$,
  '42501', 'não cria lead em nome de outro vendedor');
select tests.fails($$insert into public.leads (source, full_name, owner_id) values ('meta_lead_ads', 'Falso', '11111111-1111-1111-1111-111111111111')$$,
  '42501', 'não cria lead fingindo origem de anúncio');
select tests.fails($$insert into public.leads (source, full_name, owner_id, stage_key) values ('manual', 'Venda falsa', '11111111-1111-1111-1111-111111111111', 'won')$$,
  '42501', 'não cria lead já na etapa de venda');
select tests.fails($$delete from public.leads where id = '10000000-0000-0000-0000-000000000000'$$, '42501',
  'não apaga leads');

\warn
\warn '== Vendedor 1: cadastro manual e funil =='
insert into public.leads (id, source, full_name, phone_raw, owner_id)
values ('11000000-0000-0000-0000-000000000000', 'manual', 'Indicação', '11900000000', '11111111-1111-1111-1111-111111111111');
select tests.ok((select created_by from public.leads where id = '11000000-0000-0000-0000-000000000000') = '11111111-1111-1111-1111-111111111111',
  'cadastra lead manual para si, com autoria registrada');
select tests.ok((select count(*) from public.lead_stage_history where lead_id = '11000000-0000-0000-0000-000000000000') = 1,
  'o histórico do lead manual é visível para o vendedor');
select public.move_lead_stage('10000000-0000-0000-0000-000000000000', 'qualified', 'Tem interesse em SUV');
select tests.ok((select stage_key from public.leads where id = '10000000-0000-0000-0000-000000000000') = 'qualified',
  'move o próprio lead pelo funil');
select tests.ok((select count(*) from public.lead_stage_history
                 where lead_id = '10000000-0000-0000-0000-000000000000' and from_stage = 'pending' and to_stage = 'qualified'
                   and changed_by = '11111111-1111-1111-1111-111111111111' and reason = 'Tem interesse em SUV') = 1,
  'a mudança de etapa fica no histórico com autor e motivo');
select tests.ok((select count(*) from public.lead_activities
                 where lead_id = '10000000-0000-0000-0000-000000000000' and type = 'stage_change') = 1,
  'a mudança de etapa aparece nas atividades');
select tests.fails($$select public.move_lead_stage('20000000-0000-0000-0000-000000000000', 'qualified')$$, 'P0002',
  'não move o lead do vendedor 2');
select tests.fails($$select public.move_lead_stage('10000000-0000-0000-0000-000000000000', 'won')$$, 'P0001',
  'Venda exige o registro da venda');
select tests.fails($$select public.move_lead_stage('10000000-0000-0000-0000-000000000000', 'inexistente')$$, '22023',
  'etapa inválida é recusada');
select tests.fails($$select public.reassign_lead('10000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222')$$,
  '42501', 'vendedor não reatribui leads');

\warn
\warn '== Vendedor 1: atividades e tarefas =='
select tests.ok(tests.rows($$insert into public.lead_activities (lead_id, actor_id, type, body) values ('10000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'call', 'Cliente atendeu')$$) = 1,
  'registra contato no próprio lead');
select tests.fails($$insert into public.lead_activities (lead_id, actor_id, type, body) values ('20000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'note', 'x')$$,
  '42501', 'não registra atividade no lead do vendedor 2');
select tests.fails($$insert into public.lead_activities (lead_id, actor_id, type) values ('10000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'sale')$$,
  '42501', 'não registra eventos de sistema (ex.: venda) como atividade');
select tests.fails($$insert into public.lead_activities (lead_id, actor_id, type) values ('10000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'note')$$,
  '42501', 'não registra atividade em nome de outro usuário');
select tests.fails($$update public.lead_activities set body = 'editado'$$, '42501', 'não edita atividades');
select tests.fails($$delete from public.lead_activities$$, '42501', 'não apaga atividades');
select tests.fails($$insert into public.tasks (lead_id, title) values ('20000000-0000-0000-0000-000000000000', 'x')$$,
  '42501', 'não cria tarefa no lead do vendedor 2');
select tests.fails($$insert into public.tasks (lead_id, title, assignee_id) values ('10000000-0000-0000-0000-000000000000', 'x', '22222222-2222-2222-2222-222222222222')$$,
  '42501', 'não atribui tarefa a outro vendedor');
select tests.ok(tests.rows($$update public.tasks set status = 'done' where id = '71000000-0000-0000-0000-000000000000'$$) = 1,
  'conclui a própria tarefa');
select tests.ok((select completed_at is not null and completed_by = '11111111-1111-1111-1111-111111111111'
                 from public.tasks where id = '71000000-0000-0000-0000-000000000000'),
  'a conclusão registra data e autor');
select tests.ok(tests.rows($$update public.tasks set status = 'done' where id = '72000000-0000-0000-0000-000000000000'$$) = 0,
  'não conclui tarefa do vendedor 2');

\warn
\warn '== Vendedor 1: respostas do formulário =='
select tests.fails($$insert into public.lead_form_submissions (lead_id, platform, raw_payload) values ('10000000-0000-0000-0000-000000000000', 'manual', '{}')$$,
  '42501', 'não cria envio de formulário');
select tests.fails($$update public.lead_form_answers set answer_values = '{Sim}'$$, '42501',
  'não altera a resposta original');
select tests.ok(tests.rows($$update public.lead_form_answers set answer_normalized = 'nao'$$) = 0,
  'não padroniza respostas (tarefa do administrador)');
reset role;

\warn
\warn '== Respostas originais são imutáveis (mesmo no servidor) =='
select tests.fails($$update public.lead_form_submissions set raw_payload = '{}' where id = '51000000-0000-0000-0000-000000000000'$$,
  '42501', 'o payload original não muda');
select tests.fails($$update public.lead_form_answers set answer_values = '{Sim}' where submission_id = '51000000-0000-0000-0000-000000000000'$$,
  '42501', 'a resposta original não muda');
select tests.ok(tests.rows($$update public.lead_form_answers set answer_normalized = 'nao' where submission_id = '51000000-0000-0000-0000-000000000000'$$) = 1,
  'o valor padronizado é gravado à parte');
select tests.ok((select answer_values = '{Não}' from public.lead_form_answers where submission_id = '51000000-0000-0000-0000-000000000000'),
  'a resposta original continua intacta');
select tests.fails($$update public.lead_stage_history set reason = 'x'$$, '42501', 'o histórico de etapas não muda');
select tests.fails($$delete from public.lead_assignments$$, '42501', 'o histórico de atribuições não é apagado');

\warn
\warn '== Vendedor desativado =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}', false);
select tests.ok((select count(*) from public.leads) = 0, 'não vê nem os próprios leads');
select tests.ok((select count(*) from public.pipeline_stages) = 0, 'não lê nem as etapas do funil');
select tests.fails($$insert into public.leads (source, full_name, owner_id) values ('manual', 'x', '33333333-3333-3333-3333-333333333333')$$,
  '42501', 'não cria leads');
reset role;
select tests.ok((select owner_id from public.leads where id = '30000000-0000-0000-0000-000000000000') = '33333333-3333-3333-3333-333333333333',
  'o lead e o histórico do vendedor desativado são preservados');

\warn
\warn '== Administrador =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', false);
select tests.ok((select count(*) from public.leads) = 4, 'vê todos os leads');
select tests.ok((select count(*) from public.lead_form_answers) = 2, 'vê todas as respostas');
select tests.ok((select count(*) from public.lead_activities where type = 'note') = 1, 'vê as observações de todos');
insert into public.tasks (id, lead_id, assignee_id, title)
values ('73000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'Retorno pendente');
select public.reassign_lead('10000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'Redistribuição');
select tests.ok((select owner_id from public.leads where id = '10000000-0000-0000-0000-000000000000') = '22222222-2222-2222-2222-222222222222',
  'reatribui o lead');
select tests.ok((select count(*) from public.lead_assignments
                 where lead_id = '10000000-0000-0000-0000-000000000000' and method = 'manual'
                   and from_user = '11111111-1111-1111-1111-111111111111' and to_user = '22222222-2222-2222-2222-222222222222'
                   and assigned_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and reason = 'Redistribuição') = 1,
  'a reatribuição fica no histórico com autor e motivo');
select tests.ok((select assignee_id from public.tasks where id = '73000000-0000-0000-0000-000000000000') = '22222222-2222-2222-2222-222222222222',
  'tarefas pendentes acompanham o novo responsável');
select tests.ok((select assignee_id from public.tasks where id = '71000000-0000-0000-0000-000000000000') = '11111111-1111-1111-1111-111111111111',
  'tarefas concluídas mantêm quem as fez');
select tests.fails($$select public.reassign_lead('20000000-0000-0000-0000-000000000000', '33333333-3333-3333-3333-333333333333')$$,
  'P0001', 'não atribui lead a vendedor desativado');
select tests.fails($$update public.leads set stage_key = 'qualified' where id = '20000000-0000-0000-0000-000000000000'$$,
  '42501', 'nem o admin muda a etapa sem passar pelo funil (o histórico é garantido)');
select tests.ok(tests.rows($$update public.leads set is_valid = false, campaign_name = 'Campanha B' where id = '30000000-0000-0000-0000-000000000000'$$) = 1,
  'admin corrige origem e classificação');
select tests.ok((select count(*) from public.audit_logs where table_name = 'leads' and record_id = '30000000-0000-0000-0000-000000000000'
                 and action = 'update' and actor_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') = 1,
  'a correção fica na auditoria');
reset role;

\warn
\warn '== Depois da reatribuição =='
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', false);
select tests.ok((select count(*) from public.leads where id = '10000000-0000-0000-0000-000000000000') = 0,
  'o vendedor anterior perde o acesso ao lead');
select tests.ok((select count(*) from public.lead_form_answers) = 0, 'e às respostas dele');
reset role;
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', false);
select tests.ok((select count(*) from public.leads where id = '10000000-0000-0000-0000-000000000000') = 1,
  'o novo responsável passa a ver o lead');
select tests.ok((select count(*) from public.lead_activities where lead_id = '10000000-0000-0000-0000-000000000000') >= 3,
  'e todo o histórico de atividades dele');
select tests.fails($$insert into public.pipeline_stages (key, name, position) values ('lost', 'Perdido', 50)$$,
  '42501', 'vendedor não cria etapas do funil');
reset role;

\warn
\warn 'Todos os testes do núcleo comercial passaram.'
