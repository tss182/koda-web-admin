import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, CreditCard, Loader2, RefreshCw, Save } from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import type { AdminPaymentMethodItem } from "../types/admin";

type PaymentCategoryKey =
  | "va"
  | "qris"
  | "ewallet"
  | "retail"
  | "card"
  | "paylater"
  | "other";

const CATEGORY_ORDER: Array<{ key: PaymentCategoryKey; title: string }> = [
  { key: "va", title: "Virtual Account" },
  { key: "qris", title: "QRIS" },
  { key: "ewallet", title: "E-Wallet" },
  { key: "retail", title: "Retail / Convenience Store" },
  { key: "card", title: "Credit Card" },
  { key: "paylater", title: "PayLater" },
  { key: "other", title: "Others" },
];

const VA_CODES = new Set(["VA", "BT", "I1", "AG", "B1", "S1", "BC", "NC", "BV", "A1", "M1", "M2"]);
const QRIS_CODES = new Set(["SP", "NQ", "GQ", "DQ"]);
const EWALLET_CODES = new Set(["OV", "DA", "SA", "LA", "SL", "OL", "JP", "LF"]);
const RETAIL_CODES = new Set(["FT", "IR", "A2"]);
const CARD_CODES = new Set(["VC"]);
const PAYLATER_CODES = new Set(["DN", "AT"]);

function classifyPaymentMethod(m: AdminPaymentMethodItem): PaymentCategoryKey {
  const code = (m.payment_method || "").toUpperCase();
  const name = (m.payment_name || "").toUpperCase();

  if (QRIS_CODES.has(code) || name.includes("QRIS")) return "qris";
  if (VA_CODES.has(code) || name.includes("VA") || name.includes("VIRTUAL ACCOUNT")) return "va";
  if (
    EWALLET_CODES.has(code) ||
    name.includes("OVO") ||
    name.includes("DANA") ||
    name.includes("SHOPEEPAY") ||
    name.includes("LINKAJA") ||
    name.includes("JENIUS") ||
    name.includes("GOPAY")
  ) {
    return "ewallet";
  }
  if (RETAIL_CODES.has(code) || name.includes("RETAIL") || name.includes("INDOMARET") || name.includes("ALFAMART")) {
    return "retail";
  }
  if (CARD_CODES.has(code) || name.includes("CREDIT CARD")) return "card";
  if (PAYLATER_CODES.has(code) || name.includes("PAYLATER") || name.includes("INDODANA")) return "paylater";
  return "other";
}

export function PaymentsPage() {
  const { t } = useI18n();
  const [methods, setMethods] = useState<AdminPaymentMethodItem[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    try {
      const items = await adminApi.listPayments();
      const list = items ?? [];
      setMethods(list);
      setSelectedCodes(new Set(list.filter((m) => m.is_active).map((m) => m.payment_method)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load payment methods");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const toggleCode = (code: string) => {
    setSavedMsg(null);
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) {
        next.delete(code);
      } else {
        next.add(code);
      }
      return next;
    });
  };

  const toggleCategory = (items: AdminPaymentMethodItem[], allSelected: boolean) => {
    setSavedMsg(null);
    setSelectedCodes((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (allSelected) {
          next.delete(item.payment_method);
        } else {
          next.add(item.payment_method);
        }
      }
      return next;
    });
  };

  const groupedMethods = useMemo(() => {
    const map = new Map<PaymentCategoryKey, AdminPaymentMethodItem[]>();
    for (const m of methods) {
      const cat = classifyPaymentMethod(m);
      const list = map.get(cat) ?? [];
      list.push(m);
      map.set(cat, list);
    }
    return CATEGORY_ORDER.map((c) => ({
      ...c,
      items: map.get(c.key) ?? [],
    })).filter((c) => c.items.length > 0);
  }, [methods]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await adminApi.setActivePayments(Array.from(selectedCodes));
      const list = updated ?? [];
      setMethods(list);
      setSelectedCodes(new Set(list.filter((m) => m.is_active).map((m) => m.payment_method)));
      setSavedMsg(t("payments.saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update payment methods");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("payments.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("payments.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPayments()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-4 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {t("payments.saveActive", { count: selectedCodes.size })}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {savedMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : methods.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CreditCard className="mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No payment methods returned</p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedMethods.map((group) => {
            const activeInGroup = group.items.filter((m) =>
              selectedCodes.has(m.payment_method),
            ).length;
            const allSelected = activeInGroup === group.items.length;

            return (
              <section
                key={group.key}
                className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-sm font-semibold text-slate-900">{group.title}</h2>
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {activeInGroup}/{group.items.length} active
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCategory(group.items, allSelected)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  >
                    {allSelected ? "Unselect all" : "Select all"}
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((m) => {
                    const active = selectedCodes.has(m.payment_method);
                    return (
                      <button
                        key={m.payment_method}
                        type="button"
                        onClick={() => toggleCode(m.payment_method)}
                        className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-left transition ${
                          active
                            ? "border-blue-500 bg-white ring-1 ring-blue-500/20"
                            : "border-slate-200 bg-white/80 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          {m.payment_image ? (
                            <img
                              src={m.payment_image}
                              alt={m.payment_name}
                              className="h-8 w-12 shrink-0 rounded border border-slate-100 bg-white object-contain p-1"
                            />
                          ) : (
                            <div className="flex h-8 w-12 shrink-0 items-center justify-center rounded bg-slate-100 text-xs font-medium text-slate-500">
                              {m.payment_method}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {m.payment_name}
                            </p>
                            <p className="text-xs text-slate-500">
                              Code: {m.payment_method} · Fee: {m.total_fee || "0"}
                            </p>
                          </div>
                        </div>

                        <div
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            active
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

