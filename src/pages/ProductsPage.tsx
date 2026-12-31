import { FormEvent, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuBoxes,
  LuChevronLeft,
  LuChevronRight,
  LuEye,
  LuEyeOff,
  LuLoaderCircle,
  LuPencil,
  LuPlus,
  LuRefreshCw,
  LuSearch,
  LuTrash2,
} from "react-icons/lu";
import {
  Badge,
  Button,
  Card,
  Input,
  invalidateProductFilterCache,
  Modal,
  Select,
  statusVariant,
  Textarea,
} from "../components/ui";
import { adminApi } from "../lib/api";
import type { AdminProduct, ProductStats, ProductStatus } from "../types/admin";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

const EMPTY_STATS: ProductStats = { total: 0, visible: 0, hidden: 0, inactive: 0 };

const STATUS_OPTIONS: Array<{ value: ProductStatus; label: string }> = [
  { value: "active", label: "Active" },
  { value: "beta", label: "Beta" },
  { value: "coming_soon", label: "Coming Soon" },
  { value: "inactive", label: "Inactive" },
];

interface ProductFormState {
  code: string;
  slug: string;
  name: string;
  description: string;
  path: string;
  status: ProductStatus;
  is_hidden: boolean;
  aliases: string;
  sort_order: string;
}

const EMPTY_FORM: ProductFormState = {
  code: "",
  slug: "",
  name: "",
  description: "",
  path: "",
  status: "active",
  is_hidden: false,
  aliases: "",
  sort_order: "0",
};

function parseAliases(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function productStatusLabel(status: string): string {
  switch (status) {
    case "coming_soon":
      return "Coming Soon";
    default:
      return status.charAt(0).toUpperCase() + status.slice(1);
  }
}

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get("search") || "";
  const initialStatus = searchParams.get("status") || "all";
  const initialPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const initialLimitRaw = parseInt(searchParams.get("limit") || "20", 10);
  const initialLimit = (PAGE_SIZE_OPTIONS as readonly number[]).includes(initialLimitRaw)
    ? initialLimitRaw
    : 20;

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [stats, setStats] = useState<ProductStats>(EMPTY_STATS);
  const [totalProducts, setTotalProducts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPageState] = useState(initialPage);
  const [pageSize, setPageSizeState] = useState<number>(initialLimit);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearchState] = useState(initialSearch);
  const [statusFilter, setStatusFilterState] = useState<string>(initialStatus);

  const syncUrl = useCallback(
    (next: { search?: string; status?: string; page?: number; limit?: number }) => {
      const s = next.search ?? search;
      const st = next.status ?? statusFilter;
      const p = next.page ?? page;
      const l = next.limit ?? pageSize;
      const params = new URLSearchParams();
      if (s) params.set("search", s);
      if (st && st !== "all") params.set("status", st);
      if (p > 1) params.set("page", String(p));
      if (l !== 20) params.set("limit", String(l));
      setSearchParams(params, { replace: true });
    },
    [search, statusFilter, page, pageSize, setSearchParams],
  );

  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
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

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [togglingCode, setTogglingCode] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const currentPage = Math.min(page, Math.max(1, totalPages));

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.listProductsPaginated({
        page: currentPage,
        limit: pageSize,
        search: search.trim() || undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
      setProducts(Array.isArray(res?.items) ? res.items : []);
      setTotalProducts(res?.total ?? 0);
      setTotalPages(Math.max(1, res?.total_pages ?? 1));
      setStats(res?.stats ?? EMPTY_STATS);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [currentPage, pageSize, search, statusFilter]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const openCreateModal = () => {
    setEditingCode(null);
    setForm({
      ...EMPTY_FORM,
      sort_order: String(stats.total + 1),
    });
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (product: AdminProduct) => {
    setEditingCode(product.code);
    setForm({
      code: product.code,
      slug: product.slug,
      name: product.name,
      description: product.description || "",
      path: product.path || "",
      status: product.status,
      is_hidden: product.is_hidden,
      aliases: (product.aliases || []).join(", "),
      sort_order: String(product.sort_order ?? 0),
    });
    setFormError("");
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setEditingCode(null);
    setFormError("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");

    const code = form.code.trim().toLowerCase();
    const slug = form.slug.trim().toLowerCase();
    const name = form.name.trim();
    const sortOrder = Number.parseInt(form.sort_order, 10);

    if (!editingCode && code.length < 2) {
      setFormError("Product code must be at least 2 characters.");
      return;
    }
    if (slug.length < 2) {
      setFormError("Slug must be at least 2 characters.");
      return;
    }
    if (!name) {
      setFormError("Product name is required.");
      return;
    }

    const aliases = parseAliases(form.aliases);

    setSaving(true);
    try {
      if (editingCode) {
        await adminApi.updateProduct(editingCode, {
          slug,
          name,
          description: form.description.trim(),
          path: form.path.trim(),
          status: form.status,
          is_hidden: form.is_hidden,
          aliases,
          sort_order: Number.isNaN(sortOrder) ? 0 : sortOrder,
        });
      } else {
        await adminApi.createProduct({
          code,
          slug,
          name,
          description: form.description.trim(),
          path: form.path.trim() || `/${slug}`,
          status: form.status,
          is_hidden: form.is_hidden,
          aliases,
          sort_order: Number.isNaN(sortOrder) ? 0 : sortOrder,
        });
      }
      setModalOpen(false);
      setEditingCode(null);
      invalidateProductFilterCache();
      await loadProducts();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (product: AdminProduct) => {
    setTogglingCode(product.code);
    setError("");
    try {
      const updated = await adminApi.updateProductStatus(product.code, {
        is_hidden: !product.is_hidden,
      });
      invalidateProductFilterCache();
      setProducts((prev) => prev.map((p) => (p.code === product.code ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update visibility");
    } finally {
      setTogglingCode(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError("");
    try {
      await adminApi.deleteProduct(deleteTarget.code);
      invalidateProductFilterCache();
      setDeleteTarget(null);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete product");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <LuBoxes className="h-6 w-6 text-primary" />
            Products
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage product catalog, route paths, aliases, status, and public visibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="md"
            onClick={() => void loadProducts()}
            disabled={loading}
            className="px-3"
          >
            <LuRefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={openCreateModal}
            className="shadow-sm"
          >
            <LuPlus className="h-4 w-4" />
            Add Product
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Filters */}
      <Card padded={false} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name, slug, path, or alias..."
            className="pl-9 pr-3"
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          <option value="visible">Publicly visible</option>
          <option value="hidden">Hidden only</option>
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </Card>

      {/* Table */}
      <Card padded={false} className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : products.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <LuBoxes className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-300">No products found</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try adjusting your filters or create a new product.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-700 text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Path</th>
                  <th className="px-4 py-3">Aliases</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Visibility</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.map((product) => (
                  <tr key={product.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {product.sort_order}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{product.name}</span>
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-micro text-slate-600 dark:text-slate-400">
                            {product.code}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400">{product.slug}</span>
                        {product.description && (
                          <span className="mt-0.5 max-w-xs truncate text-xs text-slate-400">
                            {product.description}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-blue-700">
                      {product.path || "-"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {(product.aliases || []).map((alias) => (
                          <span
                            key={alias}
                            className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-1.5 py-0.5 font-mono text-nano text-slate-600 dark:text-slate-400"
                          >
                            {alias}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge variant={statusVariant(product.status)}>
                        {productStatusLabel(product.status)}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void handleToggleVisibility(product)}
                        disabled={togglingCode === product.code}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition disabled:opacity-50 ${
                          product.is_hidden
                            ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                        }`}
                      >
                        {togglingCode === product.code ? (
                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                        ) : product.is_hidden ? (
                          <LuEyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <LuEye className="h-3.5 w-3.5" />
                        )}
                        {product.is_hidden ? "Hidden" : "Visible"}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(product)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-primary dark:text-slate-400 dark:hover:bg-blue-500/10"
                          title="Edit product"
                          aria-label="Edit product"
                        >
                          <LuPencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(product)}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                          title="Delete product"
                          aria-label="Delete product"
                        >
                          <LuTrash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pagination */}
      {!loading && totalProducts > 0 && (
        <Card
          padded={false}
          className="flex flex-col gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Page {currentPage} of {totalPages} ({totalProducts.toLocaleString()} products)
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <Modal
          onClose={closeModal}
          title={editingCode ? `Edit Product (${editingCode})` : "Add Product"}
          size="lg"
        >
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Code *
                  </label>
                  <Input
                    type="text"
                    required
                    disabled={Boolean(editingCode)}
                    value={form.code}
                    onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                    placeholder="e.g. term"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Slug *
                  </label>
                  <Input
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) => {
                      const slug = e.target.value;
                      setForm((f) => ({
                        ...f,
                        slug,
                        path: !editingCode && (!f.path || f.path === `/${f.slug}`) ? `/${slug}` : f.path,
                      }));
                    }}
                    placeholder="e.g. koda-term"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Name *
                  </label>
                  <Input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Koda Term"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Route Path
                  </label>
                  <Input
                    type="text"
                    value={form.path}
                    onChange={(e) => setForm((f) => ({ ...f, path: e.target.value }))}
                    placeholder="/koda-term"
                    className="font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Description
                </label>
                <Textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Short description of the product"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Aliases <span className="font-normal text-slate-400">(comma-separated)</span>
                </label>
                <Input
                  type="text"
                  value={form.aliases}
                  onChange={(e) => setForm((f) => ({ ...f, aliases: e.target.value }))}
                  placeholder="term, koda-term, koda_term"
                  className="font-mono"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Status
                  </label>
                  <Select
                    value={form.status}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))
                    }
                    className="w-full"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sort Order
                  </label>
                  <Input
                    type="number"
                    value={form.sort_order}
                    onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.is_hidden}
                  onChange={(e) => setForm((f) => ({ ...f, is_hidden: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40"
                />
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Hide from public</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Hidden products are excluded from GET /v1/platform/products.
                  </p>
                </div>
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                <Button
                  variant="outline"
                  size="md"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={saving}
                >
                  {saving && <LuLoaderCircle className="h-4 w-4 animate-spin" />}
                  {editingCode ? "Save Changes" : "Create Product"}
                </Button>
              </div>
            </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Modal
          onClose={() => {
            if (!deleting) setDeleteTarget(null);
          }}
          title="Delete Product"
          size="md"
        >
          <div className="p-6">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">{deleteTarget.name}</span> (
              <span className="font-mono text-xs">{deleteTarget.code}</span>)? This action cannot
              be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                {deleting && <LuLoaderCircle className="h-4 w-4 animate-spin" />}
                Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
