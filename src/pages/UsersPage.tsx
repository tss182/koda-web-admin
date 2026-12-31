import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuBan,
  LuCircleCheck,
  LuChevronLeft,
  LuChevronRight,
  LuCrown,
  LuLoaderCircle,
  LuRefreshCw,
  LuSearch,
  LuShieldCheck,
  LuUser,
} from "react-icons/lu";
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
  formatProductName,
  statusVariant,
  useProducts,
} from "../components/ui";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR, formatDate, formatDateTime } from "../lib/format";
import { getPaymentMethodName, usePaymentMethodNames } from "../lib/paymentMethods";
import type { AdminUserDetailResponse, AdminUserSummary } from "../types/admin";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

function normalizeSubProduct(code?: string): string {
  const raw = (code || "api").trim().toLowerCase();
  if (raw === "koda-api" || raw === "koda_api" || raw === "api") return "api";
  if (raw === "koda-db" || raw === "koda_db" || raw === "db") return "db";
  if (raw === "koda-term" || raw === "koda_term" || raw === "term") return "term";
  return raw;
}

export function UsersPage() {
  const { t } = useI18n();
  const products = useProducts();
  const paymentNameMap = usePaymentMethodNames();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get("search") || "";
  const initialPlan = searchParams.get("plan") || "";
  const initialStatus = searchParams.get("status") || "";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const initialLimitRaw = parseInt(searchParams.get("limit") || "20", 10);
  const initialLimit = (PAGE_SIZE_OPTIONS as readonly number[]).includes(initialLimitRaw)
    ? initialLimitRaw
    : 20;

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearchState] = useState(initialSearch);
  const [plan, setPlanState] = useState(initialPlan);
  const [status, setStatusState] = useState(initialStatus);
  const [page, setPageState] = useState(initialPage);
  const [limit, setLimitState] = useState<number>(initialLimit);

  const syncUrl = useCallback(
    (next: { search?: string; plan?: string; status?: string; page?: number; limit?: number }) => {
      const s = next.search ?? search;
      const pl = next.plan ?? plan;
      const st = next.status ?? status;
      const p = next.page ?? page;
      const l = next.limit ?? limit;
      const params = new URLSearchParams();
      if (s) params.set("search", s);
      if (pl) params.set("plan", pl);
      if (st) params.set("status", st);
      if (p > 1) params.set("page", String(p));
      if (l !== 20) params.set("limit", String(l));
      setSearchParams(params, { replace: true });
    },
    [search, plan, status, page, limit, setSearchParams],
  );

  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
  };
  const setPlan = (next: string) => {
    setPlanState(next);
    setPageState(1);
    syncUrl({ plan: next, page: 1 });
  };
  const setStatus = (next: string) => {
    setStatusState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
  };
  const setPage = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === "function" ? next(page) : next;
    setPageState(resolved);
    syncUrl({ page: resolved });
  };
  const setLimit = (next: number) => {
    setLimitState(next);
    setPageState(1);
    syncUrl({ limit: next, page: 1 });
  };

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminUserDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "invoices">("overview");

  const [proDays, setProDays] = useState<number>(7);
  const [proProducts, setProProducts] = useState<string[]>([]);
  const [proNote, setProNote] = useState("");
  const [proSubmitting, setProSubmitting] = useState(false);
  const [proError, setProError] = useState<string | null>(null);
  const [proSuccess, setProSuccess] = useState<string | null>(null);

  const [banType, setBanType] = useState<"temporary" | "permanent">("temporary");
  const [banDays, setBanDays] = useState<number>(7);
  const [banReason, setBanReason] = useState("");
  const [banApproved, setBanApproved] = useState(false);
  const [banSubmitting, setBanSubmitting] = useState(false);
  const [banError, setBanError] = useState<string | null>(null);
  const [banSuccess, setBanSuccess] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        page,
        limit,
        search: search || undefined,
        plan: plan || undefined,
        status: status || undefined,
      });
      setUsers(res.users ?? []);
      setTotal(res.total ?? 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, plan, status]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openDetail = async (id: string) => {
    setDetailTab("overview");
    setDetailLoading(true);
    setDetail(null);
    setProDays(7);
    setProProducts([]);
    setProNote("");
    setProError(null);
    setProSuccess(null);
    setBanType("temporary");
    setBanDays(7);
    setBanReason("");
    setBanApproved(false);
    setBanError(null);
    setBanSuccess(null);
    try {
      const res = await adminApi.getUserDetail(id);
      setDetail(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load user detail");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleGrantPro = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setProError(null);
    setProSuccess(null);

    const trimmedNote = proNote.trim();
    if (!trimmedNote) {
      setProError(t("users.proNoteRequired"));
      return;
    }
    if (!proDays || proDays < 1) {
      setProError(t("users.proDaysMin"));
      return;
    }
    if (proProducts.length === 0) {
      setProError("Please select at least one product.");
      return;
    }

    setProSubmitting(true);
    try {
      const updated = await adminApi.grantUserPro(detail.user.id, {
        days: proDays,
        note: trimmedNote,
        products: proProducts,
      });
      setDetail(updated);
      setProNote("");
      setProSuccess(t("users.proSuccess", { days: proDays }));
      await loadUsers();
    } catch (err) {
      setProError(err instanceof ApiError ? err.message : t("users.proFailed"));
    } finally {
      setProSubmitting(false);
    }
  };

  const handleBanUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setBanError(null);
    setBanSuccess(null);

    const trimmedReason = banReason.trim();
    if (!trimmedReason) {
      setBanError("Ban reason is required.");
      return;
    }
    if (!banApproved) {
      setBanError("Please check the approval confirmation box before banning.");
      return;
    }
    if (banType === "temporary" && (!banDays || banDays < 1)) {
      setBanError("Temporary ban duration must be at least 1 day.");
      return;
    }

    setBanSubmitting(true);
    try {
      const updated = await adminApi.banUser(detail.user.id, {
        ban_type: banType,
        duration_days: banType === "temporary" ? banDays : 0,
        reason: trimmedReason,
        approved: true,
      });
      setDetail(updated);
      setBanReason("");
      setBanApproved(false);
      setBanSuccess("User has been banned and notified via email.");
      await loadUsers();
    } catch (err) {
      setBanError(err instanceof ApiError ? err.message : "Failed to ban user");
    } finally {
      setBanSubmitting(false);
    }
  };

  const handleUnbanUser = async () => {
    if (!detail) return;
    setBanError(null);
    setBanSuccess(null);
    setBanSubmitting(true);
    try {
      const updated = await adminApi.unbanUser(detail.user.id);
      setDetail(updated);
      setBanSuccess("User has been unbanned.");
      await loadUsers();
    } catch (err) {
      setBanError(err instanceof ApiError ? err.message : "Failed to unban user");
    } finally {
      setBanSubmitting(false);
    }
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("users.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("users.subtitle", { total })}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadUsers()}
          className="gap-1.5 self-start py-2"
        >
          <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearch} className="flex flex-1 gap-2 sm:max-w-sm">
          <div className="relative flex-1">
            <LuSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or email..."
              className="border-slate-200 dark:border-slate-700 pl-9 pr-3"
            />
          </div>
          <Button type="submit" variant="outline" size="md" className="px-3.5">
            Search
          </Button>
        </form>

        <div className="flex flex-wrap gap-2">
          <Select
            value={plan}
            onChange={(e) => {
              setPage(1);
              setPlan(e.target.value);
            }}
          >
            <option value="">All plans</option>
            <option value="free">Free</option>
            <option value="pro">Pro</option>
          </Select>

          <Select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="banned">Banned</option>
          </Select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Mobile user cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <Card padded={false} className="flex items-center justify-center p-10">
            <LuLoaderCircle className="h-5 w-5 animate-spin text-primary" />
          </Card>
        ) : users.length === 0 ? (
          <Card padded={false} className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {t("users.empty")}
          </Card>
        ) : (
          users.map((u) => (
            <Card key={u.id} padded={false} className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {u.name || "—"}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge variant={statusVariant(u.plan)}>{u.plan || "free"}</Badge>
                  <Badge variant={statusVariant(u.status)}>{u.status}</Badge>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {t("users.colSubEnds")}: {formatDate(u.subscription_end_at)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void openDetail(u.id)}
                  className="border-primary text-primary hover:bg-blue-50"
                >
                  {t("common.details")}
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Desktop user table */}
      <Card padded={false} className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Verified</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Sub Ends</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <LuLoaderCircle className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{u.name || "—"}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {u.email_verified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <LuCircleCheck className="h-3.5 w-3.5" />
                          Yes
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(u.plan)}>{u.plan || "free"}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(u.status)}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(u.subscription_end_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void openDetail(u.id)}
                        className="hover:bg-slate-100"
                      >
                        Details
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {!loading && total > 0 && (
        <Card
          padded={false}
          className="flex flex-col gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Page {page} of {totalPages} ({total.toLocaleString()} users)
            </span>
            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <Select
                selectSize="sm"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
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
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1 px-2.5"
            >
              <LuChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="gap-1 px-2.5"
            >
              Next
              <LuChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </Card>
      )}

      {/* User Detail Modal */}
      {(detail || detailLoading) && (
        <Modal
          open={Boolean(detail || detailLoading)}
          onClose={() => {
            setDetail(null);
            setDetailLoading(false);
          }}
          size="2xl"
          className="max-h-[92vh] max-w-3xl"
          title={
            <span className="flex items-center gap-2.5">
              <LuUser className="h-5 w-5 shrink-0 text-primary" />
              <span className="truncate">
                {detail ? detail.user.name || detail.user.email : "Loading user..."}
              </span>
            </span>
          }
          subtitle={detail ? detail.user.email : undefined}
        >
            {detailLoading || !detail ? (
              <div className="flex items-center justify-center p-12">
                <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : (
              <div className="space-y-6 p-6">
                {/* Detail Tabs */}
                <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
                  <button
                    type="button"
                    onClick={() => setDetailTab("overview")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      detailTab === "overview"
                        ? "bg-primary text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Overview
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab("invoices")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      detailTab === "invoices"
                        ? "bg-primary text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Invoices ({detail.invoices?.length ?? 0})
                  </button>
                </div>

                {detailTab === "overview" && (
                  <>
                <div className="grid gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Plan</span>
                    <div className="mt-1">
                      <Badge variant={statusVariant(detail.user.plan)}>
                        {detail.user.plan || "free"}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Status</span>
                    <div className="mt-1">
                      <Badge variant={statusVariant(detail.user.status)}>
                        {detail.user.status}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Workspaces Joined</span>
                    <p className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                      {(detail.workspace_count ?? detail.workspaces?.length ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Subscription End</span>
                    <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                      {formatDateTime(detail.user.subscription_end_at)}
                    </p>
                  </div>
                </div>

                {/* Subscriptions grouped by Product & Status */}
                <Card padded={false} className="rounded-xl p-4 shadow-none">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Subscriptions by Product</h3>
                    <span className="text-micro text-slate-500 dark:text-slate-400">
                      {products.length > 0 ? `${products.length} products` : `${detail.subscriptions?.length ?? 0} subscriptions`}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(() => {
                      const subMap = new Map(
                        (detail.subscriptions ?? []).map((s) => [normalizeSubProduct(s.product), s]),
                      );
                      const seen = new Set<string>();
                      const items: Array<{ key: string; label: string }> = [];
                      for (const p of products) {
                        const key = normalizeSubProduct(p.code);
                        if (!seen.has(key)) {
                          seen.add(key);
                          items.push({ key, label: p.name });
                        }
                      }
                      for (const s of detail.subscriptions ?? []) {
                        const key = normalizeSubProduct(s.product);
                        if (!seen.has(key)) {
                          seen.add(key);
                          items.push({ key, label: formatProductName(s.product, products) });
                        }
                      }
                      if (items.length === 0) {
                        items.push({ key: "api", label: "Koda API" });
                      }
                      const now = Date.now();
                      return items.map(({ key, label }) => {
                        const sub = subMap.get(key);
                        const isLegacyApi = !sub && key === "api";
                        const planVal = sub?.plan ?? (isLegacyApi ? detail.user.plan : "free");
                        const endAt = sub?.subscription_end_at ?? (isLegacyApi ? detail.user.subscription_end_at : undefined);
                        const isPro = (planVal || "").toLowerCase() === "pro";
                        const isExpired = isPro && Boolean(endAt) && Date.parse(endAt!) < now;
                        const statusText = isPro ? (isExpired ? "Expired Pro" : "Active Pro") : "Free";
                        const badgeVariant = isPro ? (isExpired ? "rose" : "emerald") : "slate";

                        return (
                          <div
                            key={key}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs dark:border-slate-700 dark:bg-slate-800/50"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                {label}
                              </div>
                              <div className="mt-0.5 text-micro text-slate-500 dark:text-slate-400">
                                {endAt ? `Valid until ${formatDate(endAt)}` : isPro ? "Active" : "No active subscription"}
                              </div>
                            </div>
                            <Badge variant={badgeVariant}>{statusText}</Badge>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </Card>

                {/* Grant / Extend Pro */}
                <form
                  onSubmit={handleGrantPro}
                  className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 dark:border-blue-900/60 dark:bg-blue-950/25"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <LuCrown className="h-4 w-4 text-primary dark:text-blue-400" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {detail.user.plan === "pro" ? t("users.extendPro") : t("users.upgradeToPro")}
                      </h3>
                    </div>
                    <span className="text-micro font-medium text-slate-500 dark:text-slate-400">
                      {t("users.manualInvoiceHint")}
                    </span>
                  </div>

                  {proError && (
                    <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                      {proError}
                    </div>
                  )}
                  {proSuccess && (
                    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {proSuccess}
                    </div>
                  )}

                  <div className="mb-3">
                    <div className="mb-1.5 text-micro font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Select target product(s)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {products.map((prod) => {
                        const normCode = normalizeSubProduct(prod.code);
                        const checked = proProducts.includes(normCode);
                        const sub = (detail.subscriptions ?? []).find(
                          (s) => normalizeSubProduct(s.product) === normCode,
                        );
                        const isCurrentlyPro =
                          (sub?.plan || "").toLowerCase() === "pro" &&
                          (!sub?.subscription_end_at || Date.parse(sub.subscription_end_at) >= Date.now());
                        return (
                          <label
                            key={prod.code}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                              checked
                                ? "border-primary bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-500/20 dark:text-blue-300"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setProProducts((prev) =>
                                  checked
                                    ? prev.filter((c) => c !== normCode)
                                    : [...prev, normCode],
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40 dark:border-slate-600 dark:bg-slate-800"
                            />
                            <span>{prod.name}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-nano font-semibold ${
                                isCurrentlyPro
                                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {isCurrentlyPro ? "Pro" : "Free"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    {[7, 14, 30, 90].map((d) => (
                      <Button
                        key={d}
                        variant="outline"
                        size="xs"
                        onClick={() => setProDays(d)}
                        className={`rounded-lg ${
                          proDays === d
                            ? "border-primary bg-blue-50/60 text-blue-700 hover:bg-blue-50/80 dark:border-blue-500 dark:bg-blue-500/20 dark:text-blue-300"
                            : ""
                        }`}
                      >
                        +{d} {t("users.daysUnit")}
                      </Button>
                    ))}
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        inputSize="sm"
                        min={1}
                        max={3650}
                        required
                        value={proDays}
                        onChange={(e) => setProDays(Number(e.target.value))}
                        className="w-20 py-1"
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">{t("users.daysUnit")}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Input
                      type="text"
                      inputSize="sm"
                      required
                      maxLength={500}
                      value={proNote}
                      onChange={(e) => setProNote(e.target.value)}
                      placeholder={t("users.notePlaceholder")}
                      className="flex-1 px-3 py-2"
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={proSubmitting}
                      className="gap-1.5 border-primary px-4 py-2 text-primary hover:bg-blue-50"
                    >
                      {proSubmitting && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                      {detail.user.plan === "pro" ? t("users.extendProBtn") : t("users.activatePro")}
                    </Button>
                  </div>
                </form>

                {/* Ban / Unban User */}
                {detail.user.status === "banned" ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                          <LuBan className="h-4 w-4 text-rose-600" />
                          <span>
                            {detail.user.banned_until
                              ? `Temporarily Banned until ${formatDateTime(detail.user.banned_until)}`
                              : "Permanently Banned"}
                          </span>
                        </div>
                        {detail.user.ban_reason && (
                          <p className="text-xs text-rose-700">
                            <span className="font-semibold">Reason:</span> {detail.user.ban_reason}
                          </p>
                        )}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={banSubmitting}
                        onClick={() => void handleUnbanUser()}
                        className="gap-1.5 border-emerald-600 px-3.5 py-2 text-emerald-700 hover:bg-emerald-50"
                      >
                        {banSubmitting ? (
                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <LuShieldCheck className="h-3.5 w-3.5" />
                        )}
                        Unban User
                      </Button>
                    </div>
                    {banError && (
                      <div className="mt-3 rounded-lg border border-rose-200 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-rose-700">
                        {banError}
                      </div>
                    )}
                    {banSuccess && (
                      <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                        {banSuccess}
                      </div>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={handleBanUser}
                    className="rounded-xl border border-rose-100 bg-rose-50/40 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <LuBan className="h-4 w-4 text-rose-600" />
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ban User</h3>
                      </div>
                      <span className="text-micro font-medium text-slate-500 dark:text-slate-400">
                        Requires approval &amp; reason · Sends email notification
                      </span>
                    </div>

                    {banError && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {banError}
                      </div>
                    )}
                    {banSuccess && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                        {banSuccess}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Ban Type
                        </label>
                        <Select
                          selectSize="sm"
                          value={banType}
                          onChange={(e) =>
                            setBanType(e.target.value as "temporary" | "permanent")
                          }
                          className="mt-1 w-full border-slate-300 px-3 py-2 text-slate-900 dark:text-slate-100 focus-visible:border-rose-500 focus-visible:ring-rose-500/25"
                        >
                          <option value="temporary">Temporary Ban (Days)</option>
                          <option value="permanent">Permanent Ban</option>
                        </Select>
                      </div>

                      {banType === "temporary" && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                            Duration (Days)
                          </label>
                          <Input
                            type="number"
                            inputSize="sm"
                            min={1}
                            max={3650}
                            required
                            value={banDays}
                            onChange={(e) => setBanDays(Number(e.target.value))}
                            className="mt-1 px-3 py-2 focus-visible:border-rose-500 focus-visible:ring-rose-500/25"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                        Ban Reason <span className="text-rose-500">*</span>
                      </label>
                      <Textarea
                        rows={2}
                        required
                        maxLength={500}
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="Explain why this user is being banned (included in the email sent to the user)..."
                        className="mt-1 px-3 py-2 text-xs focus-visible:border-rose-500 focus-visible:ring-rose-500/25"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={banApproved}
                          onChange={(e) => setBanApproved(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500/40"
                        />
                        <span>
                          I approve this ban and confirm sending the notification email to the user.
                        </span>
                      </label>

                      <Button
                        type="submit"
                        variant="danger"
                        size="sm"
                        disabled={banSubmitting || !banApproved || !banReason.trim()}
                        className="gap-1.5 px-4 py-2"
                      >
                        {banSubmitting && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Ban
                      </Button>
                    </div>
                  </form>
                )}
                  </>
                )}

                {detailTab === "invoices" && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Invoices ({detail.invoices?.length ?? 0})
                  </h3>
                  {!detail.invoices || detail.invoices.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No invoices.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Amount</th>
                            <th className="px-3 py-2">Method / Note</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {detail.invoices.map((inv) => (
                            <tr key={inv.id}>
                              <td className="px-3 py-2 font-medium capitalize text-slate-900 dark:text-slate-100">
                                {inv.type} ({inv.seats} seats)
                              </td>
                              <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
                                {formatCurrencyIDR(inv.total_amount)}
                              </td>
                              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                                {inv.payment_method === "manual_confirmation" ? (
                                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-nano font-semibold text-amber-800">
                                    Manual Confirmation
                                  </span>
                                ) : (
                                  <p>{getPaymentMethodName(inv.payment_method, paymentNameMap)}</p>
                                )}
                                {inv.note && (
                                  <p className="mt-0.5 text-micro text-slate-700 dark:text-slate-300">{inv.note}</p>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <Badge variant={statusVariant(inv.status)}>{inv.status}</Badge>
                              </td>
                              <td className="px-3 py-2 text-slate-500 dark:text-slate-400">
                                {formatDateTime(inv.paid_at || inv.created_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                )}
              </div>
            )}
        </Modal>
      )}
    </div>
  );
}

