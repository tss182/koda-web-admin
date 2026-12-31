import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LuCheck,
  LuContainer,
  LuCopy,
  LuDownload,
  LuLoaderCircle,
  LuRefreshCw,
  LuSearch,
  LuTerminal,
} from "react-icons/lu";
import { Badge, Button, Card, Input, Select } from "../components/ui";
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
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("utils.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("utils.subtitle")}</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadContainers()}
          className="gap-1.5 self-start border-primary px-3.5 py-2 text-primary hover:bg-blue-50"
        >
          <LuRefreshCw className={`h-3.5 w-3.5 ${containersLoading ? "animate-spin" : ""}`} />
          {t("utils.reloadContainers")}
        </Button>
      </div>

      {containersError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {containersError}
        </div>
      )}

      {/* Container dropdown selector */}
      <Card padded={false} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-primary">
            <LuContainer className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1 sm:max-w-md">
            <Select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              disabled={containersLoading || containers.length === 0}
              aria-label="Select container"
              className="w-full font-medium text-slate-900 dark:text-slate-100"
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
            </Select>
          </div>
        </div>

        {selectedContainer && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Badge variant={selectedContainer.state.toLowerCase() === "running" ? "emerald" : "rose"}>
              {selectedContainer.state}
            </Badge>
            <span className="max-w-xs truncate font-mono text-micro text-slate-500 dark:text-slate-400" title={selectedContainer.image}>
              {selectedContainer.image}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-micro text-slate-400">{selectedContainer.status}</span>
          </div>
        )}
      </Card>

      {/* Log viewer (full width) */}
      <div>
        <Card padded={false} className="flex flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 p-4">
              <div className="flex items-center gap-2">
                <LuTerminal className="h-4 w-4 text-primary" />
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {selectedContainer ? selectedContainer.name : "Select a container"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <LuSearch className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="text"
                    inputSize="sm"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter logs..."
                    className="w-40 border-slate-200 dark:border-slate-700 pl-8 pr-2.5"
                  />
                </div>

                <Select
                  selectSize="sm"
                  value={tail}
                  onChange={(e) => setTail(Number(e.target.value))}
                >
                  {TAIL_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      Last {n} lines
                    </option>
                  ))}
                </Select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="rounded border-slate-300 text-primary"
                  />
                  Auto (5s)
                </label>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!selectedId || logsLoading}
                  onClick={() => void loadLogs(selectedId, tail)}
                  className="gap-1 border-primary px-2.5 text-primary hover:bg-blue-50"
                >
                  <LuRefreshCw className={`h-3.5 w-3.5 ${logsLoading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!filteredLogs}
                  onClick={() => void handleCopy()}
                  className="gap-1 px-2.5"
                >
                  {copied ? (
                    <LuCheck className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <LuCopy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={!filteredLogs}
                  onClick={handleDownload}
                  className="gap-1 px-2.5"
                >
                  <LuDownload className="h-3.5 w-3.5" />
                  Save
                </Button>
              </div>
            </div>

            {logsError && (
              <div className="border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                {logsError}
              </div>
            )}

            <div className="h-[55vh] overflow-auto bg-slate-950 p-3.5 font-mono text-micro leading-relaxed text-slate-100 sm:h-[540px] sm:p-4 sm:text-xs">
              {logsLoading && !logs ? (
                <div className="flex h-full items-center justify-center">
                  <LuLoaderCircle className="h-5 w-5 animate-spin text-blue-400" />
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
        </Card>
      </div>
    </div>
  );
}
