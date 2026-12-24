import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Boxes,
  ChevronDown,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Settings,
  Tag,
  Terminal,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useI18n, type TranslationKey } from "../context/I18nContext";
import { KodaLogoMark } from "./KodaLogo";

const SIDEBAR_STORAGE_KEY = "koda_admin_sidebar_collapsed";

const NAV_ITEMS: Array<{
  to: string;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  end?: boolean;
}> = [
  { to: "/", labelKey: "nav.dashboard", icon: LayoutDashboard, end: true },
  { to: "/users", labelKey: "nav.users", icon: Users },
  { to: "/products", labelKey: "nav.products", icon: Boxes },
  { to: "/plans", labelKey: "nav.plans", icon: Layers },
  { to: "/vouchers", labelKey: "nav.vouchers", icon: Tag },
  { to: "/payments", labelKey: "nav.payments", icon: CreditCard },
  { to: "/invoices", labelKey: "nav.invoices", icon: Receipt },
  { to: "/feedbacks", labelKey: "nav.feedback", icon: MessageSquare },
  { to: "/releases", labelKey: "nav.releases", icon: Package },
  { to: "/blog", labelKey: "nav.blog", icon: FileText },
  { to: "/profile", labelKey: "nav.settings", icon: Settings },
];

const UTILS_SUB_ITEMS: Array<{
  to: string;
  labelKey: TranslationKey;
  icon: typeof ScrollText;
}> = [
  { to: "/utils/logs", labelKey: "nav.utilsLogs", icon: ScrollText },
];

export function AdminLayout() {
  const { admin, logout } = useAuth();
  const { t } = useI18n();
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
        className={`flex h-16 items-center border-b border-blue-100 ${
          isCollapsed ? "justify-center px-2" : "justify-between px-4"
        }`}
      >
        <Link
          to="/"
          onClick={() => isMobile && setMobileOpen(false)}
          className="flex min-w-0 items-center gap-3"
        >
          <KodaLogoMark className="h-8 w-8 shrink-0" />
          {!isCollapsed && (
            <span className="truncate text-base font-bold tracking-tight text-slate-900">
              koda <span className="text-blue-600">Admin</span>
            </span>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
        {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => {
          const label = t(labelKey);
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={isCollapsed ? label : undefined}
              onClick={() => isMobile && setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
                  isCollapsed ? "justify-center px-2" : "gap-3 px-3"
                } ${
                  isActive
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          );
        })}

        {/* Utils expandable menu with sub-items */}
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
            className={`flex w-full items-center rounded-lg py-2.5 text-sm font-medium transition-colors ${
              isCollapsed ? "justify-center px-2" : "justify-between px-3"
            } ${
              isUtilsActive
                ? "bg-blue-50 text-blue-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Terminal className="h-4 w-4 shrink-0" />
              {!isCollapsed && <span className="truncate">{t("nav.utils")}</span>}
            </span>
            {!isCollapsed && (
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${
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
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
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
      </nav>

      {!isMobile && (
        <div className="border-t border-slate-200 p-2.5">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={isCollapsed ? t("nav.expandSidebar") : t("nav.minimizeSidebar")}
            className={`flex w-full items-center rounded-lg py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 ${
              isCollapsed ? "justify-center px-2" : "gap-2.5 px-3"
            }`}
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" />
                <span>{t("nav.minimizeSidebar")}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50/40">
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-blue-100 bg-white transition-[width] duration-200 lg:block ${
          collapsed ? "w-16" : "w-60"
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-xl">
            {renderSidebarContent(false, true)}
          </aside>
        </div>
      )}

      {/* Main content column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-blue-100 bg-white/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
              aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
              title={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
            <span className="text-sm font-semibold text-slate-900 lg:hidden">
              koda <span className="text-blue-600">Admin</span>
            </span>
          </div>

          {/* Right side: Admin Name & Settings Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((o) => !o)}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-3 text-left transition hover:bg-slate-50"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-semibold text-white">
                {initials}
              </div>
              <div className="hidden min-w-0 sm:block">
                <p className="max-w-[160px] truncate text-sm font-medium text-slate-900">
                  {admin?.name || "Admin"}
                </p>
                <p className="max-w-[160px] truncate text-[11px] text-slate-500">
                  {admin?.role || "admin"}
                </p>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  userMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {userMenuOpen && (
              <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
                <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {admin?.name || "Admin"}
                  </p>
                  <p className="truncate text-xs text-slate-500">{admin?.email}</p>
                </div>

                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    {t("nav.signOut")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
          <Outlet />
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-blue-100 bg-white/95 backdrop-blur-md lg:hidden"
        >
          {NAV_ITEMS.slice(0, 5).map(({ to, labelKey, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors ${
                  isActive ? "text-blue-600" : "text-slate-500 hover:text-slate-900"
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
