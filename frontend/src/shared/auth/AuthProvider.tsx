import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  api,
  setAccessToken,
  setRefreshHandler,
  setUnauthorizedHandler,
} from "../api/client";
import { AuthUser, LoginResponse } from "./auth.types";
import { shouldClearSessionAfterRefreshError } from "./sessionErrors";
import { SYSTEM_ROLE_PLATFORM_ADMIN } from "./permissions";

/**
 * /api/auth/me polling aralığı (ms). Kullanıcının rol/permission değişiklikleri
 * bu aralıkta arayüze yansır.
 */
export const ME_POLL_INTERVAL_MS = 10000;

const REFRESH_TOKEN_STORAGE_KEY = "smp.refreshToken";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAdmin: boolean;
  permissions: string[];
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<boolean>;
  refreshCurrentUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredRefreshToken(): string | null {
  try {
    return window.localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // storage erişilemezse token yalnız memory'de yaşar
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const refreshTokenRef = useRef<string | null>(readStoredRefreshToken());
  const userRef = useRef<AuthUser | null>(null);
  userRef.current = user;

  const clearSession = useCallback(() => {
    setAccessToken(null);
    refreshTokenRef.current = null;
    storeRefreshToken(null);
    setUser(null);
  }, []);

  const applyLoginResponse = useCallback((data: LoginResponse) => {
    setAccessToken(data.accessToken);
    refreshTokenRef.current = data.refreshToken;
    storeRefreshToken(data.refreshToken);
    setUser(data.user);
  }, []);

  /**
   * Refresh token rotation: başarısız olursa session temizlenir.
   */
  const refreshSession = useCallback(async (): Promise<boolean> => {
    const refreshToken = refreshTokenRef.current;
    if (!refreshToken) return false;
    try {
      const result = await api.post<LoginResponse>(
        "/auth/refresh",
        { refreshToken },
        true
      );
      applyLoginResponse(result.data);
      return true;
    } catch (err) {
      if (shouldClearSessionAfterRefreshError(err)) {
        clearSession();
      }
      return false;
    }
  }, [applyLoginResponse, clearSession]);

  const refreshCurrentUser = useCallback(async (): Promise<void> => {
    if (!userRef.current) return;
    try {
      const result = await api.get<{ user: AuthUser }>("/auth/me");
      setUser((previous) => {
        if (!previous) return previous;
        const next = result.data.user;
        // Gereksiz render'ı önlemek için içerik karşılaştırılır.
        if (JSON.stringify(previous) === JSON.stringify(next)) return previous;
        return next;
      });
    } catch {
      // 401 durumu client.ts içindeki unauthorized handler ile yönetilir.
    }
  }, []);

  const login = useCallback(
    async (username: string, password: string): Promise<void> => {
      const result = await api.post<LoginResponse>(
        "/auth/login",
        { username, password },
        true
      );
      applyLoginResponse(result.data);
    },
    [applyLoginResponse]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await api.post("/auth/logout");
    } catch {
      // logout idempotenttir; hata olsa da local session temizlenir
    }
    clearSession();
  }, [clearSession]);

  // API client entegrasyonu
  useEffect(() => {
    setRefreshHandler(refreshSession);
    setUnauthorizedHandler(clearSession);
    return () => {
      setRefreshHandler(null);
      setUnauthorizedHandler(null);
    };
  }, [refreshSession, clearSession]);

  // İlk açılışta refresh token ile sessiz oturum açma denemesi
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refreshSession();
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Polling: yetki değişikliklerinin kısa sürede yansıması
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      void refreshCurrentUser();
    }, ME_POLL_INTERVAL_MS);

    const onFocus = () => void refreshCurrentUser();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshCurrentUser();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user?.id, refreshCurrentUser]);

  const permissions = user?.permissions ?? [];

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user != null,
      isLoading,
      isAdmin: user?.roles.includes(SYSTEM_ROLE_PLATFORM_ADMIN) ?? false,
      permissions,
      login,
      logout,
      refreshSession,
      refreshCurrentUser,
      hasPermission: (permission: string) => permissions.includes(permission),
      hasAnyPermission: (codes: string[]) => codes.some((c) => permissions.includes(c)),
      hasAllPermissions: (codes: string[]) => codes.every((c) => permissions.includes(c)),
    }),
    [user, isLoading, login, logout, refreshSession, refreshCurrentUser, permissions.join(",")]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth, AuthProvider içinde kullanılmalıdır.");
  }
  return context;
}
