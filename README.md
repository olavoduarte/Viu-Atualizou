# Viu Atualizou

Painel mobile-first do grupo para atualizacoes, sala, ranking, historico e advertencias. Cada integrante entra com sua propria conta e confirma a identidade facial antes de qualquer operacao que altere dados.

> Login permite consultar. Uma operacao sensivel so e executada depois de uma verificacao facial valida, curta e descartavel.

## Arquitetura

- React 19, TypeScript, Vite, Tailwind CSS e React Router.
- Supabase Auth para login, recuperacao, renovacao e persistencia de sessao.
- PostgreSQL/Supabase com Row Level Security para membros, atualizacoes, advertencias e auditoria.
- Supabase Edge Functions para cadastro e comparacao facial 1:1.
- API facial do projeto `Trabalho-Sistema-Facial`: `face-api.js` gera descriptors no navegador e o backend compara por distancia euclidiana.
- Prova facial opaca, vinculada a usuario, acao e payload, com expiracao e uso unico.
- RPC transacional para consumir a prova, alterar o banco e registrar o audit log de forma atomica.
- `localStorage` antigo e apenas fonte de migracao; o banco compartilhado passa a ser a fonte oficial.

O frontend nunca envia o autor da operacao. O backend resolve o ator por `auth.uid() -> members.auth_user_id`.

## Como executar o projeto

Requer Node.js 22.12 ou superior.

```bash
npm install
copy .env.example .env.local
npm run dev
```

Configure no `.env.local` apenas valores publicaveis:

```dotenv
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_PUBLICAVEL
```

Abra `http://localhost:5173`. Sem essas variaveis, a tela de login mostra um diagnostico e nenhuma autenticacao insegura e habilitada.

## Configurar Supabase e banco

1. Crie um projeto no Supabase e desative cadastro publico em Authentication.
2. Instale/autentique a CLI do Supabase.
3. Vincule o projeto e aplique a migration:

```bash
supabase link --project-ref SEU_PROJECT_REF
supabase db push
```

A migration em `supabase/migrations/20260829000100_secure_auth_facial_backend.sql`:

- preserva os quatro membros por `slug` estavel;
- cria `members`, `updates`, `warnings`, `audit_logs` e `scheduled_messages`;
- isola enrollments e provas faciais no schema `private`;
- bloqueia INSERT/UPDATE/DELETE direto nas tabelas sensiveis;
- libera somente leituras autenticadas e RPCs controladas;
- prepara importacao idempotente dos dados antigos.

## Criar os quatro usuarios

Os emails iniciais sao:

- `olavo@viuliberou.com.br`
- `enzo@viuliberou.com.br`
- `julliano@viuliberou.com.br`
- `vinicim@viuliberou.com.br`

O modo recomendado envia convites e nao cria senha fixa:

```powershell
$env:SUPABASE_URL="https://SEU-PROJETO.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY="SUA_SERVICE_ROLE_SOMENTE_NESTE_TERMINAL"
$env:INITIAL_USER_MODE="invite"
$env:INITIAL_USER_REDIRECT_TO="http://localhost:5173/minha-conta"
npm run setup:users
```

O script cria/convida os usuarios, define o papel administrativo do Olavo e chama `link_member_auth_user`. Depois do vinculo, email e nome podem mudar: a identidade estavel continua sendo o UUID do Auth.

Para ambientes sem entrega de email, use `INITIAL_USER_MODE=create` e forneca as quatro variaveis `INITIAL_PASSWORD_*` apenas no ambiente do script. Nenhuma senha entra no frontend, migration ou Git.

## Configurar a API facial

A API facial usada e a mesma do projeto `Trabalho-Sistema-Facial`: o navegador carrega `face-api.js@0.22.2`, usa os modelos em `public/models`, gera um descriptor de 128 numeros e envia esse descriptor para as Edge Functions. O backend compara por distancia euclidiana, com o mesmo limite `0.55` usado no projeto antigo.

Nao precisa criar recurso no Azure para a facial. Configure apenas os secrets abaixo no Supabase:

```bash
supabase secrets set ALLOWED_ORIGINS="http://localhost:5173,https://seu-dominio.com"
supabase secrets set FACIAL_MATCH_THRESHOLD="0.55"
supabase functions deploy face-register
supabase functions deploy face-verify
supabase functions deploy legacy-import
```

## Coca da Vez

A rota `/coca` mantém uma fila global de pagamentos no Supabase, compartilhada
entre os membros. Ela inclui o responsável atual, próximo da fila, agenda,
histórico e reorganização dos participantes. Pagamentos, alterações de ordem,
participantes e agenda passam pelo mesmo `FaceVerificationContext` e pelo RPC
`execute_coca_verified_operation`; a animação facial sozinha nunca autoriza uma
alteração.

Depois de atualizar o código, aplique as migrations e publique as Edge Functions
já existentes normalmente:

```powershell
supabase link --project-ref SEU_PROJECT_REF
supabase db push
supabase functions deploy face-login --no-verify-jwt
supabase functions deploy face-register
supabase functions deploy face-verify
```

A consulta da página usa `get_coca_dashboard`. As previsões futuras são
calculadas a partir da ordem vigente sem reescrever o histórico de pagamentos.

Para usar pelo celular, acesse por HTTPS ou por um host considerado seguro pelo navegador; sem isso, alguns navegadores bloqueiam a camera.

## Como cadastrar e recadastrar a facial

1. Entre com a conta vinculada ao membro.
2. Abra **Minha facial**.
3. Autorize a camera frontal e mantenha somente um rosto visivel.
4. Capture a imagem; ela fica so em memoria para gerar o descriptor facial.
5. O banco guarda o descriptor no schema privado para comparar nas proximas validacoes.

Antes de concluir o cadastro, o backend compara o descriptor com os cadastros ativos e rejeita uma correspondencia ja vinculada a outra pessoa. No recadastro, a referencia do proprio usuario e permitida; a de qualquer outro membro continua bloqueada.

Para recadastrar, o usuario confirma a senha atual. A Edge Function tambem exige autenticacao recente antes de substituir o enrollment e audita a alteracao.

Foto de perfil e facial sao dados distintos.

## Como funciona a validacao facial

Ao publicar, editar, excluir, alterar sala, executar atalho, aplicar/remover advertencia ou mudar a propria foto:

1. O frontend monta a acao e seu payload definitivo.
2. A camera captura uma imagem somente em memoria e o `face-api.js` gera o descriptor.
3. `face-verify` valida o JWT e compara o descriptor com o enrollment do usuario da sessao.
4. Em caso de match, o backend emite uma prova aleatoria com validade curta; so o hash e armazenado.
5. A RPC confirma usuario, acao, payload, expiracao e nao reutilizacao.
6. Na mesma transacao, consome a prova, altera o dado e grava `audit_logs`.

Qualquer estado inconclusivo falha fechado: camera negada/ocupada, timeout, rede, API indisponivel, nenhum rosto, multiplos rostos, facial incompativel, sessao expirada, payload alterado ou replay nao executam a operacao.

## Migracao dos dados existentes

O projeto anterior armazenava dados separadamente em cada navegador. Eles nao existem no GitHub nem em um servidor, portanto precisam ser importados a partir do dispositivo que os possui.

Quando um administrador entra nesse navegador, o dashboard mostra **Dados deste navegador encontrados**. A importacao:

- valida e converte os quatro slugs antigos;
- mantem IDs legados e checksum para nao duplicar registros;
- importa fotos, atualizacoes e advertencias sem apagar o original;
- grava o lote e um audit log como `legacy_import`, sem afirmar verificacao facial retroativa;
- mantem um backup no navegador depois do sucesso.

Para importar por arquivo:

```bash
npm run import:legacy -- caminho/backup-localStorage.json
```

Execute esse comando com `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` somente no ambiente local seguro.

## Seguranca

- Cadastro publico desativado; somente usuarios provisionados e vinculados entram.
- Sessoes persistentes sao gerenciadas pelo Supabase Auth.
- Rotas internas usam `ProtectedRoute` e logout remove a sessao local.
- RLS permite consulta autenticada, sem DML direto nas entidades sensiveis.
- Operacoes sensiveis passam por prova facial curta, hash de payload, idempotencia e audit log.
- Edge Functions e scripts administrativos usam `SUPABASE_SERVICE_ROLE_KEY` somente em ambiente servidor/terminal.

O repositorio legado `Trabalho-Sistema-Facial` tinha um `.env` versionado. Nao reutilize esses valores: revogue/rotacione a credencial exposta e remova o segredo do historico do repositorio antigo.

## Variaveis de ambiente

Frontend publicavel:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Somente scripts/Edge Functions:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `FACIAL_MATCH_THRESHOLD`
- `FACE_PROOF_TTL_SECONDS`
- `FACE_REAUTH_MAX_AGE_SECONDS`
- `ALLOWED_ORIGINS`
- `LEGACY_IMPORT_ADMIN_USER_IDS`

## WhatsApp

`src/services/notificationService.ts` define a fronteira para uma futura integracao oficial. Nenhuma API nao oficial envia mensagens nesta versao. A tabela `scheduled_messages` ja suporta `pending`, `sent`, `cancelled` e `failed`; o envio futuro deve usar um provedor oficial e uma outbox/worker server-side.

## PWA

O projeto inclui manifest, theme color, safe areas e layout standalone/mobile-first. O service worker ainda nao foi ativado deliberadamente: quando for criado, nao deve cachear JWTs, capturas faciais, provas de verificacao nem operacoes sensiveis para execucao offline.

## Validar e gerar producao

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Validacao visual local:

```bash
npm run visual:check
```

Os testes cobrem regras existentes, migracao v1, remocao de ator manual dos payloads e mensagens de falha facial. Para producao, acrescente testes de integracao contra um projeto Supabase isolado para RLS/RPC, replay, expiracao, concorrencia e rollback.

## Publicacao

O frontend gera `dist/` e inclui fallback de SPA para Netlify e Vercel. Configure as variaveis publicaveis na hospedagem, aplique migrations, deploye as Edge Functions e cadastre o dominio em `ALLOWED_ORIGINS`.
