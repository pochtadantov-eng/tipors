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

type AuthMode = "register" | "login";

type AuthCtx = {
  user: User | null;
  ready: boolean;
  continueWithEmail: (
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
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

  const continueWithEmail = useCallback(
    async (
      email: string,
      password: string,
      mode: AuthMode,
      displayName?: string,
    ) => {
      const path =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const data = await api<{ token: string; user: User }>(path, {
        method: "POST",
        body: JSON.stringify(
          mode === "register"
            ? { email, password, displayName }
            : { email, password },
        ),
      });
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
    () => ({ user, ready, continueWithEmail, logout }),
    [user, ready, continueWithEmail, logout],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}
