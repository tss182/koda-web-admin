import type { SelectHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

type SelectSize = "sm" | "md";

const BASE_CLASSES =
  "rounded-lg border border-slate-200 bg-white text-slate-700 transition focus-visible:border-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800/60";

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "px-2.5 py-1.5 text-xs",
  md: "px-3 py-2 text-sm",
};

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  selectSize?: SelectSize;
  children: ReactNode;
}

export function Select({
  selectSize = "md",
  className = "",
  children,
  ...props
}: SelectProps) {
  return (
    <select
      className={cn(BASE_CLASSES, SIZE_CLASSES[selectSize], className)}
      {...props}
    >
      {children}
    </select>
  );
}
