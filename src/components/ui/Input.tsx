import type { InputHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

type InputSize = "sm" | "md";

const BASE_CLASSES =
  "w-full rounded-lg border bg-white text-slate-900 placeholder:text-slate-400 transition focus-visible:outline-hidden focus-visible:ring-2 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800/60";

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: "px-2.5 py-1.5 text-xs",
  md: "px-3.5 py-2 text-sm",
};

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  inputSize?: InputSize;
  invalid?: boolean;
}

export function Input({
  inputSize = "md",
  invalid = false,
  className = "",
  ...props
}: InputProps) {
  const stateClasses = invalid
    ? "border-rose-300 focus-visible:border-rose-500 focus-visible:ring-rose-500/25 dark:border-rose-700 dark:focus-visible:border-rose-500"
    : "border-slate-300 focus-visible:border-primary focus-visible:ring-ring/25 dark:border-slate-700";

  return (
    <input
      className={cn(BASE_CLASSES, SIZE_CLASSES[inputSize], stateClasses, className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
}
