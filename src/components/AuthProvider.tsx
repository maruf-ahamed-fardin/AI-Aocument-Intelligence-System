"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, setAuthToken, type UserOut, type WorkspaceOut } from "@/lib/api";
import { clearApiCache } from "@/lib/useApi";

interface AuthContextValue {
  user: UserOut | null;
  workspace: WorkspaceOut | null;
  authEnforced: boolean;
  hasUsers: boolean;
  loading: boolean;
  canEdit: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { workspace_name: string; full_name: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  workspace: null,
  authEnforced: false,
  hasUsers: false,
  loading: true,
  canEdit: true,
  isAdmin: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
  refresh: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<UserOut | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceOut | null>(null);
  const [authEnforced, setAuthEnforced] = useState(false);
  const [hasUsers, setHasUsers] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const st = await api.authStatus();
      setAuthEnforced(st.auth_enforced);
      setHasUsers(st.has_users);
      setUser(st.user);
      setWorkspace(st.workspace);
    } catch {
      // Keep current state when backend is temporarily unreachable.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .authStatus()
      .then((st) => {
        if (!active) return;
        setAuthEnforced(st.auth_enforced);
        setHasUsers(st.has_users);
        setUser(st.user);
        setWorkspace(st.workspace);
      })
      .catch(() => {
        // Keep current state when backend is temporarily unreachable.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const isPublic = pathname === "/login" || pathname?.startsWith("/share/");
    if (!loading && authEnforced && !user && !isPublic) {
      router.replace("/login");
    }
  }, [loading, authEnforced, user, pathname, router]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setAuthToken(res.access_token);
    clearApiCache();
    setUser(res.user);
    setWorkspace(res.workspace);
    setAuthEnforced(true);
    setHasUsers(true);
  }, []);

  const register = useCallback(
    async (payload: { workspace_name: string; full_name: string; email: string; password: string }) => {
      const res = await api.register(payload);
      setAuthToken(res.access_token);
      clearApiCache();
      setUser(res.user);
      setWorkspace(res.workspace);
      setAuthEnforced(true);
      setHasUsers(true);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local state regardless of network failure.
    }
    setAuthToken(null);
    clearApiCache();
    setUser(null);
    setWorkspace(null);
    router.replace("/login");
  }, [router]);

  const canEdit = !user || user.role !== "viewer";
  const isAdmin = !user || user.role === "admin";

  return (
    <AuthContext.Provider
      value={{
        user,
        workspace,
        authEnforced,
        hasUsers,
        loading,
        canEdit,
        isAdmin,
        login,
        register,
        logout,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
