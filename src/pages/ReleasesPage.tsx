import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LuArrowRight, LuChevronLeft, LuChevronRight, LuLoaderCircle, LuRefreshCw, LuTrash2 } from "react-icons/lu";
import {
  Badge,
  Button,
  Card,
  formatProductName,
  ProductFilterDropdown,
  Select,
  statusVariant,
  useProducts,
} from "../components/ui";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { ReleaseDetail } from "../types/admin";

function normalizeReleaseProduct(product?: string): string {
  const p = (product || "api").trim().toLowerCase();
  if (p === "db" || p === "koda-db" || p === "koda_db") return "db";
  if (p === "term" || p === "koda-term" || p === "koda_term") return "term";
  if (p === "api" || p === "koda-api" || p === "koda_api") return "api";
  return p || "api";
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

const STATUS_TABS = [
  { key: "", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

export function ReleasesPage() {
  const { t } = useI18n();
  const products = useProducts();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialProducts = (searchParams.get("products") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const initialStatus = searchParams.get("status") || "";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const initialLimitRaw = parseInt(searchParams.get("limit") || "20", 10);
  const initialLimit = (PAGE_SIZE_OPTIONS as readonly number[]).includes(initialLimitRaw)
    ? initialLimitRaw
    : 20;

  const [productFilter, setProductFilterState] = useState<string[]>(initialProducts);
  const [statusFilter, setStatusFilterState] = useState(initialStatus);
  const [page, setPageState] = useState(initialPage);
  const [pageSize, setPageSizeState] = useState<number>(initialLimit);
  const [releases, setReleases] = useState<ReleaseDetail[]>([]);
  const [totalReleases, setTotalReleases] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncUrl = useCallback(
    (next: { products?: string[]; status?: string; page?: number; limit?: number }) => {
      const prods = next.products ?? productFilter;
      const st = next.status ?? statusFilter;
      const p = next.page ?? page;
      const l = next.limit ?? pageSize;
      const params = new URLSearchParams();
      if (prods.length > 0) params.set("products", prods.join(","));
      if (st) params.set("status", st);
      if (p > 1) params.set("page", String(p));
      if (l !== 20) params.set("limit", String(l));
      setSearchParams(params, { replace: true });
    },
    [productFilter, statusFilter, page, pageSize, setSearchParams],
  );

  const setProductFilter = (next: string[]) => {
    setProductFilterState(next);
    setPageState(1);
    syncUrl({ products: next, page: 1 });
  };
  const setStatusFilter = (next: string) => {
    setStatusFilterState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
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

  const selectedProductIds = useMemo(() => {
    if (productFilter.length === 0) return [];
    const normalizedFilter = new Set(productFilter.map((p) => normalizeReleaseProduct(p)));
    const ids: string[] = [];
    for (const prod of products) {
      if (
        productFilter.includes(prod.code) ||
        (prod.id && productFilter.includes(prod.id)) ||
        normalizedFilter.has(normalizeReleaseProduct(prod.code))
      ) {
        if (prod.id && !ids.includes(prod.id)) ids.push(prod.id);
      }
    }
    return ids;
  }, [productFilter, products]);

  const currentPage = Math.min(page, Math.max(1, totalPages));

  const loadReleases = useCallback(
    async (status: string, productIds: string[], targetPage: number, limit: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminApi.listReleasesPaginated({
          status: status || undefined,
          product_ids: productIds.length > 0 ? productIds.join(",") : undefined,
          page: targetPage,
          limit,
        });
        setReleases(res?.items ?? []);
        setTotalReleases(res?.total ?? 0);
        setTotalPages(Math.max(1, res?.total_pages ?? 1));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load releases");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    // Wait until products finish loading if a product filter is active so we can send product_ids
    if (productFilter.length > 0 && products.length === 0) return;
    void loadReleases(statusFilter, selectedProductIds, currentPage, pageSize);
  }, [loadReleases, statusFilter, selectedProductIds, currentPage, pageSize, productFilter.length, products.length]);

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
      await loadReleases(statusFilter, selectedProductIds, currentPage, pageSize);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete release");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t("releases.title")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t("releases.subtitle")}</p>
        </div>

        <Button
          variant="outline"
          size="xs"
          onClick={() => void loadReleases(statusFilter, selectedProductIds, currentPage, pageSize)}
          className="gap-1.5 px-2.5 py-1.5"
        >
          <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {t("common.refresh")}
        </Button>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-2.5 dark:border-slate-800">
        <ProductFilterDropdown selected={productFilter} onChange={setProductFilter} />

        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                statusFilter === tab.key
                  ? "border border-primary bg-blue-50/60 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Mobile release cards */}
      <div className="space-y-2 md:hidden">
        {loading ? (
          <Card padded={false} className="flex items-center justify-center p-8">
            <LuLoaderCircle className="h-5 w-5 animate-spin text-primary" />
          </Card>
        ) : releases.length === 0 ? (
          <Card padded={false} className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {t("releases.empty")}
          </Card>
        ) : (
          releases.map((rel) => (
            <Card key={rel.id} padded={false} className="p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">v{rel.version}</span>
                  <Badge variant={normalizeReleaseProduct(rel.product) === "db" ? "indigo" : "blue"} className="whitespace-nowrap">
                    {formatProductName(rel.product_id || rel.product, products)}
                  </Badge>
                  {rel.is_latest && <Badge variant="blue">Latest</Badge>}
                </div>
                <Badge variant={statusVariant(rel.status)}>{rel.status}</Badge>
              </div>
              <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-400">{rel.title || "—"}</p>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-micro text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>{countDownloads(rel).toLocaleString()} dl · {formatDateTime(rel.released_at)}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={deletingId === rel.id}
                    onClick={() => void handleDelete(rel)}
                    title="Delete"
                    aria-label="Delete"
                    className="rounded-md border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    {deletingId === rel.id ? (
                      <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LuTrash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <Link
                    to={`/releases/${encodeURIComponent(rel.id)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-primary bg-white px-2 py-1 text-micro font-medium text-primary hover:bg-blue-50 dark:bg-slate-900 dark:hover:bg-blue-500/10"
                  >
                    {t("releases.detail")}
                    <LuArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Desktop release table */}
      <Card padded={false} className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-micro font-medium uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="whitespace-nowrap px-3 py-2">Version</th>
                <th className="whitespace-nowrap px-3 py-2">Product</th>
                <th className="px-3 py-2">Title</th>
                <th className="whitespace-nowrap px-3 py-2">Status</th>
                <th className="whitespace-nowrap px-3 py-2">Platforms</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">DL</th>
                <th className="whitespace-nowrap px-3 py-2">Released</th>
                <th className="whitespace-nowrap px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                    <LuLoaderCircle className="mx-auto h-5 w-5 animate-spin text-primary" />
                  </td>
                </tr>
              ) : releases.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">
                    No releases found.
                  </td>
                </tr>
              ) : (
                releases.map((rel) => (
                  <tr key={rel.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                      <div className="flex items-center gap-1.5">
                        <span>v{rel.version}</span>
                        {rel.is_latest && <Badge variant="blue">Latest</Badge>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <Badge
                        variant={normalizeReleaseProduct(rel.product) === "db" ? "indigo" : "blue"}
                        className="whitespace-nowrap"
                      >
                        {formatProductName(rel.product_id || rel.product, products)}
                      </Badge>
                    </td>
                    <td className="max-w-[260px] truncate px-3 py-1.5 text-slate-700 dark:text-slate-300" title={rel.title || undefined}>
                      {rel.title || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <Badge variant={statusVariant(rel.status)}>{rel.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      <div className="flex flex-nowrap gap-1">
                        {Object.keys(rel.platforms || {}).map((p) => (
                          <span
                            key={p}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-nano font-medium capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          >
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {countDownloads(rel).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-micro text-slate-500 dark:text-slate-400">
                      {formatDateTime(rel.released_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deletingId === rel.id}
                          onClick={() => void handleDelete(rel)}
                          title="Delete"
                          aria-label={`Delete release v${rel.version}`}
                          className="rounded-md border border-rose-200 p-1 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                        >
                          {deletingId === rel.id ? (
                            <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <LuTrash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <Link
                          to={`/releases/${encodeURIComponent(rel.id)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2 py-1 text-micro font-medium text-blue-700 hover:bg-blue-50 dark:border-blue-800/60 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-blue-500/10"
                        >
                          Detail
                          <LuArrowRight className="h-3 w-3" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination */}
      {!loading && totalReleases > 0 && (
        <Card
          padded={false}
          className="flex flex-col gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Page {currentPage} of {totalPages} ({totalReleases.toLocaleString()} releases)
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
    </div>
  );
}
