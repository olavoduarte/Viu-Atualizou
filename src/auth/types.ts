import type { User } from "@supabase/supabase-js";

export interface AuthMember {
  id: string;
  authUserId: string;
  nome: string;
  email: string;
  foto: string | null;
  role: "admin" | "member";
  facialRegistered: boolean;
  facialRegisteredAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  themePreference: "light" | "dark";
}

export interface AuthContextValue {
  user: User | null;
  member: AuthMember | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  configurationError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  revalidatePassword: (password: string) => Promise<void>;
  updateMemberName: (name: string) => Promise<void>;
  updateEmail: (email: string) => Promise<{ pending: boolean; profileRefreshFailed: boolean }>;
  updatePassword: (password: string) => Promise<void>;
  updateThemePreference: (theme: "light" | "dark") => Promise<void>;
}
