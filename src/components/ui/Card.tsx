import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  padded?: boolean;
}

export function Card({
  children,
  padded = true,
  className = "",
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-slate-200/80 bg-white/95 shadow-soft dark:border-slate-800 dark:bg-slate-900/95",
        padded && "p-6",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
