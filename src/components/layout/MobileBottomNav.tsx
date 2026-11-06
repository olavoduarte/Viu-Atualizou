import { NavLink } from "react-router-dom";
import { motion, useReducedMotion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

import { cn } from "../ui/cn";
import { navigationItems, type NavigationItem } from "./navigation";
import "./MobileBottomNav.css";

export interface MobileBottomNavProps {
  items?: NavigationItem[];
  className?: string;
}

export function MobileBottomNav({
  items = navigationItems,
  className,
}: MobileBottomNavProps) {
  const pointer = useMotionValue(Infinity);
  return (
    <nav
      aria-label="Navegação principal"
      className={cn(
        "mobile-floating-nav absolute inset-x-0 bottom-0 z-40 px-2 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] md:hidden",
        className,
      )}
    >
      <div className="mobile-floating-nav__surface mx-auto grid h-[72px] max-w-lg grid-cols-6 rounded-2xl px-1" onPointerMove={event => { if(event.pointerType !== "touch") pointer.set(event.clientX); }} onPointerLeave={()=>pointer.set(Infinity)} onPointerCancel={()=>pointer.set(Infinity)}>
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
                  <DockTile pointer={pointer} active={isActive}><Icon
                    className={cn(
                      "size-5",
                      isActive && "fill-emerald-50 stroke-[2.25]",
                    )}
                    aria-hidden="true"
                  /></DockTile>
                  <span className="w-full text-center text-[10px] leading-3">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

function DockTile({pointer, active, children}: {pointer: MotionValue<number>;active:boolean;children:React.ReactNode}) {
  const ref=useRef<HTMLSpanElement>(null);
  const reduced=useReducedMotion();
  const distance=useTransform(pointer,value=>{const rect=ref.current?.getBoundingClientRect();return rect ? value-rect.left-rect.width/2 : Infinity;});
  const scale=useSpring(useTransform(distance,[-70,0,70],[1,1.14,1]),{mass:.1,stiffness:150,damping:12});
  return <motion.span ref={ref} style={{scale:reduced?1:scale}} className={cn("relative flex size-8 shrink-0 items-center justify-center rounded-full",active?"bg-emerald-100":"mobile-floating-nav__inactive")} >{children}{active&&<span className="absolute -bottom-1 size-1 rounded-full bg-emerald-600"/>}</motion.span>;
}
