import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Eye, Loader2, Receipt, Search, ShieldCheck, Users, X } from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR, formatDateTime } from "../lib/format";
import { getPaymentMethodName, usePaymentMethodNames } from "../lib/paymentMethods";
import type { AdminInvoiceSummary, AdminUserSummary } from "../types/admin";

export function InvoicesPage() {
  const [invoices, setInvoices] = useState<AdminInvoiceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 20;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const paymentNameMap = usePaymentMethodNames();

  // Multi-user filter state
  const [selectedUsers, setSelectedUsers] = useState<AdminUserSummary[]>([]);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userOptions, setUserOptions] = useState<AdminUserSummary[]>([]);
  const [userLoading, setUserLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Detail modal state
  const [detailTarget, setDetailTarget] = useState<AdminInvoiceSummary | null>(null);

  // Manual confirm modal state
  const [confirmTarget, setConfirmTarget] = useState<AdminInvoiceSummary | null>(null);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [confirmNote, setConfirmNote] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const loadUserOptions = useCallback(async (q: string) => {
    setUserLoading(true);
    try {
      const res = await adminApi.listUsers({ page: 1, limit: 20, search: q.trim() || undefined });
      setUserOptions(res.users || []);
    } catch {
      // ignore user search errors
    } finally {
      setUserLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userDropdownOpen) return;
    const timer = setTimeout(() => {
      void loadUserOptions(userSearch);
    }, 200);
    return () => clearTimeout(timer);
  }, [userDropdownOpen, userSearch, loadUserOptions]);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listInvoices({
        page,
        limit,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        product: productFilter || undefined,
        user_ids: selectedUsers.map((u) => u.id),
      });
      setInvoices(res.invoices || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter, productFilter, selectedUsers]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const toggleUser = (user: AdminUserSummary) => {
    setPage(1);
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === user.id) ? prev.filter((u) => u.id !== user.id) : [...prev, user]
    );
  };

  const removeUser = (userId: string) => {
    setPage(1);
    setSelectedUsers((prev) => prev.filter((u) => u.id !== userId));
  };

  const handleManualConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    if (!confirmPassword) {
      setConfirmError("Admin password is required.");
      return;
    }
    setConfirmBusy(true);
    setConfirmError(null);
    try {
      await adminApi.confirmInvoice(confirmTarget.id, {
        password: confirmPassword,
        note: confirmNote.trim() || undefined,
      });
      setConfirmTarget(null);
      setConfirmPassword("");
      setConfirmNote("");
      await loadInvoices();
    } catch (err) {
      setConfirmError(err instanceof ApiError ? err.message : "Failed to confirm invoice");
    } finally {
      setConfirmBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Receipt className="h-6 w-6 text-blue-600" />
            Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            All subscription, upgrade, and manual grant invoices ({total.toLocaleString()} total)
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-5">
          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search user, invoice ID, voucher, note..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:bg-white"
            />
          </div>

          {/* Multi-user filter dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setUserDropdownOpen((o) => !o)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
            >
              <span className="flex items-center gap-2 truncate">
                <Users className="h-4 w-4 text-slate-400" />
                {selectedUsers.length === 0
                  ? "Filter by Users (All)"
                  : `${selectedUsers.length} user${selectedUsers.length > 1 ? "s" : ""} selected`}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {userDropdownOpen && (
              <div className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user name or email..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="max-h-56 space-y-0.5 overflow-y-auto">
                  {userLoading ? (
                    <div className="flex items-center justify-center py-4">
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    </div>
                  ) : userOptions.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-400">No users found</p>
                  ) : (
                    userOptions.map((u) => {
                      const checked = selectedUsers.some((s) => s.id === u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggleUser(u)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                            checked ? "bg-blue-50 text-blue-700" : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{u.name || u.email}</p>
                            <p className="truncate text-[11px] text-slate-500">{u.email}</p>
                          </div>
                          <input
                            type="checkbox"
                            readOnly
                            checked={checked}
                            className="ml-2 h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                          />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
          >
            <option value="">All Statuses</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="expired">Expired</option>
          </select>

          {/* Type filter */}
          <select
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
          >
            <option value="">All Types</option>
            <option value="subscription">Subscription</option>
            <option value="upgrade">Upgrade</option>
            <option value="renewal">Renewal</option>
            <option value="manual_grant">Manual Grant</option>
          </select>

          {/* Product filter */}
          <select
            value={productFilter}
            onChange={(e) => {
              setPage(1);
              setProductFilter(e.target.value);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
          >
            <option value="">All Products</option>
            <option value="api">Koda API</option>
            <option value="db">Koda DB</option>
          </select>
        </div>

        {/* Selected users chips */}
        {selectedUsers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-xs font-medium text-slate-500">Users:</span>
            {selectedUsers.map((u) => (
              <span
                key={u.id}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700"
              >
                <span>{u.name || u.email}</span>
                <button
                  type="button"
                  onClick={() => removeUser(u.id)}
                  className="rounded-full p-0.5 hover:bg-blue-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setSelectedUsers([]);
              }}
              className="ml-1 text-xs text-slate-500 underline hover:text-slate-700"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Invoices Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : invoices.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">No invoices found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Type / Plan</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Method / Note</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setDetailTarget(inv)}
                    className="cursor-pointer hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{inv.user_name || "—"}</div>
                      <div className="text-xs text-slate-500">{inv.user_email || inv.user_id}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium capitalize text-slate-900">
                        {inv.type} ({inv.seats} seats)
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{inv.plan_id || inv.workspace_name || "—"}</span>
                        {(inv.products && inv.products.length > 0 ? inv.products : inv.product ? [inv.product] : []).map((prod) => (
                          <span
                            key={prod}
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                              prod === "db" || prod === "koda-db"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-indigo-50 text-indigo-700"
                            }`}
                          >
                            {prod === "db" || prod === "koda-db" ? "Koda DB" : "Koda API"}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {formatCurrencyIDR(inv.total_amount)}
                      </div>
                      {inv.voucher_code && (
                        <div className="text-[11px] text-emerald-600">
                          Voucher: {inv.voucher_code} (-{formatCurrencyIDR(inv.discount_amount)})
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {inv.payment_method === "manual_confirmation" ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <ShieldCheck className="h-3 w-3" />
                            Manual Confirmation
                          </span>
                        ) : (
                          <span>{getPaymentMethodName(inv.payment_method, paymentNameMap)}</span>
                        )}
                      </div>
                      {inv.note && <div className="mt-1 text-[11px] text-slate-500">{inv.note}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(inv.status)}>{inv.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(inv.paid_at || inv.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDetailTarget(inv);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail
                        </button>
                        {inv.status === "pending" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmTarget(inv);
                              setConfirmPassword("");
                              setConfirmNote("");
                              setConfirmError(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Page {page} of {totalPages} ({total.toLocaleString()} invoices)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 hover:bg-slate-50 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Invoice Detail Modal */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setDetailTarget(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">Invoice Detail</h2>
                  <Badge variant={statusVariant(detailTarget.status)}>{detailTarget.status}</Badge>
                </div>
                <p className="mt-1 font-mono text-xs text-slate-500">{detailTarget.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {/* User & Workspace */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">User</div>
                  <div className="mt-0.5 font-semibold text-slate-900">{detailTarget.user_name || "—"}</div>
                  <div className="text-slate-600">{detailTarget.user_email || "—"}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{detailTarget.user_id}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Workspace</div>
                  <div className="mt-0.5 font-semibold text-slate-900">{detailTarget.workspace_name || "—"}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    {detailTarget.workspace_id || "—"}
                  </div>
                </div>
              </div>

              {/* Subscription & Billing */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3.5">
                <div>
                  <div className="text-[11px] text-slate-400">Products</div>
                  <div className="mt-0.5 flex flex-wrap gap-1 font-medium text-slate-900">
                    {(detailTarget.products && detailTarget.products.length > 0
                      ? detailTarget.products
                      : [detailTarget.product]
                    ).map((prod) => (
                      <span
                        key={prod}
                        className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                          prod === "db" || prod === "koda-db"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {prod === "db" || prod === "koda-db" ? "Koda DB" : "Koda API"}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Type</div>
                  <div className="mt-0.5 font-medium capitalize text-slate-900">{detailTarget.type || "—"}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Plan</div>
                  <div className="mt-0.5 font-medium text-slate-900">{detailTarget.plan_id || "—"}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Seats</div>
                  <div className="mt-0.5 font-medium text-slate-900">{detailTarget.seats}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Payment Method</div>
                  <div className="mt-0.5 font-medium text-slate-900">
                    {detailTarget.payment_method === "manual_confirmation" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <ShieldCheck className="h-3 w-3" />
                        Manual Confirmation
                      </span>
                    ) : (
                      getPaymentMethodName(detailTarget.payment_method, paymentNameMap)
                    )}
                  </div>
                </div>
                {(detailTarget.period_start || detailTarget.period_end) && (
                  <div className="col-span-2">
                    <div className="text-[11px] text-slate-400">Billing Period</div>
                    <div className="mt-0.5 font-medium text-slate-900">
                      {detailTarget.period_start ? formatDateTime(detailTarget.period_start) : "—"} —{" "}
                      {detailTarget.period_end ? formatDateTime(detailTarget.period_end) : "—"}
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Breakdown */}
              <div className="space-y-2 rounded-xl border border-slate-200 p-3.5">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Price</span>
                  <span className="font-mono">{formatCurrencyIDR(detailTarget.price)}</span>
                </div>
                {detailTarget.voucher_code && (
                  <div className="flex items-center justify-between text-emerald-600">
                    <span>Voucher ({detailTarget.voucher_code})</span>
                    <span className="font-mono">-{formatCurrencyIDR(detailTarget.discount_amount)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-sm font-semibold text-slate-900">
                  <span>Total Amount</span>
                  <span className="font-mono">{formatCurrencyIDR(detailTarget.total_amount)}</span>
                </div>
              </div>

              {detailTarget.note && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-700">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Note</div>
                  <div className="mt-1">{detailTarget.note}</div>
                </div>
              )}

              {/* Timestamps */}
              <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-500">
                <div>
                  <div className="text-slate-400">Created</div>
                  <div className="mt-0.5 text-slate-700">{formatDateTime(detailTarget.created_at)}</div>
                </div>
                <div>
                  <div className="text-slate-400">Paid At</div>
                  <div className="mt-0.5 text-slate-700">
                    {detailTarget.paid_at ? formatDateTime(detailTarget.paid_at) : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Updated</div>
                  <div className="mt-0.5 text-slate-700">{formatDateTime(detailTarget.updated_at)}</div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              {detailTarget.status === "pending" && (
                <button
                  type="button"
                  onClick={() => {
                    const inv = detailTarget;
                    setDetailTarget(null);
                    setConfirmTarget(inv);
                    setConfirmPassword("");
                    setConfirmNote("");
                    setConfirmError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Confirm Invoice
                </button>
              )}
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Confirmation Modal */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Manual Invoice Confirmation</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {confirmTarget.user_email || confirmTarget.user_id} • {formatCurrencyIDR(confirmTarget.total_amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              This will immediately activate the user&apos;s subscription, tag this invoice as{" "}
              <strong>Manual Confirmation</strong>, and cancel any pending Duitku payment.
            </div>

            {confirmError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {confirmError}
              </div>
            )}

            <form onSubmit={handleManualConfirm} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Admin Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Enter your admin password"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  placeholder="e.g. Bank transfer verified"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={confirmBusy || !confirmPassword}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {confirmBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Confirm Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
