import type { ReactNode } from "react";
import { cn } from "../../lib/cn";

type BadgeVariant = "slate" | "blue" | "emerald" | "amber" | "rose" | "indigo";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  slate: "bg-slate-100/80 text-slate-700 ring-slate-200/80 dark:bg-slate-800/80 dark:text-slate-300 dark:ring-slate-700/80",
  blue: "bg-blue-50/90 text-blue-700 ring-blue-200/70 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800/60",
  emerald: "bg-emerald-50/90 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60",
  amber: "bg-amber-50/90 text-amber-700 ring-amber-200/70 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60",
  rose: "bg-rose-50/90 text-rose-700 ring-rose-200/70 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/60",
  indigo: "bg-indigo-50/90 text-indigo-700 ring-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/60",
};

export function Badge({
  children,
  variant = "slate",
  className = "",
}: {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-micro font-semibold capitalize ring-1 ring-inset",
        VARIANT_CLASSES[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function statusVariant(status?: string): BadgeVariant {
  switch ((status || "").toLowerCase()) {
    case "approved":
    case "active":
    case "paid":
    case "done":
    case "pro":
      return "emerald";
    case "pending":
      return "amber";
    case "rejected":
    case "failed":
    case "expired":
    case "cancelled":
    case "inactive":
    case "deleted":
      return "rose";
    case "free":
      return "slate";
    default:
      return "blue";
  }
}

