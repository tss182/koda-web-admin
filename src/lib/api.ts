import type {
  AdminCreatePlanPayload,
  AdminDashboardResponse,
  AdminInvoiceListResponse,
  AdminInvoiceSummary,
  AdminLoginResponse,
  AdminPaymentMethodItem,
  AdminPlan,
  AdminProfile,
  AdminUpdatePlanPayload,
  AdminUserDetailResponse,
  AdminUserListResponse,
  ApiResponse,
  DockerContainerInfo,
  DockerLogsResponse,
  Feedback,
  FeedbackListResponse,
  FeedbackMessage,
  FeedbackStatus,
  ReleaseDetail,
  Voucher,
  VoucherListResponse,
  CreateVoucherPayload,
} from "../types/admin";

const API_BASE_URL =
  window.__ENV__?.API_BASE_URL ||
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  "/api";
const TOKEN_STORAGE_KEY = "koda_admin_token";
const REFRESH_TOKEN_STORAGE_KEY = "koda_admin_refresh_token";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getStoredRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function setStoredRefreshToken(token: string | null): void {
  if (token) {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  }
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
  const rt = getStoredRefreshToken();
  if (!rt) {
    return false;
  }
  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/v1/platform/admin/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (!res.ok) {
        return false;
      }
      const parsed = (await res.json()) as ApiResponse<AdminLoginResponse>;
      const data = parsed?.data;
      if (!data?.access_token || !data?.refresh_token) {
        return false;
      }
      setStoredToken(data.access_token);
      setStoredRefreshToken(data.refresh_token);
      return true;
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
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !skipAuth) {
    if (!isRetry && (await tryRefreshTokens())) {
      return request<T>(path, options, skipAuth, true);
    }
    setStoredToken(null);
    setStoredRefreshToken(null);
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
        body: JSON.stringify({ email, password }),
      },
      true,
    );
  },

  refreshToken(refresh_token: string): Promise<AdminLoginResponse> {
    return request<AdminLoginResponse>(
      "/v1/platform/admin/refresh",
      {
        method: "POST",
        body: JSON.stringify({ refresh_token }),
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

  getDashboard(start_date?: string, end_date?: string): Promise<AdminDashboardResponse> {
    return request<AdminDashboardResponse>(
      `/v1/platform/admin/dashboard${buildQuery({ start_date, end_date })}`,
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
    payload: { days: number; note: string },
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

  getReleaseDetail(idOrVersion: string): Promise<ReleaseDetail> {
    return request<ReleaseDetail>(`/v1/platform/admin/releases/${encodeURIComponent(idOrVersion)}`);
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
  }): Promise<VoucherListResponse> {
    return request<VoucherListResponse>(`/v1/platform/admin/vouchers${buildQuery(params)}`);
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
};

