import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuArrowLeft,
  LuCircleCheck,
  LuClock,
  LuLoaderCircle,
  LuMessageSquare,
  LuMonitor,
  LuRefreshCw,
  LuSearch,
  LuSend,
} from "react-icons/lu";
import { Badge, Button, Card, Input, statusVariant, Textarea } from "../components/ui";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { Feedback, FeedbackStatus } from "../types/admin";

export function FeedbacksPage() {
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get("status") || "";
  const initialSource = searchParams.get("source") || "";
  const initialSearch = searchParams.get("search") || "";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);

  const [status, setStatusState] = useState<string>(initialStatus);
  const [source, setSourceState] = useState<string>(initialSource);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearchState] = useState(initialSearch);
  const [page, setPageState] = useState(initialPage);
  const limit = 20;

  const syncUrl = useCallback(
    (next: { status?: string; source?: string; search?: string; page?: number }) => {
      const st = next.status ?? status;
      const src = next.source ?? source;
      const s = next.search ?? search;
      const p = next.page ?? page;
      const params = new URLSearchParams();
      if (st) params.set("status", st);
      if (src) params.set("source", src);
      if (s) params.set("search", s);
      if (p > 1) params.set("page", String(p));
      setSearchParams(params, { replace: true });
    },
    [status, source, search, page, setSearchParams],
  );

  const setStatus = (next: string) => {
    setStatusState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
  };
  const setSource = (next: string) => {
    setSourceState(next);
    setPageState(1);
    syncUrl({ source: next, page: 1 });
  };
  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
  };
  const setPage = (next: number | ((prev: number) => number)) => {
    const resolved = typeof next === "function" ? next(page) : next;
    setPageState(resolved);
    syncUrl({ page: resolved });
  };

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
        source: source || undefined,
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
  }, [status, source, search, page]);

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
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("feedback.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t("feedback.subtitle", { total })}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadList()}
          className="gap-1.5 self-start py-2"
        >
          <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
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
                  ? "border border-primary bg-blue-50/60 text-blue-700"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <select
            aria-label="Filter by source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 focus:border-primary focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="">All Sources</option>
            <option value="app">App</option>
            <option value="web">Web</option>
          </select>
        </div>

        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative">
            <LuSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search subject, user..."
              className="border-slate-200 dark:border-slate-700 py-1.5 pl-9 pr-3 sm:w-64"
            />
          </div>
          <Button type="submit" variant="outline" size="sm" className="text-sm">
            Search
          </Button>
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
          <Card padded={false} className="overflow-hidden">
            {loading ? (
              <div className="flex items-center justify-center p-10">
                <LuLoaderCircle className="h-5 w-5 animate-spin text-primary" />
              </div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">No feedback found.</div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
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
                          <p className="line-clamp-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                            {fb.subject}
                          </p>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                fb.source === "web"
                                  ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-800/60"
                                  : "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                              }`}
                            >
                              {fb.source || "app"}
                            </span>
                            <Badge variant={statusVariant(fb.status)}>{fb.status}</Badge>
                          </div>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                          {fb.user_name || fb.contact_name || fb.user_email || fb.contact_email || fb.user_id || "Guest"}
                        </p>
                        {fb.last_message && (
                          <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                            {fb.last_message}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-micro text-slate-400">
                          <span>
                            {fb.source === "web"
                              ? [fb.product, fb.topic].filter(Boolean).join(" · ") || "Web Support"
                              : `${fb.os}${fb.app_version ? ` · v${fb.app_version}` : ""}`}
                          </span>
                          <span>{formatDateTime(fb.updated_at)}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {total > 0 && (
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>
                {t("common.pageOf", { page, total: totalPages })} · {total} total
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {t("common.previous")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {t("common.next")}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Thread view */}
        <div className={`lg:col-span-7 ${!selected && !detailLoading ? "hidden lg:block" : ""}`}>
          {detailLoading ? (
            <Card padded={false} className="flex h-96 items-center justify-center">
              <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
            </Card>
          ) : !selected ? (
            <div className="flex h-96 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white dark:bg-slate-900 p-8 text-center">
              <LuMessageSquare className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Select a feedback thread</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose an item from the list to view system info and reply.
              </p>
            </div>
          ) : (
            <Card padded={false} className="flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700 p-4 sm:p-5">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-blue-700 lg:hidden"
                  >
                    <LuArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{selected.subject}</h2>
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        selected.source === "web"
                          ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:ring-indigo-800/60"
                          : "bg-slate-100 text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                      }`}
                    >
                      {selected.source || "app"}
                    </span>
                    <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {selected.user_name || selected.contact_name || "Guest"}
                    {selected.user_email || selected.contact_email
                      ? ` (${selected.user_email || selected.contact_email})`
                      : ""}{" "}
                    · {formatDateTime(selected.created_at)}
                  </p>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={threadRefreshing}
                    onClick={() => void refreshSelected(selected.id, true)}
                    title={t("common.refresh")}
                    className="gap-1.5"
                  >
                    <LuRefreshCw className={`h-3.5 w-3.5 ${threadRefreshing ? "animate-spin" : ""}`} />
                    {t("common.refresh")}
                  </Button>
                  {selected.status !== "done" ? (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => void handleStatusChange("done")}
                      className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500/40"
                    >
                      <LuCircleCheck className="h-3.5 w-3.5" />
                      Mark Done
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleStatusChange("pending")}
                      className="gap-1.5"
                    >
                      <LuClock className="h-3.5 w-3.5" />
                      Reopen
                    </Button>
                  )}
                </div>
              </div>

              {/* System metadata */}
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-5 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                <span>Source: {(selected.source || "app").toUpperCase()}</span>
                {selected.product ? <span>Product: {selected.product}</span> : null}
                {selected.topic ? <span>Topic: {selected.topic}</span> : null}
                {selected.source !== "web" ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <LuMonitor className="h-3.5 w-3.5 text-slate-400" />
                      {selected.os || "—"} {selected.os_version}
                      {selected.linux_distro ? ` (${selected.linux_distro})` : ""}
                    </span>
                    <span>App: {selected.app_version || "—"}</span>
                    {selected.hardware_info && <span>HW: {selected.hardware_info}</span>}
                  </>
                ) : null}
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
                            ? "border border-primary bg-blue-50/60 text-blue-700"
                            : "border border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{m.message}</p>
                      </div>
                      <span className="mt-1 text-micro text-slate-400">
                        {m.sender_name || m.sender_type} · {formatDateTime(m.created_at)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Reply form */}
              <form onSubmit={handleReply} className="border-t border-slate-200 dark:border-slate-700 p-4">
                <Textarea
                  rows={3}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write your reply to the user..."
                  className="mb-3 px-3"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={markDoneOnReply}
                      onChange={(e) => setMarkDoneOnReply(e.target.checked)}
                      className="rounded border-slate-300 text-primary"
                    />
                    Mark as done after sending
                  </label>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={sending || !replyText.trim()}
                    className="gap-1.5 border-primary px-4 py-2 text-primary hover:bg-blue-50"
                  >
                    {sending ? (
                      <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LuSend className="h-3.5 w-3.5" />
                    )}
                    Send Reply
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

