import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR } from "../lib/format";
import type {
  AdminCreatePlanPayload,
  AdminCreatePlanPricingPayload,
  AdminPlan,
  AdminPlanPricing,
  AdminUpdatePlanPayload,
  AdminUpdatePlanPricingPayload,
} from "../types/admin";

type StatusFilter = "all" | "active" | "inactive";
type ProductFilter = "all" | "api" | "db";

const PRODUCT_OPTIONS: Array<{ value: "api" | "db"; label: string }> = [
  { value: "api", label: "Koda API" },
  { value: "db", label: "Koda DB" },
];

function normalizePlanProduct(product?: string): "api" | "db" {
  const p = (product || "api").trim().toLowerCase();
  if (p === "db" || p === "koda-db" || p === "koda_db") return "db";
  return "api";
}

function getPlanProducts(plan: { product?: string; products?: string[] }): Array<"api" | "db"> {
  const raw = plan.products && plan.products.length > 0 ? plan.products : [plan.product || "api"];
  const set = new Set<"api" | "db">(raw.map((p) => normalizePlanProduct(p)));
  const out: Array<"api" | "db"> = [];
  if (set.has("api")) out.push("api");
  if (set.has("db")) out.push("db");
  return out.length > 0 ? out : ["api"];
}

interface PlanFormState {
  products: Array<"api" | "db">;
  name: string;
  type: string;
  min_seats: string;
  max_seats: string;
  included_seats: string;
  sort_order: string;
  featuresText: string;
  is_active: boolean;
}

interface PricingFormState {
  billing_period: string;
  duration_days: string;
  currency: string;
  original_price_per_seat: string;
  discount_percentage: string;
  discounted_price_per_seat: string;
  sort_order: string;
  is_active: boolean;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatPrice(amount: number, currency: string): string {
  if ((currency || "IDR").toUpperCase() === "IDR") {
    return formatCurrencyIDR(amount);
  }
  return `${currency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function buildEmptyPlanForm(nextSortOrder: number, defaultProduct: "api" | "db" = "api"): PlanFormState {
  return {
    products: [defaultProduct],
    name: "",
    type: "pro",
    min_seats: "0",
    max_seats: "0",
    included_seats: "0",
    sort_order: String(nextSortOrder),
    featuresText: "",
    is_active: true,
  };
}

function buildEditPlanForm(plan: AdminPlan): PlanFormState {
  return {
    products: getPlanProducts(plan),
    name: plan.name,
    type: plan.type,
    min_seats: String(plan.min_seats),
    max_seats: String(plan.max_seats),
    included_seats: String(plan.included_seats),
    sort_order: String(plan.sort_order),
    featuresText: (plan.features || []).join("\n"),
    is_active: plan.is_active,
  };
}

function buildEmptyPricingForm(nextSortOrder: number): PricingFormState {
  return {
    billing_period: "monthly",
    duration_days: "30",
    currency: "IDR",
    original_price_per_seat: "0",
    discount_percentage: "0",
    discounted_price_per_seat: "0",
    sort_order: String(nextSortOrder),
    is_active: true,
  };
}

function buildEditPricingForm(pricing: AdminPlanPricing): PricingFormState {
  return {
    billing_period: pricing.billing_period,
    duration_days: String(pricing.duration_days),
    currency: pricing.currency || "IDR",
    original_price_per_seat: String(pricing.original_price_per_seat),
    discount_percentage: String(pricing.discount_percentage),
    discounted_price_per_seat: String(pricing.discounted_price_per_seat),
    sort_order: String(pricing.sort_order),
    is_active: pricing.is_active,
  };
}

export function PlansPage() {
  const { t } = useI18n();
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [productFilter, setProductFilter] = useState<ProductFilter>("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Master Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AdminPlan | null>(null);
  const [planForm, setPlanForm] = useState<PlanFormState>(() => buildEmptyPlanForm(1));
  const [savingPlan, setSavingPlan] = useState(false);
  const [planFormError, setPlanFormError] = useState<string | null>(null);

  // Plan Pricing Modal
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [pricingTargetPlan, setPricingTargetPlan] = useState<AdminPlan | null>(null);
  const [editingPricing, setEditingPricing] = useState<AdminPlanPricing | null>(null);
  const [pricingForm, setPricingForm] = useState<PricingFormState>(() => buildEmptyPricingForm(1));
  const [savingPricing, setSavingPricing] = useState(false);
  const [pricingFormError, setPricingFormError] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listPlans();
      setPlans(data ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (productFilter !== "all" && !getPlanProducts(p).includes(productFilter)) {
        return false;
      }
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      return true;
    });
  }, [plans, productFilter, statusFilter]);

  // Master Plan modal handlers
  const openCreatePlanModal = () => {
    setEditingPlan(null);
    setPlanForm(buildEmptyPlanForm(plans.length + 1, productFilter === "db" ? "db" : "api"));
    setPlanFormError(null);
    setPlanModalOpen(true);
  };

  const openEditPlanModal = (plan: AdminPlan) => {
    setEditingPlan(plan);
    setPlanForm(buildEditPlanForm(plan));
    setPlanFormError(null);
    setPlanModalOpen(true);
  };

  const closePlanModal = () => {
    if (savingPlan) return;
    setPlanModalOpen(false);
    setEditingPlan(null);
    setPlanFormError(null);
  };

  const handlePlanSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPlanFormError(null);

    const name = planForm.name.trim();
    const type = planForm.type.trim().toLowerCase();
    if (!name || !type) {
      setPlanFormError("Plan name and type are required.");
      return;
    }
    if (planForm.products.length === 0) {
      setPlanFormError("Select at least one product.");
      return;
    }

    const minSeats = Number.parseInt(planForm.min_seats, 10) || 0;
    const maxSeats = Number.parseInt(planForm.max_seats, 10) || 0;
    const includedSeats = Number.parseInt(planForm.included_seats, 10) || 0;
    const sortOrder = Number.parseInt(planForm.sort_order, 10) || 0;

    if (maxSeats > 0 && minSeats > maxSeats) {
      setPlanFormError("Min seats cannot exceed max seats.");
      return;
    }

    const features = planForm.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    setSavingPlan(true);
    try {
      if (editingPlan) {
        const payload: AdminUpdatePlanPayload = {
          product: planForm.products[0],
          products: planForm.products,
          name,
          type,
          min_seats: minSeats,
          max_seats: maxSeats,
          included_seats: includedSeats,
          features,
          is_active: planForm.is_active,
          sort_order: sortOrder,
        };
        await adminApi.updatePlan(editingPlan.id, payload);
        setSuccessMsg(t("plans.updateSuccess"));
      } else {
        const payload: AdminCreatePlanPayload = {
          product: planForm.products[0],
          products: planForm.products,
          name,
          type,
          min_seats: minSeats,
          max_seats: maxSeats,
          included_seats: includedSeats,
          features,
          is_active: planForm.is_active,
          sort_order: sortOrder,
        };
        await adminApi.createPlan(payload);
        setSuccessMsg(t("plans.createSuccess"));
      }
      setPlanModalOpen(false);
      setEditingPlan(null);
      await loadPlans();
    } catch (err) {
      setPlanFormError(err instanceof ApiError ? err.message : "Failed to save plan");
    } finally {
      setSavingPlan(false);
    }
  };

  const handleTogglePlanStatus = async (plan: AdminPlan) => {
    setTogglingId(plan.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await adminApi.updatePlanStatus(plan.id, !plan.is_active);
      setSuccessMsg(t("plans.statusSuccess"));
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update plan status");
    } finally {
      setTogglingId(null);
    }
  };

  // Plan Pricing modal handlers
  const openCreatePricingModal = (plan: AdminPlan) => {
    setPricingTargetPlan(plan);
    setEditingPricing(null);
    setPricingForm(buildEmptyPricingForm((plan.pricings?.length ?? 0) + 1));
    setPricingFormError(null);
    setPricingModalOpen(true);
  };

  const openEditPricingModal = (plan: AdminPlan, pricing: AdminPlanPricing) => {
    setPricingTargetPlan(plan);
    setEditingPricing(pricing);
    setPricingForm(buildEditPricingForm(pricing));
    setPricingFormError(null);
    setPricingModalOpen(true);
  };

  const closePricingModal = () => {
    if (savingPricing) return;
    setPricingModalOpen(false);
    setPricingTargetPlan(null);
    setEditingPricing(null);
    setPricingFormError(null);
  };

  const handleOriginalPriceChange = (value: string) => {
    const orig = Number.parseFloat(value);
    const pct = Number.parseFloat(pricingForm.discount_percentage);
    if (!Number.isNaN(orig) && orig >= 0 && !Number.isNaN(pct) && pct >= 0 && pct <= 100) {
      const disc = round2(orig * (1 - pct / 100));
      setPricingForm((prev) => ({
        ...prev,
        original_price_per_seat: value,
        discounted_price_per_seat: String(disc),
      }));
      return;
    }
    setPricingForm((prev) => ({ ...prev, original_price_per_seat: value }));
  };

  const handleDiscountPctChange = (value: string) => {
    const orig = Number.parseFloat(pricingForm.original_price_per_seat);
    const pct = Number.parseFloat(value);
    if (!Number.isNaN(orig) && orig >= 0 && !Number.isNaN(pct) && pct >= 0 && pct <= 100) {
      const disc = round2(orig * (1 - pct / 100));
      setPricingForm((prev) => ({
        ...prev,
        discount_percentage: value,
        discounted_price_per_seat: String(disc),
      }));
      return;
    }
    setPricingForm((prev) => ({ ...prev, discount_percentage: value }));
  };

  const handleDiscountedPriceChange = (value: string) => {
    const orig = Number.parseFloat(pricingForm.original_price_per_seat);
    const disc = Number.parseFloat(value);
    if (!Number.isNaN(orig) && orig > 0 && !Number.isNaN(disc) && disc >= 0 && disc <= orig) {
      const pct = round2(((orig - disc) / orig) * 100);
      setPricingForm((prev) => ({
        ...prev,
        discounted_price_per_seat: value,
        discount_percentage: String(pct),
      }));
      return;
    }
    setPricingForm((prev) => ({ ...prev, discounted_price_per_seat: value }));
  };

  const handleBillingPeriodChange = (value: string) => {
    const defaultDays =
      value === "yearly" ? "365" : value === "quarterly" ? "90" : value === "weekly" ? "7" : "30";
    setPricingForm((prev) => ({
      ...prev,
      billing_period: value,
      duration_days: editingPricing ? prev.duration_days : defaultDays,
    }));
  };

  const handlePricingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pricingTargetPlan) return;
    setPricingFormError(null);

    const billingPeriod = pricingForm.billing_period.trim().toLowerCase();
    if (!billingPeriod) {
      setPricingFormError("Billing period is required.");
      return;
    }

    const durationDays = Number.parseInt(pricingForm.duration_days, 10);
    if (Number.isNaN(durationDays) || durationDays <= 0) {
      setPricingFormError("Duration days must be greater than 0.");
      return;
    }

    const orig = Number.parseFloat(pricingForm.original_price_per_seat);
    const disc = Number.parseFloat(pricingForm.discounted_price_per_seat);
    const pct = Number.parseFloat(pricingForm.discount_percentage);

    if (Number.isNaN(orig) || orig < 0) {
      setPricingFormError("Original price must be 0 or greater.");
      return;
    }
    if (Number.isNaN(disc) || disc < 0 || disc > orig) {
      setPricingFormError("Final price must be between 0 and original price.");
      return;
    }
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      setPricingFormError("Discount percentage must be between 0 and 100.");
      return;
    }

    const sortOrder = Number.parseInt(pricingForm.sort_order, 10) || 0;

    setSavingPricing(true);
    try {
      if (editingPricing) {
        const payload: AdminUpdatePlanPricingPayload = {
          billing_period: billingPeriod,
          duration_days: durationDays,
          original_price_per_seat: orig,
          discounted_price_per_seat: disc,
          discount_percentage: pct,
          currency: pricingForm.currency.trim().toUpperCase() || "IDR",
          is_active: pricingForm.is_active,
          sort_order: sortOrder,
        };
        await adminApi.updatePlanPricing(pricingTargetPlan.id, editingPricing.id, payload);
        setSuccessMsg("Plan pricing updated successfully.");
      } else {
        const payload: AdminCreatePlanPricingPayload = {
          billing_period: billingPeriod,
          duration_days: durationDays,
          original_price_per_seat: orig,
          discounted_price_per_seat: disc,
          discount_percentage: pct,
          currency: pricingForm.currency.trim().toUpperCase() || "IDR",
          is_active: pricingForm.is_active,
          sort_order: sortOrder,
        };
        await adminApi.createPlanPricing(pricingTargetPlan.id, payload);
        setSuccessMsg("Plan pricing created successfully.");
      }
      setPricingModalOpen(false);
      setPricingTargetPlan(null);
      setEditingPricing(null);
      await loadPlans();
    } catch (err) {
      setPricingFormError(err instanceof ApiError ? err.message : "Failed to save plan pricing");
    } finally {
      setSavingPricing(false);
    }
  };

  const handleTogglePricingStatus = async (plan: AdminPlan, pricing: AdminPlanPricing) => {
    setTogglingId(pricing.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await adminApi.updatePlanPricingStatus(plan.id, pricing.id, !pricing.is_active);
      setSuccessMsg("Plan pricing status updated.");
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update plan pricing status");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeletePricing = async (plan: AdminPlan, pricing: AdminPlanPricing) => {
    if (!window.confirm(`Delete ${pricing.billing_period} pricing from ${plan.name}?`)) {
      return;
    }
    setTogglingId(pricing.id);
    setError(null);
    setSuccessMsg(null);
    try {
      await adminApi.deletePlanPricing(plan.id, pricing.id);
      setSuccessMsg("Plan pricing deleted.");
      await loadPlans();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete plan pricing");
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t("plans.title")}</h1>
          <p className="mt-1 text-sm text-slate-600">{t("plans.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {(
              [
                { key: "all", label: "All Products" },
                { key: "api", label: "Koda API" },
                { key: "db", label: "Koda DB" },
              ] as Array<{ key: ProductFilter; label: string }>
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setProductFilter(key)}
                className={`rounded-md px-3 py-1.5 transition ${
                  productFilter === key
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {(["all", "active", "inactive"] as StatusFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-md px-3 py-1.5 capitalize transition ${
                  statusFilter === key
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {key === "all" ? "All" : key === "active" ? t("plans.active") : t("plans.inactive")}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadPlans()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={openCreatePlanModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            {t("plans.addPlan")}
          </button>
        </div>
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
      ) : filteredPlans.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          {t("plans.empty")}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredPlans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs transition ${
                plan.is_active ? "border-slate-200" : "border-slate-200/70 bg-slate-50/70 opacity-80"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                      <Layers className="h-4 w-4" />
                    </span>
                    <h2 className="text-base font-bold text-slate-900">{plan.name}</h2>
                    <Badge variant={statusVariant(plan.is_active ? "active" : "inactive")}>
                      {plan.is_active ? t("plans.active") : t("plans.inactive")}
                    </Badge>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                      {plan.id}
                    </span>
                    {getPlanProducts(plan).map((prod) => (
                      <span
                        key={prod}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          prod === "db"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {prod === "db" ? "Koda DB" : "Koda API"}
                      </span>
                    ))}
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium uppercase text-blue-700">
                      {plan.type}
                    </span>
                    <span className="text-xs text-slate-500">
                      {t("plans.seatsInfo", {
                        min: plan.min_seats,
                        max: plan.max_seats,
                        included: plan.included_seats,
                      })}
                    </span>
                  </div>

                  {plan.features && plan.features.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {plan.features.map((feat) => (
                        <span
                          key={feat}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCreatePricingModal(plan)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Pricing
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditPlanModal(plan)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {t("plans.edit")}
                  </button>
                  <button
                    type="button"
                    disabled={togglingId === plan.id}
                    onClick={() => void handleTogglePlanStatus(plan)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      plan.is_active
                        ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    } disabled:opacity-50`}
                  >
                    {togglingId === plan.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )}
                    {plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                  </button>
                </div>
              </div>

              {/* Plan Pricings List */}
              <div className="mt-4">
                {!plan.pricings || plan.pricings.length === 0 ? (
                  <p className="text-xs italic text-slate-400">
                    No pricing/duration options configured yet.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {plan.pricings.map((pricing) => (
                      <div
                        key={pricing.id}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                          pricing.is_active
                            ? "border-slate-200 bg-slate-50/50"
                            : "border-slate-200/60 bg-slate-100/60 opacity-70"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-semibold uppercase text-white">
                                {pricing.billing_period}
                              </span>
                              <span className="text-xs text-slate-500">
                                {pricing.duration_days} days
                              </span>
                            </div>
                            <Badge variant={statusVariant(pricing.is_active ? "active" : "inactive")}>
                              {pricing.is_active ? t("plans.active") : t("plans.inactive")}
                            </Badge>
                          </div>

                          <div className="mt-2.5 flex items-baseline gap-2">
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
                          <div className="mt-1 font-mono text-[10px] text-slate-400">{pricing.id}</div>
                        </div>

                        <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-slate-200/70 pt-2.5">
                          <button
                            type="button"
                            onClick={() => openEditPricingModal(plan, pricing)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === pricing.id}
                            onClick={() => void handleTogglePricingStatus(plan, pricing)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Power className="h-3 w-3" />
                            {pricing.is_active ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            disabled={togglingId === pricing.id}
                            onClick={() => void handleDeletePricing(plan, pricing)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Master Plan Create/Edit Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editingPlan ? t("plans.editPlan") : t("plans.addPlan")}
              </h2>
              <button
                type="button"
                onClick={closePlanModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handlePlanSubmit(e)} className="mt-5 space-y-4">
              {planFormError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {planFormError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Products</label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {PRODUCT_OPTIONS.map((opt) => {
                      const checked = planForm.products.includes(opt.value);
                      return (
                        <label
                          key={opt.value}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            checked
                              ? "border-blue-500 bg-blue-50 text-blue-700"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setPlanForm((prev) => {
                                const next = checked
                                  ? prev.products.filter((p) => p !== opt.value)
                                  : [...prev.products, opt.value];
                                return { ...prev, products: next };
                              })
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          {opt.label}
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.name")}</label>
                  <input
                    type="text"
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, name: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    placeholder="Pro"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.type")}</label>
                  <input
                    type="text"
                    required
                    value={planForm.type}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, type: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    placeholder="pro"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.minSeats")}</label>
                  <input
                    type="number"
                    min="0"
                    value={planForm.min_seats}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, min_seats: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.maxSeats")}</label>
                  <input
                    type="number"
                    min="0"
                    value={planForm.max_seats}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, max_seats: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.includedSeats")}</label>
                  <input
                    type="number"
                    min="0"
                    value={planForm.included_seats}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, included_seats: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.sortOrder")}</label>
                  <input
                    type="number"
                    value={planForm.sort_order}
                    onChange={(e) => setPlanForm((prev) => ({ ...prev, sort_order: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">{t("plans.features")}</label>
                <textarea
                  rows={4}
                  value={planForm.featuresText}
                  onChange={(e) => setPlanForm((prev) => ({ ...prev, featuresText: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  placeholder="Unlimited Team Members&#10;High-speed Cloud Sync"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={planForm.is_active}
                  onChange={(e) => setPlanForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                {t("plans.isActive")}
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closePlanModal}
                  disabled={savingPlan}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("plans.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingPlan && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {t("plans.savePlan")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan Pricing Create/Edit Modal */}
      {pricingModalOpen && pricingTargetPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingPricing ? "Edit Pricing" : "Add Pricing"}
                </h2>
                <p className="text-xs text-slate-500">
                  Plan: <span className="font-semibold text-slate-700">{pricingTargetPlan.name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closePricingModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handlePricingSubmit(e)} className="mt-5 space-y-4">
              {pricingFormError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {pricingFormError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.billingPeriod")}</label>
                  <select
                    value={pricingForm.billing_period}
                    onChange={(e) => handleBillingPeriodChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  >
                    <option value="monthly">{t("plans.monthly")}</option>
                    <option value="yearly">{t("plans.yearly")}</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="weekly">Weekly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">Duration (Days)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={pricingForm.duration_days}
                    onChange={(e) => setPricingForm((prev) => ({ ...prev, duration_days: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.currency")}</label>
                  <input
                    type="text"
                    value={pricingForm.currency}
                    onChange={(e) => setPricingForm((prev) => ({ ...prev, currency: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase focus:border-blue-500 focus:outline-none"
                    placeholder="IDR"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.originalPrice")}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={pricingForm.original_price_per_seat}
                    onChange={(e) => handleOriginalPriceChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.discountPct")}</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={pricingForm.discount_percentage}
                    onChange={(e) => handleDiscountPctChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.finalPrice")}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={pricingForm.discounted_price_per_seat}
                    onChange={(e) => handleDiscountedPriceChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t("plans.sortOrder")}</label>
                  <input
                    type="number"
                    value={pricingForm.sort_order}
                    onChange={(e) => setPricingForm((prev) => ({ ...prev, sort_order: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={pricingForm.is_active}
                      onChange={(e) => setPricingForm((prev) => ({ ...prev, is_active: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    {t("plans.isActive")}
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closePricingModal}
                  disabled={savingPricing}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {t("plans.cancel")}
                </button>
                <button
                  type="submit"
                  disabled={savingPricing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingPricing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Save Pricing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
