export interface ApiResponse<T> {
  request_id: string;
  msg: string;
  data: T;
}

export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  role_id?: string | null;
  role_name?: string;
  permissions?: string[];
  is_active: boolean;
  last_login_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminRole {
  id: string;
  name: string;
  slug: string;
  description: string;
  permissions: string[];
  is_system: boolean;
  admin_count: number;
  created_at: string;
  updated_at: string;
}

export interface AdminListResponse {
  items: AdminProfile[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface CreateAdminRolePayload {
  name: string;
  slug?: string;
  description?: string;
  permissions: string[];
}

export interface UpdateAdminRolePayload {
  name?: string;
  description?: string;
  permissions?: string[];
}

export interface CreateAdminPayload {
  name: string;
  email: string;
  password: string;
  role_id: string;
  is_active?: boolean;
}

export interface UpdateAdminPayload {
  name?: string;
  email?: string;
  password?: string;
  role_id?: string;
  is_active?: boolean;
}

export interface AdminLoginResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  admin: AdminProfile;
}

export interface DashboardSummary {
  total_users: number;
  pro_users: number;
  free_users: number;
  total_workspaces?: number;
  online_visitors: number;
  today_visitors: number;
  online_desktop: number;
  today_desktop: number;
  total_downloads: number;
}

export interface DashboardDailyPoint {
  date: string;
  count: number;
  revenue?: number;
}

export interface AdminDashboardResponse {
  start_date: string;
  end_date: string;
  summary: DashboardSummary;
  registrations: DashboardDailyPoint[];
  upgrades: DashboardDailyPoint[];
  renewals: DashboardDailyPoint[];
  visitors: DashboardDailyPoint[];
  desktop_active: DashboardDailyPoint[];
  downloads: DashboardDailyPoint[];
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  email_verified: boolean;
  status: string;
  banned_until?: string;
  ban_reason?: string;
  plan: string;
  current_period_start?: string;
  subscription_end_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminBanUserPayload {
  ban_type: "temporary" | "permanent";
  duration_days: number;
  reason: string;
  approved: boolean;
}

export interface AdminUserListResponse {
  users: AdminUserSummary[];
  total: number;
  page: number;
  limit: number;
}

export interface Workspace {
  id: string;
  name: string;
  type?: "free" | "pro" | string;
  seats?: number;
  current_period_start?: string;
  subscription_end_at?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface Invoice {
  id: string;
  user_id: string;
  workspace_id?: string;
  plan_id?: string;
  product?: string;
  type: string;
  seats: number;
  price: number;
  total_amount: number;
  period_start?: string;
  period_end?: string;
  status: string;
  payment_method?: string;
  note?: string;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export interface UserSubscription {
  id: string;
  user_id: string;
  product: string;
  plan: string;
  current_period_start?: string;
  subscription_end_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminUserDetailResponse {
  user: AdminUserSummary;
  subscriptions?: UserSubscription[];
  workspace_count?: number;
  workspaces: Workspace[];
  invoices: Invoice[];
}

export type ReleasePlatform = "windows" | "macos" | "linux";
export type ReleaseStatus = "pending" | "approved" | "rejected";

export interface AppReleaseDownload {
  id: string;
  release_id: string;
  platform: ReleasePlatform;
  arch: string;
  package_type: string;
  file_name: string;
  download_url: string;
  file_size_bytes: number;
  checksum_sha256: string;
  download_count: number;
  created_at: string;
}

export interface AppReleaseHistory {
  id: string;
  release_id: string;
  from_status: string;
  to_status: string;
  action: string;
  actor_id?: string;
  actor_name: string;
  actor_email?: string;
  note: string;
  created_at: string;
}

export interface ReleaseDetail {
  id: string;
  product_id?: string;
  product?: string;
  version: string;
  title: string;
  changelog: string;
  is_latest: boolean;
  status: ReleaseStatus | string;
  released_at: string;
  platforms: Partial<Record<ReleasePlatform, AppReleaseDownload[]>>;
  histories?: AppReleaseHistory[];
}

export interface PaginatedReleasesResponse {
  items: ReleaseDetail[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export type FeedbackStatus = "pending" | "done";
export type FeedbackSource = "app" | "web";

export interface FeedbackMessage {
  id: string;
  feedback_id: string;
  sender_type: "user" | "admin" | string;
  sender_id: string;
  sender_name: string;
  message: string;
  created_at: string;
}

export interface Feedback {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  source?: FeedbackSource | string;
  product?: string;
  topic?: string;
  contact_name?: string;
  contact_email?: string;
  subject: string;
  status: FeedbackStatus | string;
  os: string;
  os_version: string;
  linux_distro?: string;
  hardware_info: string;
  app_version: string;
  last_message?: string;
  message_count: number;
  created_at: string;
  updated_at: string;
  messages?: FeedbackMessage[];
}

export interface FeedbackListResponse {
  feedbacks: Feedback[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PaymentGroup {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface AdminPaymentMethodItem {
  provider?: string;
  payment_method: string;
  payment_name: string;
  payment_image: string;
  total_fee: string;
  is_active: boolean;
  min_amount: number;
  sort_order: number;
  group_id?: string | null;
  group_name?: string;
}

export interface SavePaymentMethodConfigItem {
  code: string;
  provider?: string;
  name: string;
  is_enabled: boolean;
  min_amount: number;
  sort_order: number;
  group_id?: string | null;
}

export interface DockerContainerInfo {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  created: number;
}

export interface DockerLogsResponse {
  container_id: string;
  tail: number;
  logs: string;
}

export interface AdminPlanPricing {
  id: string;
  plan_id: string;
  billing_period: string;
  duration_days: number;
  original_price_per_seat: number;
  discounted_price_per_seat: number;
  discount_percentage: number;
  currency: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface AdminPlan {
  id: string;
  product_id?: string | null;
  name: string;
  type: string;
  min_seats: number;
  max_seats: number;
  included_seats: number;
  features: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  pricings: AdminPlanPricing[];
}

export interface AdminCreatePlanPayload {
  id?: string;
  product_id?: string | null;
  name: string;
  type: string;
  min_seats: number;
  max_seats: number;
  included_seats: number;
  features: string[];
  is_active?: boolean;
  sort_order: number;
}

export interface AdminUpdatePlanPayload {
  product_id?: string | null;
  name?: string;
  type?: string;
  min_seats?: number;
  max_seats?: number;
  included_seats?: number;
  features?: string[];
  is_active?: boolean;
  sort_order?: number;
}

export interface AdminCreatePlanPricingPayload {
  id?: string;
  billing_period: string;
  duration_days: number;
  original_price_per_seat: number;
  discounted_price_per_seat?: number;
  discount_percentage?: number;
  currency?: string;
  is_active?: boolean;
  sort_order: number;
}

export interface AdminUpdatePlanPricingPayload {
  billing_period?: string;
  duration_days?: number;
  original_price_per_seat?: number;
  discounted_price_per_seat?: number;
  discount_percentage?: number;
  currency?: string;
  is_active?: boolean;
  sort_order?: number;
}

export type VoucherDiscountType = "percentage" | "fixed" | "free_trial";

export interface VoucherPlanSummary {
  id: string;
  product?: string;
  name: string;
  type: string;
}

export interface VoucherProductSummary {
  code: string;
  name: string;
}

export interface VoucherPricingSummary {
  id: string;
  plan_id: string;
  plan_name: string;
  product?: string;
  billing_period: string;
  duration_days: number;
  discounted_price_per_seat: number;
  currency: string;
}

export interface VoucherUserSummary {
  id: string;
  name: string;
  email: string;
}

export interface VoucherRedemptionSummary {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  invoice_id: string;
  product: string;
  plan_id: string;
  plan_name: string;
  discount_amount: number;
  total_amount: number;
  invoice_status: string;
  created_at: string;
}

export interface Voucher {
  id: string;
  code: string;
  description: string;
  discount_type: VoucherDiscountType;
  discount_value: number;
  trial_days: number;
  max_used_per_user: number;
  quota: number;
  used_count: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
  plan_ids: string[];
  plans?: VoucherPlanSummary[];
  product_codes?: string[];
  products?: VoucherProductSummary[];
  pricing_ids?: string[];
  pricings?: VoucherPricingSummary[];
  user_ids: string[];
  users?: VoucherUserSummary[];
  redemptions?: VoucherRedemptionSummary[];
  created_at: string;
  updated_at: string;
}

export interface VoucherListResponse {
  vouchers: Voucher[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateVoucherPayload {
  code: string;
  description: string;
  discount_type: VoucherDiscountType;
  discount_value: number;
  trial_days: number;
  max_used_per_user: number;
  quota: number;
  start_date: string;
  end_date: string;
  is_active: boolean;
  plan_ids: string[];
  product_codes?: string[];
  pricing_ids?: string[];
  user_ids: string[];
}

export interface PlanOption {
  id: string;
  name: string;
  type: string;
  discounted_price_per_seat: number;
  billing_period: string;
  currency: string;
}

export interface AdminInvoiceSummary {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  workspace_id: string;
  workspace_name: string;
  plan_id: string;
  plan_pricing_id?: string;
  billing_period?: string;
  product: string;
  products?: string[];
  type: string;
  seats: number;
  price: number;
  total_amount: number;
  voucher_code: string;
  discount_amount: number;
  period_start?: string;
  period_end?: string;
  status: string;
  payment_method: string;
  note: string;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminInvoiceListResponse {
  invoices: AdminInvoiceSummary[];
  total: number;
  page: number;
  limit: number;
}

export type BlogPostStatus = "draft" | "published";

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url: string;
  tags: string[];
  status: BlogPostStatus;
  author_id: string;
  author_name: string;
  published_at?: string;
  created_at: string;
  updated_at: string;
}

export interface BlogPostListResponse {
  posts: BlogPost[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface SaveBlogPostPayload {
  title: string;
  slug?: string;
  excerpt?: string;
  content: string;
  cover_image_url?: string;
  tags: string[];
  status: BlogPostStatus;
}

export interface BlogUploadResponse {
  id: string;
  url: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
}

export type ProductStatus = "active" | "beta" | "coming_soon" | "inactive";

export interface AdminProduct {
  id?: string;
  code: string;
  slug: string;
  name: string;
  description: string;
  path: string;
  status: ProductStatus;
  is_hidden: boolean;
  aliases: string[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProductStats {
  total: number;
  visible: number;
  hidden: number;
  inactive: number;
}

export interface ProductListResponse {
  items: AdminProduct[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
  stats: ProductStats;
}

export interface CreateProductPayload {
  code: string;
  slug: string;
  name: string;
  description?: string;
  path?: string;
  status?: ProductStatus;
  is_hidden?: boolean;
  aliases?: string[];
  sort_order?: number;
}

export interface UpdateProductPayload {
  slug?: string;
  name?: string;
  description?: string;
  path?: string;
  status?: ProductStatus;
  is_hidden?: boolean;
  aliases?: string[];
  sort_order?: number;
}

export interface UpdateProductStatusPayload {
  status?: ProductStatus;
  is_hidden?: boolean;
}



