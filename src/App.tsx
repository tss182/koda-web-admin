import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { AdminLayout } from "./components/AdminLayout";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { I18nProvider } from "./context/I18nContext";
import { ThemeProvider } from "./context/ThemeContext";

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
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <span className="sr-only">Loading page...</span>
    </div>
  );
}

function ProtectedRoute() {
  const { admin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <span className="sr-only">Loading session...</span>
      </div>
    );
  }

  if (!admin || !admin.is_active) {
    return <Navigate to="/login" replace />;
  }

  return <AdminLayout />;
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
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/releases" element={<ReleasesPage />} />
                    <Route path="/releases/:id" element={<ReleaseDetailPage />} />
                    <Route path="/blog" element={<BlogPage />} />
                    <Route path="/feedbacks" element={<FeedbacksPage />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/products" element={<ProductsPage />} />
                    <Route path="/plans" element={<PlansPage />} />
                    <Route path="/payments" element={<PaymentsPage />} />
                    <Route path="/invoices" element={<InvoicesPage />} />
                    <Route path="/vouchers" element={<VouchersPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="/utils" element={<Navigate to="/utils/logs" replace />} />
                    <Route path="/utils/logs" element={<UtilsPage />} />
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
