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

Não foi possível confirmar configuração privada do Auth/SMTP ou realizar biometria real sem acesso autenticado e participação do usuário. Por determinação da tarefa, o push aguarda essas validações obrigatórias; a implementação local não equivale à aprovação completa da homologação.
