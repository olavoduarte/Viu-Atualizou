import { NavLink } from "react-router-dom";

import { cn } from "../ui/cn";
import { navigationItems, type NavigationItem } from "./navigation";

export interface MobileBottomNavProps {
  items?: NavigationItem[];
  className?: string;
}

export function MobileBottomNav({
  items = navigationItems,
  className,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden",
        className,
      )}
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-6 px-1">
        {items.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500",
                  isActive
                    ? "text-emerald-700"
                    : "text-gray-500 hover:bg-gray-50 hover:text-gray-800",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn(
                      "size-5",
                      isActive && "fill-emerald-50 stroke-[2.25]",
                    )}
                    aria-hidden="true"
                  />
                  <span className="w-full truncate text-center">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
