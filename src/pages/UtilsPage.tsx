import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Container,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import { Badge } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import type { DockerContainerInfo } from "../types/admin";

const TAIL_OPTIONS = [100, 200, 500, 1000];

export function UtilsPage() {
  const { t } = useI18n();
  const [containers, setContainers] = useState<DockerContainerInfo[]>([]);
  const [containersLoading, setContainersLoading] = useState(true);
  const [containersError, setContainersError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>("");
  const [tail, setTail] = useState<number>(200);
  const [filterText, setFilterText] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(false);

  const [logs, setLogs] = useState("");
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadContainers = useCallback(async () => {
    setContainersLoading(true);
    setContainersError(null);
    try {
      const list = await adminApi.listDockerContainers();
      const items = list ?? [];
      setContainers(items);
      if (items.length > 0 && !selectedId) {
        setSelectedId(items[0].id);
      }
    } catch (err) {
      setContainersError(
        err instanceof ApiError ? err.message : "Failed to load Docker containers",
      );
    } finally {
      setContainersLoading(false);
    }
  }, [selectedId]);

  const loadLogs = useCallback(async (containerId: string, lines: number) => {
    if (!containerId) return;
    setLogsLoading(true);
    setLogsError(null);
    try {
      const res = await adminApi.getDockerContainerLogs(containerId, lines);
      setLogs(res.logs || "");
    } catch (err) {
      setLogsError(err instanceof ApiError ? err.message : "Failed to load container logs");
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContainers();
  }, [loadContainers]);

  useEffect(() => {
    if (selectedId) {
      void loadLogs(selectedId, tail);
    }
  }, [selectedId, tail, loadLogs]);

  useEffect(() => {
    if (!autoRefresh || !selectedId) return;
    const timer = setInterval(() => {
      void loadLogs(selectedId, tail);
    }, 5000);
    return () => clearInterval(timer);
  }, [autoRefresh, selectedId, tail, loadLogs]);

  const selectedContainer = useMemo(
    () => containers.find((c) => c.id === selectedId) ?? null,
    [containers, selectedId],
  );

  const filteredLogs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return logs;
    return logs
      .split("\n")
      .filter((line) => line.toLowerCase().includes(q))
      .join("\n");
  }, [logs, filterText]);

  const handleCopy = async () => {
    if (!filteredLogs) return;
    try {
      await navigator.clipboard.writeText(filteredLogs);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    if (!filteredLogs || !selectedContainer) return;
    const blob = new Blob([filteredLogs], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedContainer.name || "container"}-logs.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("utils.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("utils.subtitle")}</p>
        </div>

        <button
          type="button"
          onClick={() => void loadContainers()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-blue-600 bg-white px-3.5 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${containersLoading ? "animate-spin" : ""}`} />
          {t("utils.reloadContainers")}
        </button>
      </div>

      {containersError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {containersError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Mobile container selector */}
        <div className="lg:hidden">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            disabled={containersLoading || containers.length === 0}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500"
          >
            {containers.length === 0 ? (
              <option value="">{t("utils.noContainers")}</option>
            ) : (
              containers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.state})
                </option>
              ))
            )}
          </select>
        </div>

        {/* Desktop container list */}
        <div className="hidden lg:col-span-4 lg:block">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Containers ({containers.length})
            </div>

            {containersLoading ? (
              <div className="flex items-center justify-center p-10">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              </div>
            ) : containers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No containers found.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {containers.map((c) => {
                  const active = c.id === selectedId;
                  const running = c.state.toLowerCase() === "running";
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(c.id)}
                        className={`w-full px-4 py-3 text-left transition ${
                          active ? "bg-blue-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-slate-900">
                            <Container className="h-4 w-4 shrink-0 text-blue-600" />
                            <span className="truncate">{c.name}</span>
                          </span>
                          <Badge variant={running ? "emerald" : "rose"}>{c.state}</Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">{c.image}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-400">{c.status}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Log viewer */}
        <div className="lg:col-span-8">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-blue-600" />
                <span className="text-sm font-semibold text-slate-900">
                  {selectedContainer ? selectedContainer.name : "Select a container"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter logs..."
                    className="w-40 rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-blue-500"
                  />
                </div>

                <select
                  value={tail}
                  onChange={(e) => setTail(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-blue-500"
                >
                  {TAIL_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      Last {n} lines
                    </option>
                  ))}
                </select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Auto (5s)
                </label>

                <button
                  type="button"
                  disabled={!selectedId || logsLoading}
                  onClick={() => void loadLogs(selectedId, tail)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-600 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${logsLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>

                <button
                  type="button"
                  disabled={!filteredLogs}
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>

                <button
                  type="button"
                  disabled={!filteredLogs}
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
            </div>

            {logsError && (
              <div className="border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                {logsError}
              </div>
            )}

            <div className="h-[55vh] overflow-auto bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-100 sm:h-[540px] sm:p-4 sm:text-xs">
              {logsLoading && !logs ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
                </div>
              ) : !selectedId ? (
                <div className="flex h-full items-center justify-center text-slate-400">
                  Select a container to view logs.
                </div>
              ) : filteredLogs ? (
                <pre className="whitespace-pre-wrap break-words">{filteredLogs}</pre>
              ) : (
                <div className="flex h-full items-center justify-center text-slate-400">
                  No log output.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
