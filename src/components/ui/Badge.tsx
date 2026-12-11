import type { ReactNode } from "react";

type BadgeVariant = "slate" | "blue" | "emerald" | "amber" | "rose" | "indigo";

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  blue: "bg-blue-50 text-blue-700 border-blue-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
  amber: "bg-amber-50 text-amber-700 border-amber-200",
  rose: "bg-rose-50 text-rose-700 border-rose-200",
  indigo: "bg-indigo-50 text-indigo-700 border-indigo-200",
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
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${VARIANT_CLASSES[variant]} ${className}`}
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

