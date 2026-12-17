import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Calendar,
  Crown,
  Download,
  Eye,
  Globe,
  Laptop,
  Layers,
  Monitor,
  RefreshCw,
  TrendingUp,
  Users,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import { formatCurrencyIDR } from "../lib/format";
import type { AdminDashboardResponse, DashboardDailyPoint } from "../types/admin";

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

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {badge && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                {badge}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold text-slate-900">{totalCount}</p>
          {showRevenue && (
            <p className="text-xs font-medium text-emerald-600">
              {formatCurrencyIDR(totalRevenue)}
            </p>
          )}
        </div>
      </div>

      {points.length === 0 ? (
        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
          No data in selected range
        </div>
      ) : (
        <div className="flex h-36 items-end gap-1 pt-2">
          {points.map((pt) => {
            const pct = Math.max(4, Math.round((pt.count / maxCount) * 100));
            return (
              <div
                key={pt.date}
                className="group relative flex h-full flex-1 flex-col items-center justify-end"
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full min-w-[4px] rounded-t-sm transition-opacity group-hover:opacity-80 ${barColor}`}
                />
                <div className="pointer-events-none absolute -top-9 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[11px] text-white shadow-md group-hover:block">
                  {pt.date}: {pt.count}
                  {showRevenue && pt.revenue ? ` (${formatCurrencyIDR(pt.revenue)})` : ""}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {points.length > 0 && (
        <div className="mt-2 flex justify-between text-[11px] text-slate-400">
          <span>{points[0].date}</span>
          <span>{points[points.length - 1].date}</span>
        </div>
      )}
    </div>
  );
}

type DashboardProductFilter = "all" | "api" | "db";

export function DashboardPage() {
  const { t } = useI18n();
  const [startDate, setStartDate] = useState(() => daysAgoInput(29));
  const [endDate, setEndDate] = useState(() => toDateInputValue(new Date()));
  const [productFilter, setProductFilter] = useState<DashboardProductFilter>("all");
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("dashboard.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("dashboard.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {(
              [
                { key: "all", label: "All Products" },
                { key: "api", label: "Koda API" },
                { key: "db", label: "Koda DB" },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setProductFilter(key)}
                className={`rounded-md px-2.5 py-1.5 transition ${
                  productFilter === key
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium">
            {[7, 30, 90].map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => applyPreset(days)}
                className="rounded-md px-2.5 py-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                {days}D
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-transparent text-slate-700 outline-none"
            />
            <span className="text-slate-400">→</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-transparent text-slate-700 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard(startDate, endDate, productFilter)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Section 1: Desktop Application */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl bg-teal-50 p-2 text-teal-600">
            <Monitor className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t("dashboard.sectionDesktop")}</h2>
            <p className="text-xs text-slate-500">{t("dashboard.sectionDesktopSub")}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.onlineDesktop")}
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                <Monitor className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">
              {loading ? "—" : (data?.summary.online_desktop ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t("dashboard.onlineDesktopSub")}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.todayDesktop")}
              </span>
              <Laptop className="h-4 w-4 text-teal-600" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">
              {loading ? "—" : (data?.summary.today_desktop ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t("dashboard.todayDesktopSub")}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.totalDownloads")}
              </span>
              <Download className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">
              {loading ? "—" : (data?.summary.total_downloads ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t("dashboard.totalDownloadsSub")}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.totalWorkspaces")}
              </span>
              <Layers className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-3 text-2xl font-semibold text-slate-900">
              {loading ? "—" : (data?.summary.total_workspaces ?? 0).toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-400">Active workspaces</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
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
      </section>

      {/* Section 2: Web & Server */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl bg-sky-50 p-2 text-sky-600">
            <Globe className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t("dashboard.sectionWeb")}</h2>
            <p className="text-xs text-slate-500">{t("dashboard.sectionWebSub")}</p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {t("dashboard.onlineVisitors")}
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  <Activity className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-semibold text-slate-900">
                {loading ? "—" : (data?.summary.online_visitors ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-400">{t("dashboard.onlineVisitorsSub")}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {t("dashboard.todayVisitors")}
                </span>
                <Eye className="h-4 w-4 text-sky-600" />
              </div>
              <p className="mt-3 text-2xl font-semibold text-slate-900">
                {loading ? "—" : (data?.summary.today_visitors ?? 0).toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-slate-400">{t("dashboard.todayVisitorsSub")}</p>
            </div>
          </div>

          <div className="lg:col-span-2">
            <MiniBarChart
              title={t("dashboard.dailyVisitors")}
              subtitle={t("dashboard.dailyVisitorsSub")}
              points={data?.visitors ?? []}
              barColor="bg-sky-500"
            />
          </div>
        </div>
      </section>

      {/* Section 3: Register, Upgrade & Renewal */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 p-4 sm:p-5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl bg-blue-50 p-2 text-blue-600">
            <TrendingUp className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{t("dashboard.sectionGrowth")}</h2>
            <p className="text-xs text-slate-500">{t("dashboard.sectionGrowthSub")}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.totalUsers")}
              </span>
              <span className="rounded-xl bg-blue-50 p-2 text-blue-600">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl font-semibold text-slate-900 sm:text-2xl">
              {loading ? "—" : (data?.summary.total_users ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.proUsers")}
              </span>
              <span className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <Crown className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl font-semibold text-slate-900 sm:text-2xl">
              {loading ? "—" : (data?.summary.pro_users ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.freeUsers")}
              </span>
              <span className="rounded-xl bg-slate-100 p-2 text-slate-500">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl font-semibold text-slate-900 sm:text-2xl">
              {loading ? "—" : (data?.summary.free_users ?? 0).toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-blue-200 sm:p-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                {t("dashboard.rangeRevenue")}
              </span>
              <span className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
                <TrendingUp className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl font-semibold text-slate-900 sm:text-2xl">
              {loading ? "—" : formatCurrencyIDR(totalRevenue)}
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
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

