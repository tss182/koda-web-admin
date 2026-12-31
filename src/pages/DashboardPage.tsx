import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuActivity,
  LuArrowUpRight,
  LuBoxes,
  LuCalendar,
  LuCrown,
  LuDownload,
  LuEye,
  LuGlobe,
  LuLaptop,
  LuLayers,
  LuMonitor,
  LuRefreshCw,
  LuTrendingUp,
  LuUsers,
} from "react-icons/lu";
import { useAuth } from "../context/AuthContext";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { Button, Card, ProductFilterDropdown } from "../components/ui";
import { formatCurrencyIDR } from "../lib/format";
import type { AdminDashboardResponse, DashboardDailyPoint, ProductStats } from "../types/admin";

function toDateInputValue(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysAgoInput(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toDateInputValue(d);
}

function MiniBarChart({
  title,
  subtitle,
  points,
  barColor,
  showRevenue = false,
  badge,
}: {
  title: string;
  subtitle: string;
  points: DashboardDailyPoint[];
  barColor: string;
  showRevenue?: boolean;
  badge?: string;
}) {
  const totalCount = useMemo(() => points.reduce((acc, p) => acc + p.count, 0), [points]);
  const totalRevenue = useMemo(
    () => points.reduce((acc, p) => acc + (p.revenue || 0), 0),
    [points],
  );
  const maxCount = useMemo(() => Math.max(1, ...points.map((p) => p.count)), [points]);

  const barGapClass =
    points.length > 45 ? "gap-[2px]" : points.length > 20 ? "gap-0.5" : "gap-1";

  return (
    <Card padded={false} className="min-w-0 p-3.5">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            {badge && (
              <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-nano font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                {badge}
              </span>
            )}
          </div>
          <p className="truncate text-nano text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{totalCount.toLocaleString()}</p>
          {showRevenue && (
            <p className="text-nano font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
              {formatCurrencyIDR(totalRevenue)}
            </p>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-200 text-micro text-slate-400 dark:border-slate-700">
          No data in selected range
        </div>
      ) : (
        <div className={`flex h-24 w-full min-w-0 items-end pt-1 ${barGapClass}`}>
          {points.map((pt) => {
            const pct = Math.max(4, Math.round((pt.count / maxCount) * 100));
            return (
              <div
                key={pt.date}
                className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-sm transition-opacity group-hover:opacity-80 ${barColor}`}
                />
                <div className="pointer-events-none absolute -top-9 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-micro text-white shadow-md dark:border dark:border-slate-700 dark:bg-slate-800 group-hover:block">
                  {pt.date}: {pt.count}
                  {showRevenue && pt.revenue ? ` (${formatCurrencyIDR(pt.revenue)})` : ""}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {points.length > 0 && (
        <div className="mt-2 flex justify-between text-micro text-slate-400">
          <span>{points[0].date}</span>
          <span>{points[points.length - 1].date}</span>
        </div>
      )}
    </Card>
  );
}

type DashboardProductFilter = "all" | "api" | "db";

export function DashboardPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const canViewProducts = hasPermission("products.view");
  const [productStats, setProductStats] = useState<ProductStats | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStart = searchParams.get("start") || daysAgoInput(29);
  const initialEnd = searchParams.get("end") || toDateInputValue(new Date());
  const initialProducts = (searchParams.get("products") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const [startDate, setStartDateState] = useState(initialStart);
  const [endDate, setEndDateState] = useState(initialEnd);
  const [selectedProducts, setSelectedProductsState] = useState<string[]>(initialProducts);

  const syncUrl = useCallback(
    (next: { start?: string; end?: string; products?: string[] }) => {
      const s = next.start ?? startDate;
      const e = next.end ?? endDate;
      const prods = next.products ?? selectedProducts;
      const params = new URLSearchParams();
      if (s) params.set("start", s);
      if (e) params.set("end", e);
      if (prods.length > 0) params.set("products", prods.join(","));
      setSearchParams(params, { replace: true });
    },
    [startDate, endDate, selectedProducts, setSearchParams],
  );

  const setStartDate = (next: string) => {
    setStartDateState(next);
    syncUrl({ start: next });
  };
  const setEndDate = (next: string) => {
    setEndDateState(next);
    syncUrl({ end: next });
  };
  const setSelectedProducts = (next: string[]) => {
    setSelectedProductsState(next);
    syncUrl({ products: next });
  };
  const productFilter: DashboardProductFilter = useMemo(() => {
    if (selectedProducts.length !== 1) return "all";
    const code = selectedProducts[0].trim().toLowerCase();
    if (code === "api" || code === "koda-api" || code === "koda_api") return "api";
    if (code === "db" || code === "koda-db" || code === "koda_db") return "db";
    return "all";
  }, [selectedProducts]);
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (start: string, end: string, product: DashboardProductFilter) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getDashboard(start, end, product);
      setData(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(startDate, endDate, productFilter);
  }, [loadDashboard, startDate, endDate, productFilter]);

  useEffect(() => {
    if (!canViewProducts) return;
    let active = true;
    void adminApi
      .listProductsPaginated({ page: 1, limit: 1 })
      .then((res) => {
        if (active && res?.stats) setProductStats(res.stats);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canViewProducts]);

  const applyPreset = (days: number) => {
    const start = daysAgoInput(days - 1);
    const end = toDateInputValue(new Date());
    setStartDate(start);
    setEndDate(end);
  };

  const totalRevenue = useMemo(() => {
    if (!data) return 0;
    const upg = (data.upgrades || []).reduce((acc, p) => acc + (p.revenue || 0), 0);
    const ren = (data.renewals || []).reduce((acc, p) => acc + (p.revenue || 0), 0);
    return upg + ren;
  }, [data]);

  return (
    <div className="space-y-3.5">
      {/* Top Header: Global date controls only */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t("dashboard.title")}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t("dashboard.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900">
            {[7, 30, 90].map((days) => (
              <Button
                key={days}
                variant="ghost"
                size="xs"
                onClick={() => applyPreset(days)}
                className="px-2 py-1 text-micro"
              >
                {days}D
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900">
            <LuCalendar className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded bg-transparent text-micro text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-300"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded bg-transparent text-micro text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-300"
            />
          </div>
          <Button
            variant="outline"
            size="xs"
            onClick={() => void loadDashboard(startDate, endDate, productFilter)}
            className="gap-1 px-2.5 py-1.5"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Top Row: Product Catalog (Global) + Web & Server Traffic (Global) */}
      <div className="grid gap-3.5 xl:grid-cols-12">
        {canViewProducts && productStats && (
          <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-slate-900/40 xl:col-span-5">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-indigo-50 p-1.5 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400">
                <LuBoxes className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Product Catalog</h2>
                <p className="truncate text-nano text-slate-500 dark:text-slate-400">Global visibility &amp; status</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Card padded={false} className="p-3">
                <p className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Total</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{productStats.total}</p>
              </Card>
              <Card padded={false} className="p-3">
                <p className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Visible</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{productStats.visible}</p>
              </Card>
              <Card padded={false} className="p-3">
                <p className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Hidden</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">{productStats.hidden}</p>
              </Card>
              <Card padded={false} className="p-3">
                <p className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">Inactive</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">{productStats.inactive}</p>
              </Card>
            </div>
          </section>
        )}

        <section
          className={`space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-slate-900/40 ${
            canViewProducts && productStats ? "xl:col-span-7" : "xl:col-span-12"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-sky-50 p-1.5 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                <LuGlobe className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t("dashboard.sectionWeb")}</h2>
                <p className="truncate text-nano text-slate-500 dark:text-slate-400">{t("dashboard.sectionWebSub")}</p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-nano font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Global
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-1">
              <Card padded={false} className="p-3">
                <div className="flex items-center justify-between">
                  <span className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t("dashboard.onlineVisitors")}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    <LuActivity className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {loading ? "—" : (data?.summary.online_visitors ?? 0).toLocaleString()}
                </p>
              </Card>

              <Card padded={false} className="p-3">
                <div className="flex items-center justify-between">
                  <span className="text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t("dashboard.todayVisitors")}
                  </span>
                  <LuEye className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                </div>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {loading ? "—" : (data?.summary.today_visitors ?? 0).toLocaleString()}
                </p>
              </Card>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <MiniBarChart
                title={t("dashboard.dailyVisitors")}
                subtitle={t("dashboard.dailyVisitorsSub")}
                points={data?.visitors ?? []}
                barColor="bg-sky-500"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Merged Section: Desktop Application + Users, Upgrades & Renewals (Scoped Product Filter) */}
      <section className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-slate-900/40 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-teal-50 p-1.5 text-teal-600 dark:bg-teal-500/15 dark:text-teal-400">
              <LuMonitor className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Desktop App, Users &amp; Revenue
              </h2>
              <p className="text-nano text-slate-500 dark:text-slate-400">
                Presence, downloads, registrations, upgrades &amp; renewals · product filter applies here
              </p>
            </div>
          </div>

          <ProductFilterDropdown selected={selectedProducts} onChange={setSelectedProducts} />
        </div>

        {/* Compact 8-KPI Overview */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Online
              </span>
              <span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.online_desktop ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Today DAU
              </span>
              <LuLaptop className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.today_desktop ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Downloads
              </span>
              <LuDownload className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.total_downloads ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Workspaces
              </span>
              <LuLayers className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.total_workspaces ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Users
              </span>
              <LuUsers className="h-3.5 w-3.5 shrink-0 text-primary dark:text-blue-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.total_users ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pro Users
              </span>
              <LuCrown className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.pro_users ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Free Users
              </span>
              <LuArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {loading ? "—" : (data?.summary.free_users ?? 0).toLocaleString()}
            </p>
          </Card>

          <Card padded={false} className="p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-nano font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Revenue
              </span>
              <LuTrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-1 truncate text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400" title={formatCurrencyIDR(totalRevenue)}>
              {loading ? "—" : formatCurrencyIDR(totalRevenue)}
            </p>
          </Card>
        </div>

        {/* Row 1: Desktop Activity & Downloads */}
        <div className="grid gap-2.5 lg:grid-cols-2">
          <MiniBarChart
            title={t("dashboard.dailyDesktop")}
            subtitle={t("dashboard.dailyDesktopSub")}
            points={data?.desktop_active ?? []}
            barColor="bg-teal-500"
            badge={productFilter !== "all" ? "Global" : undefined}
          />
          <MiniBarChart
            title={t("dashboard.appDownloads")}
            subtitle={t("dashboard.appDownloadsSub")}
            points={data?.downloads ?? []}
            barColor="bg-violet-500"
          />
        </div>

        {/* Row 2: Registrations, Upgrades & Renewals */}
        <div className="grid gap-2.5 lg:grid-cols-3">
          <MiniBarChart
            title={t("dashboard.registrations")}
            subtitle={t("dashboard.registrationsSub")}
            points={data?.registrations ?? []}
            barColor="bg-blue-500"
          />
          <MiniBarChart
            title={t("dashboard.upgrades")}
            subtitle={t("dashboard.upgradesSub")}
            points={data?.upgrades ?? []}
            barColor="bg-emerald-500"
            showRevenue
          />
          <MiniBarChart
            title={t("dashboard.renewals")}
            subtitle={t("dashboard.renewalsSub")}
            points={data?.renewals ?? []}
            barColor="bg-indigo-500"
            showRevenue
          />
        </div>
      </section>
    </div>
  );
}

