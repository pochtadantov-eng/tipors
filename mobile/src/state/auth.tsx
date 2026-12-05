import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, getToken, setToken } from "../lib/api";
import type { User } from "../lib/types";

type AuthMode = "register" | "login" | "reset";

type AuthCtx = {
  user: User | null;
  ready: boolean;
  startEmailAuth: (
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) => Promise<{ needsCode: boolean }>;
  verifyEmailAuth: (
    email: string,
    code: string,
    password: string,
    mode: AuthMode,
  ) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        if (!token) {
          setReady(true);
          return;
        }
        const me = await api<User>("/api/me");
        setUser(me);
      } catch {
        await setToken(null);
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const startEmailAuth = useCallback(
    async (
      email: string,
      password: string,
      mode: AuthMode,
      displayName?: string,
    ) => {
      await api<{ ok: boolean }>("/api/auth/email/start", {
        method: "POST",
        body: JSON.stringify({ email, password, mode, displayName }),
      });
      return { needsCode: true };
    },
    [],
  );

  const verifyEmailAuth = useCallback(
    async (email: string, code: string, password: string, mode: AuthMode) => {
      const data = await api<{ token: string; user: User }>(
        "/api/auth/email/verify",
        {
          method: "POST",
          body: JSON.stringify({ email, code, password, mode }),
        },
      );
      await setToken(data.token);
      setUser(data.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api<{ ok: boolean }>("/api/auth/logout", { method: "POST" });
    } catch {
      /* still clear local session */
    }
    await setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, startEmailAuth, verifyEmailAuth, logout }),
    [user, ready, startEmailAuth, verifyEmailAuth, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}
