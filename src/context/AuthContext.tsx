import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  adminApi,
  getStoredRefreshToken,
  getStoredToken,
  setStoredRefreshToken,
  setStoredToken,
  setUnauthorizedHandler,
} from "../lib/api";
import type { AdminProfile } from "../types/admin";

interface AuthContextValue {
  admin: AdminProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setAdmin: (admin: AdminProfile | null) => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(getStoredToken() || getStoredRefreshToken()),
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setStoredRefreshToken(null);
    setAdmin(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    const rt = getStoredRefreshToken();
    if (!token && !rt) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    try {
      if (token) {
        const profile = await adminApi.getMe();
        setAdmin(profile);
      } else if (rt) {
        const res = await adminApi.refreshToken(rt);
        setStoredToken(res.access_token);
        setStoredRefreshToken(res.refresh_token);
        setAdmin(res.admin);
      }
    } catch {
      setStoredToken(null);
      setStoredRefreshToken(null);
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (getStoredToken() || getStoredRefreshToken()) {
      void refreshProfile();
    }
  }, [logout, refreshProfile]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await adminApi.login(email, password);
    setStoredToken(res.access_token);
    setStoredRefreshToken(res.refresh_token);
    setAdmin(res.admin);
  }, []);

  return (
    <AuthContext.Provider value={{ admin, loading, login, logout, setAdmin, refreshProfile }}>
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

