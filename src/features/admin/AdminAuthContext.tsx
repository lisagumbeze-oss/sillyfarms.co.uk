import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import {
  adminFetch,
  type AdminStatusResponse,
  type AdminUserProfile,
} from './adminApi.ts';

interface AdminAuthContextValue {
  status: AdminStatusResponse | null;
  user: AdminUserProfile | null;
  csrfToken: string | null;
  loading: boolean;
  refreshStatus: () => Promise<AdminStatusResponse>;
  login: (email: string, password: string) => Promise<void>;
  bootstrapSuperAdmin: (input: {
    bootstrapSecret: string;
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [user, setUser] = useState<AdminUserProfile | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshStatus = useCallback(async () => {
    const nextStatus = await adminFetch<AdminStatusResponse>('/api/admin/status');
    setStatus(nextStatus);
    return nextStatus;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const nextStatus = await adminFetch<AdminStatusResponse>('/api/admin/status');
        if (!active) return;
        setStatus(nextStatus);

        if (nextStatus.databaseConnected) {
          try {
            const me = await adminFetch<{
              user: AdminUserProfile;
              csrfToken: string;
            }>('/api/admin/auth/me');
            if (!active) return;
            setUser(me.user);
            setCsrfToken(me.csrfToken);
          } catch {
            if (!active) return;
            setUser(null);
            setCsrfToken(null);
          }
        }
      } catch {
        if (!active) return;
        setStatus(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await adminFetch<{
      user: AdminUserProfile;
      csrfToken: string;
    }>('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(result.user);
    setCsrfToken(result.csrfToken);
  }, []);

  const bootstrapSuperAdmin = useCallback(
    async (input: {
      bootstrapSecret: string;
      fullName: string;
      email: string;
      password: string;
    }) => {
      await adminFetch('/api/admin/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      await refreshStatus();
    },
    [refreshStatus]
  );

  const logout = useCallback(async () => {
    try {
      await adminFetch('/api/admin/auth/logout', {
        method: 'POST',
        csrfToken,
      });
    } finally {
      setUser(null);
      setCsrfToken(null);
    }
  }, [csrfToken]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      return user.permissions.includes(permission);
    },
    [user]
  );

  return (
    <AdminAuthContext.Provider
      value={{
        status,
        user,
        csrfToken,
        loading,
        refreshStatus,
        login,
        bootstrapSuperAdmin,
        logout,
        hasPermission,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return ctx;
}
