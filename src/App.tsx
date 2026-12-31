import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LuLoaderCircle, LuShieldAlert } from "react-icons/lu";
import { AdminLayout } from "./components/AdminLayout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { I18nProvider } from "./context/I18nContext";
import { ThemeProvider } from "./context/ThemeContext";

const AdministratorsPage = lazy(() => import("./pages/AdministratorsPage").then((m) => ({ default: m.AdministratorsPage })));
const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const BlogPage = lazy(() => import("./pages/BlogPage").then((m) => ({ default: m.BlogPage })));
const FeedbacksPage = lazy(() => import("./pages/FeedbacksPage").then((m) => ({ default: m.FeedbacksPage })));
const InvoicesPage = lazy(() => import("./pages/InvoicesPage").then((m) => ({ default: m.InvoicesPage })));
const LoginPage = lazy(() => import("./pages/LoginPage").then((m) => ({ default: m.LoginPage })));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage").then((m) => ({ default: m.PaymentsPage })));
const PlansPage = lazy(() => import("./pages/PlansPage").then((m) => ({ default: m.PlansPage })));
const ProductsPage = lazy(() => import("./pages/ProductsPage").then((m) => ({ default: m.ProductsPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const ReleaseDetailPage = lazy(() => import("./pages/ReleaseDetailPage").then((m) => ({ default: m.ReleaseDetailPage })));
const ReleasesPage = lazy(() => import("./pages/ReleasesPage").then((m) => ({ default: m.ReleasesPage })));
const UsersPage = lazy(() => import("./pages/UsersPage").then((m) => ({ default: m.UsersPage })));
const UtilsPage = lazy(() => import("./pages/UtilsPage").then((m) => ({ default: m.UtilsPage })));
const VouchersPage = lazy(() => import("./pages/VouchersPage").then((m) => ({ default: m.VouchersPage })));

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
      <span className="sr-only">Loading page...</span>
    </div>
  );
}

function ProtectedRoute() {
  const { admin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <LuLoaderCircle className="h-7 w-7 animate-spin text-primary" />
        <span className="sr-only">Loading session...</span>
      </div>
    );
  }

  if (!admin || !admin.is_active) {
    return <Navigate to="/login" replace />;
  }

  return <AdminLayout />;
}

function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <LuShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Access Denied</h2>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          Your role does not have permission to access this module (<code className="font-mono text-xs">{permission}</code>).
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <ErrorBoundary>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />

                  <Route element={<ProtectedRoute />}>
                    <Route path="/" element={<RequirePermission permission="dashboard"><DashboardPage /></RequirePermission>} />
                    <Route path="/releases" element={<RequirePermission permission="releases"><ReleasesPage /></RequirePermission>} />
                    <Route path="/releases/:id" element={<RequirePermission permission="releases"><ReleaseDetailPage /></RequirePermission>} />
                    <Route path="/blog" element={<RequirePermission permission="blog"><BlogPage /></RequirePermission>} />
                    <Route path="/feedbacks" element={<RequirePermission permission="feedbacks"><FeedbacksPage /></RequirePermission>} />
                    <Route path="/users" element={<RequirePermission permission="users"><UsersPage /></RequirePermission>} />
                    <Route path="/products" element={<RequirePermission permission="products"><ProductsPage /></RequirePermission>} />
                    <Route path="/plans" element={<RequirePermission permission="plans"><PlansPage /></RequirePermission>} />
                    <Route path="/payments" element={<RequirePermission permission="payments"><PaymentsPage /></RequirePermission>} />
                    <Route path="/invoices" element={<RequirePermission permission="invoices"><InvoicesPage /></RequirePermission>} />
                    <Route path="/vouchers" element={<RequirePermission permission="vouchers"><VouchersPage /></RequirePermission>} />
                    <Route path="/administrators" element={<RequirePermission permission="administrators"><AdministratorsPage /></RequirePermission>} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/utils" element={<Navigate to="/utils/logs" replace />} />
                    <Route path="/utils/logs" element={<RequirePermission permission="utils"><UtilsPage /></RequirePermission>} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </ErrorBoundary>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}

export default App;
