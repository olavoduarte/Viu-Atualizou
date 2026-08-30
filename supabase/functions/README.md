# Edge Functions de autenticacao facial

Estas funcoes validam o JWT no servidor, derivam o ator de `auth.users` e usam a `service_role` somente para RPCs privadas. Nenhuma delas aceita `auth_user_id`, `member_id` ou ator no corpo enviado pelo navegador.

## Endpoints

- `face-register`: `{ descriptor, currentPassword? }`. No recadastro e exigida autenticacao por senha recente; como alternativa, a senha atual pode ser enviada e validada no Supabase Auth sem ser salva. O cadastro compara o descriptor com outros cadastros ativos e rejeita facial ja vinculada a outro usuario.
- `face-verify`: `{ descriptor, action, payload }`. Retorna uma prova opaca, curta e vinculada exatamente a `action + payload`. A mutacao deve consumir essa prova na mesma transacao via `execute_verified_operation`.
- `legacy-import`: `{ source, idempotencyKey, payload }`. Aceita somente JWT de usuario admin ou a chave de service role. A importacao efetiva e uma unica RPC transacional/idempotente.

O `descriptor` e o vetor de 128 numeros gerado no navegador pelo `face-api.js@0.22.2`, com os modelos em `public/models`. O backend usa distancia euclidiana e o limite `FACIAL_MATCH_THRESHOLD`, padrao `0.55`, igual ao projeto `Trabalho-Sistema-Facial`.

## Secrets

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- opcionais: `FACIAL_MATCH_THRESHOLD`, `FACE_PROOF_TTL_SECONDS`, `FACE_REAUTH_MAX_AGE_SECONDS`, `ALLOWED_ORIGINS` (lista separada por virgulas)

Nao ha dependencia de Azure Face nesta implementacao.

## Contratos privados de banco

As RPCs abaixo devem ser revogadas de `anon`/`authenticated` e concedidas somente a `service_role`:

- `get_face_enrollment_for_auth_user(p_auth_user_id uuid)`
- `find_face_descriptor_match(p_auth_user_id uuid, p_descriptor jsonb, p_include_self boolean)`
- `commit_face_registration(p_auth_user_id uuid, p_provider text, p_provider_person_id text, p_provider_persisted_face_id text, p_provider_metadata jsonb, p_reauthenticated_at timestamptz)`
- `issue_face_verification_proof(p_auth_user_id uuid, p_action text, p_payload jsonb, p_token_hash text, p_provider text, p_confidence double precision, p_expires_at timestamptz)`
- `import_legacy_state(p_source text, p_idempotency_key text, p_payload jsonb, p_requested_by uuid)`

`execute_verified_operation`, exposta a `authenticated`, deve obter `auth.uid()`, calcular no PostgreSQL o hash do token recebido e consumir a prova uma unica vez, verificando usuario, acao, representacao `jsonb` do payload, validade e `used_at` na mesma transacao que executa a mutacao e grava o audit log.
