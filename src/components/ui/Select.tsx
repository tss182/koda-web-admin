import type { SelectHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

type SelectSize = "sm" | "md";

const BASE_CLASSES =
  "appearance-none rounded-lg border border-slate-200 bg-white text-slate-700 transition focus-visible:border-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:disabled:bg-slate-800/60";

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "pl-2.5 pr-7 py-1.5 text-xs",
  md: "pl-3 pr-9 py-2 text-sm",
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
