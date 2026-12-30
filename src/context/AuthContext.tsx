import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { adminApi, setUnauthorizedHandler } from "../lib/api";
import type { AdminProfile } from "../types/admin";

interface AuthContextValue {
  admin: AdminProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setAdmin: (admin: AdminProfile | null) => void;
  refreshProfile: () => Promise<void>;
  hasPermission: (permission?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const logout = useCallback(() => {
    void adminApi.logout().catch(() => {});
    setAdmin(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await adminApi.getMe();
      setAdmin(profile);
    } catch {
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAdmin(null);
    });
    void refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await adminApi.login(email, password);
    setAdmin(res.admin);
  }, []);

  const hasPermission = useCallback(
    (permission?: string) => {
      if (!permission) return true;
      if (!admin || !admin.is_active) return false;
      const req = permission.trim().toLowerCase();
      const reqModule = req.includes(".") ? req.split(".")[0] : req;
      const perms = (admin.permissions ?? []).map((p) => p.trim().toLowerCase());
      if (perms.includes("*") || perms.includes(req) || perms.includes(reqModule) || perms.includes(`${reqModule}.*`)) {
        return true;
      }
      // If checking a bare module key (for sidebar visibility), allow if any action in that module is granted
      if (!req.includes(".") && perms.some((p) => p.startsWith(`${req}.`))) {
        return true;
      }
      // Fallback for legacy superadmin profile before RBAC migration runs
      if (perms.length === 0 && admin.role?.toLowerCase() === "superadmin") return true;
      return false;
    },
    [admin],
  );

  return (
    <AuthContext.Provider
      value={{ admin, loading, login, logout, setAdmin, refreshProfile, hasPermission }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
