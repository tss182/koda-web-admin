import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LuBoxes,
  LuChevronDown,
  LuCreditCard,
  LuFileText,
  LuLayers,
  LuLayoutDashboard,
  LuLogOut,
  LuMenu,
  LuMessageSquare,
  LuMoon,
  LuPackage,
  LuPanelLeftClose,
  LuPanelLeftOpen,
  LuReceipt,
  LuScrollText,
  LuSettings,
  LuShieldCheck,
  LuSun,
  LuTag,
  LuTerminal,
  LuUsers,
  LuX,
} from "react-icons/lu";
import { useAuth } from "../context/AuthContext";
import { useI18n, type TranslationKey } from "../context/I18nContext";
import { useTheme } from "../context/ThemeContext";
import { KodaLogoMark } from "./KodaLogo";

const SIDEBAR_STORAGE_KEY = "koda_admin_sidebar_collapsed";

const NAV_ITEMS: Array<{
  to: string;
  labelKey: TranslationKey;
  icon: typeof LuLayoutDashboard;
  end?: boolean;
  permission?: string;
}> = [
  { to: "/", labelKey: "nav.dashboard", icon: LuLayoutDashboard, end: true, permission: "dashboard" },
  { to: "/users", labelKey: "nav.users", icon: LuUsers, permission: "users" },
  { to: "/products", labelKey: "nav.products", icon: LuBoxes, permission: "products" },
  { to: "/plans", labelKey: "nav.plans", icon: LuLayers, permission: "plans" },
  { to: "/vouchers", labelKey: "nav.vouchers", icon: LuTag, permission: "vouchers" },
  { to: "/payments", labelKey: "nav.payments", icon: LuCreditCard, permission: "payments" },
  { to: "/invoices", labelKey: "nav.invoices", icon: LuReceipt, permission: "invoices" },
  { to: "/feedbacks", labelKey: "nav.feedback", icon: LuMessageSquare, permission: "feedbacks" },
  { to: "/releases", labelKey: "nav.releases", icon: LuPackage, permission: "releases" },
  { to: "/blog", labelKey: "nav.blog", icon: LuFileText, permission: "blog" },
  { to: "/administrators", labelKey: "nav.administrators", icon: LuShieldCheck, permission: "administrators" },
  { to: "/profile", labelKey: "nav.settings", icon: LuSettings },
];

const UTILS_SUB_ITEMS: Array<{
  to: string;
  labelKey: TranslationKey;
  icon: typeof LuScrollText;
}> = [
  { to: "/utils/logs", labelKey: "nav.utilsLogs", icon: LuScrollText },
];

export function AdminLayout() {
  const { admin, logout, hasPermission } = useAuth();
  const visibleNavItems = NAV_ITEMS.filter((item) => hasPermission(item.permission));
  const canAccessUtils = hasPermission("utils");
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isUtilsActive = location.pathname.startsWith("/utils");
  const [utilsOpen, setUtilsOpen] = useState<boolean>(isUtilsActive);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  });
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isUtilsActive) {
      setUtilsOpen(true);
    }
  }, [isUtilsActive]);

  const handleLogout = () => {
    setUserMenuOpen(false);
    logout();
    navigate("/login", { replace: true });
  };

  const initials = (admin?.name || admin?.email || "A").slice(0, 2).toUpperCase();

  const renderSidebarContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col">
      <div
        className={`flex h-16 items-center border-b border-slate-200/70 dark:border-slate-800 ${
          isCollapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        <Link
          to="/"
          onClick={() => isMobile && setMobileOpen(false)}
          className="group flex min-w-0 items-center gap-3"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-blue-50 to-indigo-50 ring-1 ring-blue-100/80 transition group-hover:scale-105 dark:from-blue-950/60 dark:to-indigo-950/60 dark:ring-blue-800/60">
            <KodaLogoMark className="h-7 w-7" />
          </div>
          {!isCollapsed && (
            <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              koda{" "}
              <span className="bg-linear-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-400">
                Admin
              </span>
            </span>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close navigation"
          >
            <LuX className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {visibleNavItems.map(({ to, labelKey, icon: Icon, end }) => {
          const label = t(labelKey);
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={isCollapsed ? label : undefined}
              onClick={() => isMobile && setMobileOpen(false)}
              className={({ isActive }) =>
                `group flex items-center rounded-xl py-2.5 text-sm font-medium transition-all duration-150 ${
                  isCollapsed ? "justify-center px-2" : "gap-3 px-3"
                } ${
                  isActive
                    ? "bg-linear-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
              {!isCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          );
        })}

        {/* Utils expandable menu with sub-items */}
        {canAccessUtils && (
        <div>
          <button
            type="button"
            title={isCollapsed ? t("nav.utils") : undefined}
            onClick={() => {
              if (isCollapsed) {
                navigate("/utils/logs");
                if (isMobile) setMobileOpen(false);
              } else {
                setUtilsOpen((o) => !o);
              }
            }}
            className={`group flex w-full items-center rounded-xl py-2.5 text-sm font-medium transition-all duration-150 ${
              isCollapsed ? "justify-center px-2" : "justify-between px-3"
            } ${
              isUtilsActive
                ? "bg-linear-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/25"
                : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <LuTerminal className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105" />
              {!isCollapsed && <span className="truncate">{t("nav.utils")}</span>}
            </span>
            {!isCollapsed && (
              <LuChevronDown
                className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                  utilsOpen ? "rotate-180" : ""
                }`}
              />
            )}
          </button>

          {!isCollapsed && utilsOpen && (
            <div className="mt-1 space-y-1 pl-4">
              {UTILS_SUB_ITEMS.map(({ to, labelKey, icon: SubIcon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => isMobile && setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-all duration-150 ${
                      isActive
                        ? "bg-blue-50/90 text-blue-700 ring-1 ring-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800/60"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                    }`
                  }
                >
                  <SubIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              ))}
            </div>
          )}
        </div>
        )}
      </nav>

      {!isMobile && (
        <div className="border-t border-slate-200/70 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={isCollapsed ? t("nav.expandSidebar") : t("nav.minimizeSidebar")}
            title={isCollapsed ? t("nav.expandSidebar") : t("nav.minimizeSidebar")}
            className={`flex w-full items-center rounded-xl py-2 text-xs font-medium text-slate-500 transition-all hover:bg-slate-100/80 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white ${
              isCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
            }`}
          >
            {isCollapsed ? (
              <LuPanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <LuPanelLeftClose className="h-4 w-4 shrink-0" />
                <span>{t("nav.minimizeSidebar")}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200/70 bg-white/80 shadow-[1px_0_24px_-14px_rgba(15,23,42,0.1)] backdrop-blur-xl transition-[width] duration-200 dark:border-slate-800 dark:bg-slate-900/80 lg:block ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs dark:bg-slate-950/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white/95 shadow-2xl shadow-slate-900/15 backdrop-blur-xl dark:border-r dark:border-slate-800 dark:bg-slate-900/95">
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}

      {/* Main content column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/70 bg-white/75 px-4 shadow-[0_1px_20px_-12px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/75 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100/80 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation"
            >
              <LuMenu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-xl p-2 text-slate-500 transition hover:bg-slate-100/80 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:inline-flex"
              aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
              title={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            >
              {collapsed ? (
                <LuPanelLeftOpen className="h-4 w-4" />
              ) : (
                <LuPanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 lg:hidden">
              koda{" "}
              <span className="bg-linear-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-indigo-400">
                Admin
              </span>
            </span>
          </div>

          {/* Right side: Theme Toggle & Admin Menu */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/90 text-slate-600 shadow-xs transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {theme === "dark" ? <LuSun className="h-4 w-4" /> : <LuMoon className="h-4 w-4" />}
            </button>

            <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((o) => !o)}
              className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white/90 py-1.5 pl-1.5 pr-3 text-left shadow-xs transition hover:border-slate-300/80 hover:bg-white hover:shadow-sm dark:border-slate-700 dark:bg-slate-800/80 dark:hover:border-slate-600 dark:hover:bg-slate-800"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-blue-600 to-indigo-600 text-xs font-semibold text-white shadow-sm shadow-blue-600/25">
                {initials}
              </div>
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-[160px] truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {admin?.name || "Admin"}
                </p>
                <p className="max-w-[160px] truncate text-micro text-slate-500 dark:text-slate-400">
                  {admin?.role || "admin"}
                </p>
              </div>
              <LuChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                  userMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200/70 bg-white/95 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 dark:ring-slate-800">
                <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {admin?.name || "Admin"}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">{admin?.email}</p>
                </div>

                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:text-rose-400 dark:hover:bg-rose-950/60"
                  >
                    <LuLogOut className="h-4 w-4" />
                    {t("nav.signOut")}
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200/70 bg-white/85 shadow-[0_-4px_20px_-10px_rgba(15,23,42,0.12)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90 lg:hidden"
        >
          {visibleNavItems.slice(0, 5).map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-2 text-nano font-medium transition-colors ${
                  isActive ? "text-primary" : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span className="max-w-[64px] truncate">{t(labelKey)}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
