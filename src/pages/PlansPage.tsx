import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Crown,
  Gift,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Power,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR } from "../lib/format";
import type {
  AdminPlan,
  AdminPlanPricing,
  AdminProduct,
} from "../types/admin";

type PlanTab = "free" | "pro" | "all";

function normalizePlanProduct(product?: string): string {
  const p = (product || "api").trim().toLowerCase();
  if (p === "db" || p === "koda-db" || p === "koda_db") return "db";
  if (p === "term" || p === "koda-term" || p === "koda_term") return "term";
  if (p === "api" || p === "koda-api" || p === "koda_api") return "api";
  return p || "api";
}

function getPlanProductID(plan: { product_id?: string | null }, products: AdminProduct[] = []): string | null {
  const raw = (plan.product_id || "").trim().toLowerCase();
  if (!raw) return null;
  for (const p of products) {
    const id = (p.id || "").trim().toLowerCase();
    const code = (p.code || "").trim().toLowerCase();
    const slug = (p.slug || "").trim().toLowerCase();
    const aliases = (p.aliases ?? []).map((a) => a.trim().toLowerCase());
    if ((id && raw === id) || raw === code || raw === slug || aliases.includes(raw)) {
      return normalizePlanProduct(p.code);
    }
  }
  return normalizePlanProduct(raw);
}

function resolveProductUUID(productCode: string, products: AdminProduct[], fallbackID?: string | null): string | null {
  const key = normalizePlanProduct(productCode);
  const match = products.find((p) => {
    const code = normalizePlanProduct(p.code);
    const slug = normalizePlanProduct(p.slug);
    const aliases = (p.aliases ?? []).map((a) => normalizePlanProduct(a));
    return code === key || slug === key || aliases.includes(key);
  });
  if (match?.id && match.id.trim() !== "") return match.id.trim();
  return fallbackID ?? null;
}

function findPricing(plan: AdminPlan | null, period: "monthly" | "yearly"): AdminPlanPricing | null {
  if (!plan?.pricings) return null;
  return (
    plan.pricings.find((pr) => (pr.billing_period || "").toLowerCase() === period) ?? null
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatPrice(amount: number, currency = "IDR"): string {
  if ((currency || "IDR").toUpperCase() === "IDR") {
    return formatCurrencyIDR(amount);
  }
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

interface PeriodPriceState {
  original: string;
  discountPct: string;
  final: string;
}

interface EditModalState {
  planType: PlanTab;
  productCode: string; // for free / pro; "all" for all tab
  productName: string;
  products: string[];
  existingPlan: AdminPlan | null;
  featuresText: string;
  isActive: boolean;
  monthly: PeriodPriceState;
  yearly: PeriodPriceState;
}

function buildPeriodState(pricing: AdminPlanPricing | null): PeriodPriceState {
  if (!pricing) {
    return { original: "", discountPct: "0", final: "" };
  }
  return {
    original: String(pricing.original_price_per_seat),
    discountPct: String(pricing.discount_percentage),
    final: String(pricing.discounted_price_per_seat),
  };
}

export function PlansPage() {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<PlanTab>("free");
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [modal, setModal] = useState<EditModalState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planData, productData] = await Promise.all([
        adminApi.listPlans(),
        adminApi.listProducts().catch(() => []),
      ]);
      setPlans(planData ?? []);
      setProducts(productData ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Catalog of all known products (from products API + fallback from existing plans)
  const catalogProducts = useMemo(() => {
    const map = new Map<string, { code: string; name: string; sortOrder: number }>();
    for (const p of products) {
      const code = normalizePlanProduct(p.code);
      map.set(code, { code, name: p.name || code.toUpperCase(), sortOrder: p.sort_order ?? 99 });
    }
    for (const plan of plans) {
      const code = getPlanProductID(plan, products);
      if (code && !map.has(code)) {
        map.set(code, {
          code,
          name: code === "api" ? "Koda API" : code === "db" ? "Koda DB" : code === "term" ? "Koda Term" : code.toUpperCase(),
          sortOrder: 100,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  }, [products, plans]);

  const allProductCodes = useMemo(
    () => catalogProducts.map((p) => p.code),
    [catalogProducts],
  );

  // Plans grouped by type
  const freePlansByProduct = useMemo(() => {
    const map = new Map<string, AdminPlan>();
    for (const plan of plans) {
      if ((plan.type || "").toLowerCase() !== "free") continue;
      const code = getPlanProductID(plan, products);
      if (code && !map.has(code)) map.set(code, plan);
    }
    return map;
  }, [plans, products]);

  const proPlansByProduct = useMemo(() => {
    const map = new Map<string, AdminPlan>();
    for (const plan of plans) {
      if ((plan.type || "").toLowerCase() !== "pro") continue;
      const code = getPlanProductID(plan, products);
      if (code && !map.has(code)) map.set(code, plan);
    }
    return map;
  }, [plans, products]);

  const allBundlePlan = useMemo(
    () => plans.find((p) => (p.type || "").toLowerCase() === "all") ?? null,
    [plans],
  );

  const otherPlans = useMemo(
    () =>
      plans.filter((p) => {
        const tp = (p.type || "").toLowerCase();
        return tp !== "free" && tp !== "pro" && tp !== "all";
      }),
    [plans],
  );

  const openFreeModal = (productCode: string, productName: string, existingPlan: AdminPlan | null) => {
    setFormError(null);
    setModal({
      planType: "free",
      productCode,
      productName,
      products: [productCode],
      existingPlan,
      featuresText: (existingPlan?.features ?? []).join("\n"),
      isActive: existingPlan?.is_active ?? true,
      monthly: { original: "0", discountPct: "0", final: "0" },
      yearly: { original: "0", discountPct: "0", final: "0" },
    });
  };

  const openProModal = (productCode: string, productName: string, existingPlan: AdminPlan | null) => {
    setFormError(null);
    setModal({
      planType: "pro",
      productCode,
      productName,
      products: [productCode],
      existingPlan,
      featuresText: (existingPlan?.features ?? []).join("\n"),
      isActive: existingPlan?.is_active ?? true,
      monthly: buildPeriodState(findPricing(existingPlan, "monthly")),
      yearly: buildPeriodState(findPricing(existingPlan, "yearly")),
    });
  };

  const openAllModal = () => {
    setFormError(null);
    setModal({
      planType: "all",
      productCode: "all",
      productName: "All Products",
      products: allProductCodes.length > 0 ? allProductCodes : ["api"],
      existingPlan: allBundlePlan,
      featuresText: (allBundlePlan?.features ?? []).join("\n"),
      isActive: allBundlePlan?.is_active ?? true,
      monthly: buildPeriodState(findPricing(allBundlePlan, "monthly")),
      yearly: buildPeriodState(findPricing(allBundlePlan, "yearly")),
    });
  };

  const closeModal = () => {
    if (saving) return;
    setModal(null);
    setFormError(null);
  };

  const updatePeriodPrice = (
    period: "monthly" | "yearly",
    field: "original" | "discountPct" | "final",
    value: string,
  ) => {
    setModal((prev) => {
      if (!prev) return prev;
      const current = prev[period];
      const next: PeriodPriceState = { ...current, [field]: value };

      if (field === "original") {
        const orig = Number.parseFloat(value);
        const pct = Number.parseFloat(current.discountPct);
        if (!Number.isNaN(orig) && orig >= 0 && !Number.isNaN(pct) && pct >= 0 && pct <= 100) {
          next.final = String(round2(orig * (1 - pct / 100)));
        }
      } else if (field === "discountPct") {
        const orig = Number.parseFloat(current.original);
        const pct = Number.parseFloat(value);
        if (!Number.isNaN(orig) && orig >= 0 && !Number.isNaN(pct) && pct >= 0 && pct <= 100) {
          next.final = String(round2(orig * (1 - pct / 100)));
        }
      } else if (field === "final") {
        const orig = Number.parseFloat(current.original);
        const disc = Number.parseFloat(value);
        if (!Number.isNaN(orig) && orig > 0 && !Number.isNaN(disc) && disc >= 0 && disc <= orig) {
          next.discountPct = String(round2(((orig - disc) / orig) * 100));
        }
      }

      return { ...prev, [period]: next };
    });
  };

  const upsertPricing = async (
    plan: AdminPlan,
    period: "monthly" | "yearly",
    state: PeriodPriceState,
    sortOrder: number,
  ) => {
    const rawOrig = state.original.trim();
    const rawFinal = state.final.trim();
    if (rawOrig === "" && rawFinal === "") {
      return;
    }

    const orig = Number.parseFloat(rawOrig || rawFinal);
    const pct = Number.parseFloat(state.discountPct || "0");
    const disc = Number.parseFloat(rawFinal || rawOrig);

    if (Number.isNaN(orig) || orig < 0) {
      throw new Error(`${period} original price must be 0 or greater.`);
    }
    if (Number.isNaN(disc) || disc < 0 || disc > orig) {
      throw new Error(`${period} final price must be between 0 and original price.`);
    }
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      throw new Error(`${period} discount percentage must be between 0 and 100.`);
    }

    const existing = findPricing(plan, period);
    const durationDays = period === "yearly" ? 365 : 30;
    if (existing) {
      await adminApi.updatePlanPricing(plan.id, existing.id, {
        billing_period: period,
        duration_days: existing.duration_days || durationDays,
        original_price_per_seat: orig,
        discounted_price_per_seat: disc,
        discount_percentage: pct,
        currency: existing.currency || "IDR",
        is_active: true,
        sort_order: existing.sort_order ?? sortOrder,
      });
    } else {
      await adminApi.createPlanPricing(plan.id, {
        billing_period: period,
        duration_days: durationDays,
        original_price_per_seat: orig,
        discounted_price_per_seat: disc,
        discount_percentage: pct,
        currency: "IDR",
        is_active: true,
        sort_order: sortOrder,
      });
    }
  };

  const handleSaveModal = async (e: FormEvent) => {
    e.preventDefault();
    if (!modal) return;
    setFormError(null);
    setSuccessMsg(null);

    const features = modal.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    setSaving(true);
    try {
      const targetProductID =
        modal.planType === "all"
          ? null
          : resolveProductUUID(modal.productCode, products, modal.existingPlan?.product_id ?? null);
      let savedPlan: AdminPlan;
      if (modal.existingPlan) {
        savedPlan = await adminApi.updatePlan(modal.existingPlan.id, {
          product_id: targetProductID,
          name: modal.existingPlan.name,
          type: modal.planType,
          features,
          is_active: modal.isActive,
        });
      } else {
        const defaultName =
          modal.planType === "all"
            ? "All Products"
            : `${modal.productName} ${modal.planType === "free" ? "Free" : "Pro"}`;
        savedPlan = await adminApi.createPlan({
          product_id: targetProductID,
          name: defaultName,
          type: modal.planType,
          min_seats: 0,
          max_seats: 0,
          included_seats: 0,
          features,
          is_active: modal.isActive,
          sort_order: modal.planType === "free" ? 1 : modal.planType === "pro" ? 2 : 3,
        });
      }

      if (modal.planType === "free") {
        // Ensure free plan monthly/yearly pricing stays Rp 0 if pricing rows already exist
        const monthly = findPricing(savedPlan, "monthly");
        const yearly = findPricing(savedPlan, "yearly");
        if (monthly && (monthly.original_price_per_seat !== 0 || monthly.discounted_price_per_seat !== 0)) {
          await adminApi.updatePlanPricing(savedPlan.id, monthly.id, {
            original_price_per_seat: 0,
            discounted_price_per_seat: 0,
            discount_percentage: 0,
          });
        }
        if (yearly && (yearly.original_price_per_seat !== 0 || yearly.discounted_price_per_seat !== 0)) {
          await adminApi.updatePlanPricing(savedPlan.id, yearly.id, {
            original_price_per_seat: 0,
            discounted_price_per_seat: 0,
            discount_percentage: 0,
          });
        }
      } else {
        await upsertPricing(savedPlan, "monthly", modal.monthly, 1);
        await upsertPricing(savedPlan, "yearly", modal.yearly, 2);
      }

      setSuccessMsg(modal.existingPlan ? t("plans.updateSuccess") : t("plans.createSuccess"));
      setModal(null);
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePlanStatus = async (plan: AdminPlan) => {
    setTogglingId(plan.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await adminApi.updatePlanStatus(plan.id, !plan.is_active);
      setSuccessMsg(t("plans.statusSuccess"));
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update plan status");
    } finally {
      setTogglingId(null);
    }
  };

  const tabs: Array<{ key: PlanTab; label: string; icon: typeof Gift }> = [
    { key: "free", label: t("plans.tabFree"), icon: Gift },
    { key: "pro", label: t("plans.tabPro"), icon: Crown },
    { key: "all", label: t("plans.tabAll"), icon: Sparkles },
  ];

  const renderPriceBox = (label: string, pricing: AdminPlanPricing | null) => {
    if (!pricing) {
      return (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </div>
          <div className="mt-1 text-sm font-medium text-slate-400">{t("plans.notSet")}</div>
        </div>
      );
    }
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
            {label}
          </span>
          <span className="text-[11px] text-slate-400">{pricing.duration_days}d</span>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="text-lg font-extrabold text-slate-900">
            {formatPrice(pricing.discounted_price_per_seat, pricing.currency)}
          </span>
          {pricing.original_price_per_seat > pricing.discounted_price_per_seat && (
            <>
              <span className="text-xs text-slate-400 line-through">
                {formatPrice(pricing.original_price_per_seat, pricing.currency)}
              </span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                -{pricing.discount_percentage}%
              </span>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("plans.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("plans.subtitle")}</p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Tabs: Free / Pro / All */}
      <div className="border-b border-slate-200">
        <nav className="-mb-px flex gap-2" aria-label="Plan type tabs">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                  active
                    ? "border-blue-600 text-blue-600"
                    : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {successMsg}
          </span>
          <button type="button" onClick={() => setSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading && plans.length === 0 ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-600" />
          Loading plans...
        </div>
      ) : (
        <>
          {/* TAB: FREE */}
          {activeTab === "free" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                <Lock className="h-4 w-4 shrink-0" />
                <span>{t("plans.freeHint")}</span>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {catalogProducts.map((prod) => {
                  const plan = freePlansByProduct.get(prod.code) ?? null;
                  return (
                    <div
                      key={prod.code}
                      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                        plan && !plan.is_active ? "border-slate-200/70 bg-slate-50/70 opacity-80" : "border-slate-200"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                <Gift className="h-4 w-4" />
                              </span>
                              <div>
                                <h2 className="text-sm font-bold text-slate-900">{prod.name}</h2>
                                <span className="font-mono text-[10px] uppercase text-slate-400">
                                  {prod.code} • FREE
                                </span>
                              </div>
                            </div>
                          </div>
                          {plan ? (
                            <Badge variant={statusVariant(plan.is_active ? "active" : "inactive")}>
                              {plan.is_active ? t("plans.active") : t("plans.inactive")}
                            </Badge>
                          ) : (
                            <Badge variant="slate">{t("plans.notConfigured")}</Badge>
                          )}
                        </div>

                        {/* Locked Rp 0 price */}
                        <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5">
                          <div>
                            <div className="text-[11px] font-medium text-emerald-700">Price</div>
                            <div className="text-xl font-extrabold text-emerald-900">Rp 0</div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-emerald-700 shadow-xs">
                            <Lock className="h-3 w-3" />
                            Auto Rp 0
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Features
                          </div>
                          {plan?.features && plan.features.length > 0 ? (
                            <ul className="mt-1.5 space-y-1">
                              {plan.features.map((feat) => (
                                <li key={feat} className="flex items-start gap-1.5 text-xs text-slate-600">
                                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs italic text-slate-400">—</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3.5">
                        <button
                          type="button"
                          onClick={() => openFreeModal(prod.code, prod.name, plan)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {plan ? t("plans.edit") : t("plans.setup")}
                        </button>
                        {plan && (
                          <button
                            type="button"
                            disabled={togglingId === plan.id}
                            onClick={() => void handleTogglePlanStatus(plan)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition disabled:opacity-50 ${
                              plan.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                            title={plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                          >
                            {togglingId === plan.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Power className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: PRO */}
          {activeTab === "pro" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
                <Crown className="h-4 w-4 shrink-0" />
                <span>{t("plans.proHint")}</span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {catalogProducts.map((prod) => {
                  const plan = proPlansByProduct.get(prod.code) ?? null;
                  const monthly = findPricing(plan, "monthly");
                  const yearly = findPricing(plan, "yearly");
                  return (
                    <div
                      key={prod.code}
                      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                        plan && !plan.is_active ? "border-slate-200/70 bg-slate-50/70 opacity-80" : "border-slate-200"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                              <Crown className="h-4 w-4" />
                            </span>
                            <div>
                              <h2 className="text-base font-bold text-slate-900">{prod.name}</h2>
                              <span className="font-mono text-[10px] uppercase text-slate-400">
                                {prod.code} • PRO
                                {plan ? ` • ${plan.id}` : ""}
                              </span>
                            </div>
                          </div>
                          {plan ? (
                            <Badge variant={statusVariant(plan.is_active ? "active" : "inactive")}>
                              {plan.is_active ? t("plans.active") : t("plans.inactive")}
                            </Badge>
                          ) : (
                            <Badge variant="slate">{t("plans.notConfigured")}</Badge>
                          )}
                        </div>

                        {/* Monthly & Yearly Prices */}
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {renderPriceBox(t("plans.monthly"), monthly)}
                          {renderPriceBox(t("plans.yearly"), yearly)}
                        </div>

                        {plan?.features && plan.features.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {plan.features.map((feat) => (
                              <span
                                key={feat}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                              >
                                {feat}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3.5">
                        <button
                          type="button"
                          onClick={() => openProModal(prod.code, prod.name, plan)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          {plan ? t("plans.edit") : t("plans.setup")}
                        </button>
                        {plan && (
                          <button
                            type="button"
                            disabled={togglingId === plan.id}
                            onClick={() => void handleTogglePlanStatus(plan)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                              plan.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {togglingId === plan.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Power className="h-3.5 w-3.5" />
                            )}
                            {plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: ALL */}
          {activeTab === "all" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-800">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>{t("plans.allHint")}</span>
              </div>

              <div
                className={`rounded-2xl border bg-white p-6 shadow-xs ${
                  allBundlePlan && !allBundlePlan.is_active
                    ? "border-slate-200/70 bg-slate-50/70 opacity-80"
                    : "border-indigo-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          {allBundlePlan?.name || "All Products"}
                        </h2>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                          ALL
                        </span>
                        {allBundlePlan ? (
                          <Badge variant={statusVariant(allBundlePlan.is_active ? "active" : "inactive")}>
                            {allBundlePlan.is_active ? t("plans.active") : t("plans.inactive")}
                          </Badge>
                        ) : (
                          <Badge variant="slate">{t("plans.notConfigured")}</Badge>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">{t("plans.includedProducts")}:</span>
                        {catalogProducts.map((p) => (
                          <span
                            key={p.code}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {p.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={openAllModal}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      {allBundlePlan ? t("plans.edit") : t("plans.setup")}
                    </button>
                    {allBundlePlan && (
                      <button
                        type="button"
                        disabled={togglingId === allBundlePlan.id}
                        onClick={() => void handleTogglePlanStatus(allBundlePlan)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                          allBundlePlan.is_active
                            ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {togglingId === allBundlePlan.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Power className="h-3.5 w-3.5" />
                        )}
                        {allBundlePlan.is_active ? t("plans.deactivate") : t("plans.activate")}
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {renderPriceBox(t("plans.monthly"), findPricing(allBundlePlan, "monthly"))}
                  {renderPriceBox(t("plans.yearly"), findPricing(allBundlePlan, "yearly"))}
                </div>

                <div className="mt-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Features
                  </div>
                  {allBundlePlan?.features && allBundlePlan.features.length > 0 ? (
                    <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                      {allBundlePlan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5 text-xs text-slate-600">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs italic text-slate-400">—</p>
                  )}
                </div>
              </div>

              {otherPlans.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <Layers className="h-3.5 w-3.5" />
                    Other legacy plans
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {otherPlans.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"
                      >
                        {p.name} ({p.type})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Unified Edit / Setup Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {modal.planType === "all"
                    ? "All Products Plan"
                    : `${modal.productName} — ${modal.planType === "free" ? "Free" : "Pro"} Plan`}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {modal.planType === "free"
                    ? t("plans.freeHint")
                    : modal.planType === "pro"
                      ? t("plans.proHint")
                      : t("plans.allHint")}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModal(e)} className="mt-5 space-y-5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              {modal.planType === "free" ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold text-emerald-800">Price</div>
                    <div className="text-lg font-extrabold text-emerald-900">Rp 0</div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs">
                    <Lock className="h-3.5 w-3.5" />
                    {t("plans.freePriceLocked")}
                  </span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Monthly Pricing */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        {t("plans.monthly")} (30 days)
                      </span>
                      <span className="text-[11px] text-slate-400">IDR</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.originalPrice")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.monthly.original}
                          onChange={(e) => updatePeriodPrice("monthly", "original", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.discountPct")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={modal.monthly.discountPct}
                          onChange={(e) => updatePeriodPrice("monthly", "discountPct", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.finalPrice")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.monthly.final}
                          onChange={(e) => updatePeriodPrice("monthly", "final", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Yearly Pricing */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        {t("plans.yearly")} (365 days)
                      </span>
                      <span className="text-[11px] text-slate-400">IDR</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.originalPrice")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.yearly.original}
                          onChange={(e) => updatePeriodPrice("yearly", "original", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.discountPct")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={modal.yearly.discountPct}
                          onChange={(e) => updatePeriodPrice("yearly", "discountPct", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600">
                          {t("plans.finalPrice")}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.yearly.final}
                          onChange={(e) => updatePeriodPrice("yearly", "final", e.target.value)}
                          placeholder="0"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {t("plans.features")}
                </label>
                <textarea
                  rows={5}
                  value={modal.featuresText}
                  onChange={(e) => setModal((prev) => (prev ? { ...prev, featuresText: e.target.value } : prev))}
                  placeholder={"Unlimited Team Members\nHigh-speed Cloud Sync"}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal((prev) => (prev ? { ...prev, isActive: e.target.checked } : prev))}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                {t("plans.isActive")}
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("plans.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {t("plans.savePlan")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
