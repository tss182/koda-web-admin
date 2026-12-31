import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuCalendar,
  LuChevronLeft,
  LuChevronRight,
  LuPen,
  LuEye,
  LuLoaderCircle,
  LuPlus,
  LuRefreshCw,
  LuSearch,
  LuTag,
  LuTrash2,
  LuUsers,
  LuX,
} from "react-icons/lu";
import {
  Button,
  Card,
  formatProductName,
  Input,
  Modal,
  ProductFilterDropdown,
  Select,
  Textarea,
  useProducts,
} from "../components/ui";
import { adminApi, ApiError } from "../lib/api";
import type {
  AdminPlan,
  AdminUserSummary,
  CreateVoucherPayload,
  Voucher,
  VoucherDiscountType,
  VoucherUserSummary,
} from "../types/admin";

function toLocalDatetimeInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDate(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatCurrency(val: number): string {
  return `Rp ${Number(val || 0).toLocaleString("id-ID")}`;
}

function normalizeProduct(product?: string): string {
  const p = (product || "api").trim().toLowerCase();
  if (p === "db" || p === "koda-db" || p === "koda_db") return "db";
  if (p === "term" || p === "koda-term" || p === "koda_term") return "term";
  if (p === "api" || p === "koda-api" || p === "koda_api") return "api";
  return p || "api";
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

export function VouchersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const initialStatus = searchParams.get("status") || "";
  const initialProducts = (searchParams.get("products") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const initialLimitRaw = parseInt(searchParams.get("limit") || "20", 10);
  const initialLimit = (PAGE_SIZE_OPTIONS as readonly number[]).includes(initialLimitRaw)
    ? initialLimitRaw
    : 20;

  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const products = useProducts();
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearchState] = useState(initialSearch);
  const [statusFilter, setStatusFilterState] = useState<string>(initialStatus);
  const [productFilter, setProductFilterState] = useState<string[]>(initialProducts);
  const [totalVouchers, setTotalVouchers] = useState(0);
  const [page, setPageState] = useState(initialPage);
  const [pageSize, setPageSizeState] = useState<number>(initialLimit);

  const syncUrl = useCallback(
    (next: { search?: string; status?: string; products?: string[]; page?: number; limit?: number }) => {
      const s = next.search ?? search;
      const st = next.status ?? statusFilter;
      const prods = next.products ?? productFilter;
      const p = next.page ?? page;
      const l = next.limit ?? pageSize;
      const params = new URLSearchParams();
      if (s) params.set("search", s);
      if (st) params.set("status", st);
      if (prods.length > 0) params.set("products", prods.join(","));
      if (p > 1) params.set("page", String(p));
      if (l !== 20) params.set("limit", String(l));
      setSearchParams(params, { replace: true });
    },
    [search, statusFilter, productFilter, page, pageSize, setSearchParams],
  );

  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
  };
  const setStatusFilter = (next: string) => {
    setStatusFilterState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
  };
  const setProductFilter = (next: string[]) => {
    setProductFilterState(next);
    setPageState(1);
    syncUrl({ products: next, page: 1 });
  };
  const setPage = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === "function" ? next(page) : next;
    setPageState(resolved);
    syncUrl({ page: resolved });
  };
  const setPageSize = (next: number) => {
    setPageSizeState(next);
    setPageState(1);
    syncUrl({ limit: next, page: 1 });
  };

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Detail modal state
  const [detailVoucher, setDetailVoucher] = useState<Voucher | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Form fields
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<VoucherDiscountType>("percentage");
  const [discountValue, setDiscountValue] = useState<string>("10");
  const [trialDays, setTrialDays] = useState<string>("20");
  const [maxUsedPerUser, setMaxUsedPerUser] = useState<string>("0");
  const [quota, setQuota] = useState<string>("0");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [selectedProductCodes, setSelectedProductCodes] = useState<string[]>([]);
  const [selectedPricingIds, setSelectedPricingIds] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<VoucherUserSummary[]>([]);

  // Optional user search
  const [userSearch, setUserSearch] = useState("");
  const [userResults, setUserResults] = useState<AdminUserSummary[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const selectedProductIds = useMemo(() => {
    if (productFilter.length === 0) return [];
    const normalizedFilter = new Set(productFilter.map((p) => normalizeProduct(p)));
    const ids: string[] = [];
    for (const prod of products) {
      if (
        productFilter.includes(prod.code) ||
        (prod.id && productFilter.includes(prod.id)) ||
        normalizedFilter.has(normalizeProduct(prod.code))
      ) {
        if (prod.id && !ids.includes(prod.id)) ids.push(prod.id);
      }
    }
    return ids;
  }, [productFilter, products]);

  const totalPages = Math.max(1, Math.ceil(totalVouchers / pageSize));
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [productFilter, statusFilter, search, pageSize]);

  const loadData = useCallback(async () => {
    if (productFilter.length > 0 && products.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const [voucherRes, planList] = await Promise.all([
        adminApi.listVouchers({
          page: currentPage,
          limit: pageSize,
          search: search.trim() || undefined,
          is_active: statusFilter || undefined,
          product_ids: selectedProductIds.length > 0 ? selectedProductIds.join(",") : undefined,
        }),
        adminApi.listPlans(),
      ]);
      setVouchers(voucherRes?.vouchers ?? []);
      setTotalVouchers(voucherRes?.total ?? 0);
      setPlans((planList ?? []).filter((p) => p.type !== "free"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load vouchers");
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, search, statusFilter, selectedProductIds, productFilter.length, products.length]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pricingOptions = useMemo(() => {
    const out: Array<{
      id: string;
      planName: string;
      productId?: string | null;
      billingPeriod: string;
      durationDays: number;
      price: number;
    }> = [];
    for (const plan of plans) {
      for (const pr of plan.pricings ?? []) {
        if (pr.is_active === false) continue;
        out.push({
          id: pr.id,
          planName: plan.name,
          productId: plan.product_id,
          billingPeriod: pr.billing_period,
          durationDays: pr.duration_days,
          price: pr.discounted_price_per_seat,
        });
      }
    }
    return out;
  }, [plans]);

  useEffect(() => {
    const q = userSearch.trim();
    if (!modalOpen || q.length < 2) {
      setUserResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      try {
        const res = await adminApi.listUsers({ page: 1, limit: 10, search: q });
        if (!cancelled) {
          setUserResults(res?.users ?? []);
        }
      } catch {
        if (!cancelled) setUserResults([]);
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userSearch, modalOpen]);

  const openCreateModal = () => {
    const now = new Date();
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    setEditingVoucher(null);
    setCode("");
    setDescription("");
    setDiscountType("percentage");
    setDiscountValue("10");
    setTrialDays("20");
    setMaxUsedPerUser("0");
    setQuota("0");
    setStartDate(toLocalDatetimeInput(now.toISOString()));
    setEndDate(toLocalDatetimeInput(nextMonth.toISOString()));
    setIsActive(true);
    setSelectedProductCodes([]);
    setSelectedPricingIds([]);
    setSelectedUsers([]);
    setUserSearch("");
    setUserResults([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (v: Voucher) => {
    setEditingVoucher(v);
    setCode(v.code);
    setDescription(v.description || "");
    setDiscountType(v.discount_type);
    setDiscountValue(String(v.discount_value));
    setTrialDays(String(v.trial_days || 20));
    setMaxUsedPerUser(String(v.max_used_per_user ?? 0));
    setQuota(String(v.quota ?? 0));
    setStartDate(toLocalDatetimeInput(v.start_date));
    setEndDate(toLocalDatetimeInput(v.end_date));
    setIsActive(v.is_active);
    setSelectedProductCodes(v.product_codes ?? []);
    setSelectedPricingIds(v.pricing_ids ?? []);
    setSelectedUsers(v.users ?? []);
    setUserSearch("");
    setUserResults([]);
    setFormError(null);
    setModalOpen(true);
  };

  const toggleProduct = (productCode: string) => {
    setSelectedProductCodes((prev) =>
      prev.includes(productCode) ? prev.filter((c) => c !== productCode) : [...prev, productCode],
    );
  };

  const togglePricing = (pricingId: string) => {
    setSelectedPricingIds((prev) =>
      prev.includes(pricingId) ? prev.filter((id) => id !== pricingId) : [...prev, pricingId],
    );
  };

  const addUser = (u: AdminUserSummary) => {
    setSelectedUsers((prev) => {
      if (prev.some((item) => item.id === u.id)) return prev;
      return [...prev, { id: u.id, name: u.name, email: u.email }];
    });
    setUserSearch("");
    setUserResults([]);
  };

  const removeUser = (userId: string) => {
    setSelectedUsers((prev) => prev.filter((u) => u.id !== userId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const numVal = Number(discountValue);
    const numTrialDays = Math.floor(Number(trialDays));
    const numMaxPerUser = Math.floor(Number(maxUsedPerUser));
    const numQuota = Math.floor(Number(quota));

    if (!code.trim()) {
      setFormError("Voucher code is required");
      return;
    }
    if (discountType === "free_trial") {
      if (!Number.isFinite(numTrialDays) || numTrialDays <= 0) {
        setFormError("Trial duration (days) must be greater than 0");
        return;
      }
    } else {
      if (!Number.isFinite(numVal) || numVal <= 0) {
        setFormError("Discount value must be greater than 0");
        return;
      }
      if (discountType === "percentage" && numVal > 100) {
        setFormError("Percentage discount cannot exceed 100%");
        return;
      }
    }
    if (!Number.isFinite(numMaxPerUser) || numMaxPerUser < 0) {
      setFormError("Max used per user cannot be negative");
      return;
    }
    if (!Number.isFinite(numQuota) || numQuota < 0) {
      setFormError("Quota cannot be negative");
      return;
    }
    if (!startDate || !endDate) {
      setFormError("Start date and end date are required");
      return;
    }
    const startISO = new Date(startDate).toISOString();
    const endISO = new Date(endDate).toISOString();
    if (new Date(endISO) < new Date(startISO)) {
      setFormError("End date must be after start date");
      return;
    }

    const payload: CreateVoucherPayload = {
      code: code.trim().toUpperCase(),
      description: description.trim(),
      discount_type: discountType,
      discount_value: discountType === "free_trial" ? 0 : numVal,
      trial_days: discountType === "free_trial" ? numTrialDays : 0,
      max_used_per_user: numMaxPerUser,
      quota: numQuota,
      start_date: startISO,
      end_date: endISO,
      is_active: isActive,
      plan_ids: [],
      product_codes: discountType === "free_trial" ? selectedProductCodes : [],
      pricing_ids: discountType === "free_trial" ? [] : selectedPricingIds,
      user_ids: selectedUsers.map((u) => u.id),
    };

    setSaving(true);
    try {
      if (editingVoucher) {
        await adminApi.updateVoucher(editingVoucher.id, payload);
      } else {
        await adminApi.createVoucher(payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Failed to save voucher");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (v: Voucher) => {
    if (!window.confirm(`Delete voucher ${v.code}?`)) return;
    try {
      await adminApi.deleteVoucher(v.id);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete voucher");
    }
  };

  const openDetailModal = async (v: Voucher) => {
    setDetailVoucher(v);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const full = await adminApi.getVoucher(v.id);
      setDetailVoucher(full);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : "Failed to load voucher details");
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Vouchers</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create and manage discount vouchers for subscription plans and specific users.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            className="py-2"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            className="px-4 py-2 shadow-sm"
          >
            <LuPlus className="h-3.5 w-3.5" />
            Create Voucher
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code or description..."
            className="pl-9 pr-3"
          />
        </div>
        <ProductFilterDropdown selected={productFilter} onChange={setProductFilter} />
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Status</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Table */}
      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : vouchers.length === 0 ? (
          <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
            No vouchers found. Click "Create Voucher" to add one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Code &amp; Description</th>
                  <th className="px-4 py-3">Discount / Trial</th>
                  <th className="px-4 py-3">Usage / Quota</th>
                  <th className="px-4 py-3">Plans / Product</th>
                  <th className="px-4 py-3">Users</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <LuTag className="h-3.5 w-3.5 text-primary" />
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{v.code}</span>
                      </div>
                      {v.description && (
                        <p className="mt-1 max-w-xs truncate text-xs text-slate-500 dark:text-slate-400" title={v.description}>
                          {v.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {v.discount_type === "free_trial" ? (
                        <span className="inline-flex items-center rounded-md bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700">
                          Free Trial ({v.trial_days} days)
                        </span>
                      ) : v.discount_type === "percentage" ? (
                        `${v.discount_value}%`
                      ) : (
                        formatCurrency(v.discount_value)
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {v.used_count ?? 0} / {v.quota > 0 ? v.quota : "∞"}
                      </div>
                      <div className="text-micro text-slate-400">
                        Max/user: {v.max_used_per_user > 0 ? v.max_used_per_user : "∞"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {v.discount_type === "free_trial" ? (
                        !v.products || v.products.length === 0 ? (
                          <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-400">All Products</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {v.products.map((p) => (
                              <span
                                key={p.code}
                                className={`inline-flex items-center rounded-md px-2 py-0.5 font-medium ${
                                  normalizeProduct(p.code) === "db"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-indigo-50 text-indigo-700"
                                }`}
                              >
                                {p.name || formatProductName(p.code, products)}
                              </span>
                            ))}
                          </div>
                        )
                      ) : v.pricings && v.pricings.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {v.pricings.map((pr) => (
                            <span
                              key={pr.id}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                normalizeProduct(pr.product) === "db"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              <span>
                                {pr.plan_name} ({pr.billing_period})
                              </span>
                              <span className="text-nano opacity-75">
                                · {pr.product ? formatProductName(pr.product, products) : "All"}
                              </span>
                            </span>
                          ))}
                        </div>
                      ) : !v.plans || v.plans.length === 0 ? (
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-slate-600 dark:text-slate-400">All Pricings</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {v.plans.map((p) => (
                            <span
                              key={p.id}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium ${
                                normalizeProduct(p.product) === "db"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-blue-50 text-blue-700"
                              }`}
                            >
                              <span>{p.name}</span>
                              <span className="text-nano opacity-75">· {formatProductName(p.product, products)}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {!v.users || v.users.length === 0 ? (
                        <span className="text-slate-400">All Users</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                          <LuUsers className="h-3 w-3" />
                          {v.users.length} user(s)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-1">
                        <LuCalendar className="h-3 w-3 text-slate-400" />
                        <span>
                          {formatDate(v.start_date)} – {formatDate(v.end_date)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          v.is_active
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {v.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openDetailModal(v)}
                          className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-primary"
                          title="Detail"
                          aria-label={`View details for voucher ${v.code}`}
                        >
                          <LuEye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 hover:text-primary"
                          title="Edit"
                          aria-label={`Edit voucher ${v.code}`}
                        >
                          <LuPen className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(v)}
                          className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete"
                          aria-label={`Delete voucher ${v.code}`}
                        >
                          <LuTrash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pagination */}
      {!loading && totalVouchers > 0 && (
        <Card
          padded={false}
          className="flex flex-col gap-3 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Page {currentPage} of {totalPages} ({totalVouchers.toLocaleString()} vouchers)
            </span>
            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <Select
                selectSize="sm"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="w-20 rounded-md px-2 py-1 text-xs"
                aria-label="Rows per page"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1 px-2.5"
            >
              <LuChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="gap-1 px-2.5"
            >
              Next
              <LuChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingVoucher ? `Edit Voucher ${editingVoucher.code}` : "Create Voucher"}
        size="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Voucher Code <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="e.g. HEMAT50"
                    className="mt-1 font-mono uppercase"
                    required
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40"
                    />
                    <span>Active</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Discount Type <span className="text-rose-500">*</span>
                  </label>
                  <Select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as VoucherDiscountType)}
                    className="mt-1 w-full"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Nominal (Rp)</option>
                    <option value="free_trial">Free Trial (Days)</option>
                  </Select>
                </div>

                {discountType === "free_trial" ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Trial Duration (Days) <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      value={trialDays}
                      onChange={(e) => setTrialDays(e.target.value)}
                      placeholder="e.g. 20"
                      className="mt-1"
                      required
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Discount Value <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      type="number"
                      min="1"
                      max={discountType === "percentage" ? "100" : undefined}
                      step="any"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      placeholder={discountType === "percentage" ? "e.g. 20" : "e.g. 10000"}
                      className="mt-1"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Max Used per User (0 = Unlimited)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={maxUsedPerUser}
                    onChange={(e) => setMaxUsedPerUser(e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Total Quota (0 = Unlimited)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={quota}
                    onChange={(e) => setQuota(e.target.value)}
                    placeholder="0"
                    className="mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Start Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="datetime-local"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    End Date <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <Textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write detailed terms or description for this voucher..."
                  className="mt-1"
                />
              </div>

              {/* Eligible products (for free_trial) or pricings (for percentage / fixed) */}
              {discountType === "free_trial" ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Eligible Products (leave unchecked to allow all products)
                  </label>
                  {products.length === 0 ? (
                    <p className="mt-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-3 text-xs text-slate-400">
                      No products available.
                    </p>
                  ) : (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {products.map((prod) => {
                        const checked = selectedProductCodes.includes(prod.code);
                        return (
                          <label
                            key={prod.code}
                            className={`flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs transition-colors ${
                              checked
                                ? "border-blue-500 bg-blue-50 text-blue-900"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleProduct(prod.code)}
                                className="h-3.5 w-3.5 rounded border-slate-300 text-primary"
                              />
                              <span className="font-medium">{prod.name}</span>
                            </div>
                            <span className="font-mono text-nano uppercase text-slate-500 dark:text-slate-400">
                              {prod.code}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Eligible Pricings (leave unchecked to allow all paid pricings)
                  </label>
                  {pricingOptions.length === 0 ? (
                    <p className="mt-2 rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3 py-3 text-xs text-slate-400">
                      No paid pricings available.
                    </p>
                  ) : (
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {pricingOptions.map((pr) => {
                        const checked = selectedPricingIds.includes(pr.id);
                        return (
                          <label
                            key={pr.id}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                              checked
                                ? "border-blue-500 bg-blue-50 text-blue-900"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePricing(pr.id)}
                                className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-primary"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-medium">{pr.planName}</span>
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-nano font-semibold ${
                                      !pr.productId
                                        ? "bg-indigo-100 text-indigo-800"
                                        : (() => {
                                            const rawId = pr.productId.trim().toLowerCase();
                                            const matched = products.find(
                                              (p) =>
                                                (p.id && p.id.toLowerCase() === rawId) ||
                                                p.code.toLowerCase() === rawId,
                                            );
                                            const code = normalizeProduct(matched?.code ?? rawId);
                                            return code === "db"
                                              ? "bg-emerald-50 text-emerald-700"
                                              : "bg-indigo-50 text-indigo-700";
                                          })()
                                    }`}
                                  >
                                    {pr.productId ? formatProductName(pr.productId, products) : "All"}
                                  </span>
                                </div>
                                <div className="text-micro capitalize text-slate-500 dark:text-slate-400">
                                  {pr.billingPeriod} ({pr.durationDays}d)
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 font-medium text-slate-700 dark:text-slate-300">
                              {formatCurrency(pr.price)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Optional specific users */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Specific Users (Optional — leave empty to allow any user)
                </label>
                <div className="relative mt-1">
                  <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="text"
                    inputSize="sm"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user by name or email (min 2 chars)..."
                    className="py-2 pl-8 pr-3"
                  />
                  {searchingUsers && (
                    <LuLoaderCircle className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
                  )}
                </div>

                {userResults.length > 0 && (
                  <div className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-md">
                    {userResults.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => addUser(u)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-blue-50"
                      >
                        <span className="font-medium text-slate-900 dark:text-slate-100">{u.name || u.email}</span>
                        <span className="text-slate-500 dark:text-slate-400">{u.email}</span>
                      </button>
                    ))}
                  </div>
                )}

                {selectedUsers.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedUsers.map((u) => (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                      >
                        <span>{u.email || u.name}</span>
                        <button
                          type="button"
                          onClick={() => removeUser(u.id)}
                          className="text-slate-400 hover:text-rose-600"
                          aria-label={`Remove ${u.email || u.name}`}
                        >
                          <LuX className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-700 pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={saving}
                  className="px-4 py-2"
                >
                  {saving && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                  {editingVoucher ? "Save Changes" : "Create Voucher"}
                </Button>
              </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      {detailVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-700 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <LuTag className="h-4 w-4 text-primary" />
                  <h2 className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                    {detailVoucher.code}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      detailVoucher.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {detailVoucher.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                {detailVoucher.description && (
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{detailVoucher.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetailVoucher(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Close voucher details"
              >
                <LuX className="h-5 w-5" />
              </button>
            </div>

            {detailError && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {detailError}
              </div>
            )}

            <div className="mt-4 space-y-5">
              {/* Summary grid */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 p-4 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-micro text-slate-400">Discount / Trial</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {detailVoucher.discount_type === "free_trial"
                      ? `Free Trial (${detailVoucher.trial_days} days)`
                      : detailVoucher.discount_type === "percentage"
                        ? `${detailVoucher.discount_value}%`
                        : formatCurrency(detailVoucher.discount_value)}
                  </div>
                </div>
                <div>
                  <div className="text-micro text-slate-400">Usage / Quota</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {detailVoucher.used_count ?? 0} /{" "}
                    {detailVoucher.quota > 0 ? detailVoucher.quota : "∞"}
                  </div>
                </div>
                <div>
                  <div className="text-micro text-slate-400">Max / User</div>
                  <div className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                    {detailVoucher.max_used_per_user > 0 ? detailVoucher.max_used_per_user : "∞"}
                  </div>
                </div>
                <div>
                  <div className="text-micro text-slate-400">Active Period</div>
                  <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                    {formatDate(detailVoucher.start_date)} – {formatDate(detailVoucher.end_date)}
                  </div>
                </div>
              </div>

              {/* Eligible Products / Pricings */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {detailVoucher.discount_type === "free_trial"
                    ? "Eligible Products"
                    : "Eligible Pricings"}
                </div>
                <p className="mt-0.5 text-micro text-slate-500 dark:text-slate-400">
                  {detailVoucher.discount_type === "free_trial"
                    ? "Free trial vouchers can be scoped to specific products, or left unrestricted for all products."
                    : "Discount vouchers can be scoped to specific plan pricings, or left unrestricted for all paid pricings."}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {detailVoucher.discount_type === "free_trial" ? (
                    !detailVoucher.products || detailVoucher.products.length === 0 ? (
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                        All Products
                      </span>
                    ) : (
                      detailVoucher.products.map((p) => (
                        <span
                          key={p.code}
                          className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-medium ${
                            normalizeProduct(p.code) === "db"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-indigo-50 text-indigo-700"
                          }`}
                        >
                          {p.name || formatProductName(p.code, products)}
                        </span>
                      ))
                    )
                  ) : detailVoucher.pricings && detailVoucher.pricings.length > 0 ? (
                    detailVoucher.pricings.map((pr) => (
                      <span
                        key={pr.id}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                          normalizeProduct(pr.product) === "db"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        <span>
                          {pr.plan_name} ({pr.billing_period}) · {formatCurrency(pr.discounted_price_per_seat)}
                        </span>
                        <span className="text-nano opacity-80">
                          · {pr.product ? formatProductName(pr.product, products) : "All"}
                        </span>
                      </span>
                    ))
                  ) : !detailVoucher.plans || detailVoucher.plans.length === 0 ? (
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                      All Pricings
                    </span>
                  ) : (
                    detailVoucher.plans.map((p) => (
                      <span
                        key={p.id}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium ${
                          normalizeProduct(p.product) === "db"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        <span>{p.name}</span>
                        <span className="text-nano opacity-80">· {formatProductName(p.product, products)}</span>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Eligible Users */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Eligible Users</div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {!detailVoucher.users || detailVoucher.users.length === 0 ? (
                    <span className="text-xs text-slate-500 dark:text-slate-400">All Users</span>
                  ) : (
                    detailVoucher.users.map((u) => (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
                      >
                        <LuUsers className="h-3 w-3" />
                        <span>{u.name || u.email}</span>
                        {u.name && <span className="text-nano opacity-75">({u.email})</span>}
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Where voucher has been used (redemptions) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Usage History ({detailVoucher.redemptions?.length ?? 0})
                    </div>
                    <p className="mt-0.5 text-micro text-slate-500 dark:text-slate-400">
                      Invoices and products where this voucher has been redeemed.
                    </p>
                  </div>
                </div>

                {detailLoading ? (
                  <div className="flex items-center justify-center py-8 text-xs text-slate-500 dark:text-slate-400">
                    <LuLoaderCircle className="mr-2 h-4 w-4 animate-spin text-primary" />
                    Loading redemption history...
                  </div>
                ) : !detailVoucher.redemptions || detailVoucher.redemptions.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    This voucher has not been redeemed yet.
                  </div>
                ) : (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-micro font-semibold uppercase text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="px-3 py-2">User</th>
                          <th className="px-3 py-2">Product / Plan</th>
                          <th className="px-3 py-2">Invoice</th>
                          <th className="px-3 py-2">Discount / Total</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Redeemed At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {detailVoucher.redemptions.map((r) => (
                          <tr key={r.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2">
                              <div className="font-medium text-slate-900 dark:text-slate-100">{r.user_name || "—"}</div>
                              <div className="text-micro text-slate-500 dark:text-slate-400">{r.user_email || r.user_id}</div>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded px-1.5 py-0.5 text-nano font-semibold ${
                                    normalizeProduct(r.product) === "db"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-indigo-50 text-indigo-700"
                                  }`}
                                >
                                  {formatProductName(r.product, products)}
                                </span>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {r.plan_name || r.plan_id || "—"}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2 font-mono text-micro text-slate-600 dark:text-slate-400">
                              {r.invoice_id}
                            </td>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-emerald-600">
                                -{formatCurrency(r.discount_amount)}
                              </div>
                              <div className="text-micro text-slate-500 dark:text-slate-400">
                                Total: {formatCurrency(r.total_amount)}
                              </div>
                            </td>
                            <td className="px-3 py-2 capitalize">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-nano font-medium ${
                                  r.invoice_status === "paid"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {r.invoice_status || "—"}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{formatDate(r.created_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end border-t border-slate-200 dark:border-slate-700 pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDetailVoucher(null)}
                className="px-4 py-2"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
