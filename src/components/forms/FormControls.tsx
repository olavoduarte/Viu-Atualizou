import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

import { cn } from "../ui/cn";

interface FieldProps {
  label: string;
  htmlFor: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
}

export function Field({
  label,
  htmlFor,
  children,
  hint,
  error,
  optional,
  className,
}: FieldProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-semibold text-gray-800">
          {label}
        </label>
        {optional && <span className="text-xs text-gray-400">Opcional</span>}
      </div>
      {children}
      {(error || hint) && (
        <p className={cn("mt-1.5 text-xs", error ? "text-red-600" : "text-gray-500")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

const controlClasses =
  "min-h-11 w-full rounded-lg border border-gray-200 bg-white px-3.5 text-[16px] text-gray-950 outline-none transition placeholder:text-gray-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 disabled:bg-gray-50 disabled:text-gray-500 sm:text-sm";

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className, ...props }, ref) {
    return <input ref={ref} className={cn(controlClasses, className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, ...props }, ref) {
    return <select ref={ref} className={cn(controlClasses, className)} {...props} />;
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(controlClasses, "min-h-24 resize-y py-3", className)}
      {...props}
    />
  );
});
