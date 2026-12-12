import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Monitor,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { Feedback, FeedbackStatus } from "../types/admin";

export function FeedbacksPage() {
  const { t } = useI18n();
  const [status, setStatus] = useState<string>("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const limit = 20;

  const [items, setItems] = useState<Feedback[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Feedback | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [threadRefreshing, setThreadRefreshing] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [markDoneOnReply, setMarkDoneOnReply] = useState(false);
  const [sending, setSending] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listFeedbacks({
        status: status || undefined,
        search: search || undefined,
        page,
        limit,
      });
      setItems(res.feedbacks ?? []);
      setTotal(res.total ?? 0);
      setTotalPages(Math.max(1, res.total_pages ?? 1));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load feedbacks");
    } finally {
      setLoading(false);
    }
  }, [status, search, page]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const selectFeedback = async (id: string) => {
    setDetailLoading(true);
    try {
      const detail = await adminApi.getFeedbackDetail(id);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load feedback detail");
    } finally {
      setDetailLoading(false);
    }
  };

  const refreshSelected = useCallback(async (id: string, showSpinner = true) => {
    if (showSpinner) setThreadRefreshing(true);
    try {
      const detail = await adminApi.getFeedbackDetail(id);
      setSelected(detail);
    } catch (err) {
      if (showSpinner) {
        setError(err instanceof ApiError ? err.message : "Failed to refresh chat");
      }
    } finally {
      if (showSpinner) setThreadRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!selected?.id) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshSelected(selected.id, false);
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [selected?.id, refreshSelected]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleStatusChange = async (newStatus: FeedbackStatus) => {
    if (!selected) return;
    try {
      const updated = await adminApi.updateFeedbackStatus(selected.id, newStatus);
      setSelected((prev) => (prev ? { ...prev, ...updated } : updated));
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to update status");
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    setSending(true);
    try {
      const res = await adminApi.replyFeedback(selected.id, {
        message: replyText.trim(),
        status: markDoneOnReply ? "done" : undefined,
      });
      setReplyText("");
      setSelected((prev) => {
        if (!prev) return res.feedback;
        return {
          ...res.feedback,
          messages: [...(prev.messages || []), res.message],
        };
      });
      await loadList();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send reply");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("feedback.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {t("feedback.subtitle", { total })}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadList()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {[
            { key: "", label: "All" },
            { key: "pending", label: "Pending" },
            { key: "done", label: "Done" },
          ].map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              onClick={() => {
                setPage(1);
                setStatus(tab.key);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                status === tab.key
                  ? "border border-blue-600 bg-blue-50/60 text-blue-700"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subject, user..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Search
          </button>
        </form>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Feedback list (hidden on mobile when a thread is open) */}
        <div className={`space-y-3 lg:col-span-5 ${selected || detailLoading ? "hidden lg:block" : ""}`}>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {loading ? (
              <div className="flex items-center justify-center p-10">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              </div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No feedback found.</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((fb) => {
                  const isActive = selected?.id === fb.id;
                  return (
                    <li key={fb.id}>
                      <button
                        type="button"
                        onClick={() => void selectFeedback(fb.id)}
                        className={`w-full px-4 py-3.5 text-left transition ${
                          isActive ? "bg-blue-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-1 text-sm font-medium text-slate-900">
                            {fb.subject}
                          </p>
                          <Badge variant={statusVariant(fb.status)}>{fb.status}</Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {fb.user_name || fb.user_email || fb.user_id}
                        </p>
                        {fb.last_message && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                            {fb.last_message}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                          <span>
                            {fb.os} {fb.app_version ? `· v${fb.app_version}` : ""}
                          </span>
                          <span>{formatDateTime(fb.updated_at)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {total > 0 && (
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                {t("common.pageOf", { page, total: totalPages })} · {total} total
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  {t("common.previous")}
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50"
                >
                  {t("common.next")}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Thread view */}
        <div className={`lg:col-span-7 ${!selected && !detailLoading ? "hidden lg:block" : ""}`}>
          {detailLoading ? (
            <div className="flex h-96 items-center justify-center rounded-2xl border border-slate-200 bg-white">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
          ) : !selected ? (
            <div className="flex h-96 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <MessageSquare className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">Select a feedback thread</p>
              <p className="mt-1 text-xs text-slate-500">
                Choose an item from the list to view system info and reply.
              </p>
            </div>
          ) : (
            <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 lg:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{selected.subject}</h2>
                    <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {selected.user_name} ({selected.user_email}) ·{" "}
                    {formatDateTime(selected.created_at)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={threadRefreshing}
                    onClick={() => void refreshSelected(selected.id, true)}
                    title={t("common.refresh")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${threadRefreshing ? "animate-spin" : ""}`} />
                    {t("common.refresh")}
                  </button>
                  {selected.status !== "done" ? (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange("done")}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Done
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange("pending")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Reopen
                    </button>
                  )}
                </div>
              </div>

              {/* System metadata */}
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Monitor className="h-3.5 w-3.5 text-slate-400" />
                  {selected.os || "—"} {selected.os_version}
                  {selected.linux_distro ? ` (${selected.linux_distro})` : ""}
                </span>
                <span>App: {selected.app_version || "—"}</span>
                {selected.hardware_info && <span>HW: {selected.hardware_info}</span>}
              </div>

              {/* Messages */}
              <div className="max-h-[400px] space-y-3 overflow-y-auto p-5">
                {(selected.messages || []).map((m) => {
                  const isAdmin = m.sender_type === "admin";
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                          isAdmin
                            ? "border border-blue-600 bg-blue-50/60 text-blue-700"
                            : "border border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.message}</p>
                      </div>
                      <span className="mt-1 text-[11px] text-slate-400">
                        {m.sender_name || m.sender_type} · {formatDateTime(m.created_at)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Reply form */}
              <form onSubmit={handleReply} className="border-t border-slate-200 p-4">
                <textarea
                  rows={3}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write your reply to the user..."
                  className="mb-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={markDoneOnReply}
                      onChange={(e) => setMarkDoneOnReply(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Mark as done after sending
                  </label>
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 bg-white px-4 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send Reply
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

