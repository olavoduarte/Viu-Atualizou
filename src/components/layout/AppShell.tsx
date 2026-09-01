import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";

import { cn } from "../ui/cn";
import { AppHeader } from "./AppHeader";
import { MobileBottomNav } from "./MobileBottomNav";

export interface AppShellProps {
  children?: ReactNode;
  headerActions?: ReactNode;
  mainClassName?: string;
}

export function AppShell({
  children,
  headerActions,
  mainClassName,
}: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col bg-gray-50 text-gray-950">
      <AppHeader actions={headerActions} />
      <main
        className={cn(
          "mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-8 md:pb-8 lg:px-8",
          mainClassName,
        )}
      >
        {children ?? <Outlet />}
      </main>
      <footer className="border-t border-gray-200 bg-white px-4 py-6 text-center text-xs text-gray-500 sm:px-6 lg:px-8">
        2026 © Viu Atualizou - 1.0.0 - Uma solução da Viu Liberações & Faciamento  | Todos os direitos reservados
      </footer>
      <MobileBottomNav />
    </div>
  );
}
