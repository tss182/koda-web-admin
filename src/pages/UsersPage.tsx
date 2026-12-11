import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Crown, Loader2, RefreshCw, Search, User, X } from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR, formatDate, formatDateTime } from "../lib/format";
import type { AdminUserDetailResponse, AdminUserSummary } from "../types/admin";

export function UsersPage() {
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

  const [proDays, setProDays] = useState<number>(7);
  const [proNote, setProNote] = useState("");
  const [proSubmitting, setProSubmitting] = useState(false);
  const [proError, setProError] = useState<string | null>(null);
  const [proSuccess, setProSuccess] = useState<string | null>(null);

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
    setDetailLoading(true);
    setDetail(null);
    setProDays(7);
    setProNote("");
    setProError(null);
    setProSuccess(null);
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
      setProError("Keterangan wajib diisi.");
      return;
    }
    if (!proDays || proDays < 1) {
      setProError("Durasi minimal 1 hari.");
      return;
    }

    setProSubmitting(true);
    try {
      const updated = await adminApi.grantUserPro(detail.user.id, {
        days: proDays,
        note: trimmedNote,
      });
      setDetail(updated);
      setProNote("");
      setProSuccess(`Pro berhasil ditambahkan ${proDays} hari (Invoice Rp 0 tercatat).`);
      await loadUsers();
    } catch (err) {
      setProError(err instanceof ApiError ? err.message : "Gagal memperbarui paket Pro");
    } finally {
      setProSubmitting(false);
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
          <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage registered users, subscription plans, workspaces, and invoices ({total} total).
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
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
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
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

      {/* User Detail Modal */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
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
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-3">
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
                    <span className="text-slate-500">Subscription End</span>
                    <p className="mt-1 font-medium text-slate-900">
                      {formatDateTime(detail.user.subscription_end_at)}
                    </p>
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
                        {detail.user.plan === "pro" ? "Perpanjang Pro" : "Ubah Free ke Pro"}
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      Invoice Rp 0 (Manual Admin)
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
                        +{d} hari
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
                      <span className="text-xs text-slate-500">hari</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      required
                      maxLength={500}
                      value={proNote}
                      onChange={(e) => setProNote(e.target.value)}
                      placeholder="Keterangan manual admin (misal: Trial Pro 7 hari / Bonus)"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={proSubmitting}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-600 bg-white px-4 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {proSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {detail.user.plan === "pro" ? "Perpanjang Pro" : "Aktifkan Pro"}
                    </button>
                  </div>
                </form>

                {/* Workspaces */}
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Workspaces ({detail.workspaces?.length ?? 0})
                  </h3>
                  {!detail.workspaces || detail.workspaces.length === 0 ? (
                    <p className="text-xs text-slate-500">No workspaces.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                      {detail.workspaces.map((ws) => (
                        <div
                          key={ws.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-medium text-slate-900">
                              {ws.name}{" "}
                              {ws.is_default && (
                                <span className="text-slate-400">(Default)</span>
                              )}
                            </p>
                            <p className="text-slate-500">
                              Created {formatDate(ws.created_at)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {ws.type && <Badge variant={statusVariant(ws.type)}>{ws.type}</Badge>}
                            <Badge variant={statusVariant(ws.status)}>{ws.status}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Invoices */}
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
                                <p>{inv.payment_method || "—"}</p>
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
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

