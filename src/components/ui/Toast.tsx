import {
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  XCircle,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "./cn";
import { IconButton } from "./IconButton";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
  action?: ReactNode;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "tone" | "duration">> {
  id: string;
  description?: string;
  action?: ReactNode;
}

export interface ToastApi {
  show: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
}

const ToastContext = createContext<ToastApi | null>(null);

const toneStyles: Record<
  ToastTone,
  { icon: typeof CheckCircle2; iconClassName: string }
> = {
  success: { icon: CheckCircle2, iconClassName: "text-emerald-600" },
  error: { icon: XCircle, iconClassName: "text-red-600" },
  warning: { icon: AlertTriangle, iconClassName: "text-amber-600" },
  info: { icon: Info, iconClassName: "text-sky-600" },
};

function ToastMessage({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    if (toast.duration <= 0) return;

    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.duration, toast.id]);

  const Icon = toneStyles[toast.tone].icon;

  return (
    <div
      role={toast.tone === "error" ? "alert" : "status"}
      className="pointer-events-auto flex w-full animate-toast-in items-start gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-lg sm:w-96"
    >
      <Icon
        className={cn(
          "mt-0.5 size-5 shrink-0",
          toneStyles[toast.tone].iconClassName,
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">{toast.title}</p>
        {toast.description && (
          <p className="mt-0.5 text-sm leading-5 text-gray-500">
            {toast.description}
          </p>
        )}
        {toast.action && <div className="mt-3">{toast.action}</div>}
      </div>
      <IconButton
        label="Fechar mensagem"
        size="sm"
        className="-mr-2 -mt-2"
        icon={<X className="size-4" aria-hidden="true" />}
        onClick={() => onDismiss(toast.id)}
      />
    </div>
  );
}

export function ToastProvider({ children }: PropsWithChildren) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((options: ToastOptions) => {
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    const toast: ToastItem = {
      id,
      title: options.title,
      description: options.description,
      tone: options.tone ?? "info",
      duration: options.duration ?? 4_000,
      action: options.action,
    };

    setToasts((current) => [...current, toast].slice(-4));
    return id;
  }, []);

  const value = useMemo<ToastApi>(
    () => ({
      show,
      dismiss,
      success: (title, description) =>
        show({ title, description, tone: "success" }),
      error: (title, description) =>
        show({ title, description, tone: "error", duration: 6_000 }),
      warning: (title, description) =>
        show({ title, description, tone: "warning" }),
      info: (title, description) => show({ title, description, tone: "info" }),
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted &&
        createPortal(
          <div
            className="pointer-events-none fixed inset-x-4 top-4 z-[80] flex flex-col items-end gap-2 sm:left-auto sm:right-6 sm:top-6"
            aria-live="polite"
            aria-atomic="false"
          >
            {toasts.map((toast) => (
              <ToastMessage key={toast.id} toast={toast} onDismiss={dismiss} />
            ))}
          </div>,
          document.body,
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast deve ser usado dentro de ToastProvider.");
  }

  return context;
}
