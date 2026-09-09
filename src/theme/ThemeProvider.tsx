import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import { useAuth } from "../auth";

export type ThemePreference = "light" | "dark";
const STORAGE_KEY = "viu-atualizou:theme";

interface ThemeContextValue {
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function storedTheme(): ThemePreference {
  if (typeof window === "undefined") return "light";
  return window.localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const { member, updateThemePreference } = useAuth();
  const [theme, setThemeState] = useState<ThemePreference>(storedTheme);

  useEffect(() => {
    if (member?.themePreference) setThemeState(member.themePreference);
  }, [member?.themePreference]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    window.localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = useCallback(async (nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    await updateThemePreference(nextTheme);
  }, [updateThemePreference]);

  const value = useMemo(() => ({ theme, setTheme }), [setTheme, theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme deve ser usado dentro de ThemeProvider.");
  return value;
}
