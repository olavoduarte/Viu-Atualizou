# Validação das melhorias de homologação

Branch: homologacao. Base: 1358dfd. Nenhuma migration ou função foi alterada ou publicada.

## Diagnóstico e implementação

- CocaPage exibia Avatar quando havia previsão, mesmo sem marcação. CocaCalendarAvatar agora exige marcação e responsável; prioriza a foto atual, inclusive quando removida. A legenda e o nome acessível distinguem visitas salvas de dias sem agendamento. O cálculo circular permanece intacto.
- CameraCapture aceita autoCapture=false por padrão. O modal compartilhado habilita o modo automático: um rosto centralizado, estabilidade de 900 ms e deslocamento máximo de 0,018 em coordenadas normalizadas. A geração de descriptor continua usando face-api, com rejeição de zero/múltiplos rostos. A prova continua vindo de verifyFace e permanece vinculada à ação e payload no backend.
- Refs bloqueiam capturas concorrentes e respostas depois da desmontagem. Streams recebidos após cancelamento são encerrados. Erros exigem nova tentativa explícita. Cadastro facial e login facial continuam manuais.
- As chamadas requireFaceVerification foram conferidas em DashboardPage, HistoryPage, MembersPage, NewUpdatePage, MemberProfilePage e CocaPage; todas usam o mesmo modal.
- A atualização de email já usava Supabase Auth. A trigger private.sync_member_auth_email, presente na migration original, acompanha a mudança confirmada por UUID. Foi adicionado emailRedirectTo para /minha-conta no domínio atual e retorno explícito de estado pendente, com indicação de user.new_email. Nenhuma alteração direta em auth.users.
- LoginPage mantém os handlers reais, destino original, diagnóstico, avisos, recuperação e login facial. Layout escuro de duas colunas, CSS isolado, sem Google/cadastro/persistência paralela.
- TopografiaStage reutiliza integralmente o fragment shader fornecido, com runner WebGL2, observadores, descarte de recursos, interação, meia resolução e reduced-motion. O fallback usa curvas estáticas. Depoimentos são identificados como demonstrativos.
- MobileBottomNav mantém seis rotas, labels e ícones, ancoragem fora de app-scroll, temas existentes e safe area. Ampliação por proximidade com Motion 12.43.0, limitada a 14%, sem reação de ampliação ao toque, com indicação ativa e foco de teclado. DesktopNav e estilos globais permanecem intactos.

## Arquivos

Alterados: package.json, package-lock.json, src/auth/AuthProvider.tsx, src/auth/types.ts, src/pages/AccountPage.tsx, src/pages/CocaPage.tsx, src/pages/LoginPage.tsx, src/components/facial/CameraCapture.tsx, src/components/facial/FaceVerificationModal.tsx, src/components/layout/MobileBottomNav.tsx, scripts/visual-check.mjs, scripts/visual-coca-check.mjs.

Criados: src/pages/LoginPage.css, src/components/TopografiaStage.tsx, src/lib/topografia-shader.ts, src/components/features/CocaCalendarAvatar.tsx, src/facial/autoCaptureGate.ts, src/__tests__/coca-calendar-avatar.test.tsx, src/__tests__/camera-auto.test.tsx, src/__tests__/auto-capture-gate.test.ts, scripts/visual-login-check.mjs.

## Resultados locais

- npm run typecheck, npm run lint, npm test: aprovados; 42 testes em 12 arquivos.
- npm run build: aprovado; aviso de bundle maior que 500 kB (aproximadamente 933 kB).
- npm run visual:check: aprovado usando VISUAL_CHECK_URL=http://127.0.0.1:5174.
- node scripts/visual-coca-check.mjs: aprovado em 320, 375, 390, 430, 768 e 1440 px. Verifica scroll, navegação, confirmação facial obrigatória/cancelamento e editor/propagação de foto com dados isolados e backend simulado.
- node scripts/visual-login-check.mjs: aprovado em 375x667, 390x844, 430x932, 768x1024, 1024x768, 1440x900 e 1920x1080. Valida overflow, shader, mostrar senha, erro de Auth simulado e fallback sem WebGL2/reduced motion. Screenshots em .artifacts/login (ignorado pelo Git).
- Nenhum teste local comprova correspondência biométrica real ou entrega de email.

## Pendências externas obrigatórias

No Supabase de homologação agavlcyqkvlekffmoggt:

1. Authentication > URL Configuration: permitir https://viu-atualizou-git-homologacao-viu-liberou.vercel.app/minha-conta e demais retornos utilizados pelo login/recuperação. Conferir Site URL do ambiente.
2. Conferir configuração de confirmação segura de email e entrega SMTP. Com confirmação segura, normalmente há confirmação nos dois endereços. Verificar logs Auth/SMTP se nenhum email chegar.
3. Confirmar a presença da trigger auth_user_email_sync_member e que o mesmo auth_user_id permanece vinculado ao membro após confirmação. Não executar UPDATE manual em auth.users.
4. Confirmar as Edge Functions e ALLOWED_ORIGINS da homologação antes dos testes biométricos.
5. Com usuário de teste, executar cada ação protegida, incluindo cancelamento e falha/nova tentativa; confirmar que apenas provas válidas geram gravação.
6. Validar login por senha/facial, recuperação e alteração de email ponta a ponta nas caixas de entrada reais.
7. Validar Safari/iPhone físico, teclado virtual, rolagem e câmera real. As verificações locais usam Chromium; não comprovam Safari.

Não foi possível confirmar configuração privada do Auth/SMTP ou realizar biometria real sem acesso autenticado e participação do usuário. O commit f1dd5bd foi posteriormente publicado em homologação por autorização do usuário; as validações reais permanecem pendentes.

## Refinamentos locais posteriores (base f1dd5bd)

Publicação: proibida até novo comando do usuário. Este refinamento permanece somente no checkout local da branch homologacao.

- Marca maior: RadioTower de 32/36 px, nome de 24/28 px e frase “100% atualizado igual Bomba Patch”, preservando Boas-vindas e handlers.
- Depoimentos demonstrativos alterados para Vandrei Ribeiro e Kim Jam Young, com iniciais e os textos solicitados.
- Tema escuro: fundo #09090b, cards #18181b, modais #202023, campos #27272a e bordas #3f3f46. Os seletores funcionais de esmeralda/erro/advertência e regras do tema claro foram preservados.
- Dock: surface rgba(255,255,255,.65) no claro e rgba(24,24,27,.60) no escuro, blur de 18 px e saturação 140%, com prefixo WebKit e fallback. Agora fica absoluta no AppShell, fora de app-scroll; a rolagem passa por trás dela e possui padding inferior de 96 px mais safe area. A estrutura mantém header e menu ancorados; desktop continua com a navegação existente.

### Diagnóstico do email

Falha reproduzida em teste: auth.updateUser aceita a mudança, mas applyUser falha no SELECT do membro. Antes, a exceção alcançava saveEmail e exibia toast de erro da solicitação já aceita. A reautenticação também dependia desnecessariamente desse SELECT.

Agora a reautenticação confirma a senha no Supabase sem condicionar seu resultado à disponibilidade do perfil. A solicitação pendente atualiza o usuário Auth sem recarregar o membro. Na confirmação imediata, falha de atualização do perfil gera resultado separado profileRefreshFailed e aviso, preservando o perfil já carregado do mesmo UUID. Falhas reais de senha e da solicitação permanecem erros com identificação da etapa. O formulário bloqueia submissões simultâneas. Eventos de Auth mantêm o callback síncrono e o carregamento posterior; a sessão e autorização do backend continuam obrigatórias.

Isso comprova e corrige uma causa possível no código. Sem reprodução autenticada do relato e logs da homologação, não é possível atribuir o erro real do usuário exclusivamente a ela, nem afirmar que SMTP, URLs permitidas e confirmação por links estão validados. As instruções de homologação acima permanecem necessárias. Não foram modificados banco, triggers, credenciais, confirmação segura ou funções.

### Verificações deste refinamento

- typecheck, lint, 47 testes em 13 arquivos e build aprovados (permanece aviso de bundle >500 kB).
- visual:check aprovado; scripts de login e Coca executados nas oito larguras: 320, 375, 390, 430, 768, 1024, 1440 e 1920 px.
- Login: marca/subtítulo, depoimentos desktop, WebGL2, fallback, senha visível e erro Auth simulado.
- Coca/shell: temas claro/escuro, cores computadas do fundo/cards, transparência e blur computados, sobreposição com área rolável, compensação inferior, scroll e rotas; editor/foto e cancelamento facial mantidos.
- Testes novos de email: senha rejeitada, SMTP rejeitado, pendência aceita com perfil indisponível, confirmação aceita com falha posterior e confirmação com perfil atualizado, mantendo UUID.
- Screenshots inspecionados no login de 320 px e no shell/Coca escuro de 390 px.

Arquivos deste refinamento: LoginPage.tsx, LoginPage.css, TopografiaStage.tsx, MobileBottomNav.tsx, novo MobileBottomNav.css, AppShell.tsx, index.css, AccountPage.tsx, AuthProvider.tsx, auth/types.ts, novo email-update.test.tsx, scripts/visual-login-check.mjs, scripts/visual-coca-check.mjs e este relatório.
