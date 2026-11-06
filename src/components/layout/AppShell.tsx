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
    <div className="app-shell relative flex h-dvh flex-col overflow-hidden bg-gray-50 text-gray-950">
      <AppHeader actions={headerActions} />
      <div id="app-scroll" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-0">
      <main
        className={cn(
          "mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8",
          mainClassName,
        )}
      >
        {children ?? <Outlet />}
      </main>
      <footer className="shrink-0 border-t border-gray-200 bg-white px-4 py-6 text-center text-xs text-gray-500 sm:px-6 lg:px-8">
        2026 © Viu Atualizou - 0.6.7.6.9 - Uma solução da Viu Liberações & Faciamento | Todos os direitos reservados
      </footer>
      </div>
      <MobileBottomNav />
    </div>
  );
}
