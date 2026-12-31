import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import {
  LuCheck,
  LuChevronLeft,
  LuChevronRight,
  LuKeyRound,
  LuLoaderCircle,
  LuLock,
  LuPencil,
  LuPlus,
  LuRefreshCw,
  LuSearch,
  LuShield,
  LuShieldCheck,
  LuTrash2,
  LuUsers,
} from "react-icons/lu";
import { Badge, Button, Card, Input, Modal, Select, Textarea } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { adminApi, ApiError } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { AdminProfile, AdminRole } from "../types/admin";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

interface PermissionModuleDef {
  key: string;
  label: string;
  actions: Array<{ key: string; label: string }>;
}

const PERMISSION_MODULES: PermissionModuleDef[] = [
  { key: "dashboard", label: "Dashboard", actions: [{ key: "dashboard.view", label: "View" }] },
  {
    key: "users",
    label: "Users",
    actions: [
      { key: "users.view", label: "View" },
      { key: "users.grant_pro", label: "Grant Pro" },
      { key: "users.ban", label: "Ban / Unban" },
    ],
  },
  {
    key: "products",
    label: "Products",
    actions: [
      { key: "products.view", label: "View" },
      { key: "products.create", label: "Create" },
      { key: "products.update", label: "Update" },
      { key: "products.delete", label: "Delete" },
    ],
  },
  {
    key: "plans",
    label: "Plans",
    actions: [
      { key: "plans.view", label: "View" },
      { key: "plans.create", label: "Create" },
      { key: "plans.update", label: "Update" },
      { key: "plans.delete", label: "Delete" },
    ],
  },
  {
    key: "vouchers",
    label: "Vouchers",
    actions: [
      { key: "vouchers.view", label: "View" },
      { key: "vouchers.create", label: "Create" },
      { key: "vouchers.update", label: "Update" },
      { key: "vouchers.delete", label: "Delete" },
    ],
  },
  {
    key: "payments",
    label: "Payments",
    actions: [
      { key: "payments.view", label: "View" },
      { key: "payments.update", label: "Update" },
    ],
  },
  {
    key: "invoices",
    label: "Invoices",
    actions: [
      { key: "invoices.view", label: "View" },
      { key: "invoices.confirm", label: "Confirm" },
    ],
  },
  {
    key: "feedbacks",
    label: "Feedback",
    actions: [
      { key: "feedbacks.view", label: "View" },
      { key: "feedbacks.reply", label: "Reply" },
      { key: "feedbacks.status", label: "Status" },
    ],
  },
  {
    key: "releases",
    label: "Releases",
    actions: [
      { key: "releases.view", label: "View" },
      { key: "releases.update", label: "Edit" },
      { key: "releases.approve", label: "Approve" },
      { key: "releases.reject", label: "Reject" },
      { key: "releases.delete", label: "Delete" },
    ],
  },
  {
    key: "blog",
    label: "Blog",
    actions: [
      { key: "blog.view", label: "View" },
      { key: "blog.create", label: "Create" },
      { key: "blog.update", label: "Update" },
      { key: "blog.delete", label: "Delete" },
    ],
  },
  {
    key: "administrators",
    label: "Administrator",
    actions: [
      { key: "administrators.view", label: "View" },
      { key: "administrators.create", label: "Create" },
      { key: "administrators.update", label: "Update" },
      { key: "administrators.delete", label: "Delete" },
      { key: "administrators.roles", label: "Manage Roles" },
    ],
  },
  { key: "utils", label: "Utils & Logs", actions: [{ key: "utils.view", label: "View Logs" }] },
];

const ALL_ACTION_KEYS = PERMISSION_MODULES.flatMap((m) => m.actions.map((a) => a.key));

const PERMISSION_LABELS: Record<string, string> = Object.fromEntries(
  PERMISSION_MODULES.flatMap((m) => [
    [m.key, `${m.label} (All)`],
    ...m.actions.map((a) => [a.key, `${m.label}: ${a.label}`]),
  ]),
);

type Tab = "admins" | "roles";

export function AdministratorsPage() {
  const { admin: currentAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlTab = searchParams.get("tab") === "roles" ? "roles" : "admins";
  const urlSearch = searchParams.get("search") || "";
  const urlRole = searchParams.get("role") || "";
  const urlStatus = searchParams.get("status") || "";
  const urlPage = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const urlLimitRaw = parseInt(searchParams.get("limit") || "20", 10);
  const urlLimit = (PAGE_SIZE_OPTIONS as readonly number[]).includes(urlLimitRaw) ? urlLimitRaw : 20;

  const [activeTab, setActiveTabState] = useState<Tab>(urlTab);

  // Shared roles + permissions catalog
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [availablePerms, setAvailablePerms] = useState<string[]>(ALL_ACTION_KEYS);
  const [rolesLoading, setRolesLoading] = useState(true);

  // Admins list state (server-side filter + pagination)
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [adminsTotal, setAdminsTotal] = useState(0);
  const [adminsTotalPages, setAdminsTotalPages] = useState(1);
  const [page, setPageState] = useState(urlPage);
  const [pageSize, setPageSizeState] = useState<number>(urlLimit);
  const [searchInput, setSearchInput] = useState(urlSearch);
  const [search, setSearchState] = useState(urlSearch);
  const [roleFilter, setRoleFilterState] = useState(urlRole);
  const [statusFilter, setStatusFilterState] = useState(urlStatus);
  const [adminsLoading, setAdminsLoading] = useState(true);

  const syncUrl = useCallback(
    (next: {
      tab?: Tab;
      search?: string;
      role?: string;
      status?: string;
      page?: number;
      limit?: number;
    }) => {
      const t = next.tab ?? activeTab;
      const s = next.search ?? search;
      const r = next.role ?? roleFilter;
      const st = next.status ?? statusFilter;
      const p = next.page ?? page;
      const l = next.limit ?? pageSize;
      const params = new URLSearchParams();
      if (t !== "admins") params.set("tab", t);
      if (s) params.set("search", s);
      if (r) params.set("role", r);
      if (st) params.set("status", st);
      if (p > 1) params.set("page", String(p));
      if (l !== 20) params.set("limit", String(l));
      setSearchParams(params, { replace: true });
    },
    [activeTab, search, roleFilter, statusFilter, page, pageSize, setSearchParams],
  );

  const setActiveTab = (next: Tab) => {
    setActiveTabState(next);
    syncUrl({ tab: next });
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
  const setSearch = (next: string) => {
    setSearchState(next);
    setPageState(1);
    syncUrl({ search: next, page: 1 });
  };
  const setRoleFilter = (next: string) => {
    setRoleFilterState(next);
    setPageState(1);
    syncUrl({ role: next, page: 1 });
  };
  const setStatusFilter = (next: string) => {
    setStatusFilterState(next);
    setPageState(1);
    syncUrl({ status: next, page: 1 });
  };

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Admin modal state
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminProfile | null>(null);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminRoleId, setAdminRoleId] = useState("");
  const [adminIsActive, setAdminIsActive] = useState(true);
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminFormError, setAdminFormError] = useState<string | null>(null);

  // Role modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<AdminRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePerms, setRolePerms] = useState<string[]>([]);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);

  const loadRoles = useCallback(async () => {
    setRolesLoading(true);
    try {
      const [roleList, permList] = await Promise.all([
        adminApi.listAdminRoles(),
        adminApi.listAdminPermissions(),
      ]);
      setRoles(Array.isArray(roleList) ? roleList : []);
      setAvailablePerms(
        Array.isArray(permList) && permList.length > 0 ? permList : ALL_ACTION_KEYS,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load roles");
    } finally {
      setRolesLoading(false);
    }
  }, []);

  const loadAdmins = useCallback(async () => {
    setAdminsLoading(true);
    setError(null);
    try {
      const res = await adminApi.listAdministrators({
        page,
        limit: pageSize,
        search: search || undefined,
        role_id: roleFilter || undefined,
        is_active: statusFilter || undefined,
      });
      setAdmins(Array.isArray(res?.items) ? res.items : []);
      setAdminsTotal(res?.total ?? 0);
      setAdminsTotalPages(Math.max(1, res?.total_pages ?? 1));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load administrators");
    } finally {
      setAdminsLoading(false);
    }
  }, [page, pageSize, search, roleFilter, statusFilter]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  useEffect(() => {
    void loadAdmins();
  }, [loadAdmins]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  // Admin modal handlers
  const openCreateAdmin = () => {
    setEditingAdmin(null);
    setAdminName("");
    setAdminEmail("");
    setAdminPassword("");
    const defaultRole = roles.find((r) => r.slug === "admin") ?? roles[0];
    setAdminRoleId(defaultRole?.id ?? "");
    setAdminIsActive(true);
    setAdminFormError(null);
    setAdminModalOpen(true);
  };

  const openEditAdmin = (target: AdminProfile) => {
    setEditingAdmin(target);
    setAdminName(target.name);
    setAdminEmail(target.email);
    setAdminPassword("");
    setAdminRoleId(target.role_id || roles.find((r) => r.slug === target.role)?.id || "");
    setAdminIsActive(target.is_active);
    setAdminFormError(null);
    setAdminModalOpen(true);
  };

  const handleSaveAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setAdminFormError(null);
    setAdminSaving(true);
    try {
      if (editingAdmin) {
        await adminApi.updateAdministrator(editingAdmin.id, {
          name: adminName.trim(),
          email: adminEmail.trim(),
          role_id: adminRoleId || undefined,
          is_active: adminIsActive,
          password: adminPassword.trim() ? adminPassword.trim() : undefined,
        });
        setSuccess("Administrator updated successfully.");
      } else {
        await adminApi.createAdministrator({
          name: adminName.trim(),
          email: adminEmail.trim(),
          password: adminPassword,
          role_id: adminRoleId,
          is_active: adminIsActive,
        });
        setSuccess("Administrator created successfully.");
      }
      setAdminModalOpen(false);
      await Promise.all([loadAdmins(), loadRoles()]);
    } catch (err) {
      setAdminFormError(err instanceof ApiError ? err.message : "Failed to save administrator");
    } finally {
      setAdminSaving(false);
    }
  };

  const handleDeleteAdmin = async (target: AdminProfile) => {
    if (!window.confirm(`Delete administrator "${target.name}" (${target.email})?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await adminApi.deleteAdministrator(target.id);
      setSuccess("Administrator deleted.");
      await Promise.all([loadAdmins(), loadRoles()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete administrator");
    }
  };

  // Role modal handlers
  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName("");
    setRoleDesc("");
    setRolePerms(["dashboard.view"]);
    setRoleFormError(null);
    setRoleModalOpen(true);
  };

  const openEditRole = (role: AdminRole) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDesc(role.description || "");
    // Expand bare module wildcards (e.g. "releases") to their individual action keys for editing
    const expanded = new Set<string>();
    for (const p of role.permissions || []) {
      if (p === "*") {
        expanded.add("*");
      } else {
        const mod = PERMISSION_MODULES.find((m) => m.key === p || `${m.key}.*` === p);
        if (mod) {
          mod.actions.forEach((a) => expanded.add(a.key));
        } else {
          expanded.add(p);
        }
      }
    }
    setRolePerms(Array.from(expanded));
    setRoleFormError(null);
    setRoleModalOpen(true);
  };

  const toggleModuleAll = (mod: PermissionModuleDef) => {
    const keys = mod.actions.map((a) => a.key);
    const allChecked = keys.every((k) => rolePerms.includes(k));
    if (allChecked) {
      setRolePerms((prev) => prev.filter((p) => !keys.includes(p)));
    } else {
      setRolePerms((prev) => Array.from(new Set([...prev, ...keys])));
    }
  };

  const toggleRolePerm = (perm: string) => {
    setRolePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const handleSaveRole = async (e: FormEvent) => {
    e.preventDefault();
    setRoleFormError(null);
    setRoleSaving(true);
    try {
      const isSuperRole = editingRole?.slug === "superadmin";
      if (editingRole) {
        await adminApi.updateAdminRole(editingRole.id, {
          name: roleName.trim(),
          description: roleDesc.trim(),
          permissions: isSuperRole ? ["*"] : rolePerms,
        });
        setSuccess("Role updated successfully.");
      } else {
        await adminApi.createAdminRole({
          name: roleName.trim(),
          description: roleDesc.trim(),
          permissions: rolePerms,
        });
        setSuccess("Role created successfully.");
      }
      setRoleModalOpen(false);
      await Promise.all([loadRoles(), loadAdmins()]);
    } catch (err) {
      setRoleFormError(err instanceof ApiError ? err.message : "Failed to save role");
    } finally {
      setRoleSaving(false);
    }
  };

  const handleDeleteRole = async (role: AdminRole) => {
    if (!window.confirm(`Delete role "${role.name}"?`)) return;
    setError(null);
    setSuccess(null);
    try {
      await adminApi.deleteAdminRole(role.id);
      setSuccess("Role deleted.");
      await loadRoles();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete role");
    }
  };

  const isSuperRoleEditing = editingRole?.slug === "superadmin";
  const currentIsSuperAdmin =
    Boolean(currentAdmin?.permissions?.includes("*")) ||
    currentAdmin?.role?.toLowerCase() === "superadmin";

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Administrator</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage administrator accounts, roles, and server-enforced access permissions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="xs"
            onClick={() => void Promise.all([loadRoles(), loadAdmins()])}
            className="gap-1.5 px-2.5 py-1.5"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${adminsLoading || rolesLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {activeTab === "admins" ? (
            <Button variant="primary" size="xs" onClick={openCreateAdmin} className="gap-1.5 px-3 py-1.5">
              <LuPlus className="h-3.5 w-3.5" />
              Add Admin
            </Button>
          ) : (
            <Button variant="primary" size="xs" onClick={openCreateRole} className="gap-1.5 px-3 py-1.5">
              <LuPlus className="h-3.5 w-3.5" />
              Add Role
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setActiveTab("admins");
            setError(null);
            setSuccess(null);
          }}
          className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition ${
            activeTab === "admins"
              ? "border-primary text-primary dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <LuUsers className="h-3.5 w-3.5" />
          Admins ({adminsTotal})
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab("roles");
            setError(null);
            setSuccess(null);
          }}
          className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition ${
            activeTab === "roles"
              ? "border-primary text-primary dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <LuShieldCheck className="h-3.5 w-3.5" />
          Roles ({roles.length})
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
          {success}
        </div>
      )}

      {/* TAB: ADMINS */}
      {activeTab === "admins" && (
        <div className="space-y-3">
          {/* Server-side filter bar */}
          <Card padded={false} className="flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center">
            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <LuSearch className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                inputSize="sm"
                placeholder="Search name or email..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-8"
              />
            </form>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                selectSize="sm"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
              <Select
                selectSize="sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </Select>
            </div>
          </Card>

          <Card padded={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-micro font-medium uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-2">Admin</th>
                    <th className="whitespace-nowrap px-3 py-2">Role</th>
                    <th className="whitespace-nowrap px-3 py-2">Status</th>
                    <th className="whitespace-nowrap px-3 py-2">Last Login</th>
                    <th className="whitespace-nowrap px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {adminsLoading ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-slate-400">
                        <LuLoaderCircle className="mx-auto h-5 w-5 animate-spin text-primary" />
                      </td>
                    </tr>
                  ) : admins.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center text-slate-500 dark:text-slate-400">
                        No administrators found.
                      </td>
                    </tr>
                  ) : (
                    admins.map((item) => {
                      const isSelf = item.id === currentAdmin?.id;
                      const isSuper =
                        item.role === "superadmin" || Boolean(item.permissions?.includes("*"));
                      return (
                        <tr key={item.id} className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {item.name}
                              </span>
                              {isSelf && <Badge variant="blue">You</Badge>}
                            </div>
                            <p className="text-micro text-slate-500 dark:text-slate-400">{item.email}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <Badge variant={isSuper ? "indigo" : "slate"} className="whitespace-nowrap">
                              {item.role_name || item.role}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <Badge variant={item.is_active ? "emerald" : "rose"}>
                              {item.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-micro text-slate-500 dark:text-slate-400">
                            {item.last_login_at ? formatDateTime(item.last_login_at) : "Never"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditAdmin(item)}
                                title="Edit admin"
                                aria-label={`Edit ${item.name}`}
                                className="rounded-md border border-slate-200 p-1 text-slate-600 transition hover:bg-blue-50 hover:text-primary dark:border-slate-700 dark:text-slate-400 dark:hover:bg-blue-500/10"
                              >
                                <LuPencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || adminsTotal <= 1}
                                onClick={() => void handleDeleteAdmin(item)}
                                title={
                                  isSelf
                                    ? "Cannot delete your own account"
                                    : adminsTotal <= 1
                                      ? "Cannot delete the last remaining administrator"
                                      : "Delete admin"
                                }
                                aria-label={`Delete ${item.name}`}
                                className="rounded-md border border-rose-200 p-1 text-rose-600 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                              >
                                <LuTrash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {!adminsLoading && adminsTotal > 0 && (
            <Card
              padded={false}
              className="flex flex-col gap-2 px-3 py-2 text-xs text-slate-600 dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  Page {page} of {adminsTotalPages} ({adminsTotal.toLocaleString()} admins)
                </span>
                <div className="flex items-center gap-1.5">
                  <span>Rows:</span>
                  <Select
                    selectSize="sm"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="w-20 rounded-md py-1 text-xs"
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
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="gap-1 px-2.5"
                >
                  <LuChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= adminsTotalPages}
                  onClick={() => setPage((p) => Math.min(adminsTotalPages, p + 1))}
                  className="gap-1 px-2.5"
                >
                  Next
                  <LuChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TAB: ROLES */}
      {activeTab === "roles" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rolesLoading ? (
            <Card padded={false} className="flex items-center justify-center p-12 md:col-span-2 lg:col-span-3">
              <LuLoaderCircle className="h-5 w-5 animate-spin text-primary" />
            </Card>
          ) : (
            roles.map((role) => {
              const hasAll = role.permissions.includes("*");
              return (
                <Card key={role.id} padded={false} className="flex flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            hasAll
                              ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400"
                              : "bg-blue-50 text-primary dark:bg-blue-500/15 dark:text-blue-400"
                          }`}
                        >
                          {hasAll ? <LuShieldCheck className="h-4 w-4" /> : <LuShield className="h-4 w-4" />}
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {role.name}
                            </h3>
                            {role.is_system && <Badge variant="slate">System</Badge>}
                          </div>
                          <p className="font-mono text-nano text-slate-500 dark:text-slate-400">
                            {role.slug} · {role.admin_count} admin(s)
                          </p>
                        </div>
                      </div>
                    </div>

                    {role.description && (
                      <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                        {role.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-1">
                      {hasAll ? (
                        <Badge variant="indigo">All Permissions (*)</Badge>
                      ) : role.permissions.length === 0 ? (
                        <span className="text-micro italic text-slate-400">No permissions assigned</span>
                      ) : (
                        role.permissions.map((perm) => (
                          <span
                            key={perm}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-nano font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {PERMISSION_LABELS[perm] || perm}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => openEditRole(role)}
                      className="gap-1 px-2.5 py-1"
                    >
                      <LuPencil className="h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={role.is_system || role.admin_count > 0}
                      onClick={() => void handleDeleteRole(role)}
                      title={
                        role.is_system
                          ? "System roles cannot be deleted"
                          : role.admin_count > 0
                            ? "Reassign admins before deleting this role"
                            : "Delete role"
                      }
                      className="gap-1 border-rose-200 px-2.5 py-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-800/60 dark:text-rose-400 dark:hover:bg-rose-950/50"
                    >
                      <LuTrash2 className="h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Admin Create / Edit Modal */}
      <Modal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        title={editingAdmin ? `Edit Admin (${editingAdmin.email})` : "Add Administrator"}
        size="md"
      >
        <form onSubmit={(e) => void handleSaveAdmin(e)} className="space-y-4 p-5">
          {adminFormError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {adminFormError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Full Name
            </label>
            <Input
              required
              minLength={2}
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Jane Doe"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email Address
            </label>
            <Input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="jane@kodahq.cloud"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <LuKeyRound className="h-3.5 w-3.5 text-slate-400" />
              {editingAdmin ? "New Password (leave blank to keep current)" : "Password"}
            </label>
            <Input
              type="password"
              required={!editingAdmin}
              minLength={6}
              autoComplete="new-password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder={editingAdmin ? "••••••••" : "Minimum 6 characters"}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Role
            </label>
            <Select
              required
              value={adminRoleId}
              onChange={(e) => setAdminRoleId(e.target.value)}
              className="w-full"
            >
              {roles
                .filter((r) => currentIsSuperAdmin || r.slug !== "superadmin")
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </Select>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={adminIsActive}
              disabled={editingAdmin?.id === currentAdmin?.id}
              onChange={(e) => setAdminIsActive(e.target.checked)}
              className="rounded border-slate-300 text-primary dark:border-slate-600 dark:bg-slate-800"
            />
            Account active (can sign in to Admin Panel)
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={() => setAdminModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={adminSaving}>
              {adminSaving && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {editingAdmin ? "Save Changes" : "Create Admin"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Role Create / Edit Modal */}
      <Modal
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? `Edit Role (${editingRole.name})` : "Create Role"}
        size="2xl"
        className="w-full max-w-none sm:w-[60vw]"
      >
        <form onSubmit={(e) => void handleSaveRole(e)} className="space-y-4 p-5">
          {roleFormError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {roleFormError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Role Name
            </label>
            <Input
              required
              minLength={2}
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g. Support, Finance, Content Editor"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <Textarea
              rows={2}
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Optional description of what this role handles..."
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Module Permissions
              </label>
              {!isSuperRoleEditing && (
                <div className="flex items-center gap-2 text-micro">
                  <button
                    type="button"
                    onClick={() => setRolePerms([...availablePerms])}
                    className="font-medium text-primary hover:underline dark:text-blue-400"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">|</span>
                  <button
                    type="button"
                    onClick={() => setRolePerms([])}
                    className="font-medium text-slate-500 hover:underline dark:text-slate-400"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            {isSuperRoleEditing ? (
              <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300">
                <LuLock className="h-4 w-4 shrink-0" />
                Super Admin role is protected and always retains full unrestricted access (*).
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {PERMISSION_MODULES.map((mod) => {
                  const modKeys = mod.actions.map((a) => a.key);
                  const checkedCount = modKeys.filter((k) => rolePerms.includes(k)).length;
                  const allModChecked = checkedCount === modKeys.length;
                  return (
                    <div
                      key={mod.key}
                      className={`rounded-xl border p-3 transition ${
                        checkedCount > 0
                          ? "border-primary/50 bg-blue-50/40 dark:border-blue-500/50 dark:bg-blue-500/5"
                          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/60"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5 dark:border-slate-800">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {mod.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleModuleAll(mod)}
                          className="text-nano font-medium text-primary hover:underline dark:text-blue-400"
                        >
                          {allModChecked ? "None" : "All"} ({checkedCount}/{modKeys.length})
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {mod.actions.map((action) => {
                          const checked = rolePerms.includes(action.key);
                          return (
                            <button
                              key={action.key}
                              type="button"
                              onClick={() => toggleRolePerm(action.key)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-micro font-medium transition ${
                                checked
                                  ? "border-primary bg-primary text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                              }`}
                            >
                              {checked && <LuCheck className="h-3 w-3" />}
                              {action.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button type="button" variant="outline" size="sm" onClick={() => setRoleModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={roleSaving}>
              {roleSaving && <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />}
              {editingRole ? "Save Role" : "Create Role"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
