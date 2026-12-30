import type {
  AdminCreatePlanPayload,
  AdminCreatePlanPricingPayload,
  AdminDashboardResponse,
  AdminInvoiceListResponse,
  AdminInvoiceSummary,
  AdminListResponse,
  AdminLoginResponse,
  AdminPaymentMethodItem,
  AdminPlan,
  AdminPlanPricing,
  AdminProduct,
  ProductListResponse,
  AdminProfile,
  AdminRole,
  CreateAdminPayload,
  CreateAdminRolePayload,
  UpdateAdminPayload,
  UpdateAdminRolePayload,
  AdminUpdatePlanPayload,
  AdminUpdatePlanPricingPayload,
  AdminUserDetailResponse,
  AdminUserListResponse,
  ApiResponse,
  BlogPost,
  BlogPostListResponse,
  BlogUploadResponse,
  CreateProductPayload,
  DockerContainerInfo,
  DockerLogsResponse,
  Feedback,
  FeedbackListResponse,
  FeedbackMessage,
  FeedbackStatus,
  PaginatedReleasesResponse,
  ReleaseDetail,
  SaveBlogPostPayload,
  UpdateProductPayload,
  UpdateProductStatusPayload,
  Voucher,
  VoucherListResponse,
  CreateVoucherPayload,
} from "../types/admin";

const API_BASE_URL =
  window.__ENV__?.API_BASE_URL ||
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  "/api";

export function resolveMediaUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  const base = API_BASE_URL.replace(/\/+$/, "");
  const path = url.startsWith("/") ? url : `/${url}`;
  return `${base}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

let onUnauthorizedCallback: (() => void) | null = null;
export function setUnauthorizedHandler(cb: () => void): void {
  onUnauthorizedCallback = cb;
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshTokens(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  refreshInFlight = (async () => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Auth-Transport": "cookie",
      };
      const csrfToken = getCookie("koda_admin_csrf");
      if (csrfToken) {
        headers["X-CSRF-Token"] = csrfToken;
      }
      const res = await fetch(`${API_BASE_URL}/v1/platform/admin/refresh`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({}),
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  skipAuth = false,
  isRetry = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const method = (options.method || "GET").toUpperCase();
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrfToken = getCookie("koda_admin_csrf");
    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  if (res.status === 401 && !skipAuth) {
    if (!isRetry && (await tryRefreshTokens())) {
      return request<T>(path, options, skipAuth, true);
    }
    onUnauthorizedCallback?.();
  }

  const text = await res.text();
  let parsed: ApiResponse<T> | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as ApiResponse<T>;
    } catch {
      if (!res.ok) {
        throw new ApiError(res.status, text || res.statusText);
      }
      throw new ApiError(res.status, "Invalid JSON response from server");
    }
  }

  if (!res.ok) {
    throw new ApiError(res.status, parsed?.msg || res.statusText || "Request failed");
  }

  return (parsed?.data ?? null) as T;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export const adminApi = {
  login(email: string, password: string): Promise<AdminLoginResponse> {
    return request<AdminLoginResponse>(
      "/v1/platform/admin/login",
      {
        method: "POST",
        headers: { "X-Auth-Transport": "cookie" },
        body: JSON.stringify({ email, password }),
      },
      true,
    );
  },

  refreshToken(refresh_token = ""): Promise<AdminLoginResponse> {
    return request<AdminLoginResponse>(
      "/v1/platform/admin/refresh",
      {
        method: "POST",
        headers: { "X-Auth-Transport": "cookie" },
        body: JSON.stringify(refresh_token ? { refresh_token } : {}),
      },
      true,
    );
  },

  logout(): Promise<void> {
    return request<void>(
      "/v1/platform/admin/logout",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
      true,
    );
  },

  getMe(): Promise<AdminProfile> {
    return request<AdminProfile>("/v1/platform/admin/me");
  },

  updateMe(payload: { name?: string; email?: string }): Promise<AdminProfile> {
    return request<AdminProfile>("/v1/platform/admin/me", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  changePassword(current_password: string, new_password: string): Promise<null> {
    return request<null>("/v1/platform/admin/me/password", {
      method: "PUT",
      body: JSON.stringify({ current_password, new_password }),
    });
  },

  getDashboard(start_date?: string, end_date?: string, product?: string): Promise<AdminDashboardResponse> {
    return request<AdminDashboardResponse>(
      `/v1/platform/admin/dashboard${buildQuery({
        start_date,
        end_date,
        product: product && product !== "all" ? product : undefined,
      })}`,
    );
  },

  listUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
    plan?: string;
    status?: string;
  }): Promise<AdminUserListResponse> {
    return request<AdminUserListResponse>(`/v1/platform/admin/users${buildQuery(params)}`);
  },

  getUserDetail(id: string): Promise<AdminUserDetailResponse> {
    return request<AdminUserDetailResponse>(`/v1/platform/admin/users/${encodeURIComponent(id)}`);
  },

  grantUserPro(
    id: string,
    payload: { days: number; note: string; products?: string[] },
  ): Promise<AdminUserDetailResponse> {
    return request<AdminUserDetailResponse>(`/v1/platform/admin/users/${encodeURIComponent(id)}/pro`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  banUser(
    id: string,
    payload: { ban_type: "temporary" | "permanent"; duration_days: number; reason: string; approved: boolean },
  ): Promise<AdminUserDetailResponse> {
    return request<AdminUserDetailResponse>(`/v1/platform/admin/users/${encodeURIComponent(id)}/ban`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  unbanUser(id: string): Promise<AdminUserDetailResponse> {
    return request<AdminUserDetailResponse>(`/v1/platform/admin/users/${encodeURIComponent(id)}/unban`, {
      method: "POST",
    });
  },

  listReleases(status?: string): Promise<ReleaseDetail[]> {
    return request<ReleaseDetail[]>(`/v1/platform/admin/releases${buildQuery({ status })}`);
  },

  listReleasesPaginated(params: {
    status?: string;
    product_ids?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedReleasesResponse> {
    return request<PaginatedReleasesResponse>(`/v1/platform/admin/releases${buildQuery(params)}`);
  },

  getReleaseDetail(idOrVersion: string): Promise<ReleaseDetail> {
    return request<ReleaseDetail>(`/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}`);
  },

  updateReleaseChangelog(
    idOrVersion: string,
    payload: { changelog: string; released_at?: string },
  ): Promise<ReleaseDetail> {
    return request<ReleaseDetail>(
      `/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}/changelog`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    );
  },

  approveRelease(
    idOrVersion: string,
    payload: { note?: string; is_latest?: boolean },
  ): Promise<ReleaseDetail> {
    return request<ReleaseDetail>(`/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  rejectRelease(idOrVersion: string, payload: { note?: string }): Promise<ReleaseDetail> {
    return request<ReleaseDetail>(`/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}/reject`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  deleteRelease(idOrVersion: string): Promise<null> {
    return request<null>(`/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}`, {
      method: "DELETE",
    });
  },

  listFeedbacks(params: {
    status?: string;
    source?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<FeedbackListResponse> {
    return request<FeedbackListResponse>(`/v1/platform/admin/feedbacks${buildQuery(params)}`);
  },

  getFeedbackDetail(id: string): Promise<Feedback> {
    return request<Feedback>(`/v1/platform/admin/feedbacks/${encodeURIComponent(id)}`);
  },

  replyFeedback(
    id: string,
    payload: { message: string; status?: FeedbackStatus },
  ): Promise<{ message: FeedbackMessage; feedback: Feedback }> {
    return request<{ message: FeedbackMessage; feedback: Feedback }>(
      `/v1/platform/admin/feedbacks/${encodeURIComponent(id)}/reply`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
  },

  updateFeedbackStatus(id: string, status: FeedbackStatus): Promise<Feedback> {
    return request<Feedback>(`/v1/platform/admin/feedbacks/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },

  listPayments(amount?: number): Promise<AdminPaymentMethodItem[]> {
    return request<AdminPaymentMethodItem[]>(`/v1/platform/admin/payments${buildQuery({ amount })}`);
  },

  setActivePayments(codes: string[]): Promise<AdminPaymentMethodItem[]> {
    return request<AdminPaymentMethodItem[]>("/v1/platform/admin/payments/active", {
      method: "PUT",
      body: JSON.stringify({ codes }),
    });
  },

  savePaymentConfigs(methods: import("../types/admin").SavePaymentMethodConfigItem[]): Promise<AdminPaymentMethodItem[]> {
    return request<AdminPaymentMethodItem[]>("/v1/platform/admin/payments/configs", {
      method: "PUT",
      body: JSON.stringify({ methods }),
    });
  },

  listPaymentGroups(): Promise<import("../types/admin").PaymentGroup[]> {
    return request<import("../types/admin").PaymentGroup[]>("/v1/platform/admin/payment-groups");
  },

  createPaymentGroup(name: string, sort_order?: number): Promise<import("../types/admin").PaymentGroup> {
    return request<import("../types/admin").PaymentGroup>("/v1/platform/admin/payment-groups", {
      method: "POST",
      body: JSON.stringify({ name, sort_order: sort_order ?? 0 }),
    });
  },

  updatePaymentGroup(id: string, name: string, sort_order?: number): Promise<import("../types/admin").PaymentGroup> {
    return request<import("../types/admin").PaymentGroup>(`/v1/platform/admin/payment-groups/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ name, sort_order: sort_order ?? 0 }),
    });
  },

  deletePaymentGroup(id: string): Promise<void> {
    return request<void>(`/v1/platform/admin/payment-groups/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  reorderPaymentGroups(group_ids: string[]): Promise<import("../types/admin").PaymentGroup[]> {
    return request<import("../types/admin").PaymentGroup[]>("/v1/platform/admin/payment-groups/reorder", {
      method: "PUT",
      body: JSON.stringify({ group_ids }),
    });
  },

  setGroupMinAmount(id: string, min_amount: number): Promise<void> {
    return request<void>(`/v1/platform/admin/payment-groups/${encodeURIComponent(id)}/min-amount`, {
      method: "PUT",
      body: JSON.stringify({ min_amount }),
    });
  },

  listDockerContainers(): Promise<DockerContainerInfo[]> {
    return request<DockerContainerInfo[]>("/v1/platform/admin/docker/containers");
  },

  getDockerContainerLogs(id: string, tail = 200): Promise<DockerLogsResponse> {
    return request<DockerLogsResponse>(
      `/v1/platform/admin/docker/containers/${encodeURIComponent(id)}/logs${buildQuery({ tail })}`,
    );
  },

  listVouchers(params: {
    page?: number;
    limit?: number;
    search?: string;
    is_active?: string;
    product_ids?: string;
  }): Promise<VoucherListResponse> {
    return request<VoucherListResponse>(`/v1/platform/admin/vouchers${buildQuery(params)}`);
  },

  getVoucher(id: string): Promise<Voucher> {
    return request<Voucher>(`/v1/platform/admin/vouchers/${encodeURIComponent(id)}`);
  },

  createVoucher(payload: CreateVoucherPayload): Promise<Voucher> {
    return request<Voucher>("/v1/platform/admin/vouchers", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateVoucher(id: string, payload: CreateVoucherPayload): Promise<Voucher> {
    return request<Voucher>(`/v1/platform/admin/vouchers/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteVoucher(id: string): Promise<void> {
    return request<void>(`/v1/platform/admin/vouchers/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  listPlans(): Promise<AdminPlan[]> {
    return request<AdminPlan[]>("/v1/platform/admin/plans");
  },

  createPlan(payload: AdminCreatePlanPayload): Promise<AdminPlan> {
    return request<AdminPlan>("/v1/platform/admin/plans", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updatePlan(id: string, payload: AdminUpdatePlanPayload): Promise<AdminPlan> {
    return request<AdminPlan>(`/v1/platform/admin/plans/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  updatePlanStatus(id: string, is_active: boolean): Promise<AdminPlan> {
    return request<AdminPlan>(`/v1/platform/admin/plans/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ is_active }),
    });
  },

  createPlanPricing(planId: string, payload: AdminCreatePlanPricingPayload): Promise<AdminPlanPricing> {
    return request<AdminPlanPricing>(`/v1/platform/admin/plans/${encodeURIComponent(planId)}/pricings`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updatePlanPricing(
    planId: string,
    pricingId: string,
    payload: AdminUpdatePlanPricingPayload,
  ): Promise<AdminPlanPricing> {
    return request<AdminPlanPricing>(
      `/v1/platform/admin/plans/${encodeURIComponent(planId)}/pricings/${encodeURIComponent(pricingId)}`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
  },

  updatePlanPricingStatus(planId: string, pricingId: string, is_active: boolean): Promise<AdminPlanPricing> {
    return request<AdminPlanPricing>(
      `/v1/platform/admin/plans/${encodeURIComponent(planId)}/pricings/${encodeURIComponent(pricingId)}/status`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      },
    );
  },

  deletePlanPricing(planId: string, pricingId: string): Promise<void> {
    return request<void>(
      `/v1/platform/admin/plans/${encodeURIComponent(planId)}/pricings/${encodeURIComponent(pricingId)}`,
      {
        method: "DELETE",
      },
    );
  },

  listInvoices(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    type?: string;
    product?: string;
    user_ids?: string[];
  }): Promise<AdminInvoiceListResponse> {
    const query = buildQuery({
      page: params.page,
      limit: params.limit,
      search: params.search,
      status: params.status,
      type: params.type,
      product: params.product,
      user_ids: params.user_ids && params.user_ids.length > 0 ? params.user_ids.join(",") : undefined,
    });
    return request<AdminInvoiceListResponse>(`/v1/platform/admin/invoices${query}`);
  },

  confirmInvoice(
    id: string,
    payload: { password: string; note?: string },
  ): Promise<AdminInvoiceSummary> {
    return request<AdminInvoiceSummary>(`/v1/platform/admin/invoices/${encodeURIComponent(id)}/confirm`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  listBlogPosts(params: {
    page?: number;
    limit?: number;
    status?: string;
    tag?: string;
    search?: string;
  } = {}): Promise<BlogPostListResponse> {
    const query = buildQuery({
      page: params.page,
      limit: params.limit,
      status: params.status,
      tag: params.tag,
      search: params.search,
    });
    return request<BlogPostListResponse>(`/v1/platform/admin/blog${query}`);
  },

  getBlogPost(id: string): Promise<BlogPost> {
    return request<BlogPost>(`/v1/platform/admin/blog/${encodeURIComponent(id)}`);
  },

  createBlogPost(payload: SaveBlogPostPayload): Promise<BlogPost> {
    return request<BlogPost>("/v1/platform/admin/blog", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateBlogPost(id: string, payload: SaveBlogPostPayload): Promise<BlogPost> {
    return request<BlogPost>(`/v1/platform/admin/blog/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteBlogPost(id: string): Promise<void> {
    return request<void>(`/v1/platform/admin/blog/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  uploadBlogMedia(file: File): Promise<BlogUploadResponse> {
    const formData = new FormData();
    formData.append("file", file);
    return request<BlogUploadResponse>("/v1/platform/admin/blog/media", {
      method: "POST",
      body: formData,
    });
  },

  listProducts(): Promise<AdminProduct[]> {
    return request<AdminProduct[]>("/v1/platform/admin/products");
  },

  listProductsPaginated(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }): Promise<ProductListResponse> {
    return request<ProductListResponse>(`/v1/platform/admin/products${buildQuery(params)}`);
  },

  getProduct(code: string): Promise<AdminProduct> {
    return request<AdminProduct>(`/v1/platform/admin/products/${encodeURIComponent(code)}`);
  },

  createProduct(payload: CreateProductPayload): Promise<AdminProduct> {
    return request<AdminProduct>("/v1/platform/admin/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateProduct(code: string, payload: UpdateProductPayload): Promise<AdminProduct> {
    return request<AdminProduct>(`/v1/platform/admin/products/${encodeURIComponent(code)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  updateProductStatus(code: string, payload: UpdateProductStatusPayload): Promise<AdminProduct> {
    return request<AdminProduct>(`/v1/platform/admin/products/${encodeURIComponent(code)}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteProduct(code: string): Promise<void> {
    return request<void>(`/v1/platform/admin/products/${encodeURIComponent(code)}`, {
      method: "DELETE",
    });
  },

  // Administrators & Roles (RBAC)
  listAdminPermissions(): Promise<string[]> {
    return request<string[]>("/v1/platform/admin/admin-permissions");
  },

  listAdminRoles(): Promise<AdminRole[]> {
    return request<AdminRole[]>("/v1/platform/admin/admin-roles");
  },

  createAdminRole(payload: CreateAdminRolePayload): Promise<AdminRole> {
    return request<AdminRole>("/v1/platform/admin/admin-roles", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateAdminRole(id: string, payload: UpdateAdminRolePayload): Promise<AdminRole> {
    return request<AdminRole>(`/v1/platform/admin/admin-roles/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteAdminRole(id: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/v1/platform/admin/admin-roles/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },

  listAdministrators(params: {
    page?: number;
    limit?: number;
    search?: string;
    role_id?: string;
    is_active?: string;
  }): Promise<AdminListResponse> {
    return request<AdminListResponse>(`/v1/platform/admin/administrators${buildQuery(params)}`);
  },

  createAdministrator(payload: CreateAdminPayload): Promise<AdminProfile> {
    return request<AdminProfile>("/v1/platform/admin/administrators", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateAdministrator(id: string, payload: UpdateAdminPayload): Promise<AdminProfile> {
    return request<AdminProfile>(`/v1/platform/admin/administrators/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteAdministrator(id: string): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/v1/platform/admin/administrators/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
  },
};

