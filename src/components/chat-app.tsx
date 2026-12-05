"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, parseISO } from "date-fns";
import { ru } from "date-fns/locale";
import { MessageCirclePlus, Radio, Send, ShieldCheck } from "lucide-react";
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
  invalid_credentials: "Неверный пароль для этого номера.",
  password_required: "Для этого номера уже задан пароль. Введите его.",
  invalid_phone: "Номер телефона введён неверно.",
  invalid_body: "Проверьте телефон и пароль.",
  rate_limited: "Слишком много попыток. Попробуйте через минуту.",
  member_consent_required: "Нельзя добавить участников без их подтверждения.",
  phone_not_found: "Аккаунта с этим номером нет. Переключись на «Регистрация».",

  email_taken: "Этот email уже занят. Переключись на «Вход».",
  sms_unavailable: "SMS не настроено. Пока регистрируйся через email.",
  sms_send_failed: "Не удалось отправить SMS. Попробуй позже.",
  otp_invalid: "Неверный код из SMS.",
  otp_expired: "Код истёк. Запроси новый.",
  otp_locked: "Слишком много попыток. Запроси новый код.",
  use_otp_flow: "Нужна проверка SMS-кодом.",

  phone_taken: "Этот номер уже зарегистрирован. Переключись на «Вход».",
};

function mapError(code: string): string {
  return ERROR_TEXT[code] ?? code;
}

function formatTime(iso: string) {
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

type AuthMode = "register" | "login";

function AuthCard({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) => Promise<void>;
}) {
  const [mode, setMode] = useState<AuthMode>("register");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");

  const canSubmit =
    email.includes("@") &&
    password.length >= (mode === "register" ? 8 : 1) &&
    !busy;

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md items-center px-6 py-10">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-[-8%] top-[-10%] h-80 w-80 rounded-full bg-[#cab8ff]/45 blur-3xl" />
        <div className="absolute right-[-16%] top-[20%] h-96 w-96 rounded-full bg-[#aeead4]/45 blur-3xl" />
        <div className="absolute bottom-[-8%] left-[10%] h-72 w-72 rounded-full bg-[#d7c8ff]/30 blur-3xl" />
      </div>

      <div className="w-full rounded-[32px] border border-white/40 bg-white/45 p-6 shadow-[0_30px_80px_rgba(53,31,91,0.15)] backdrop-blur-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-[28px] border border-white/60 bg-white/35">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-[pulse_2s_ease-in-out_infinite] rounded-full bg-[#7f6aac]" />
              <span className="h-2.5 w-2.5 animate-[pulse_2s_ease-in-out_0.25s_infinite] rounded-full bg-[#9984c4]" />
              <span className="h-2.5 w-2.5 animate-[pulse_2s_ease-in-out_0.5s_infinite] rounded-full bg-[#7f6aac]" />
            </div>
          </div>
          <h1 className="font-[family-name:var(--font-display)] text-5xl text-[#5b3f9a]">
            Pulse
          </h1>
          <p className="mt-3 font-[family-name:var(--font-display)] text-2xl text-[#3d2f5c]">
            Welcome to Pulse
          </p>
          <p className="mt-2 text-base text-[#6f6587]">
            Временная веб-версия. Регистрация и вход по email.
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-white/40 p-1">
          <button
            type="button"
            onClick={() => setMode("register")}
            className={cn(
              "rounded-xl px-3 py-2.5 text-sm font-medium transition",
              mode === "register" ? "bg-white text-[#5b3f9a] shadow-sm" : "text-[#6f6587]",
            )}
          >
            Регистрация
          </button>
          <button
            type="button"
            onClick={() => setMode("login")}
            className={cn(
              "rounded-xl px-3 py-2.5 text-sm font-medium transition",
              mode === "login" ? "bg-white text-[#5b3f9a] shadow-sm" : "text-[#6f6587]",
            )}
          >
            Вход
          </button>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void onSubmit(email, password, mode, displayName || undefined);
          }}
        >
          {mode === "register" ? (
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-[#5f5677]">Имя</span>
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Как тебя показывать в чатах"
                maxLength={80}
                className="w-full rounded-2xl border border-white/55 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
              />
            </label>
          ) : null}

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#5f5677]">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full rounded-2xl border border-white/55 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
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
              placeholder={mode === "register" ? "Минимум 8 символов" : "Пароль"}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              className="w-full rounded-2xl border border-white/55 bg-white/70 px-4 py-3 text-[#2f2548] outline-none placeholder:text-[#847d99] focus:border-[#b39af7]"
            />
          </label>

          {error ? <p className="text-sm text-[#c4475a]">{error}</p> : null}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-full bg-[linear-gradient(90deg,#b9a0ff,#8ee6c4)] px-5 py-3.5 font-[family-name:var(--font-display)] text-2xl text-white disabled:opacity-50"
          >
            {busy
              ? "Подключаем…"
              : mode === "register"
                ? "Создать аккаунт →"
                : "Войти →"}
          </button>
        </form>

        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-white/45 px-4 py-3 text-sm text-[#5f5677]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#7a5bbf]" />
          <p>
            Регистрация по номеру через SMS включится после настройки Twilio.
            Сейчас создавай аккаунт по email — чаты уже работают.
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

  const loadConversations = useCallback(async (sessionToken: string) => {
    const res = await fetch("/api/conversations", {
      cache: "no-store",
      headers: authHeaders(sessionToken),
    });
    if (!res.ok) throw new Error(await readError(res, "Не удалось загрузить чаты"));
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
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(TOKEN_KEY) : null;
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
      const query = cursorRef.current ? `?after=${encodeURIComponent(cursorRef.current)}` : "";
      const res = await fetch(`/api/conversations/${activeId}/messages${query}`, {
        cache: "no-store",
        headers: authHeaders(token),
      });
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
        cursorRef.current = data.messages.at(-1)?.created_at ?? cursorRef.current;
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

  async function onAuth(
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) {
    setAuthBusy(true);
    setError(null);
    try {
      const path = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(path, {
        method: "POST",
        headers: authHeaders(null, true),
        body: JSON.stringify(
          mode === "register"
            ? { email, password, displayName }
            : { email, password },
        ),
      });
      if (!res.ok) throw new Error(await readError(res, "Не удалось войти"));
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
        // local cleanup still matters more than the network roundtrip.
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
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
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
  }

  if (!ready || status === "loading") {
    return (
      <div className="grid min-h-screen place-items-center text-[var(--muted)]">
        Подключаем сессию…
      </div>
    );
  }

  if (!me) {
    return <AuthCard busy={authBusy} error={error} onSubmit={onAuth} />;
  }

  return (
    <div className="mx-auto flex h-dvh max-w-6xl flex-col md:flex-row md:gap-0 md:p-4">
      <aside className="flex w-full shrink-0 flex-col border-[var(--line)] bg-[var(--bg-elevated)]/90 md:w-80 md:rounded-2xl md:border md:backdrop-blur">
        <header className="flex items-start justify-between gap-3 border-b border-[var(--line)] p-4">
          <div>
            <p className="text-xs tracking-[0.18em] text-[var(--accent)] uppercase">
              Messenger
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-2xl leading-none">
              Pulse
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              {me.displayName}
              {me.phone ? ` · ${me.phone}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void createChat()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-[var(--accent)] hover:bg-[var(--bg-soft)]"
              aria-label="Новый чат"
              title="Новый чат"
            >
              <MessageCirclePlus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void onLogout()}
              className="rounded-full border border-[var(--line)] px-3 py-2 text-sm text-[var(--muted)] hover:bg-[var(--bg-soft)]"
            >
              Выйти
            </button>
          </div>
        </header>

        <div className="flex items-center gap-2 px-4 py-2 text-xs text-[var(--muted)]">
          <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
          Live · браузерная версия
        </div>

        <ul className="flex-1 overflow-y-auto p-2">
          {conversations.length === 0 ? (
            <li className="p-4 text-sm text-[var(--muted)]">Чатов пока нет</li>
          ) : (
            conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={cn(
                    "w-full rounded-xl px-3 py-3 text-left transition",
                    activeId === c.id ? "bg-[var(--bg-soft)]" : "hover:bg-[var(--bg-soft)]/60",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{c.title || "Без названия"}</span>
                    {c.last_at ? (
                      <span className="shrink-0 text-[11px] text-[var(--muted)]">
                        {formatTime(c.last_at)}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[var(--muted)]">
                    {c.last_body || "Нет сообщений"}
                  </p>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      <main className="flex min-h-0 flex-1 flex-col border-[var(--line)] bg-[var(--bg)]/40 md:ml-3 md:rounded-2xl md:border md:backdrop-blur">
        <header className="border-b border-[var(--line)] px-4 py-3">
          <h2 className="font-[family-name:var(--font-display)] text-xl">
            {active?.title || "Выбери чат"}
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Временная web-версия для браузера
          </p>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {!activeId ? (
            <p className="text-[var(--muted)]">Слева выбери или создай чат.</p>
          ) : messages.length === 0 ? (
            <p className="text-[var(--muted)]">Пока тихо — напиши первое сообщение.</p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === me.id;
              return (
                <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm",
                      mine ? "bg-[var(--me)]" : "bg-[var(--them)]",
                    )}
                  >
                    {!mine ? (
                      <p className="mb-0.5 text-xs font-medium text-[var(--accent)]">
                        {m.sender_name}
                      </p>
                    ) : null}
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">
                      {m.body}
                    </p>
                    <p className="mt-1 text-right text-[10px] text-[var(--muted)]">
                      {formatTime(m.created_at)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {error ? (
          <p className="px-4 text-sm text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}

        <form onSubmit={(e) => void onSend(e)} className="flex gap-2 border-t border-[var(--line)] p-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={activeId ? "Написать сообщение…" : "Сначала выбери чат"}
            disabled={!activeId || sending}
            maxLength={4000}
            className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2.5 outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent-dim)]"
          />
          <button
            type="submit"
            disabled={!activeId || sending || !draft.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 font-medium text-[#062216] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Отправить</span>
          </button>
        </form>
      </main>
    </div>
  );
}
