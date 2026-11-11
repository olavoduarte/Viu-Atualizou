import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";

import {
  getSupabaseClient,
  supabaseConfigurationError,
} from "../lib/supabase";
import type { AuthContextValue, AuthMember } from "./types";

const AuthContext = createContext<AuthContextValue | null>(null);

type UnknownRecord = Record<string, unknown>;

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function nullableString(value: unknown): string | null {
  return stringValue(value) || null;
}

function normalizeMember(value: unknown, user: User): AuthMember {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("O cadastro de membro vinculado à conta é inválido.");
  }

  const record = value as UnknownRecord;
  const id = stringValue(record.id);
  const authUserId = stringValue(record.auth_user_id);
  const nome = stringValue(record.nome ?? record.name);

  if (!id || authUserId !== user.id || !nome) {
    throw new Error("O cadastro de membro vinculado à conta é inválido.");
  }

  const facialRegisteredAt = nullableString(record.facial_registered_at);

  return {
    id,
    authUserId,
    nome,
    email: stringValue(record.email) || user.email || "",
    foto: nullableString(record.foto ?? record.photo_url ?? record.photo),
    role: record.role === "admin" ? "admin" : "member",
    facialRegistered: Boolean(facialRegisteredAt),
    facialRegisteredAt,
    createdAt: nullableString(record.created_at ?? record.createdAt),
    updatedAt: nullableString(record.updated_at ?? record.updatedAt),
    themePreference: record.theme_preference === "dark" ? "dark" : "light",
  };
}

function friendlyAuthError(error: unknown, fallback: string): Error {
  if (!(error instanceof Error)) return new Error(fallback);

  const message = error.message.toLocaleLowerCase("en-US");
  if (message.includes("invalid login credentials")) {
    return new Error("Email ou senha incorretos.");
  }
  if (message.includes("email not confirmed")) {
    return new Error("Confirme seu email antes de entrar.");
  }
  if (message.includes("password should be at least")) {
    return new Error("A nova senha não atende ao tamanho mínimo exigido.");
  }
  if (message.includes("same password")) {
    return new Error("Escolha uma senha diferente da atual.");
  }
  if (message.includes("rate limit")) {
    return new Error("Muitas tentativas em pouco tempo. Aguarde e tente novamente.");
  }

  return new Error(error.message || fallback);
}

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      supabaseConfigurationError ??
        "O serviço de autenticação não está configurado.",
    );
  }
  return client;
}

async function fetchMember(client: SupabaseClient, user: User): Promise<AuthMember> {
  const { data, error } = await client
    .from("members")
    .select("*")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(
      "Não foi possível carregar o perfil vinculado à sua conta. Tente novamente.",
    );
  }
  if (!data) {
    throw new Error(
      "Esta conta ainda não está vinculada a um membro do Viu Atualizou.",
    );
  }

  return normalizeMember(data, user);
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [member, setMember] = useState<AuthMember | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [memberLoading, setMemberLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(
    supabaseConfigurationError,
  );
  const requestIdRef = useRef(0);
  const loginInProgress = useRef(false);

  const applyUser = useCallback(async (nextUser: User | null, preserveProfile = false) => {
    const requestId = ++requestIdRef.current;
    setUser(nextUser);

    if (!nextUser) {
      setMember(null);
      setMemberLoading(false);
      setAuthError(supabaseConfigurationError);
      return null;
    }

    setMember((current) =>
      current?.authUserId === nextUser.id ? current : null,
    );
    setMemberLoading(true);
    setAuthError(null);

    try {
      // Create the server-side inactivity record before the profile SELECT RLS check.
      const { data: sessionActive, error: activityError } = await requireClient().rpc("touch_session_activity");
      if (activityError) throw new Error("Não foi possível validar sua sessão. Tente novamente.");
      if (sessionActive === false) throw new Error("Sua sessão expirou por inatividade. Entre novamente.");
      const nextMember = await fetchMember(requireClient(), nextUser);
      if (requestId === requestIdRef.current) {
        setMember(nextMember);
      }
      return nextMember;
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setMember((current) => preserveProfile && current?.authUserId === nextUser.id ? current : null);
        if (!preserveProfile) setAuthError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar seu perfil.",
        );
      }
      throw error;
    } finally {
      if (requestId === requestIdRef.current) {
        setMemberLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setBootstrapping(false);
      return undefined;
    }

    let active = true;

    const bootstrap = async () => {
      try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!active || loginInProgress.current) return;
        await applyUser(data.session?.user ?? null);
      } catch (error) {
        if (!active) return;
        setUser(null);
        setMember(null);
        setAuthError(
          friendlyAuthError(
            error,
            "Não foi possível restaurar sua sessão.",
          ).message,
        );
      } finally {
        if (active) setBootstrapping(false);
      }
    };

    void bootstrap();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!active || loginInProgress.current) return;
      if (event === "INITIAL_SESSION") {
        return;
      }

      // Keep Supabase auth callbacks synchronous. Profile loading starts after
      // the auth client releases its internal session lock.
      globalThis.setTimeout(() => {
        if (!active || loginInProgress.current) return;
        // A pending email is an accepted Auth update, not a member profile change.
        if (event === "USER_UPDATED" && session?.user.new_email) {
          setUser(session.user);
          return;
        }
        void applyUser(session?.user ?? null, event === "USER_UPDATED" || event === "SIGNED_IN" || event === "TOKEN_REFRESHED").catch(() => undefined);
      }, 0);
    });

    return () => {
      active = false;
      requestIdRef.current += 1;
      subscription.unsubscribe();
    };
  }, [applyUser]);

  useEffect(() => {
    if (!user) return undefined;
    const client = getSupabaseClient();
    if (!client) return undefined;
    let lastTouch = 0;
    let expired = false;
    const touch = async () => {
      if (Date.now() - lastTouch < 15_000 || expired) return;
      lastTouch = Date.now();
      const { data, error } = await client.rpc("touch_session_activity");
      if (!error && data === false && !expired) {
        expired = true;
        sessionStorage.setItem("viu-atualizou:session-message", "Sua sessão foi encerrada por inatividade. Faça login novamente.");
        await client.auth.signOut({ scope: "local" });
        await applyUser(null);
      }
    };
    const check = async () => {
      if (expired) return;
      const { data, error } = await client.rpc("check_session_activity");
      if (!error && data === false) {
        expired = true;
        sessionStorage.setItem("viu-atualizou:session-message", "Sua sessão foi encerrada por inatividade. Faça login novamente.");
        await client.auth.signOut({ scope: "local" });
        await applyUser(null);
      }
    };
    void touch();
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach((event) => window.addEventListener(event, touch, { passive: true }));
    const timer = window.setInterval(() => void check(), 15_000);
    return () => { events.forEach((event) => window.removeEventListener(event, touch)); window.clearInterval(timer); };
  }, [applyUser, user]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const normalizedEmail = email.trim().toLocaleLowerCase("en-US");
      if (!normalizedEmail || !password) {
        throw new Error("Informe seu email e sua senha.");
      }

      const client = requireClient();
      loginInProgress.current = true;
      try {
      const { data, error } = await client.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (error || !data.user) {
        throw friendlyAuthError(error, "Não foi possível entrar.");
      }

      try {
        const { data: sessionActive, error: sessionError } = await client.rpc("start_session_activity");
        if (sessionError || !sessionActive) {
          throw new Error("Não foi possível iniciar sua sessão. Tente novamente.");
        }
        await applyUser(data.user);
      } catch (memberError) {
        await client.auth.signOut({ scope: "local" });
        await applyUser(null);
        throw memberError;
      }
      } finally {
        loginInProgress.current = false;
      }
    },
    [applyUser],
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    requestIdRef.current += 1;
    setUser(null);
    setMember(null);
    setMemberLoading(false);

    if (!client) {
      setAuthError(supabaseConfigurationError);
      return;
    }

    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) {
      throw friendlyAuthError(error, "Não foi possível encerrar a sessão.");
    }
    setAuthError(null);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const normalizedEmail = email.trim().toLocaleLowerCase("en-US");
    if (!normalizedEmail) throw new Error("Informe seu email.");

    const { error } = await requireClient().auth.resetPasswordForEmail(
      normalizedEmail,
      { redirectTo: `${window.location.origin}/minha-conta?recovery=1` },
    );
    if (error) {
      throw friendlyAuthError(
        error,
        "Não foi possível enviar o email de recuperação.",
      );
    }
  }, []);

  const refreshUser = useCallback(async () => {
    loginInProgress.current = true;
    try {
    const client = requireClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) {
      await applyUser(null);
      throw friendlyAuthError(error, "Sua sessão expirou. Entre novamente.");
    }
    const { data: sessionActive, error: sessionError } = await client.rpc("start_session_activity");
    if (sessionError || sessionActive !== true) throw new Error("Não foi possível iniciar sua sessão facial. Tente novamente.");
    await applyUser(data.user);
    } finally {
      loginInProgress.current = false;
    }
  }, [applyUser]);

  const revalidatePassword = useCallback(
    async (password: string) => {
      if (!user?.email || !password) {
        throw new Error("Informe sua senha atual.");
      }

      const { data, error } = await requireClient().auth.signInWithPassword({
        email: user.email,
        password,
      });
      if (error || data.user?.id !== user.id) {
        throw new Error("Confirmação de senha: " + friendlyAuthError(error, "Não foi possível confirmar sua senha.").message);
      }
      // SIGNED_IN refreshes the same UUID. Profile availability is independent
      // of whether Supabase accepted the password.
      setUser(data.user);
    },
    [user],
  );

  const updateMemberName = useCallback(
    async (name: string) => {
      const nome = name.trim();
      if (nome.length < 2 || nome.length > 100) {
        throw new Error("O nome deve ter entre 2 e 100 caracteres.");
      }
      if (!user || !member) throw new Error("Sua sessão expirou.");

      const { error } = await requireClient().rpc("update_my_member_name", {
        p_nome: nome,
      });

      if (error) {
        throw new Error("Não foi possível atualizar seu nome.");
      }
      await applyUser(user);
    },
    [applyUser, member, user],
  );

  const updateEmail = useCallback(
    async (email: string) => {
      const normalizedEmail = email.trim().toLocaleLowerCase("en-US");
      if (!normalizedEmail) throw new Error("Informe o novo email.");

      const { data, error } = await requireClient().auth.updateUser({
        email: normalizedEmail,
      }, { emailRedirectTo: new URL("/minha-conta", window.location.origin).href });
      if (error) {
        const detail = friendlyAuthError(error, "Não foi possível atualizar seu email.").message;
        throw new Error("Solicitação de email: " + detail);
      }
      const pending = data.user.email?.toLocaleLowerCase("en-US") !== normalizedEmail;
      setUser(data.user);
      let profileRefreshFailed = false;
      if (!pending) {
        try { await applyUser(data.user, true); }
        catch { profileRefreshFailed = true; }
      }
      return { pending, profileRefreshFailed };
    },
    [applyUser],
  );

  const updatePassword = useCallback(async (password: string) => {
    if (password.length < 8) {
      throw new Error("A nova senha deve ter pelo menos 8 caracteres.");
    }

    const { error } = await requireClient().auth.updateUser({ password });
    if (error) {
      throw friendlyAuthError(error, "Não foi possível atualizar sua senha.");
    }
  }, []);

  const updateThemePreference = useCallback(async (theme: "light" | "dark") => {
    if (!user) throw new Error("Sua sessão expirou.");
    const { error } = await requireClient().rpc("update_my_theme_preference", {
      p_theme: theme,
    });
    // Keep the local preference usable while an older database has not yet
    // received the theme migration. The next successful sync persists it.
    if (error) return;
    await applyUser(user);
  }, [applyUser, user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      member,
      isAuthenticated: Boolean(user && member),
      isLoading: bootstrapping || Boolean(user && !member && memberLoading),
      authError,
      configurationError: supabaseConfigurationError,
      signIn,
      signOut,
      resetPassword,
      refreshUser,
      revalidatePassword,
      updateMemberName,
      updateEmail,
      updatePassword,
      updateThemePreference,
    }),
    [
      authError,
      bootstrapping,
      member,
      memberLoading,
      refreshUser,
      resetPassword,
      revalidatePassword,
      signIn,
      signOut,
      updateEmail,
      updateMemberName,
      updatePassword,
      updateThemePreference,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider.");
  }
  return context;
}
