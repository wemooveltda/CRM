# WeMoove CRM

CRM comercial da WeMoove: leads, funil, tarefas, cotações, vendas, marketing e
indicadores financeiros, com dados persistentes no banco próprio da empresa.

> **Status: Fase 2 (fundação).** Estão prontos o banco com as regras de
> acesso, o login, o layout e a gestão de usuários. Telas de leads, funil,
> integrações (Meta Ads e Google Ads) e indicadores chegam nas próximas fases.
> Veja [Status das fases](#status-das-fases).

## Stack

- **Next.js 16** (App Router, React 19, TypeScript) — interface e backend (Server Actions e Route Handlers)
- **Tailwind CSS 4** — identidade visual em `src/app/globals.css`
- **Supabase** — PostgreSQL, Auth e Row Level Security (RLS)
- **Vitest + Testing Library** — testes da aplicação
- **Testes SQL** — regras de segurança testadas direto no PostgreSQL
- Hospedagem prevista: **Vercel**

## Estrutura

```
src/
  app/                    rotas (telas e endpoints)
    (crm)/                área logada: layout com menu lateral
      visao-geral/  perfil/  admin/usuarios/
    entrar/  recuperar-senha/  nova-senha/  sem-acesso/  auth/confirm/
  components/             componentes reutilizáveis (ui/, shell/, brand/)
  features/<área>/        regras de cada área: components/ actions/ data/ lib/
  lib/supabase/           clientes do Supabase (navegador, servidor, admin)
  proxy.ts                renova a sessão e manda quem não está logado para o login
  types/database.ts       tipos do banco
supabase/
  migrations/             migrações SQL versionadas (fonte da verdade do banco)
  tests/                  testes de segurança (RLS) em SQL
  templates/              e-mails de convite e recuperação de senha
  config.toml             configuração do Supabase local (CLI)
scripts/                  scripts de teste do banco
```

## Segurança: como as permissões funcionam

As regras ficam **no banco** (RLS e funções SQL), não só na interface:

| Recurso | Administrador master | Vendedor |
|---|---|---|
| Leads e tudo ligado a eles (respostas, atividades, tarefas, históricos) | todos | só os leads em que é o responsável |
| Mudar etapa do funil | `move_lead_stage()` | `move_lead_stage()` nos próprios leads |
| Trocar o responsável | `reassign_lead()` | não |
| Usuários e papéis | `admin_set_user_role()`, `admin_set_user_active()`, `admin_update_profile()` | só o próprio nome e telefone |
| Auditoria (`audit_logs`) | leitura | não |
| Configurações (`app_settings`) | leitura e escrita | leitura |

Regras importantes:

- **O papel fica em `user_roles`**, que nenhum usuário grava diretamente. Não existe campo de perfil que conceda acesso administrativo.
- **Usuário desativado perde todo o acesso aos dados na hora**, mesmo com sessão aberta. O histórico dele é preservado, e usuários nunca são apagados.
- **Etapa, status, responsável e fechamento** não mudam por UPDATE direto: passam pelas funções do funil. O histórico de etapas e de responsáveis é gravado por gatilho, qualquer que seja o caminho.
- **Mover para "Venda" exige registrar a venda**, o que entra na fase de vendas. Até lá, o banco recusa.
- **Respostas de formulário são imutáveis**: a original nunca muda, e o valor padronizado fica em coluna separada.
- **Atividades, históricos e auditoria são somente inclusão**: não podem ser editados nem apagados.
- **`anon` (visitante sem login) não acessa nenhuma tabela nem função.**
- **A Secret Key do Supabase só existe no servidor** (`src/lib/supabase/admin.ts` importa `server-only`). As variáveis `NEXT_PUBLIC_*` recusam chaves secretas.

## Variáveis de ambiente

| Variável | Onde obter | Visibilidade |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase › Project Settings › API › Project URL | pública |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase › Project Settings › API Keys › Publishable key (`sb_publishable_...`) | pública |
| `SUPABASE_SECRET_KEY` | Supabase › Project Settings › API Keys › Secret key (`sb_secret_...`) | **somente servidor** |
| `SITE_URL` | endereço público do CRM, ex.: `https://crm.seudominio.com.br` | servidor |

Em desenvolvimento, copie `.env.example` para `.env.local` e preencha.
Na Vercel, cadastre em *Settings › Environment Variables* e marque a
`SUPABASE_SECRET_KEY` como **Sensitive**. Nunca coloque valores reais em
arquivos versionados.

Sem a `SUPABASE_SECRET_KEY`, o CRM funciona, mas **não envia convites** e,
ao desativar alguém, bloqueia o acesso aos dados sem bloquear o login no
Auth. A tela informa exatamente isso.

## Configurar o Supabase (produção)

1. **Crie o projeto** na região *South America (São Paulo)*. Não exige plano pago para começar. Backups automáticos e PITR dependem do plano (veja [Backup](#backup-e-recuperação)).
2. **Aplique as migrações** (a partir desta pasta):
   ```bash
   npx supabase login
   npx supabase link --project-ref <id-do-projeto>
   npx supabase db push
   ```
3. **Authentication › Sign In / Providers**:
   - desligue *Allow new users to sign up* (usuários entram só por convite);
   - em *Email*, mantenha *Confirm email* ligado;
   - em *Password*, use comprimento mínimo **8** e exija **letras e números**.
4. **Authentication › URL Configuration**:
   - *Site URL*: o endereço do CRM (igual a `SITE_URL`);
   - *Redirect URLs*: `https://<seu-dominio>/auth/confirm`.
5. **Authentication › Emails › Templates**: use os modelos de `supabase/templates/`:
   - *Invite user*: conteúdo de `invite.html`;
   - *Reset password*: conteúdo de `recovery.html`.

   Eles levam o link para `/auth/confirm?token_hash=...`, que funciona em qualquer navegador.
6. **SMTP próprio** (*Authentication › Emails › SMTP Settings*): o envio padrão do Supabase tem limite baixo por hora e serve só para testes. Configure um provedor de e-mail antes de convidar a equipe.
7. **Primeiro administrador**:
   1. Em *Authentication › Users › Invite user*, convide o e-mail do administrador master.
   2. Ele aceita o convite e define a senha.
   3. No *SQL Editor*, execute uma única vez:
      ```sql
      select public.bootstrap_first_admin('email-do-administrador@wemoove.com.br');
      ```
      A função recusa rodar de novo e não é acessível pela API.
8. **Vendedores**: o administrador entra no CRM e usa *Usuários e vendedores › Convidar usuário*. Nenhuma senha é criada por terceiros: cada pessoa define a sua pelo link do convite.

## Desenvolvimento

```bash
nvm use            # Node 22 (veja .nvmrc)
npm install
cp .env.example .env.local
npm run dev
```

Supabase local (requer Docker):

```bash
npx supabase start   # sobe banco, Auth e API locais e aplica as migrações
```

Use a URL e as chaves exibidas pelo comando no `.env.local`. Os e-mails de
convite ficam no Mailpit local (endereço exibido pelo comando).

## Scripts e testes

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` / `npm start` | build e servidor de produção |
| `npm run lint` | ESLint |
| `npm run typecheck` | gera os tipos das rotas e roda o TypeScript |
| `npm test` | testes da aplicação (Vitest) |
| `npm run test:db` | migrações e regras de segurança num PostgreSQL temporário, com uma réplica mínima do Supabase (requer PostgreSQL instalado) |
| `npm run test:db:supabase` | os mesmos testes contra um PostgreSQL do Supabase de verdade (imagem `supabase/postgres` ou `supabase start`). Cada arquivo roda numa transação desfeita no fim. Recusa bancos que não sejam locais. |

Exemplo do teste no Postgres real do Supabase via Docker:

```bash
docker run -d --name crm-pg -e POSTGRES_PASSWORD=postgres -p 54329:5432 supabase/postgres:17.11.0.006
```

```bash
SUPABASE_TEST_DB_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres \
SUPABASE_TEST_ADMIN_URL=postgresql://supabase_admin:postgres@127.0.0.1:54329/postgres \
npm run test:db:supabase
```

Os testes SQL verificam, entre outros:

- que um vendedor não lê nem altera dados de outro, nem trocando ids ou filtros;
- que ninguém se promove a administrador;
- que o desativado perde o acesso;
- que respostas originais e históricos são imutáveis;
- que mudanças de etapa e responsável ficam registradas;
- que o administrador vê tudo.

## Publicação na Vercel

1. Importe o repositório na Vercel (framework: Next.js; a configuração padrão serve).
2. Cadastre as variáveis de ambiente acima em *Production* (e em *Preview*, apontando para um projeto Supabase de testes, nunca o de produção).
3. Depois do primeiro deploy, confira a *Site URL* e as *Redirect URLs* do Supabase com o domínio final.

## Atualizações do banco

- Toda mudança de estrutura é uma **nova migração** em `supabase/migrations/` (nunca edite uma migração já aplicada em produção).
- Antes de aplicar: `npm run test:db` (e `npm run test:db:supabase` quando possível).
- Aplicação: `npx supabase db push`.
- Depois de mudar o schema, regenere os tipos (`npx supabase gen types typescript --project-id <id> --schema public > src/types/database.ts`) e confira o diff.

## Backup e recuperação

- **Confira no painel do Supabase (*Database › Backups*) o que o plano contratado inclui.** Independentemente disso, mantenha cópias lógicas periódicas sob controle da empresa:
  ```bash
  npx supabase db dump --linked -f backup-schema.sql
  npx supabase db dump --linked --data-only -f backup-dados.sql
  ```
  Guarde os arquivos em local seguro e criptografado: eles contêm dados pessoais.
- **Backups automáticos e PITR** (recuperação a um ponto no tempo) dependem do plano e de adicionais pagos. A contratação é decisão da empresa.
- **Recuperação:** restaure num **projeto novo**, aplique os dumps (`psql -f`), valide e só então aponte o CRM para ele. Teste esse procedimento antes de precisar dele.

## Status das fases

| Fase | Situação |
|---|---|
| 1. Planejamento | aprovada |
| 2. Fundação | **implementada** (validação com um projeto Supabase real pendente) |
| 3. CRM comercial (leads, ficha, respostas, Kanban, tarefas, histórico) | próxima |
| 4. Usuários e distribuição automática | gestão de usuários pronta; rodízio pendente |
| 5–10 | pendentes |

## Limitações conhecidas (Fase 2)

- **Logotipo:** o logotipo oficial ainda não foi enviado. A interface usa uma assinatura provisória em texto (`src/components/brand/wordmark.tsx`); troque pelo arquivo original em `public/brand/`.
- **Tipos do banco escritos à mão:** `src/types/database.ts` foi escrito a partir das migrações. Regenere com a CLI quando o projeto existir.
- **CSP parcial:** a política completa de scripts (com nonce) entra na fase de validação de segurança.
- **Ainda não foi testado com um projeto Supabase real:** login, convite e recuperação de senha. O banco e as regras de RLS foram testados no PostgreSQL do Supabase; o Auth, não.
