import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  X,
} from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR } from "../lib/format";
import type { AdminCreatePlanPayload, AdminPlan, AdminUpdatePlanPayload } from "../types/admin";

type StatusFilter = "all" | "active" | "inactive";

interface PlanFormState {
  name: string;
  type: string;
  billing_period: string;
  currency: string;
  original_price_per_seat: string;
  discount_percentage: string;
  discounted_price_per_seat: string;
  min_seats: string;
  max_seats: string;
  included_seats: string;
  sort_order: string;
  featuresText: string;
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

function buildEmptyForm(nextSortOrder: number): PlanFormState {
  return {
    name: "",
    type: "pro",
    billing_period: "monthly",
    currency: "IDR",
    original_price_per_seat: "0",
    discount_percentage: "0",
    discounted_price_per_seat: "0",
    min_seats: "0",
    max_seats: "0",
    included_seats: "0",
    sort_order: String(nextSortOrder),
    featuresText: "",
    is_active: true,
  };
}

function buildEditForm(plan: AdminPlan): PlanFormState {
  return {
    name: plan.name,
    type: plan.type,
    billing_period: plan.billing_period,
    currency: plan.currency || "IDR",
    original_price_per_seat: String(plan.original_price_per_seat),
    discount_percentage: String(plan.discount_percentage),
    discounted_price_per_seat: String(plan.discounted_price_per_seat),
    min_seats: String(plan.min_seats),
    max_seats: String(plan.max_seats),
    included_seats: String(plan.included_seats),
    sort_order: String(plan.sort_order),
    featuresText: (plan.features || []).join("\n"),
    is_active: plan.is_active,
  };
}

export function PlansPage() {
  const { t } = useI18n();
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<AdminPlan | null>(null);
  const [form, setForm] = useState<PlanFormState>(() => buildEmptyForm(1));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
    if (statusFilter === "active") return plans.filter((p) => p.is_active);
    if (statusFilter === "inactive") return plans.filter((p) => !p.is_active);
    return plans;
  }, [plans, statusFilter]);

  const openCreateModal = () => {
    setEditingPlan(null);
    setForm(buildEmptyForm(plans.length + 1));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (plan: AdminPlan) => {
    setEditingPlan(plan);
    setForm(buildEditForm(plan));
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingPlan(null);
    setFormError(null);
  };

  const handleOriginalPriceChange = (value: string) => {
    const orig = Math.max(0, Number(value) || 0);
    const pct = Math.min(100, Math.max(0, Number(form.discount_percentage) || 0));
    const discounted = orig === 0 ? 0 : round2(orig * (1 - pct / 100));
    setForm((prev) => ({
      ...prev,
      original_price_per_seat: value,
      discounted_price_per_seat: String(discounted),
      ...(orig === 0 ? { discount_percentage: "0" } : {}),
    }));
  };

  const handleDiscountPctChange = (value: string) => {
    const orig = Math.max(0, Number(form.original_price_per_seat) || 0);
    const rawPct = Number(value);
    const pct = Number.isNaN(rawPct) ? 0 : Math.min(100, Math.max(0, rawPct));
    const discounted = orig === 0 ? 0 : round2(orig * (1 - pct / 100));
    setForm((prev) => ({
      ...prev,
      discount_percentage: value,
      discounted_price_per_seat: String(discounted),
    }));
  };

  const handleDiscountedPriceChange = (value: string) => {
    const orig = Math.max(0, Number(form.original_price_per_seat) || 0);
    const disc = Math.max(0, Number(value) || 0);
    let pct = 0;
    if (orig > 0) {
      pct = round2(Math.min(100, Math.max(0, ((orig - disc) / orig) * 100)));
    }
    setForm((prev) => ({
      ...prev,
      discounted_price_per_seat: value,
      discount_percentage: String(pct),
    }));
  };

  const handleToggleStatus = async (plan: AdminPlan) => {
    setTogglingId(plan.id);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await adminApi.updatePlanStatus(plan.id, !plan.is_active);
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSuccessMsg(t("plans.statusSuccess"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update plan status");
    } finally {
      setTogglingId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    const name = form.name.trim();
    const type = form.type.trim().toLowerCase();
    const billingPeriod = form.billing_period.trim().toLowerCase();
    const currency = (form.currency.trim() || "IDR").toUpperCase();
    const originalPrice = Number(form.original_price_per_seat) || 0;
    const discountPct = Number(form.discount_percentage) || 0;
    const discountedPrice = Number(form.discounted_price_per_seat) || 0;
    const minSeats = Math.max(0, parseInt(form.min_seats, 10) || 0);
    const maxSeats = Math.max(0, parseInt(form.max_seats, 10) || 0);
    const includedSeats = Math.max(0, parseInt(form.included_seats, 10) || 0);
    const sortOrder = parseInt(form.sort_order, 10) || 0;
    const features = form.featuresText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (!name || !type || !billingPeriod) {
      setFormError("Name, type, and billing period are required.");
      return;
    }
    if (originalPrice < 0 || discountedPrice < 0) {
      setFormError("Prices cannot be negative.");
      return;
    }
    if (discountPct < 0 || discountPct > 100) {
      setFormError("Discount percentage must be between 0 and 100.");
      return;
    }
    if (originalPrice > 0 && discountedPrice > originalPrice) {
      setFormError("Final price cannot exceed original price.");
      return;
    }
    if (maxSeats > 0 && minSeats > maxSeats) {
      setFormError("Min seats cannot exceed max seats.");
      return;
    }

    setSaving(true);
    try {
      if (editingPlan) {
        const payload: AdminUpdatePlanPayload = {
          name,
          type,
          billing_period: billingPeriod,
          currency,
          original_price_per_seat: originalPrice,
          discounted_price_per_seat: discountedPrice,
          discount_percentage: discountPct,
          min_seats: minSeats,
          max_seats: maxSeats,
          included_seats: includedSeats,
          sort_order: sortOrder,
          features,
          is_active: form.is_active,
        };
        const updated = await adminApi.updatePlan(editingPlan.id, payload);
        setPlans((prev) =>
          prev
            .map((p) => (p.id === updated.id ? updated : p))
            .sort((a, b) => a.sort_order - b.sort_order),
        );
        setSuccessMsg(t("plans.updateSuccess"));
      } else {
        const payload: AdminCreatePlanPayload = {
          name,
          type,
          billing_period: billingPeriod,
          currency,
          original_price_per_seat: originalPrice,
          discounted_price_per_seat: discountedPrice,
          discount_percentage: discountPct,
          min_seats: minSeats,
          max_seats: maxSeats,
          included_seats: includedSeats,
          sort_order: sortOrder,
          features,
          is_active: form.is_active,
        };
        const created = await adminApi.createPlan(payload);
        setPlans((prev) => [...prev, created].sort((a, b) => a.sort_order - b.sort_order));
        setSuccessMsg(t("plans.createSuccess"));
      }
      setModalOpen(false);
      setEditingPlan(null);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Failed to save plan");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("plans.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("plans.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPlans()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("plans.addPlan")}
          </button>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-2">
        {(["all", "active", "inactive"] as const).map((tab) => {
          const active = statusFilter === tab;
          const label =
            tab === "all"
              ? `${t("common.all")} (${plans.length})`
              : tab === "active"
                ? `${t("plans.active")} (${plans.filter((p) => p.is_active).length})`
                : `${t("plans.inactive")} (${plans.filter((p) => !p.is_active).length})`;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Layers className="mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">{t("plans.empty")}</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredPlans.map((plan) => {
            const hasDiscount =
              plan.discount_percentage > 0 &&
              plan.original_price_per_seat > plan.discounted_price_per_seat;
            const isToggling = togglingId === plan.id;

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 transition ${
                  plan.is_active ? "border-slate-200" : "border-slate-200/80 bg-slate-50/60 opacity-85"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-base font-semibold text-slate-900">
                          {plan.name}
                        </h2>
                        <Badge variant={statusVariant(plan.type)}>{plan.type}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {plan.id} · {plan.billing_period} · #{plan.sort_order}
                      </p>
                    </div>

                    <Badge variant={plan.is_active ? "emerald" : "rose"}>
                      {plan.is_active ? t("plans.active") : t("plans.inactive")}
                    </Badge>
                  </div>

                  {/* Pricing */}
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xl font-bold text-slate-900">
                          {formatPrice(plan.discounted_price_per_seat, plan.currency)}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            {formatPrice(plan.original_price_per_seat, plan.currency)}
                          </span>
                        )}
                      </div>
                      {hasDiscount && (
                        <Badge variant="amber">-{plan.discount_percentage}%</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {plan.min_seats === 0 && plan.max_seats === 0 && plan.included_seats === 0
                        ? t("plans.unlimitedSeats")
                        : t("plans.seatsInfo", {
                            min: plan.min_seats,
                            max: plan.max_seats,
                            included: plan.included_seats,
                          })}
                    </p>
                  </div>

                  {/* Features */}
                  {plan.features && plan.features.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-slate-600">
                      {plan.features.slice(0, 4).map((feat, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                          <span className="line-clamp-1">{feat}</span>
                        </li>
                      ))}
                      {plan.features.length > 4 && (
                        <li className="pl-3 text-[11px] text-slate-400">
                          +{plan.features.length - 4} more
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(plan)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {t("plans.edit")}
                  </button>
                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => void handleToggleStatus(plan)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                      plan.is_active
                        ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    }`}
                  >
                    {isToggling ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Power className="h-3.5 w-3.5" />
                    )}
                    {plan.is_active ? t("plans.deactivate") : t("plans.activate")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Plan Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {editingPlan ? t("plans.editPlan") : t("plans.addPlan")}
                </h2>
                {editingPlan && (
                  <p className="text-xs text-slate-400">{editingPlan.id}</p>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.name")}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Pro (Bulanan)"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.type")}
                  </label>
                  <input
                    type="text"
                    required
                    value={form.type}
                    onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                    placeholder="free / pro / enterprise"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.billingPeriod")}
                  </label>
                  <select
                    value={form.billing_period}
                    onChange={(e) => setForm((p) => ({ ...p, billing_period: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="monthly">{t("plans.monthly")}</option>
                    <option value="yearly">{t("plans.yearly")}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.originalPrice")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.original_price_per_seat}
                    onChange={(e) => handleOriginalPriceChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.discountPct")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={form.discount_percentage}
                    onChange={(e) => handleDiscountPctChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.finalPrice")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={form.discounted_price_per_seat}
                    onChange={(e) => handleDiscountedPriceChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.currency")}
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={form.currency}
                    onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm uppercase text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.minSeats")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.min_seats}
                    onChange={(e) => setForm((p) => ({ ...p, min_seats: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.maxSeats")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.max_seats}
                    onChange={(e) => setForm((p) => ({ ...p, max_seats: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.includedSeats")}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.included_seats}
                    onChange={(e) => setForm((p) => ({ ...p, included_seats: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.sortOrder")}
                  </label>
                  <input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    {t("plans.features")}
                  </label>
                  <textarea
                    rows={4}
                    value={form.featuresText}
                    onChange={(e) => setForm((p) => ({ ...p, featuresText: e.target.value }))}
                    placeholder={"Unlimited Team Members\nHigh-speed Cloud Sync"}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{t("plans.isActive")}</span>
                  </label>
                </div>
              </div>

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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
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
