import { createClient } from "@supabase/supabase-js";

const USERS = [
  {
    slug: "olavo-piloto-groto",
    nome: "Olavo Piloto Groto",
    email: "olavo@viuliberou.com.br",
    role: "admin",
    passwordEnv: "INITIAL_PASSWORD_OLAVO",
  },
  {
    slug: "enzo-movimento",
    nome: "Enzo Movimento",
    email: "enzo@viuliberou.com.br",
    role: "member",
    passwordEnv: "INITIAL_PASSWORD_ENZO",
  },
  {
    slug: "julliano-autosom",
    nome: "Julliano AutoSom",
    email: "julliano@viuliberou.com.br",
    role: "member",
    passwordEnv: "INITIAL_PASSWORD_JULLIANO",
  },
  {
    slug: "vinicim-minoria",
    nome: "Vinicim Minoria",
    email: "vinicim@viuliberou.com.br",
    role: "member",
    passwordEnv: "INITIAL_PASSWORD_VINICIM",
  },
];

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Defina ${name} no ambiente do script.`);
  return value;
}

const url = required("SUPABASE_URL");
const serviceRoleKey = required("SUPABASE_SERVICE_ROLE_KEY");
const mode = (process.env.INITIAL_USER_MODE ?? "invite").trim().toLowerCase();
const redirectTo = process.env.INITIAL_USER_REDIRECT_TO?.trim() || undefined;

if (mode !== "invite" && mode !== "create") {
  throw new Error("INITIAL_USER_MODE deve ser invite ou create.");
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(email) {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 100,
    });
    if (error) throw error;
    const user = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === email.toLowerCase(),
    );
    if (user) return user;
    if (data.users.length < 100) return null;
  }
  throw new Error("A lista de usuários excedeu o limite seguro do script.");
}

async function createOrInviteUser(definition) {
  const existing = await findUserByEmail(definition.email);
  if (existing) return { user: existing, created: false };

  if (mode === "invite") {
    const { data, error } = await supabase.auth.admin.inviteUserByEmail(
      definition.email,
      {
        data: { nome: definition.nome },
        ...(redirectTo ? { redirectTo } : {}),
      },
    );
    if (error || !data.user) throw error ?? new Error("Convite sem usuário.");
    return { user: data.user, created: true };
  }

  const password = required(definition.passwordEnv);
  if (password.length < 12) {
    throw new Error(`${definition.passwordEnv} deve ter pelo menos 12 caracteres.`);
  }
  const { data, error } = await supabase.auth.admin.createUser({
    email: definition.email,
    password,
    email_confirm: true,
    user_metadata: { nome: definition.nome },
  });
  if (error || !data.user) throw error ?? new Error("Criação sem usuário.");
  return { user: data.user, created: true };
}

for (const definition of USERS) {
  const { user, created } = await createOrInviteUser(definition);
  const { error: metadataError } = await supabase.auth.admin.updateUserById(
    user.id,
    { app_metadata: { ...(user.app_metadata ?? {}), role: definition.role } },
  );
  if (metadataError) throw metadataError;

  const { error: linkError } = await supabase.rpc("link_member_auth_user", {
    p_slug: definition.slug,
    p_auth_user_id: user.id,
    p_email: definition.email,
    p_nome: definition.nome,
  });
  if (linkError) throw linkError;

  process.stdout.write(
    `${created ? "Criado/convidado" : "Já existente"}: ${definition.email} -> ${definition.slug}\n`,
  );
}

process.stdout.write("Os quatro usuários foram vinculados aos membros com sucesso.\n");
