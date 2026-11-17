# AGENTS.md — Guia permanente para agentes de desenvolvimento

## 1. Propósito e fonte da verdade

**Viu Atualizou** é uma aplicação web *mobile-first*, em português do Brasil, para um grupo fechado registrar atualizações (aula, sala, localização e outras situações), consultar o estado atual, histórico, ranking, membros e advertências, além de organizar o rodízio **Coca da Vez**. O acesso é individual; as alterações de domínio seguem as autorizações do backend, normalmente com confirmação facial.

Este documento foi elaborado a partir da **árvore e do código da branch `main`** do repositório `olavoduarte/Viu-Atualizou`, incluindo `README.md`, `HOMOLOGACAO-VALIDACAO.md`, `package.json`, frontend, funções do Supabase, migrations e testes. É um mapa de trabalho, **não uma garantia de que ambientes publicados, credenciais, migrations aplicadas ou integrações externas estão funcionando**. Antes de qualquer tarefa, verificar o estado real do checkout, a branch, o diff local e os arquivos relevantes. Em caso de divergência, prevalecem o código atual e os contratos de banco efetivamente aplicáveis; atualizar a documentação somente mediante escopo/autorização.

## 2. Arquitetura e tecnologias confirmadas

- **Frontend:** React 19, React DOM, TypeScript 5 em modo `strict`, Vite 8, Tailwind CSS 4, React Router 7, `lucide-react`, `motion` e `react-easy-crop`.
- **Gerenciamento de estado:** Context API, hooks e providers React. `src/main.tsx` monta `BrowserRouter`, `AuthProvider`, `AppStoreProvider`, `ToastProvider`, `ThemeProvider` e `FaceVerificationProvider`; `src/App.tsx` declara as rotas.
- **Dados e autenticação:** `@supabase/supabase-js` 2, Supabase Auth, PostgreSQL, Row Level Security (RLS), funções RPC transacionais, Supabase Realtime e Supabase Storage privado.
- **Backend:** Supabase Edge Functions em TypeScript/Deno, com auxiliares em `supabase/functions/_shared/`; regras críticas e auditoria no PostgreSQL por migrations SQL versionadas.
- **Reconhecimento facial:** `face-api.js@0.22.2` servido localmente de `public/vendor/face-api.min.js`, com pesos em `public/models/`. O navegador produz um *descriptor* de 128 posições; o servidor compara por distância euclidiana (limiar configurável, padrão `0.55`). A dependência `@mediapipe/tasks-vision` também consta no `package.json`, mas sua presença não significa que substitua o fluxo facial verificado.
- **Qualidade e build:** ESLint 9 com regras de hooks, Vitest 4, Playwright Core para verificações visuais e `tsc -b` antes da compilação Vite.
- **Publicação:** SPA com regra de *rewrite* em `vercel.json`; `public/_redirects` oferece fallback semelhante. Há manifesto instalável, mas o README declara que não existe service worker ativo.

### Fluxo de dados e operações

1. `src/lib/supabase.ts` cria o cliente público com variáveis `VITE_*`, persistência de sessão e PKCE; se não configurado, expõe um diagnóstico sem autenticação alternativa.
2. `AuthProvider` valida a sessão, carrega o membro associado ao usuário do Auth, controla conta, preferências e inatividade. A identidade é o UUID autenticado associado ao registro em `members`, **nunca** um `memberId` ou autor informado livremente pelo frontend.
3. `useAppStore` carrega `members`, `updates` e `warnings` do Supabase, mapeia colunas SQL para os tipos da UI, deriva estatísticas e escuta eventos de atualização pelo Realtime.
4. A UI constrói o objeto **definitivo** `{ action, payload }` em `src/services/operationService.ts` (ou funções relacionadas). `FaceVerificationContext` solicita a validação facial e recebe uma prova curta e opaca da Edge Function `face-verify`.
5. A operação é efetivada por RPC (`execute_verified_operation` ou `execute_coca_verified_operation`) com token de prova e chave de idempotência. O banco valida usuário, ação, payload, expiração e uso único; modifica os dados e registra auditoria na transação.
6. Atualizações com **foto do momento** passam antes por upload temporário controlado pela Edge Function `update-photo-stage`; o `photoId` é incluído no payload protegido e o vínculo só se torna ativo após a operação confirmada.

## 3. Mapa dos diretórios

```text
/
├── README.md                    # visão geral, setup e arquitetura documentados
├── HOMOLOGACAO-VALIDACAO.md     # histórico de testes/refinamentos; não é status atual garantido
├── package.json                 # dependências e comandos npm
├── vite.config.ts               # Vite, React e Tailwind; dev server 5173
├── eslint.config.js             # regras ESLint/TypeScript/React Hooks
├── tsconfig*.json               # configuração TypeScript
├── vercel.json                  # fallback SPA
├── public/
│   ├── models/                 # pesos biométricos usados no navegador
│   ├── vendor/                 # face-api.min.js local
│   └── manifest.webmanifest    # metadados PWA
├── src/
│   ├── App.tsx, main.tsx       # rotas e composição de providers
│   ├── auth/                   # sessão, conta, membro e rotas protegidas
│   ├── facial/                 # coordenação de prova facial e autocaptura
│   ├── pages/                  # telas por rota
│   ├── components/
│   │   ├── ui/                 # controles reutilizáveis, modal, toast, avatar
│   │   ├── layout/             # shell, header e navegação desktop/mobile
│   │   ├── features/           # cards, seletor de imagens e recursos de domínio
│   │   ├── forms/              # formulários de atualização e advertência
│   │   ├── auth/ e facial/     # interface de conta e captura/validação
│   │   └── TopografiaStage.tsx # visual da landing de login
│   ├── hooks/                  # useAppStore, utilitário de tempo
│   ├── services/               # chamadas Supabase, domínio, fotos e facial
│   ├── lib/                    # cliente Supabase e suporte visual
│   ├── types/                  # contratos TypeScript e tipos de operações
│   ├── utils/                  # filtros, ranking, datas, imagens, clipboard
│   ├── data/                   # importação/compatibilidade de estado legado
│   ├── theme/                  # tema claro/escuro
│   └── __tests__/              # testes unitários e de componentes (Vitest)
├── supabase/
│   ├── migrations/             # esquema, políticas, triggers e RPCs SQL
│   └── functions/              # Edge Functions Deno e utilitários _shared
└── scripts/                    # usuários iniciais, migração e validações locais
```

## 4. Telas e funcionalidades presentes no código

| Rota / área | Funcionalidade confirmada | Referências principais |
| --- | --- | --- |
| `/login` | Login por senha e login facial, recuperação de senha, mensagens de erro e visual responsivo com efeito de topografia/fallback. | `LoginPage.tsx`, `AuthProvider.tsx`, `face-login` |
| `/` | Dashboard do grupo, estado atual, atualizações recentes, resumo mensal, ranking, ações rápidas e visualização de fotos do momento. | `DashboardPage.tsx`, `CurrentStatusCard.tsx`, `QuickActions.tsx` |
| `/atualizar` | Criação de atualização, com tipo, aula, sala, local, descrição, data/hora e foto opcional; publicação condicionada à verificação facial. | `NewUpdatePage.tsx`, `UpdateForm.tsx`, `publishUpdateService.ts` |
| `/historico` | Histórico com filtros por membro/tipo/data/aula/busca, edição e exclusão de atualizações com facial. A edição não substitui a foto. | `HistoryPage.tsx`, `selectors.ts` |
| `/ranking` | Classificação por atualizações, advertências para desempate e opção de copiar o placar. | `RankingPage.tsx`, `selectors.ts` |
| `/membros`, `/membros/:memberId` | Lista e perfil dos integrantes, histórico individual, advertências, gerenciamento de fotos e operações disponíveis conforme permissões. | `MembersPage.tsx`, `MemberProfilePage.tsx` |
| `/coca` | Rodízio compartilhado, responsável atual, próximo, ordem, participantes, calendário/agenda, registro e remoção de pagamentos e histórico. Operações da Coca usam prova facial e RPC específica. | `CocaPage.tsx`, `cocaService.ts`, migrations Coca |
| `/minha-conta` | Dados da conta, atualização de nome, email e senha, tema claro/escuro e gerenciamento de sessão. | `AccountPage.tsx`, `AuthProvider.tsx`, `ThemeProvider.tsx` |
| `/minha-facial` | Cadastro e recadastro do descriptor facial, com autenticação recente por senha para recadastro. | `FacialPage.tsx`, `face-register` |

A navegação principal tem seis destinos em `src/components/layout/navigation.ts`; conta e facial são acessadas pelo menu de usuário. O layout possui shell, header e navegação mobile ancorada, incluindo ajustes para *safe areas*. Manter funcionamento em telas pequenas e grandes, abertura de modais, câmera, scroll e foco de teclado.

### Regras de domínio que não podem ser perdidas

- **Atualizações:** `UPDATE_TYPES` está em `src/types/index.ts`. O estado atual mostrado no painel deriva da atualização mais recente **por criação**; o histórico ordena principalmente pela data/hora da atualização. Não confundir os dois critérios.
- **Ranking:** `src/utils/selectors.ts` contém `INITIAL_MEMBER_SCORES`, saldos legados fixos por nome, adicionados às contagens efetivas de `updates` e `warnings`. Não eliminá-los, substituí-los por lançamentos fictícios nem alterar empates sem pedido explícito. A classificação prioriza mais atualizações, menos advertências e, então, nome.
- **Advertências:** criação/remoção usam payloads e prova facial; o backend determina o autor, não o formulário. Preservar vínculos e auditoria.
- **Coca da Vez:** fila única no banco (`coca_rotation_state`, `coca_rotation_members`); pagamentos em `coca_payments`, agenda em `coca_schedule`. Previsões derivam da ordem atual sem reescrever registros históricos. Há lógica específica para pagamentos em datas anteriores, mudanças de vez e permissão de pagamento fora da ordem. Verificar as **últimas migrations** e a RPC antes de alterar calendário, avanço ou histórico. O código usa datas locais e regras de calendário associadas a `America/Sao_Paulo` em SQL.
- **Fotos do momento:** arquivo opcional anexável **na criação**; seleção JPEG/PNG/WebP (entrada até 15 MB), normalização em JPEG (saída até 2 MB) e miniatura. O bucket `update-photos` é privado; registros têm estados `pending`, `active` e `deletion_pending`. Leitura usa URLs assinadas. Exclusão de atualização exige facial, inativa a foto e agenda limpeza com retentativas; edição preserva a foto. Não expor arquivos por URL pública, permitir troca indevida ou desativar as salvaguardas de limpeza.
- **Foto de perfil ≠ cadastro facial ≠ foto do momento.** São fluxos diferentes. A atualização da própria foto no perfil usa operação protegida; **há uma RPC administrativa `admin_update_member_photo` que permite a administrador ativo modificar fotos de perfil sem essa prova, mediante checagem de papel no banco e registro de auditoria**. Não afirmar que toda alteração de foto exige facial; preservar/revisar essa exceção somente se o escopo a contemplar.
- **Conta:** atualização de email depende do Auth e pode permanecer pendente de confirmação; nunca atualizar `auth.users` diretamente. Preferência de tema também é persistida no perfil, com fallback local.
- **Inatividade:** funções de sessão no banco e verificação periódica no cliente; a política SQL usa uma janela de 15 minutos para permitir leituras de dados protegidos. Não substituir isso apenas por bloqueio visual.
- **Migração legada:** `localStorage` é fonte de importação/compatibilidade, não a base compartilhada oficial. Importação administrativa é validada e idempotente; não apagar dados antigos sem garantia explícita.
- **WhatsApp:** `src/services/notificationService.ts` mantém apenas a fronteira para implementação futura; envio e agendamento reais **não estão implementados**. `scheduled_messages` não significa que exista worker enviando notificações.
- **PWA:** manifesto e estilos móveis existem; não presumir suporte offline nem cache de operações sensíveis.

## 5. Banco, RPCs, Edge Functions e segurança

### Estrutura identificada nas migrations

- `public`: `members`, `updates`, `warnings`, `audit_logs`, `scheduled_messages`, `coca_rotation_state`, `coca_rotation_members`, `coca_payments`, `coca_schedule`, `update_photos`.
- `private`: `face_enrollments`, `face_verification_proofs`, `operation_requests`, `migration_batches`, `session_activity`, `coca_operation_requests`.
- Supabase Storage: bucket privado `update-photos`, com políticas de leitura associadas à sessão ativa e a fotos efetivamente vinculadas.
- RPCs importantes: `execute_verified_operation`, `execute_coca_verified_operation`, `get_coca_dashboard`, `issue_face_verification_proof`, `commit_face_registration`, `find_face_descriptor_match`, `import_legacy_state`, `start_session_activity`, `touch_session_activity`, `check_session_activity`, `update_my_member_name`, `update_my_theme_preference` e `admin_update_member_photo`.
- Edge Functions presentes: `face-login`, `face-register`, `face-verify`, `legacy-import`, `update-photo-stage` e `update-photo-cleanup`.

As migrations são **sequenciais** e algumas posteriores atualizam/reconstroem funções existentes. Não interpretar uma migration inicial como o contrato final. Para mudanças futuras, criar uma nova migration incremental, validar ordem, permissões, rollback lógico e compatibilidade, sem reescrever histórico aplicado.

### Regras de proteção obrigatórias

1. A autorização real pertence ao Auth, RLS, RPCs e Edge Functions. Não usar verificações de visibilidade, animações ou flags da UI como único controle de acesso.
2. Nunca aceitar o ator/autoria do cliente. O backend vincula `auth.uid()` a `members.auth_user_id` e confere membro ativo e papéis quando necessário.
3. Não executar DML direto das tabelas sensíveis a partir do frontend. Preservar validação estrita de payload, prova ligada a usuário/ação/dados, expiração, uso único, hash, idempotência e log de auditoria.
4. Falhas da câmera, múltiplos rostos, rosto não reconhecido, sessão vencida, indisponibilidade, cancelamento, conflito ou resposta ambígua devem falhar de forma segura e **não** gravar alterações não autorizadas.
5. Descritores faciais são dados biométricos sensíveis: nunca registrar em logs, screenshots, analytics, mensagens de depuração ou documentação. Não persistir capturas no navegador por conveniência.
6. Nunca ler, copiar, expor, versionar ou enviar credenciais, chaves privadas, tokens, dados reais de usuários ou dumps de produção para prompts, documentação, logs e testes. Segredos de `service_role` pertencem apenas a ambientes servidores/terminais apropriados; frontend só usa credenciais publicáveis.
7. Não desativar RLS, auditoria, validação de JWT, políticas de sessão, restrições CORS, checagens de tipo/tamanho ou proteção do Storage para "fazer funcionar".
8. Para testes, usar contas/dados sintéticos e ambientes locais isolados; **não** apontar scripts de integração para produção/homologação sem autorização específica.

## 6. Padrões para novos desenvolvimentos

- **Escopo mínimo:** resolver somente o problema pedido. Inspecionar dependências entre tela, service, estado, tipo, RPC, SQL, testes e CSS antes de alterar. Não refatorar áreas alheias para aproveitar a oportunidade.
- **Reutilização:** preferir componentes em `src/components/ui`, `features`, `forms` e `layout`; seguir os providers e services existentes. Não duplicar lógica de validação facial, Supabase ou formatação.
- **Organização:** telas/estado de apresentação em `pages` e componentes; chamadas externas e orquestração em `services`; tipos em `types`; funções puras em `utils`; regras sensíveis no backend. Manter nomes existentes, componentes React em PascalCase, funções/variáveis em camelCase e contratos TypeScript explícitos.
- **Estilo:** respeitar TypeScript estrito, hooks React, ESLint, Tailwind e CSS isolado existente. Não introduzir dependência, biblioteca de estado ou arquitetura paralela sem necessidade justificada e autorização.
- **Banco:** se a solicitação exigir schema/política/RPC, primeiro expor o impacto e a necessidade de migration. Não aplicar migrations remotamente automaticamente. Preservar trilha de auditoria, chaves estrangeiras, idempotência e estados de limpeza.
- **Datas/UI:** respeitar formatos de datas locais, fuso do negócio, acessibilidade (`label`, foco, estado de erro), responsividade e *safe areas*. Verificar Safari/iPhone além de desktop quando a funcionalidade usar câmera, fotos ou rolagem.
- **Regras já existentes:** preservar filtros, ordenações, saldos iniciais de ranking, navegação, temas, mensagens de erro e estados de loading; manter feedback claro após operações confirmadas.
- **Documentação:** não inventar módulos, APIs, workers ou integrações. Separar funcionalidades verificadas, planejadas e dependentes de configuração externa.

## 7. Validação e testes

Com Node.js **22.12+**, dependências instaladas e projeto local adequadamente configurado, os comandos declarados no `package.json` são:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`npm run visual:check` usa `scripts/visual-check.mjs` e **exige servidor local acessível e Chromium/Chrome instalado**; por padrão o script usa `http://localhost:5173` e um caminho Windows, ajustáveis por `VISUAL_CHECK_URL` e `CHROME_PATH`. Há scripts específicos `scripts/visual-login-check.mjs` e `scripts/visual-coca-check.mjs` para verificações com fixtures. `scripts/test-update-photo-local.mjs` exercita integração de fotos **somente com Supabase local** e tem dependências explícitas de PowerShell/PostgreSQL/Chrome. Não executá-lo contra serviços remotos.

**Matriz mínima por alteração:**

- UI/layout: typecheck, lint, testes afetados, build, inspeção visual mobile/desktop, overflow, teclado, foco e *safe area*.
- Domínio/estatísticas: unitários dos `selectors`, filtros, persistência, empates e datas.
- Autenticação/facial: testes de sessão, prova, falhas/timeout/replay e checagens de backend em ambiente isolado.
- Coca: testes de ordem, responsável atual, calendário, horários, pagamento retroativo, remoção, histórico e falha de prova.
- Fotos: validação de formato/tamanho, staging, vínculo, assinatura de URL, exclusão, retry, preservação em edição e vazamento de acesso.
- SQL/migrations: validação estrutural, RLS, grants, funções e migração limpa em Supabase local antes de propor publicação.

**Nunca relatar testes como aprovados sem executá-los na sessão correspondente.** Se não houver checkout, Node, browser, Docker ou Supabase local, registrar "não executado" e explicar o motivo. Testes simulados não comprovam biometria real, confirmação de email, Safari físico nem a implantação remota.

## 8. Governança obrigatória do Codex

Estas regras se aplicam a **todas** as tarefas futuras, inclusive quando o usuário não as repetir:

1. **Preservar integralmente as funcionalidades existentes.** Evitar regressões e assegurar compatibilidade das mudanças.
2. **Reutilizar arquitetura, fluxos, componentes, serviços e padrões atuais** sempre que possível.
3. **Não alterar funcionalidades fora do escopo** solicitado; não fazer limpezas, renomeações ou refatorações laterais sem aprovação.
4. **Não executar commit, push, merge, deploy, release, migrations remotas ou quaisquer alterações em ambientes remotos sem autorização expressa do usuário.** Um pedido para implementar localmente não é autorização de publicação.
5. **Não modificar a branch `main` nem `homologacao` sem autorização.** Para implementação, confirmar o checkout de trabalho; preferir branch de tarefa local quando autorizada e não trocar/destruir trabalho existente de terceiros.
6. **Antes de programar, analisar o impacto** em UI, contratos, backend, banco, segurança, testes, integrações e usuários existentes.
7. **Após cada implementação, executar os testes pertinentes**, dentro dos recursos permitidos, e reportar falhas, limitações ou validações impossíveis.
8. **Ao concluir, listar os arquivos criados/alterados**, resumir o que mudou, indicar os testes executados e resultados e apontar riscos, pendências e ações que necessitariam de autorização.
9. Não inventar que alterações foram enviadas ao GitHub, publicadas ou validadas no Supabase. Pedir autorização antes de qualquer operação com efeito remoto.
10. Respeitar dados/arquivos não rastreados e alterações locais pré-existentes; não fazer `reset`, `clean`, rebase destrutivo ou substituição indiscriminada.

### Procedimento sugerido em cada nova conversa/tarefa

1. Ler `AGENTS.md`, o pedido, a árvore real, `README.md`, `package.json` e os arquivos concretamente envolvidos.
2. Verificar branch, `git status` e diferenças locais, sem alterá-las; identificar o que já existe e o que **não** existe.
3. Descrever em poucas linhas o diagnóstico, impacto, arquivos esperados e plano de validação. Se o usuário pediu só um prompt/plano, **não** modificar arquivos.
4. Com escopo autorizado, implementar a menor mudança consistente, mantendo verificações de segurança e testes de regressão.
5. Executar validações locais pertinentes e encerrar com: resumo, arquivos afetados, resultado por teste, itens não validados e nenhuma ação remota não autorizada.

## 9. Limites de verificação desta documentação

Este guia descreve o **código versionado** consultado. Ele não confirma o conteúdo de um checkout não enviado, alterações não commitadas, o esquema efetivamente aplicado em cada Supabase, Storage real, permissões/URL de Auth, SMTP, secrets, estado do Vercel, entrega de notificações nem funcionamento de câmera/biometria em dispositivos físicos. Tudo isso requer checagem específica e autorização adequada; ausência de verificação não equivale a falha nem a sucesso.
