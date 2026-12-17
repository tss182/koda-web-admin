import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { Badge, statusVariant } from "../components/ui/Badge";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { ReleaseDetail } from "../types/admin";

type ProductFilter = "all" | "api" | "db";

const PRODUCT_TABS: Array<{ key: ProductFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "api", label: "Koda API" },
  { key: "db", label: "Koda DB" },
];

function normalizeReleaseProduct(product?: string): "api" | "db" {
  const p = (product || "api").trim().toLowerCase();
  if (p === "db" || p === "koda-db" || p === "koda_db") return "db";
  return "api";
}

function productLabel(product?: string): string {
  return normalizeReleaseProduct(product) === "db" ? "Koda DB" : "Koda API";
}

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

export function ReleasesPage() {
  const { t } = useI18n();
  const [productFilter, setProductFilter] = useState<ProductFilter>("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [releases, setReleases] = useState<ReleaseDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredReleases = useMemo(() => {
    if (productFilter === "all") return releases;
    return releases.filter((r) => normalizeReleaseProduct(r.product) === productFilter);
  }, [releases, productFilter]);

  const loadReleases = useCallback(async (status: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminApi.listReleases(status || undefined);
      setReleases(list ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load releases");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReleases(statusFilter);
  }, [loadReleases, statusFilter]);

  const countDownloads = (r: ReleaseDetail) => {
    if (!r.platforms) return 0;
    return Object.values(r.platforms).reduce(
      (sum, items) => sum + (items?.reduce((s, d) => s + d.download_count, 0) ?? 0),
      0,
    );
  };

  const handleDelete = async (rel: ReleaseDetail) => {
    const ok = window.confirm(
      `Hapus release v${rel.version}? File installer di R2/S3 juga akan ikut dihapus permanen.`,
    );
    if (!ok) return;

    setDeletingId(rel.id);
    setError(null);
    try {
      await adminApi.deleteRelease(rel.id);
      setReleases((prev) => prev.filter((r) => r.id !== rel.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete release");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("releases.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("releases.subtitle")}</p>
        </div>

        <button
          type="button"
          onClick={() => void loadReleases(statusFilter)}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-3">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm font-medium">
          {PRODUCT_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setProductFilter(tab.key)}
              className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
                productFilter === tab.key
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
                statusFilter === tab.key
                  ? "border border-blue-600 bg-blue-50/60 text-blue-700"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-blue-50/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Mobile release cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          </div>
        ) : filteredReleases.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {t("releases.empty")}
          </div>
        ) : (
          filteredReleases.map((rel) => (
            <div
              key={rel.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">v{rel.version}</span>
                  <Badge variant={normalizeReleaseProduct(rel.product) === "db" ? "indigo" : "blue"}>
                    {productLabel(rel.product)}
                  </Badge>
                  {rel.is_latest && <Badge variant="blue">Latest</Badge>}
                </div>
                <Badge variant={statusVariant(rel.status)}>{rel.status}</Badge>
              </div>
              <p className="mt-1 text-xs text-slate-600">{rel.title || "—"}</p>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>{countDownloads(rel).toLocaleString()} downloads</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deletingId === rel.id}
                    onClick={() => void handleDelete(rel)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    {deletingId === rel.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Delete
                  </button>
                  <Link
                    to={`/releases/${encodeURIComponent(rel.id)}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-600 bg-white px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50"
                  >
                    {t("releases.detail")}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop release table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Platforms</th>
                <th className="px-4 py-3">Downloads</th>
                <th className="px-4 py-3">Released</th>
                <th className="px-4 py-3 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-blue-600" />
                  </td>
                </tr>
              ) : filteredReleases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No releases found.
                  </td>
                </tr>
              ) : (
                filteredReleases.map((rel) => (
                  <tr key={rel.id} className="hover:bg-blue-50/30">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>v{rel.version}</span>
                        {rel.is_latest && <Badge variant="blue">Latest</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={normalizeReleaseProduct(rel.product) === "db" ? "indigo" : "blue"}>
                        {productLabel(rel.product)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{rel.title || "—"}</td>
                    <td className="px-4 py-3">
                      <Badge variant={statusVariant(rel.status)}>{rel.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {Object.keys(rel.platforms || {}).map((p) => (
                          <span
                            key={p}
                            className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-600"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {countDownloads(rel).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatDateTime(rel.released_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deletingId === rel.id}
                          onClick={() => void handleDelete(rel)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        >
                          {deletingId === rel.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          Delete
                        </button>
                        <Link
                          to={`/releases/${encodeURIComponent(rel.id)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
                        >
                          Detail
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
