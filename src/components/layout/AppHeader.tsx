import { RadioTower } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { UserMenu } from "../auth";
import { DesktopNav } from "./DesktopNav";

export interface AppHeaderProps {
  actions?: ReactNode;
}

export function AppHeader({ actions }: AppHeaderProps) {
  return (
    <header className="relative z-30 shrink-0 border-b border-gray-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-5 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex min-w-0 shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
          aria-label="Viu Atualizou. Ir para o início"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
            <RadioTower className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold text-gray-950">
              Viu Atualizou
            </span>
            <span className="hidden text-[11px] text-gray-500 lg:block">
              100% atualizado igual Bomba Patch.
            </span>
          </span>
        </Link>

        <DesktopNav className="ml-auto" />

        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          {actions}
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
