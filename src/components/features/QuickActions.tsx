import {
  BookOpen,
  CircleX,
  Coffee,
  FlaskConical,
  House,
  MapPinned,
  Store,
  Utensils,
  type LucideIcon,
} from "lucide-react";

import type { UpdateDraft } from "../../types";
import "./QuickActions.css";

export interface QuickAction {
  label: string;
  icon: LucideIcon;
  draft: Partial<UpdateDraft>;
  tone: string;
}

export const QUICK_ACTIONS: QuickAction[] = [
  { label: "Salgadaria", icon: Store, draft: { tipo: "Localização", local: "Salgadaria" }, tone: "bg-amber-50 text-amber-700" },
  { label: "Lanchonete", icon: Utensils, draft: { tipo: "Lanchonete", local: "Lanchonete" }, tone: "bg-orange-50 text-orange-700" },
  { label: "Aula", icon: BookOpen, draft: { tipo: "Aula", local: "Faculdade" }, tone: "bg-sky-50 text-sky-700" },
  { label: "Laboratório", icon: FlaskConical, draft: { tipo: "Sala", sala: "Laboratório", local: "Faculdade" }, tone: "bg-violet-50 text-violet-700" },
  { label: "Intervalo", icon: Coffee, draft: { tipo: "Intervalo", descricao: "Estamos no intervalo." }, tone: "bg-teal-50 text-teal-700" },
  { label: "Indo embora", icon: House, draft: { tipo: "Indo embora", descricao: "Estamos indo embora." }, tone: "bg-gray-100 text-gray-700" },
  { label: "Aula cancelada", icon: CircleX, draft: { tipo: "Aula cancelada", descricao: "Aula cancelada." }, tone: "bg-red-50 text-red-700" },
  { label: "Mudar sala", icon: MapPinned, draft: { tipo: "Sala" }, tone: "bg-emerald-50 text-emerald-700" },
];

interface QuickActionsProps {
  onSelect: (action: QuickAction) => void;
}

export function QuickActions({ onSelect }: QuickActionsProps) {
  return (
    <div className="quick-actions grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-3">
      {QUICK_ACTIONS.map((action) => {
        const Icon = action.icon;
        return (
          <button
            key={action.label}
            type="button"
            onClick={() => onSelect(action)}
            className="group flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-1.5 py-3 text-center shadow-sm transition hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:bg-gray-50"
          >
            <span className={`quick-action-icon flex size-9 items-center justify-center rounded-lg ${action.tone}`}>
              <Icon className="size-4.5" aria-hidden="true" />
            </span>
            <span className="w-full text-[11px] font-semibold leading-tight text-gray-700 sm:text-xs">
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
