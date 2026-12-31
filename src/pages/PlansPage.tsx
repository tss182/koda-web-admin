import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuCircleCheck,
  LuCrown,
  LuGift,
  LuLayers,
  LuLoaderCircle,
  LuLock,
  LuPencil,
  LuPower,
  LuRefreshCw,
  LuSparkles,
  LuX,
} from "react-icons/lu";
import { Badge, Button, Card, Input, Modal, statusVariant, Textarea } from "../components/ui";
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
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [activeTab, setActiveTabState] = useState<PlanTab>(
    initialTab === "pro" || initialTab === "all" || initialTab === "free" ? initialTab : "free",
  );

  const setActiveTab = (next: PlanTab) => {
    setActiveTabState(next);
    const params = new URLSearchParams(searchParams);
    if (next === "free") params.delete("tab");
    else params.set("tab", next);
    setSearchParams(params, { replace: true });
  };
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

  const tabs: Array<{ key: PlanTab; label: string; icon: typeof LuGift }> = [
    { key: "free", label: t("plans.tabFree"), icon: LuGift },
    { key: "pro", label: t("plans.tabPro"), icon: LuCrown },
    { key: "all", label: t("plans.tabAll"), icon: LuSparkles },
  ];

  const renderPriceBox = (label: string, pricing: AdminPlanPricing | null) => {
    if (!pricing) {
      return (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
          <div className="text-micro font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {label}
          </div>
          <div className="mt-1 text-sm font-medium text-slate-400">{t("plans.notSet")}</div>
        </div>
      );
    }
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/50">
        <div className="flex items-center justify-between gap-2">
          <span className="text-micro font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
            {label}
          </span>
          <span className="text-micro text-slate-400">{pricing.duration_days}d</span>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            {formatPrice(pricing.discounted_price_per_seat, pricing.currency)}
          </span>
          {pricing.original_price_per_seat > pricing.discounted_price_per_seat && (
            <>
              <span className="text-xs text-slate-400 line-through">
                {formatPrice(pricing.original_price_per_seat, pricing.currency)}
              </span>
              <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-nano font-bold text-emerald-700">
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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t("plans.title")}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t("plans.subtitle")}</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadData()}
          className="py-2"
        >
          <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Tabs: Free / Pro / All */}
      <div className="border-b border-slate-200 dark:border-slate-700">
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
                    ? "border-primary text-primary"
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
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <LuCircleCheck className="h-4 w-4" />
            {successMsg}
          </span>
          <button type="button" onClick={() => setSuccessMsg(null)} aria-label="Dismiss notification" className="text-emerald-600 hover:text-emerald-800">
            <LuX className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading && plans.length === 0 ? (
        <Card padded={false} className="flex items-center justify-center py-16 text-sm text-slate-500 dark:text-slate-400">
          <LuLoaderCircle className="mr-2 h-5 w-5 animate-spin text-primary" />
          Loading plans...
        </Card>
      ) : (
        <>
          {/* TAB: FREE */}
          {activeTab === "free" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                <LuLock className="h-4 w-4 shrink-0" />
                <span>{t("plans.freeHint")}</span>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {catalogProducts.map((prod) => {
                  const plan = freePlansByProduct.get(prod.code) ?? null;
                  return (
                    <Card
                      key={prod.code}
                      padded={false}
                      className={`flex flex-col justify-between p-5 ${
                        plan && !plan.is_active ? "border-slate-200/70 bg-slate-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-900/50" : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                                <LuGift className="h-4 w-4" />
                              </span>
                              <div>
                                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{prod.name}</h2>
                                <span className="font-mono text-nano uppercase text-slate-400">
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
                        <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/40">
                          <div>
                            <div className="text-micro font-medium text-emerald-700 dark:text-emerald-400">Price</div>
                            <div className="text-xl font-extrabold text-emerald-900 dark:text-emerald-200">Rp 0</div>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-nano font-semibold text-emerald-700 shadow-xs dark:bg-slate-900 dark:text-emerald-400">
                            <LuLock className="h-3 w-3" />
                            Auto Rp 0
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="text-micro font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Features
                          </div>
                          {plan?.features && plan.features.length > 0 ? (
                            <ul className="mt-1.5 space-y-1">
                              {plan.features.map((feat) => (
                                <li key={feat} className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                                  <LuCircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs italic text-slate-400">—</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3.5">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openFreeModal(prod.code, prod.name, plan)}
                          className="flex-1 bg-slate-900 py-2 font-semibold hover:bg-slate-800"
                        >
                          <LuPencil className="h-3.5 w-3.5" />
                          {plan ? t("plans.edit") : t("plans.setup")}
                        </Button>
                        {plan && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={togglingId === plan.id}
                            onClick={() => void handleTogglePlanStatus(plan)}
                            className={`px-2.5 py-2 ${
                              plan.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                            }`}
                            title={plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                            aria-label={plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                          >
                            {togglingId === plan.id ? (
                              <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LuPower className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: PRO */}
          {activeTab === "pro" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                <LuCrown className="h-4 w-4 shrink-0" />
                <span>{t("plans.proHint")}</span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {catalogProducts.map((prod) => {
                  const plan = proPlansByProduct.get(prod.code) ?? null;
                  const monthly = findPricing(plan, "monthly");
                  const yearly = findPricing(plan, "yearly");
                  return (
                    <Card
                      key={prod.code}
                      padded={false}
                      className={`flex flex-col justify-between p-5 ${
                        plan && !plan.is_active ? "border-slate-200/70 bg-slate-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-900/50" : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400">
                              <LuCrown className="h-4 w-4" />
                            </span>
                            <div>
                              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{prod.name}</h2>
                              <span className="font-mono text-nano uppercase text-slate-400">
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
                                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2 py-0.5 text-micro text-slate-600 dark:text-slate-400"
                              >
                                {feat}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3.5">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openProModal(prod.code, prod.name, plan)}
                          className="flex-1 px-3.5 py-2 font-semibold"
                        >
                          <LuPencil className="h-3.5 w-3.5" />
                          {plan ? t("plans.edit") : t("plans.setup")}
                        </Button>
                        {plan && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={togglingId === plan.id}
                            onClick={() => void handleTogglePlanStatus(plan)}
                            className={`py-2 ${
                              plan.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                            }`}
                          >
                            {togglingId === plan.id ? (
                              <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LuPower className="h-3.5 w-3.5" />
                            )}
                            {plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB: ALL */}
          {activeTab === "all" && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
                <LuSparkles className="h-4 w-4 shrink-0" />
                <span>{t("plans.allHint")}</span>
              </div>

              <Card
                padded={false}
                className={`p-6 ${
                  allBundlePlan && !allBundlePlan.is_active
                    ? "border-slate-200/70 bg-slate-50/70 opacity-80 dark:border-slate-800 dark:bg-slate-900/50"
                    : "border-indigo-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                      <LuSparkles className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                          {allBundlePlan?.name || "All Products"}
                        </h2>
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-micro font-semibold uppercase text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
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
                        <span className="text-micro text-slate-500 dark:text-slate-400">{t("plans.includedProducts")}:</span>
                        {catalogProducts.map((p) => (
                          <span
                            key={p.code}
                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-micro font-medium text-slate-700 dark:text-slate-300"
                          >
                            {p.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={openAllModal}
                      className="bg-indigo-600 px-4 py-2 font-semibold hover:bg-indigo-700"
                    >
                      <LuPencil className="h-3.5 w-3.5" />
                      {allBundlePlan ? t("plans.edit") : t("plans.setup")}
                    </Button>
                    {allBundlePlan && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={togglingId === allBundlePlan.id}
                        onClick={() => void handleTogglePlanStatus(allBundlePlan)}
                        className={`py-2 ${
                          allBundlePlan.is_active
                            ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                        }`}
                      >
                        {togglingId === allBundlePlan.id ? (
                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <LuPower className="h-3.5 w-3.5" />
                        )}
                        {allBundlePlan.is_active ? t("plans.deactivate") : t("plans.activate")}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {renderPriceBox(t("plans.monthly"), findPricing(allBundlePlan, "monthly"))}
                  {renderPriceBox(t("plans.yearly"), findPricing(allBundlePlan, "yearly"))}
                </div>

                <div className="mt-5">
                  <div className="text-micro font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Features
                  </div>
                  {allBundlePlan?.features && allBundlePlan.features.length > 0 ? (
                    <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                      {allBundlePlan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                          <LuCircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs italic text-slate-400">—</p>
                  )}
                </div>
              </Card>

              {otherPlans.length > 0 && (
                <Card padded={false} className="bg-slate-50/70 p-4 dark:bg-slate-800/40">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
                    <LuLayers className="h-3.5 w-3.5" />
                    Other legacy plans
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {otherPlans.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-400"
                      >
                        {p.name} ({p.type})
                      </span>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}
        </>
      )}

      {/* Unified Edit / Setup Modal */}
      {modal && (
        <Modal
          onClose={closeModal}
          size="2xl"
          title={
            modal.planType === "all"
              ? "All Products Plan"
              : `${modal.productName} — ${modal.planType === "free" ? "Free" : "Pro"} Plan`
          }
          subtitle={
            modal.planType === "free"
              ? t("plans.freeHint")
              : modal.planType === "pro"
                ? t("plans.proHint")
                : t("plans.allHint")
          }
        >
            <form onSubmit={(e) => void handleSaveModal(e)} className="space-y-5 p-6">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {formError}
                </div>
              )}

              {modal.planType === "free" ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                  <div>
                    <div className="text-xs font-semibold text-emerald-800">Price</div>
                    <div className="text-lg font-extrabold text-emerald-900">Rp 0</div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-slate-900 px-2.5 py-1 text-micro font-semibold text-emerald-700 shadow-xs">
                    <LuLock className="h-3.5 w-3.5" />
                    {t("plans.freePriceLocked")}
                  </span>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Monthly Pricing */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                        {t("plans.monthly")} (30 days)
                      </span>
                      <span className="text-micro text-slate-400">IDR</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.originalPrice")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.monthly.original}
                          onChange={(e) => updatePeriodPrice("monthly", "original", e.target.value)}
                          placeholder="0"
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.discountPct")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={modal.monthly.discountPct}
                          onChange={(e) => updatePeriodPrice("monthly", "discountPct", e.target.value)}
                          placeholder="0"
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.finalPrice")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.monthly.final}
                          onChange={(e) => updatePeriodPrice("monthly", "final", e.target.value)}
                          placeholder="0"
                          className="mt-1 font-semibold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Yearly Pricing */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                        {t("plans.yearly")} (365 days)
                      </span>
                      <span className="text-micro text-slate-400">IDR</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.originalPrice")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.yearly.original}
                          onChange={(e) => updatePeriodPrice("yearly", "original", e.target.value)}
                          placeholder="0"
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.discountPct")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={modal.yearly.discountPct}
                          onChange={(e) => updatePeriodPrice("yearly", "discountPct", e.target.value)}
                          placeholder="0"
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <label className="block text-micro font-medium text-slate-600 dark:text-slate-400">
                          {t("plans.finalPrice")}
                        </label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={modal.yearly.final}
                          onChange={(e) => updatePeriodPrice("yearly", "final", e.target.value)}
                          placeholder="0"
                          className="mt-1 font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t("plans.features")}
                </label>
                <Textarea
                  rows={5}
                  value={modal.featuresText}
                  onChange={(e) => setModal((prev) => (prev ? { ...prev, featuresText: e.target.value } : prev))}
                  placeholder={"Unlimited Team Members\nHigh-speed Cloud Sync"}
                  className="mt-1"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={modal.isActive}
                  onChange={(e) => setModal((prev) => (prev ? { ...prev, isActive: e.target.checked } : prev))}
                  className="h-4 w-4 rounded border-slate-300 text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40"
                />
                {t("plans.isActive")}
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={closeModal}
                  disabled={saving}
                  className="px-4 py-2"
                >
                  {t("plans.cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  className="px-4 py-2 font-semibold"
                >
                  {saving && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                  {t("plans.savePlan")}
                </Button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}
