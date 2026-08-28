import { NavLink } from "react-router-dom";

import { cn } from "../ui/cn";
import { navigationItems, type NavigationItem } from "./navigation";

export interface DesktopNavProps {
  items?: NavigationItem[];
  className?: string;
}

export function DesktopNav({
  items = navigationItems,
  className,
}: DesktopNavProps) {
  return (
    <nav
      aria-label="Navegação principal"
      className={cn("hidden items-center gap-1 md:flex", className)}
    >
      {items.map((item) => {
        const Icon = item.icon;

        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2",
                isActive
                  ? "bg-emerald-50 text-emerald-700"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
              )
            }
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
