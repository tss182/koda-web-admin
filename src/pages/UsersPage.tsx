import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Ban, CheckCircle2, Crown, Loader2, RefreshCw, Search, ShieldCheck, User, X } from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { formatProductName, useProducts } from "../components/ui/ProductFilterDropdown";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR, formatDate, formatDateTime } from "../lib/format";
import { getPaymentMethodName, usePaymentMethodNames } from "../lib/paymentMethods";
import type { AdminUserDetailResponse, AdminUserSummary } from "../types/admin";

export function UsersPage() {
  const { t } = useI18n();
  const products = useProducts();
  const paymentNameMap = usePaymentMethodNames();
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const limit = 15;

  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminUserDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"overview" | "invoices">("overview");

  const [proDays, setProDays] = useState<number>(7);
  const [proProducts, setProProducts] = useState<string[]>(["api"]);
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
  }, [page, search, plan, status]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const openDetail = async (id: string) => {
    setDetailTab("overview");
    setDetailLoading(true);
    setDetail(null);
    setProDays(7);
    setProProducts(["api"]);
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
          <h1 className="text-2xl font-semibold text-slate-900">{t("users.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t("users.subtitle", { total })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearch} className="flex flex-1 gap-2 sm:max-w-sm">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or email..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          <select
            value={plan}
            onChange={(e) => {
              setPage(1);
              setPlan(e.target.value);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="">All plans</option>
            <option value="free">Free</option>
            <option value="pro">Pro</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="banned">Banned</option>
          </select>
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
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {t("users.empty")}
          </div>
        ) : (
          users.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {u.name || "—"}
                  </p>
                  <p className="truncate text-xs text-slate-500">{u.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge variant={statusVariant(u.plan)}>{u.plan || "free"}</Badge>
                  <Badge variant={statusVariant(u.status)}>{u.status}</Badge>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  {t("users.colSubEnds")}: {formatDate(u.subscription_end_at)}
                </span>
                <button
                  type="button"
                  onClick={() => void openDetail(u.id)}
                  className="rounded-lg border border-blue-600 bg-white px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                >
                  {t("common.details")}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop user table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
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
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.name || "—"}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      {u.email_verified ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" />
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
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(u.subscription_end_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openDetail(u.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Page {page} of {totalPages} ({total} users)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* User Detail Modal (bottom-sheet on mobile) */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div className="flex items-center gap-3">
                <User className="h-5 w-5 text-blue-600" />
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    {detail ? detail.user.name || detail.user.email : "Loading user..."}
                  </h2>
                  {detail && <p className="text-xs text-slate-500">{detail.user.email}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetail(null);
                  setDetailLoading(false);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex items-center justify-center p-12">
                <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
              </div>
            ) : (
              <div className="space-y-6 p-6">
                {/* Detail Tabs */}
                <div className="flex gap-2 border-b border-slate-200 pb-3">
                  <button
                    type="button"
                    onClick={() => setDetailTab("overview")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                      detailTab === "overview"
                        ? "bg-blue-600 text-white"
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
                        ? "bg-blue-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    Invoices ({detail.invoices?.length ?? 0})
                  </button>
                </div>

                {detailTab === "overview" && (
                  <>
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Plan</span>
                    <div className="mt-1">
                      <Badge variant={statusVariant(detail.user.plan)}>
                        {detail.user.plan || "free"}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Status</span>
                    <div className="mt-1">
                      <Badge variant={statusVariant(detail.user.status)}>
                        {detail.user.status}
                      </Badge>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Workspaces Joined</span>
                    <p className="mt-1 font-semibold text-slate-900">
                      {(detail.workspace_count ?? detail.workspaces?.length ?? 0).toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Subscription End</span>
                    <p className="mt-1 font-medium text-slate-900">
                      {formatDateTime(detail.user.subscription_end_at)}
                    </p>
                  </div>
                </div>

                {/* Subscriptions grouped by Product & Status */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">Subscriptions by Product</h3>
                    <span className="text-[11px] text-slate-500">
                      {products.length > 0 ? `${products.length} products` : `${detail.subscriptions?.length ?? 0} subscriptions`}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(() => {
                      const subMap = new Map(
                        (detail.subscriptions ?? []).map((s) => [s.product.toLowerCase(), s]),
                      );
                      const codes = Array.from(
                        new Set([
                          ...products.map((p) => p.code.toLowerCase()),
                          ...(detail.subscriptions ?? []).map((s) => s.product.toLowerCase()),
                        ]),
                      );
                      if (codes.length === 0) {
                        codes.push("api");
                      }
                      const now = Date.now();
                      return codes.map((code) => {
                        const sub = subMap.get(code);
                        const isLegacyApi = !sub && code === "api";
                        const planVal = sub?.plan ?? (isLegacyApi ? detail.user.plan : "free");
                        const endAt = sub?.subscription_end_at ?? (isLegacyApi ? detail.user.subscription_end_at : undefined);
                        const isPro = (planVal || "").toLowerCase() === "pro";
                        const isExpired = isPro && Boolean(endAt) && Date.parse(endAt!) < now;
                        const statusText = isPro ? (isExpired ? "Expired Pro" : "Active Pro") : "Free";
                        const badgeVariant = isPro ? (isExpired ? "rose" : "emerald") : "slate";

                        return (
                          <div
                            key={code}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-slate-900">
                                {formatProductName(code, products)}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {endAt ? `Valid until ${formatDate(endAt)}` : isPro ? "Active" : "No active subscription"}
                              </div>
                            </div>
                            <Badge variant={badgeVariant}>{statusText}</Badge>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* Grant / Extend Pro */}
                <form
                  onSubmit={handleGrantPro}
                  className="rounded-xl border border-blue-100 bg-blue-50/40 p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crown className="h-4 w-4 text-blue-600" />
                      <h3 className="text-sm font-semibold text-slate-900">
                        {detail.user.plan === "pro" ? t("users.extendPro") : t("users.upgradeToPro")}
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      {t("users.manualInvoiceHint")}
                    </span>
                  </div>

                  {proError && (
                    <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {proError}
                    </div>
                  )}
                  {proSuccess && (
                    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                      {proSuccess}
                    </div>
                  )}

                  <div className="mb-3">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      Products
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {products.map((prod) => {
                        const checked = proProducts.includes(prod.code);
                        return (
                          <label
                            key={prod.code}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              checked
                                ? "border-blue-600 bg-blue-50 text-blue-700"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setProProducts((prev) =>
                                  checked
                                    ? prev.filter((c) => c !== prod.code)
                                    : [...prev, prod.code],
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            {prod.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    {[7, 14, 30, 90].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setProDays(d)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          proDays === d
                            ? "border border-blue-600 bg-blue-50/60 text-blue-700"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        +{d} {t("users.daysUnit")}
                      </button>
                    ))}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        required
                        value={proDays}
                        onChange={(e) => setProDays(Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-blue-500"
                      />
                      <span className="text-xs text-slate-500">{t("users.daysUnit")}</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      required
                      maxLength={500}
                      value={proNote}
                      onChange={(e) => setProNote(e.target.value)}
                      placeholder={t("users.notePlaceholder")}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={proSubmitting}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-600 bg-white px-4 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {proSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {detail.user.plan === "pro" ? t("users.extendProBtn") : t("users.activatePro")}
                    </button>
                  </div>
                </form>

                {/* Ban / Unban User */}
                {detail.user.status === "banned" ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                          <Ban className="h-4 w-4 text-rose-600" />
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
                      <button
                        type="button"
                        disabled={banSubmitting}
                        onClick={() => void handleUnbanUser()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-white px-3.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        {banSubmitting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        Unban User
                      </button>
                    </div>
                    {banError && (
                      <div className="mt-3 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs text-rose-700">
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
                        <Ban className="h-4 w-4 text-rose-600" />
                        <h3 className="text-sm font-semibold text-slate-900">Ban User</h3>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500">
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
                        <label className="block text-xs font-medium text-slate-700">
                          Ban Type
                        </label>
                        <select
                          value={banType}
                          onChange={(e) =>
                            setBanType(e.target.value as "temporary" | "permanent")
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                        >
                          <option value="temporary">Temporary Ban (Days)</option>
                          <option value="permanent">Permanent Ban</option>
                        </select>
                      </div>

                      {banType === "temporary" && (
                        <div>
                          <label className="block text-xs font-medium text-slate-700">
                            Duration (Days)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={3650}
                            required
                            value={banDays}
                            onChange={(e) => setBanDays(Number(e.target.value))}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Ban Reason <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={2}
                        required
                        maxLength={500}
                        value={banReason}
                        onChange={(e) => setBanReason(e.target.value)}
                        placeholder="Explain why this user is being banned (included in the email sent to the user)..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={banApproved}
                          onChange={(e) => setBanApproved(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                        />
                        <span>
                          I approve this ban and confirm sending the notification email to the user.
                        </span>
                      </label>

                      <button
                        type="submit"
                        disabled={banSubmitting || !banApproved || !banReason.trim()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {banSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Confirm Ban
                      </button>
                    </div>
                  </form>
                )}
                  </>
                )}

                {detailTab === "invoices" && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Invoices ({detail.invoices?.length ?? 0})
                  </h3>
                  {!detail.invoices || detail.invoices.length === 0 ? (
                    <p className="text-xs text-slate-500">No invoices.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Type</th>
                            <th className="px-3 py-2">Amount</th>
                            <th className="px-3 py-2">Method / Note</th>
                            <th className="px-3 py-2">Status</th>
                            <th className="px-3 py-2">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {detail.invoices.map((inv) => (
                            <tr key={inv.id}>
                              <td className="px-3 py-2 font-medium capitalize text-slate-900">
                                {inv.type} ({inv.seats} seats)
                              </td>
                              <td className="px-3 py-2 text-slate-700">
                                {formatCurrencyIDR(inv.total_amount)}
                              </td>
                              <td className="px-3 py-2 text-slate-500">
                                {inv.payment_method === "manual_confirmation" ? (
                                  <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Manual Confirmation
                                  </span>
                                ) : (
                                  <p>{getPaymentMethodName(inv.payment_method, paymentNameMap)}</p>
                                )}
                                {inv.note && (
                                  <p className="mt-0.5 text-[11px] text-slate-700">{inv.note}</p>
                                )}
                              </td>
                              <td className="px-3 py-2">
                                <Badge variant={statusVariant(inv.status)}>{inv.status}</Badge>
                              </td>
                              <td className="px-3 py-2 text-slate-500">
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
          </div>
        </div>
      )}
    </div>
  );
}

