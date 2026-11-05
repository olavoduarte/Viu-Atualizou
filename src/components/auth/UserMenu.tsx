import {
  ChevronDown,
  Fingerprint,
  LogOut,
  Settings,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../../auth";
import { Avatar, cn, useToast } from "../ui";
import { FacialStatus } from "./FacialStatus";
import { useAppStore } from "../../hooks/useAppStore";

export function UserMenu() {
  const { member, user, signOut } = useAuth();
  const { members } = useAppStore();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (!member || !user) return null;
  const currentMember = members.find((item) => item.id === member.id);
  const currentPhoto = currentMember ? currentMember.foto : member.foto;

  const handleSignOut = async () => {
    setLeaving(true);
    try {
      await signOut();
      setOpen(false);
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(
        "Não foi possível sair.",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-11 items-center gap-2 rounded-lg p-1.5 text-left transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
      >
        <Avatar name={member.nome} src={currentPhoto} size="sm" />
        <span className="hidden min-w-0 max-w-32 lg:block">
          <span className="block truncate text-xs font-bold text-gray-900">
            {member.nome}
          </span>
          <span className="block truncate text-[11px] text-gray-500">
            {user.email ?? member.email}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "hidden size-4 text-gray-400 transition-transform sm:block",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-[min(19rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl"
        >
          <div className="border-b border-gray-100 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={member.nome} src={currentPhoto} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-gray-950">{member.nome}</p>
                <p className="truncate text-xs text-gray-500">
                  {user.email ?? member.email}
                </p>
              </div>
            </div>
            <FacialStatus
              registered={member.facialRegistered}
              compact
              className="mt-3"
            />
          </div>

          <div className="p-2">
            <Link
              to="/minha-conta"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Settings className="size-4 text-gray-400" aria-hidden="true" />
              Minha conta
            </Link>
            <Link
              to="/minha-facial"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Fingerprint className="size-4 text-gray-400" aria-hidden="true" />
              Minha facial
            </Link>
          </div>

          <div className="border-t border-gray-100 p-2">
            <button
              type="button"
              role="menuitem"
              disabled={leaving}
              onClick={() => void handleSignOut()}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-wait disabled:opacity-60"
            >
              <LogOut className="size-4" aria-hidden="true" />
              {leaving ? "Saindo..." : "Sair"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
