"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { ru } from "date-fns/locale";
import {
  ChevronRight,
  Clock3,
  Heart,
  LogOut,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Me = {
  id: string;
  displayName: string;
  email: string | null;
  phone?: string | null;
};

type Conversation = {
  id: string;
  kind: string;
  title: string | null;
  last_body: string | null;
  last_at: string | null;
};

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_name: string;
};

const TOKEN_KEY = "pulse_web_token";

const ERROR_TEXT: Record<string, string> = {
  invalid_credentials: "Неверный пароль.",
  invalid_body: "Проверьте email и пароль.",
  rate_limited: "Слишком много попыток. Попробуйте через минуту.",
  member_consent_required: "Нельзя добавить участников без их подтверждения.",
  email_taken: "Этот email уже занят. Переключись на «Вход».",
  sms_unavailable: "SMS не настроено. Пока регистрируйся через email.",
  otp_locked: "Слишком много попыток. Запроси новый код.",
  otp_expired: "Код истёк. Запроси новый.",
  otp_invalid: "Неверный код из письма.",
  email_code_required: "Нужно подтверждение кодом с почты.",
  email_send_failed: "Не удалось отправить код на почту. Попробуй позже.",
  email_unavailable: "Почтовая отправка не настроена. Добавь Resend в Secrets.",
};

function mapError(code: string): string {
  return ERROR_TEXT[code] ?? code;
}

function formatListTime(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return format(d, "h:mm a");
  if (isYesterday(d)) return "Yesterday";
  return format(d, "d MMM", { locale: ru });
}

function formatMsgTime(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return format(d, "HH:mm");
  return format(d, "d MMM, HH:mm", { locale: ru });
}

function authHeaders(token: string | null, json = false) {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (json) headers.set("content-type", "application/json");
  return headers;
}

async function readError(res: Response, fallback: string) {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ? mapError(data.error) : fallback;
  } catch {
    return fallback;
  }
}

function avatarTone(seed: string) {
  const tones = [
    "from-[#c9b6ff] to-[#9fd9ff]",
    "from-[#ffc2d4] to-[#d7c0ff]",
    "from-[#b8f0dc] to-[#c9b6ff]",
    "from-[#ffe0a8] to-[#ffc2d4]",
    "from-[#b7e3ff] to-[#b8f0dc]",
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h + seed.charCodeAt(i) * 17) % tones.length;
  return tones[h]!;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

type AuthMode = "register" | "login";
type AuthStep = "credentials" | "code";

function AuthCard({
  busy,
  error,
  onStart,
  onVerify,
  onBack,
}: {
  busy: boolean;
  error: string | null;
  onStart: (
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) => Promise<void>;
  onVerify: (email: string, code: string, mode: AuthMode) => Promise<void>;
  onBack: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>("register");
  const [step, setStep] = useState<AuthStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");

  const canSubmitCredentials =
    email.includes("@") &&
    password.length >= (mode === "register" ? 8 : 1) &&
    !busy;

  const canSubmitCode = code.trim().length >= 4 && !busy;

  return (
    <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-md items-center px-6 py-10">
      <div className="pulse-silk" aria-hidden />
      <div className="glass-panel w-full rounded-[32px] p-6">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] bg-[linear-gradient(145deg,#c4b0ff,#ffb8d2,#9ee7c8)] text-2xl text-white shadow-lg shadow-purple-200/50">
            ❤
          </div>
          <h1 className="font-[family-name:var(--font-display)] text-5xl text-[#5b3f9a]">
            Pulse
          </h1>
          <p className="mt-2 text-base text-[#6f6587]">
            {step === "credentials"
              ? "Email + пароль, затем код из письма"
              : `Код отправлен на ${email}`}
          </p>
        </div>

        {step === "credentials" ? (
          <>
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-white/35 p-1">
              <button
                type="button"
                onClick={() => setMode("register")}
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  mode === "register"
                    ? "bg-white text-[#5b3f9a] shadow-sm"
                    : "text-[#6f6587]",
                )}
              >
                Регистрация
              </button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  mode === "login"
                    ? "bg-white text-[#5b3f9a] shadow-sm"
                    : "text-[#6f6587]",
                )}
              >
                Вход
              </button>
            </div>

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void onStart(email, password, mode, displayName || undefined).then(
                  () => setStep("code"),
                );
              }}
            >
              {mode === "register" ? (
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-[#5f5677]">
                    Имя
                  </span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Как тебя показывать в чатах"
                    maxLength={80}
                    className="w-full rounded-2xl border border-white/60 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
                  />
                </label>
              ) : null}

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#5f5677]">
                  Email
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-2xl border border-white/60 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-[#5f5677]">
                  {mode === "register" ? "Придумай пароль" : "Пароль"}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register" ? "Минимум 8 символов" : "Пароль"
                  }
                  autoComplete={
                    mode === "register" ? "new-password" : "current-password"
                  }
                  className="w-full rounded-2xl border border-white/60 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
                />
              </label>

              {error ? <p className="text-sm text-[#c4475a]">{error}</p> : null}

              <button
                type="submit"
                disabled={!canSubmitCredentials}
                className="w-full rounded-full bg-[linear-gradient(90deg,#b9a0ff,#8ee6c4)] px-5 py-3.5 font-[family-name:var(--font-display)] text-2xl text-white disabled:opacity-50"
              >
                {busy ? "Отправляем код…" : "Получить код →"}
              </button>
            </form>
          </>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void onVerify(email, code, mode);
            }}
          >
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-[#5f5677]">
                Код из письма
              </span>
              <input
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 8))
                }
                placeholder="6 цифр"
                inputMode="numeric"
                autoComplete="one-time-code"
                className="w-full rounded-2xl border border-white/60 bg-white/70 px-4 py-3 text-center text-2xl tracking-[0.35em] text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
              />
            </label>

            {error ? <p className="text-sm text-[#c4475a]">{error}</p> : null}

            <button
              type="submit"
              disabled={!canSubmitCode}
              className="w-full rounded-full bg-[linear-gradient(90deg,#b9a0ff,#8ee6c4)] px-5 py-3.5 font-[family-name:var(--font-display)] text-2xl text-white disabled:opacity-50"
            >
              {busy ? "Проверяем…" : "Подтвердить →"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("credentials");
                setCode("");
                onBack();
              }}
              className="w-full text-sm font-medium text-[#7a5bbf]"
            >
              ← Назад
            </button>
          </form>
        )}

        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-white/45 px-4 py-3 text-sm text-[#5f5677]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7a5bbf]" />
          <p>
            При регистрации и при каждом входе на почту приходит код. Без кода
            сессия не выдаётся.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ChatApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [mobilePane, setMobilePane] = useState<"list" | "chat">("list");
  const [status, setStatus] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<string | null>(null);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const title = (c.title || "").toLowerCase();
      const body = (c.last_body || "").toLowerCase();
      return title.includes(q) || body.includes(q);
    });
  }, [conversations, query]);

  const loadConversations = useCallback(async (sessionToken: string) => {
    const res = await fetch("/api/conversations", {
      cache: "no-store",
      headers: authHeaders(sessionToken),
    });
    if (!res.ok)
      throw new Error(await readError(res, "Не удалось загрузить чаты"));
    const data = (await res.json()) as { conversations: Conversation[] };
    setConversations(data.conversations);
    setActiveId((prev) => prev ?? data.conversations[0]?.id ?? null);
  }, []);

  const loadMe = useCallback(async (sessionToken: string) => {
    const meRes = await fetch("/api/me", {
      cache: "no-store",
      headers: authHeaders(sessionToken),
    });
    if (!meRes.ok) {
      throw new Error(await readError(meRes, "Сессия не найдена"));
    }
    return (await meRes.json()) as Me;
  }, []);

  useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem(TOKEN_KEY)
        : null;
    queueMicrotask(() => {
      if (!saved) {
        setReady(true);
        setStatus("error");
        return;
      }
      setToken(saved);
    });
  }, []);

  useEffect(() => {
    if (token === null) {
      if (ready) {
        queueMicrotask(() => {
          setStatus("error");
        });
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const meJson = await loadMe(token);
        if (cancelled) return;
        setMe(meJson);
        await loadConversations(token);
        if (!cancelled) {
          setStatus("live");
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setMe(null);
          setToken(null);
          window.localStorage.removeItem(TOKEN_KEY);
          setStatus("error");
          setError(e instanceof Error ? e.message : "Ошибка загрузки");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadConversations, loadMe, ready, token]);

  useEffect(() => {
    if (!activeId || !token) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;
    cursorRef.current = null;
    queueMicrotask(() => {
      setMessages([]);
    });

    const pull = async () => {
      const after = cursorRef.current
        ? `?after=${encodeURIComponent(cursorRef.current)}`
        : "";
      const res = await fetch(
        `/api/conversations/${activeId}/messages${after}`,
        {
          cache: "no-store",
          headers: authHeaders(token),
        },
      );
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { messages: Message[] };
      if (cancelled) return;
      setMessages((prev) => {
        if (!cursorRef.current) return data.messages;
        const seen = new Set(prev.map((m) => m.id));
        const next = [...prev];
        for (const m of data.messages) {
          if (!seen.has(m.id)) next.push(m);
        }
        return next;
      });
      if (data.messages.length) {
        cursorRef.current =
          data.messages.at(-1)?.created_at ?? cursorRef.current;
        void loadConversations(token);
      }
    };

    void pull();
    timer = setInterval(() => {
      void pull();
    }, 2000);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [activeId, loadConversations, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  async function onAuthStart(
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) {
    setAuthBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/email/start", {
        method: "POST",
        headers: authHeaders(null, true),
        body: JSON.stringify({ email, password, mode, displayName }),
      });
      if (!res.ok) throw new Error(await readError(res, "Не удалось отправить код"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка авторизации");
      throw e;
    } finally {
      setAuthBusy(false);
    }
  }

  async function onAuthVerify(email: string, code: string, mode: AuthMode) {
    setAuthBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/email/verify", {
        method: "POST",
        headers: authHeaders(null, true),
        body: JSON.stringify({ email, code, mode }),
      });
      if (!res.ok) throw new Error(await readError(res, "Неверный код"));
      const data = (await res.json()) as { token: string; user: Me };
      window.localStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setMe(data.user);
      setStatus("live");
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка авторизации");
    } finally {
      setAuthBusy(false);
    }
  }

  async function onLogout() {
    if (token) {
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: authHeaders(token),
        });
      } catch {
        /* local cleanup */
      }
    }
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setMe(null);
    setConversations([]);
    setMessages([]);
    setActiveId(null);
    setStatus("error");
    setError(null);
  }

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending || !token) return;
    setSending(true);
    const body = draft.trim();
    setDraft("");
    try {
      const res = await fetch(`/api/conversations/${activeId}/messages`, {
        method: "POST",
        headers: authHeaders(token, true),
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error(await readError(res, "Не отправилось"));
      const data = (await res.json()) as { message: Message };
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id)
          ? prev
          : [...prev, data.message],
      );
      cursorRef.current = data.message.created_at;
      await loadConversations(token);
    } catch (e) {
      setDraft(body);
      setError(e instanceof Error ? e.message : "Сообщение не отправлено");
    } finally {
      setSending(false);
    }
  }

  async function createChat() {
    if (!token) return;
    const title = window.prompt("Название чата", "Новый чат");
    if (!title?.trim()) return;
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: authHeaders(token, true),
      body: JSON.stringify({ title: title.trim() }),
    });
    if (!res.ok) {
      setError(await readError(res, "Не удалось создать чат"));
      return;
    }
    const data = (await res.json()) as { id: string };
    await loadConversations(token);
    setActiveId(data.id);
    setMobilePane("chat");
  }

  if (!ready || status === "loading") {
    return (
      <div className="relative grid min-h-screen place-items-center text-[#6f6587]">
        <div className="pulse-silk" aria-hidden />
        <p className="relative z-10">Подключаем сессию…</p>
      </div>
    );
  }

  if (!me) {
    return (
      <AuthCard
        busy={authBusy}
        error={error}
        onStart={onAuthStart}
        onVerify={onAuthVerify}
        onBack={() => setError(null)}
      />
    );
  }

  return (
    <div className="relative h-dvh overflow-hidden">
      <div className="pulse-silk" aria-hidden />

      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col md:flex-row md:gap-4 md:p-5">
        {/* Chat list */}
        <section
          className={cn(
            "flex min-h-0 flex-1 flex-col px-4 pb-28 pt-4 md:max-w-md md:rounded-[32px] md:border md:border-white/40 md:bg-white/25 md:pb-5 md:backdrop-blur-xl",
            mobilePane === "chat" ? "hidden md:flex" : "flex",
          )}
        >
          <header className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[linear-gradient(145deg,#c4b0ff,#ffb8d2)] text-sm text-white shadow-md shadow-purple-200/40">
                ❤
              </div>
              <span className="font-[family-name:var(--font-display)] text-xl text-[#5b3f9a]">
                Pulse
              </span>
            </div>
            <h1 className="absolute left-1/2 -translate-x-1/2 text-2xl font-semibold text-[#2a2150]">
              Chats
            </h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-full p-2 text-[#6f6587] hover:bg-white/40"
                aria-label="Search focus"
                onClick={() =>
                  document.getElementById("pulse-search")?.focus()
                }
              >
                <Search className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="relative h-9 w-9 overflow-hidden rounded-full bg-[linear-gradient(145deg,#c9b6ff,#9ee7c8)] text-xs font-semibold text-white"
                title="Выйти"
              >
                {initials(me.displayName)}
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#4ade80]" />
              </button>
            </div>
          </header>

          <label className="glass-panel mb-4 flex items-center gap-3 rounded-full px-4 py-3">
            <Search className="h-4 w-4 text-[#8a819e]" />
            <input
              id="pulse-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats"
              className="w-full bg-transparent text-[#2a2150] outline-none placeholder:text-[#9a92ae]"
            />
          </label>

          <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-2">
            {filtered.length === 0 ? (
              <li className="glass-panel rounded-3xl px-4 py-6 text-center text-sm text-[#6f6587]">
                Чатов пока нет — нажми +
              </li>
            ) : (
              filtered.map((c) => {
                const title = c.title || "Без названия";
                const selected = c.id === activeId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(c.id);
                        setMobilePane("chat");
                      }}
                      className={cn(
                        "glass-panel flex w-full items-center gap-3 rounded-[28px] px-3.5 py-3.5 text-left transition",
                        selected && "ring-2 ring-[#b9a0ff]/70",
                      )}
                    >
                      <div
                        className={cn(
                          "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-semibold text-white",
                          avatarTone(title),
                        )}
                      >
                        {initials(title)}
                        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-[#4ade80]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="truncate font-semibold text-[#2a2150]">
                            {title}
                          </p>
                          {c.last_at ? (
                            <span className="shrink-0 text-[11px] text-[#8a819e]">
                              {formatListTime(c.last_at)}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-sm text-[#6f6587]">
                          {c.last_body || "Нет сообщений"}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#b0a8c2]" />
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </section>

        {/* Conversation */}
        <main
          className={cn(
            "min-h-0 flex-1 flex-col md:flex md:rounded-[32px] md:border md:border-white/40 md:bg-white/20 md:backdrop-blur-xl",
            mobilePane === "list" ? "hidden md:flex" : "flex",
          )}
        >
          <header className="flex items-center gap-3 border-b border-white/30 px-4 py-3">
            <button
              type="button"
              className="rounded-full p-2 text-[#6f6587] hover:bg-white/40 md:hidden"
              onClick={() => setMobilePane("list")}
            >
              ←
            </button>
            <div
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br text-sm font-semibold text-white",
                avatarTone(active?.title || me.displayName),
              )}
            >
              {initials(active?.title || "Chat")}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold text-[#2a2150]">
                {active?.title || "Выбери чат"}
              </h2>
              <p className="text-xs text-[#8a819e]">
                {me.displayName}
                {me.email ? ` · ${me.email}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="hidden rounded-full p-2 text-[#6f6587] hover:bg-white/40 md:inline-flex"
              title="Выйти"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {!activeId ? (
              <p className="text-center text-[#6f6587]">
                Слева выбери или создай чат.
              </p>
            ) : messages.length === 0 ? (
              <p className="text-center text-[#6f6587]">
                Пока тихо — напиши первое сообщение.
              </p>
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === me.id;
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex",
                      mine ? "justify-end" : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[85%] rounded-[22px] px-3.5 py-2.5 shadow-sm",
                        mine
                          ? "bg-[linear-gradient(135deg,#c4b0ff,#9ee7c8)] text-[#2a2150]"
                          : "glass-panel text-[#2a2150]",
                      )}
                    >
                      {!mine ? (
                        <p className="mb-0.5 text-xs font-medium text-[#7a5bbf]">
                          {m.sender_name}
                        </p>
                      ) : null}
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
                        {m.body}
                      </p>
                      <p className="mt-1 text-right text-[10px] text-[#6f6587]">
                        {formatMsgTime(m.created_at)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {error ? (
            <p className="px-4 text-sm text-[#c4475a]" role="alert">
              {error}
            </p>
          ) : null}

          <form
            onSubmit={(e) => void onSend(e)}
            className="flex gap-2 border-t border-white/30 p-3"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                activeId ? "Написать сообщение…" : "Сначала выбери чат"
              }
              disabled={!activeId || sending}
              maxLength={4000}
              className="glass-panel min-w-0 flex-1 rounded-full px-4 py-3 text-[#2a2150] outline-none placeholder:text-[#9a92ae]"
            />
            <button
              type="submit"
              disabled={!activeId || sending || !draft.trim()}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[linear-gradient(135deg,#b9a0ff,#8ee6c4)] text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </main>
      </div>

      {/* Bottom dock — mobile */}
      <nav className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 md:hidden">
        <div className="glass-panel pointer-events-auto flex w-full max-w-md items-center gap-1 rounded-full px-3 py-2">
          <button
            type="button"
            onClick={() => setMobilePane("list")}
            className="flex flex-1 flex-col items-center gap-0.5 py-1 text-[#8b6cf0]"
          >
            <MessageCircle className="h-5 w-5 fill-current" />
            <span className="text-[10px] font-medium">Chats</span>
            <span className="h-1 w-1 rounded-full bg-[#8b6cf0]" />
          </button>
          <button
            type="button"
            className="flex flex-1 flex-col items-center gap-0.5 py-1 text-[#8a819e]"
            disabled
          >
            <Users className="h-5 w-5" />
            <span className="text-[10px]">Contacts</span>
          </button>
          <button
            type="button"
            className="flex flex-1 flex-col items-center gap-0.5 py-1 text-[#8a819e]"
            disabled
          >
            <Heart className="h-5 w-5" />
            <span className="text-[10px]">Moments</span>
          </button>
          <button
            type="button"
            className="flex flex-1 flex-col items-center gap-0.5 py-1 text-[#8a819e]"
            disabled
          >
            <Clock3 className="h-5 w-5" />
            <span className="text-[10px]">Stories</span>
          </button>
          <button
            type="button"
            onClick={() => void createChat()}
            className="ml-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c4b0ff,#9ee7c8,#ffb8d2)] text-white shadow-lg shadow-purple-200/50"
            aria-label="Новый чат"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>
      </nav>

      {/* Desktop new chat FAB */}
      <button
        type="button"
        onClick={() => void createChat()}
        className="absolute bottom-8 right-8 z-20 hidden h-14 w-14 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c4b0ff,#9ee7c8,#ffb8d2)] text-white shadow-xl shadow-purple-200/50 md:inline-flex"
        aria-label="Новый чат"
      >
        <Plus className="h-7 w-7" />
      </button>
    </div>
  );
}
