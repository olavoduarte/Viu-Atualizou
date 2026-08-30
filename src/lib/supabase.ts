import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
)?.trim();

function createSupabaseClient(): {
  client: SupabaseClient | null;
  configurationError: string | null;
} {
  if (!supabaseUrl || !supabaseKey) {
    return {
      client: null,
      configurationError:
        "O Supabase ainda não foi configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (ou VITE_SUPABASE_PUBLISHABLE_KEY) para habilitar o login.",
    };
  }

  try {
    return {
      client: createClient(supabaseUrl, supabaseKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
          persistSession: true,
          storageKey: "viu-atualizou:auth-session",
        },
      }),
      configurationError: null,
    };
  } catch {
    return {
      client: null,
      configurationError:
        "As variáveis do Supabase são inválidas. Revise VITE_SUPABASE_URL e a chave pública configurada.",
    };
  }
}

const setup = createSupabaseClient();

/**
 * The public Supabase client. It is null when the environment is not configured,
 * allowing the application to render a useful setup message instead of crashing.
 */
export const supabase = setup.client;
export const supabaseConfigurationError = setup.configurationError;
export const isSupabaseConfigured = supabase !== null;

export function getSupabaseClient(): SupabaseClient | null {
  return supabase;
}
