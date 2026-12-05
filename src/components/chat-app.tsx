"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { ru } from "date-fns/locale";
import {
  Camera,
  ChevronRight,
  Clock3,
  Forward,
  Gift,
  Heart,
  ImageIcon,
  MessageCircle,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CallOverlay, type ActiveCall } from "@/components/call-overlay";

type Me = {
  id: string;
  displayName: string;
  username: string | null;
  email: string | null;
  phone?: string | null;
};

type PeopleHit = {
  id: string;
  displayName: string;
  username: string;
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
  account_not_found:
    "В базе сейчас нет этой почты. Нажми «Сброс» или «Регистрация» — код с почты восстановит доступ.",
  password_not_set:
    "Пароль для этой почты не задан. Нажми «Сброс» или «Регистрация» и подтверди код.",
  invalid_body: "Проверьте email и пароль (минимум 8 символов).",
  rate_limited: "Слишком много попыток. Попробуйте через минуту.",
  member_consent_required: "Нельзя добавить участников без их подтверждения.",
  email_taken: "Этот email уже занят. Переключись на «Вход» или сброс пароля.",
  sms_unavailable: "SMS не настроено. Пока регистрируйся через email.",
  otp_locked: "Слишком много попыток. Запроси новый код.",
  otp_expired: "Код истёк. Запроси новый.",
  otp_invalid: "Неверный код из письма.",
  email_code_required: "Нужно подтверждение кодом с почты.",
  email_send_failed: "Не удалось отправить код на почту. Попробуй позже.",
  email_domain_required:
    "Resend шлёт на любые почты только после подтверждения домена. Добавь домен в Resend и поставь EMAIL_FROM с этого домена.",
  email_unavailable:
    "Почта не настроена: без кода с email войти нельзя. Нужен Resend.",
  unauthorized: "Сессия истекла — войди снова по email и паролю.",
  forbidden: "Нет доступа к этому чату.",
  user_not_found: "Пользователь не найден в Pulse.",
  call_ended: "Звонок уже завершён.",
  username_taken: "Этот юзернейм уже занят.",
  invalid_username:
    "Юзернейм: 3–32 символа, латиница, цифры и _.",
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

const fetchOpts = { credentials: "include" as const, cache: "no-store" as const };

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

type AuthMode = "register" | "login" | "reset";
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
  ) => Promise<{ needsCode: boolean }>;
  onVerify: (
    email: string,
    code: string,
    password: string,
    mode: AuthMode,
  ) => Promise<void>;
  onBack: () => void;
}) {
  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState<AuthStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");

  const needsNewPassword = mode === "register" || mode === "reset";
  const canSubmitCredentials =
    email.includes("@") &&
    password.length >= (needsNewPassword ? 8 : 1) &&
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
              ? mode === "reset"
                ? "Новый пароль + код с почты"
                : "Email + пароль, затем код из письма"
              : `Код отправлен на ${email}`}
          </p>
        </div>

        {step === "credentials" ? (
          <>
            <div className="mb-5 grid grid-cols-3 gap-1 rounded-2xl bg-white/35 p-1">
              <button
                type="button"
                onClick={() => setMode("login")}
                className={cn(
                  "rounded-xl px-2 py-2.5 text-sm font-medium transition",
                  mode === "login"
                    ? "bg-white text-[#5b3f9a] shadow-sm"
                    : "text-[#6f6587]",
                )}
              >
                Вход
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={cn(
                  "rounded-xl px-2 py-2.5 text-sm font-medium transition",
                  mode === "register"
                    ? "bg-white text-[#5b3f9a] shadow-sm"
                    : "text-[#6f6587]",
                )}
              >
                Регистрация
              </button>
              <button
                type="button"
                onClick={() => setMode("reset")}
                className={cn(
                  "rounded-xl px-2 py-2.5 text-sm font-medium transition",
                  mode === "reset"
                    ? "bg-white text-[#5b3f9a] shadow-sm"
                    : "text-[#6f6587]",
                )}
              >
                Сброс
              </button>
            </div>

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void onStart(email, password, mode, displayName || undefined).then(
                  (result) => {
                    if (result.needsCode) setStep("code");
                  },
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
                  {mode === "reset"
                    ? "Новый пароль"
                    : mode === "register"
                      ? "Придумай пароль"
                      : "Пароль"}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    needsNewPassword ? "Минимум 8 символов" : "Пароль"
                  }
                  autoComplete={
                    needsNewPassword ? "new-password" : "current-password"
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
              void onVerify(email, code, password, mode);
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
            Без кода с почты сессия не выдаётся. Потом сайт узнаёт тебя до 2
            дней без активности — потом снова вход.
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
  const [people, setPeople] = useState<PeopleHit[]>([]);
  const [peopleBusy, setPeopleBusy] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "chat">("list");
  const [status, setStatus] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileSection, setProfileSection] = useState<
    "menu" | "profile" | "privacy" | "chats" | "gifts" | "settings"
  >("menu");
  const [usernameDraft, setUsernameDraft] = useState("");
  const [usernameBusy, setUsernameBusy] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [menuMsg, setMenuMsg] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [dialOpen, setDialOpen] = useState(false);
  const [dialEmail, setDialEmail] = useState("");
  const [dialBusy, setDialBusy] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [incomingCall, setIncomingCall] = useState<{
    id: string;
    peerName: string;
  } | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const isAiChat =
    active?.kind === "ai" ||
    active?.title === "ИИ-Pampik" ||
    active?.title === "ИИ-ассистент";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const title = (c.title || "").toLowerCase();
      const body = (c.last_body || "").toLowerCase();
      return title.includes(q) || body.includes(q);
    });
  }, [conversations, query]);

  // People search by username while typing in Поиск.
  useEffect(() => {
    if (!me || !token) {
      setPeople([]);
      return;
    }
    const q = query.trim().replace(/^@/, "");
    if (q.length < 1) {
      setPeople([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setPeopleBusy(true);
        try {
          const res = await fetch(
            `/api/users/search?q=${encodeURIComponent(q)}`,
            { ...fetchOpts, headers: authHeaders(token) },
          );
          if (!res.ok || cancelled) return;
          const data = (await res.json()) as { users: PeopleHit[] };
          if (!cancelled) setPeople(data.users);
        } catch {
          if (!cancelled) setPeople([]);
        } finally {
          if (!cancelled) setPeopleBusy(false);
        }
      })();
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, me, token]);

  const loadConversations = useCallback(async (sessionToken: string | null) => {
    const res = await fetch("/api/conversations", {
      ...fetchOpts,
      headers: authHeaders(sessionToken),
    });
    if (!res.ok)
      throw new Error(await readError(res, "Не удалось загрузить чаты"));
    const data = (await res.json()) as { conversations: Conversation[] };
    setConversations(data.conversations);
    setActiveId((prev) => prev ?? data.conversations[0]?.id ?? null);
  }, []);

  const loadMe = useCallback(async (sessionToken: string | null) => {
    const meRes = await fetch("/api/me", {
      ...fetchOpts,
      headers: authHeaders(sessionToken),
    });
    if (!meRes.ok) {
      throw new Error(await readError(meRes, "Сессия не найдена"));
    }
    return (await meRes.json()) as Me;
  }, []);

  // Restore session from cookie / localStorage on every visit (until 2-day idle).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved =
        typeof window !== "undefined"
          ? window.localStorage.getItem(TOKEN_KEY)
          : null;
      try {
        const meJson = await loadMe(saved);
        if (cancelled) return;
        setToken(saved);
        setMe(meJson);
        await loadConversations(saved);
        if (!cancelled) {
          setStatus("live");
          setError(null);
        }
      } catch {
        if (!cancelled) {
          window.localStorage.removeItem(TOKEN_KEY);
          setToken(null);
          setMe(null);
          setStatus("error");
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadConversations, loadMe]);

  useEffect(() => {
    if (!activeId || !me) return;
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
          ...fetchOpts,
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
  }, [activeId, loadConversations, me, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  // Poll for incoming calls while logged in.
  useEffect(() => {
    if (!me) return;
    let cancelled = false;
    const pull = async () => {
      try {
        const res = await fetch("/api/calls", {
          ...fetchOpts,
          headers: authHeaders(token),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          incoming: Array<{
            id: string;
            caller_name?: string;
            status: string;
          }>;
        };
        const first = data.incoming[0];
        if (first && !activeCall) {
          setIncomingCall({
            id: first.id,
            peerName: first.caller_name || "Пользователь",
          });
        } else if (!first && !activeCall) {
          setIncomingCall(null);
        }
      } catch {
        /* ignore */
      }
    };
    void pull();
    const timer = setInterval(() => void pull(), 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [me, token, activeCall]);

  async function startCallToEmail(email: string) {
    setDialBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        ...fetchOpts,
        headers: authHeaders(token, true),
        body: JSON.stringify({ calleeEmail: email.trim() }),
      });
      if (!res.ok) throw new Error(await readError(res, "Не удалось позвонить"));
      const data = (await res.json()) as {
        call: {
          id: string;
          peerName: string;
          role: "caller" | "callee";
          status: string;
        };
      };
      setActiveCall({
        id: data.call.id,
        peerName: data.call.peerName,
        role: "caller",
        status: "ringing",
      });
      setDialOpen(false);
      setDialEmail("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка звонка");
    } finally {
      setDialBusy(false);
    }
  }

  async function acceptIncoming() {
    if (!incomingCall) return;
    const id = incomingCall.id;
    const peerName = incomingCall.peerName;
    const res = await fetch(`/api/calls/${id}`, {
      method: "PATCH",
      ...fetchOpts,
      headers: authHeaders(token, true),
      body: JSON.stringify({ action: "accept" }),
    });
    if (!res.ok) {
      setError(await readError(res, "Не удалось ответить"));
      return;
    }
    setIncomingCall(null);
    setActiveCall({ id, peerName, role: "callee", status: "active" });
  }

  async function rejectIncoming() {
    if (!incomingCall) return;
    await fetch(`/api/calls/${incomingCall.id}`, {
      method: "PATCH",
      ...fetchOpts,
      headers: authHeaders(token, true),
      body: JSON.stringify({ action: "reject" }),
    });
    setIncomingCall(null);
  }

  async function hangupCall() {
    if (!activeCall) return;
    await fetch(`/api/calls/${activeCall.id}`, {
      method: "PATCH",
      ...fetchOpts,
      headers: authHeaders(token, true),
      body: JSON.stringify({ action: "hangup" }),
    });
    setActiveCall(null);
  }

  async function onAuthStart(
    email: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ): Promise<{ needsCode: boolean }> {
    setAuthBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/email/start", {
        method: "POST",
        ...fetchOpts,
        headers: authHeaders(null, true),
        body: JSON.stringify({ email, password, mode, displayName }),
      });
      if (!res.ok) throw new Error(await readError(res, "Не удалось отправить код"));
      return { needsCode: true };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка авторизации");
      throw e;
    } finally {
      setAuthBusy(false);
    }
  }

  async function onAuthVerify(
    email: string,
    code: string,
    password: string,
    mode: AuthMode,
  ) {
    setAuthBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/email/verify", {
        method: "POST",
        ...fetchOpts,
        headers: authHeaders(null, true),
        body: JSON.stringify({ email, code, password, mode }),
      });
      if (!res.ok) throw new Error(await readError(res, "Неверный код"));
      const data = (await res.json()) as { token: string; user: Me };
      window.localStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setMe(data.user);
      await loadConversations(data.token);
      setStatus("live");
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка авторизации");
    } finally {
      setAuthBusy(false);
    }
  }

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending || !me) return;
    setSending(true);
    let body = draft.trim();
    if (replyTo) {
      body = `↩ ${replyTo.body.slice(0, 80)}\n${body}`;
    }
    if (editingId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === editingId ? { ...m, body } : m)),
      );
      setEditingId(null);
      setReplyTo(null);
      setDraft("");
      setSending(false);
      return;
    }
    setDraft("");
    setReplyTo(null);
    try {
      let authToken = token;
      let res = await fetch(`/api/conversations/${activeId}/messages`, {
        method: "POST",
        ...fetchOpts,
        headers: authHeaders(authToken, true),
        body: JSON.stringify({ body }),
      });
      // Stale localStorage Bearer: drop it and retry with cookie session.
      if (res.status === 401 && authToken) {
        window.localStorage.removeItem(TOKEN_KEY);
        setToken(null);
        authToken = null;
        res = await fetch(`/api/conversations/${activeId}/messages`, {
          method: "POST",
          ...fetchOpts,
          headers: authHeaders(null, true),
          body: JSON.stringify({ body }),
        });
      }
      if (!res.ok) throw new Error(await readError(res, "Не отправилось"));
      const data = (await res.json()) as { message: Message };
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id)
          ? prev
          : [...prev, data.message],
      );
      cursorRef.current = data.message.created_at;
      await loadConversations(authToken);
    } catch (e) {
      setDraft(body);
      setError(e instanceof Error ? e.message : "Сообщение не отправлено");
    } finally {
      setSending(false);
    }
  }

  async function createChat() {
    if (!me) return;
    const title = window.prompt("Название чата", "Новый чат");
    if (!title?.trim()) return;
    const res = await fetch("/api/conversations", {
      method: "POST",
      ...fetchOpts,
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

  async function openDmWith(peer: PeopleHit) {
    const res = await fetch("/api/conversations", {
      method: "POST",
      ...fetchOpts,
      headers: authHeaders(token, true),
      body: JSON.stringify({ peerId: peer.id }),
    });
    if (!res.ok) {
      setError(await readError(res, "Не удалось открыть чат"));
      return;
    }
    const data = (await res.json()) as { id: string };
    setQuery("");
    setPeople([]);
    await loadConversations(token);
    setActiveId(data.id);
    setMobilePane("chat");
  }

  async function saveUsername() {
    if (!me || !usernameDraft.trim()) return;
    setUsernameBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        ...fetchOpts,
        headers: authHeaders(token, true),
        body: JSON.stringify({ username: usernameDraft.trim() }),
      });
      if (!res.ok) {
        throw new Error(await readError(res, "Не удалось сохранить юзернейм"));
      }
      const data = (await res.json()) as Me;
      setMe(data);
      setUsernameDraft(data.username || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка юзернейма");
    } finally {
      setUsernameBusy(false);
    }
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
                onClick={() => {
                  setProfileSection("menu");
                  setUsernameDraft(me.username || "");
                  setProfileOpen(true);
                }}
                className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[linear-gradient(145deg,#c9b6ff,#9ee7c8)] text-xs font-semibold text-white"
                title="Профиль"
                aria-label="Профиль"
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
              placeholder="Поиск чатов и @юзернейм"
              className="w-full bg-transparent text-[#2a2150] outline-none placeholder:text-[#9a92ae]"
            />
          </label>

          <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto pb-2">
            {people.length > 0 || (peopleBusy && query.trim()) ? (
              <li className="space-y-2">
                <p className="px-1 text-xs font-medium uppercase tracking-wide text-[#8a819e]">
                  Люди
                </p>
                {peopleBusy && people.length === 0 ? (
                  <div className="glass-panel rounded-3xl px-4 py-3 text-sm text-[#6f6587]">
                    Ищем…
                  </div>
                ) : null}
                {people.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void openDmWith(p)}
                    className="glass-panel flex w-full items-center gap-3 rounded-[28px] px-3.5 py-3.5 text-left transition hover:ring-2 hover:ring-[#b9a0ff]/50"
                  >
                    <div
                      className={cn(
                        "relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-semibold text-white",
                        avatarTone(p.username),
                      )}
                    >
                      {initials(p.displayName || p.username)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[#2a2150]">
                        {p.displayName}
                      </p>
                      <p className="truncate text-sm text-[#7a5bbf]">
                        @{p.username}
                      </p>
                    </div>
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#b0a8c2]" />
                  </button>
                ))}
              </li>
            ) : null}
            {filtered.length === 0 && people.length === 0 && !peopleBusy ? (
              <li className="glass-panel rounded-3xl px-4 py-6 text-center text-sm text-[#6f6587]">
                {query.trim()
                  ? "Никого не нашли — проверь юзернейм"
                  : "Чатов пока нет — нажми +"}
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
                            {c.kind === "ai" ||
                            title === "ИИ-ассистент" ||
                            title === "ИИ-Pampik"
                              ? "ИИ-Pampik"
                              : title}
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
            <button
              type="button"
              onClick={() => {
                setProfileSection("menu");
                setUsernameDraft(me.username || "");
                setProfileOpen(true);
              }}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br text-sm font-semibold text-white",
                avatarTone(isAiChat ? "ИИ-Pampik" : active?.title || me.displayName),
              )}
              aria-label="Открыть профиль"
            >
              {initials(isAiChat ? "ИИ" : active?.title || "Chat")}
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold text-[#2a2150]">
                {isAiChat ? "ИИ-Pampik" : active?.title || "Выбери чат"}
              </h2>
              <p className="text-xs text-[#8a819e]">
                {isAiChat ? "ИИ-ассистент" : "Чат"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDialOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/55 text-[#3dcf8e]"
              title="Позвонить"
              aria-label="Позвонить"
            >
              <Phone className="h-5 w-5" />
            </button>
          </header>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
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
                const reaction = reactions[m.id];
                return (
                  <div
                    key={m.id}
                    className={cn(
                      "flex",
                      mine ? "justify-end" : "justify-start",
                    )}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setMenuMsg(m);
                      }}
                      onTouchStart={() => {
                        longPressTimer.current = setTimeout(() => {
                          setMenuMsg(m);
                        }, 480);
                      }}
                      onTouchEnd={() => {
                        if (longPressTimer.current) {
                          clearTimeout(longPressTimer.current);
                          longPressTimer.current = null;
                        }
                      }}
                      onTouchMove={() => {
                        if (longPressTimer.current) {
                          clearTimeout(longPressTimer.current);
                          longPressTimer.current = null;
                        }
                      }}
                      className={cn(
                        "max-w-[88%] select-none rounded-2xl px-3.5 py-2.5 shadow-sm",
                        mine
                          ? "bg-[linear-gradient(135deg,#c4b0ff,#9ee7c8)] text-[#2a2150]"
                          : "glass-panel text-[#2a2150]",
                      )}
                    >
                      {!mine ? (
                        <p className="mb-1 text-xs font-medium text-[#7a5bbf]">
                          {isAiChat ? "ИИ-ассистент" : m.sender_name}
                        </p>
                      ) : null}
                      <div className="flex items-end gap-2.5">
                        <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[15px] leading-snug">
                          {m.body}
                        </p>
                        <span className="shrink-0 pb-0.5 text-[10px] text-[#6f6587]">
                          {format(parseISO(m.created_at), "HH:mm")}
                        </span>
                      </div>
                      {reaction ? (
                        <p className="mt-1 text-sm">{reaction}</p>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {replyTo ? (
            <div className="flex items-center gap-2 border-t border-white/20 bg-white/30 px-4 py-2 text-sm text-[#5f5677]">
              <Reply className="h-4 w-4 shrink-0" />
              <p className="min-w-0 flex-1 truncate">
                Ответ на: {replyTo.body}
              </p>
              <button type="button" onClick={() => setReplyTo(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {error ? (
            <p className="px-4 text-sm text-[#c4475a]" role="alert">
              {error}
            </p>
          ) : null}

          <form
            onSubmit={(e) => void onSend(e)}
            className="relative flex items-end gap-2 border-t border-white/30 bg-white/25 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:bg-transparent md:pb-3 md:backdrop-blur-none"
          >
            <div className="relative">
              <button
                type="button"
                disabled={!activeId}
                onClick={() => setAttachOpen((v) => !v)}
                className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/55 text-[#5b3f9a] disabled:opacity-40"
                aria-label="Вложения"
              >
                <Plus className="h-6 w-6" />
              </button>
              {attachOpen ? (
                <div className="absolute bottom-14 left-0 z-30 w-48 overflow-hidden rounded-2xl border border-white/50 bg-white/95 shadow-xl backdrop-blur">
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-[#2a2150] hover:bg-[#f3eefc]"
                    onClick={() => {
                      setAttachOpen(false);
                      fileRef.current?.click();
                    }}
                  >
                    <Paperclip className="h-4 w-4" /> Файл
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-[#2a2150] hover:bg-[#f3eefc]"
                    onClick={() => {
                      setAttachOpen(false);
                      galleryRef.current?.click();
                    }}
                  >
                    <ImageIcon className="h-4 w-4" /> Галерея
                  </button>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm text-[#2a2150] hover:bg-[#f3eefc]"
                    onClick={() => {
                      setAttachOpen(false);
                      cameraRef.current?.click();
                    }}
                  >
                    <Camera className="h-4 w-4" /> Камера
                  </button>
                </div>
              ) : null}
            </div>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setDraft((d) => (d ? `${d} ` : "") + `[файл: ${f.name}]`);
                e.target.value = "";
              }}
            />
            <input
              ref={galleryRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setDraft((d) => (d ? `${d} ` : "") + `[фото: ${f.name}]`);
                e.target.value = "";
              }}
            />
            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setDraft((d) => (d ? `${d} ` : "") + `[снимок: ${f.name}]`);
                e.target.value = "";
              }}
            />
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                editingId
                  ? "Изменить сообщение…"
                  : activeId
                    ? "Написать сообщение…"
                    : "Сначала выбери чат"
              }
              disabled={!activeId || sending}
              maxLength={4000}
              className="glass-panel min-w-0 flex-1 rounded-2xl px-4 py-3 text-[#2a2150] outline-none placeholder:text-[#9a92ae]"
            />
            <button
              type="submit"
              disabled={!activeId || sending || !draft.trim()}
              className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#b9a0ff,#8ee6c4)] text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </main>
      </div>

      {menuMsg ? (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/25 p-4 md:items-center"
          onClick={() => setMenuMsg(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-3xl bg-white/95 shadow-2xl backdrop-blur"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="border-b border-[#eee] px-4 py-3 text-sm text-[#6f6587] line-clamp-2">
              {menuMsg.body}
            </p>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[#2a2150] hover:bg-[#f6f2ff]"
              onClick={() => {
                setReplyTo(menuMsg);
                setMenuMsg(null);
              }}
            >
              <Reply className="h-4 w-4" /> Ответить
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[#2a2150] hover:bg-[#f6f2ff]"
              onClick={() => {
                setDraft(menuMsg.body);
                setEditingId(menuMsg.id);
                setMenuMsg(null);
              }}
            >
              <Pencil className="h-4 w-4" /> Изменить
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[#2a2150] hover:bg-[#f6f2ff]"
              onClick={() => {
                setReactions((prev) => ({ ...prev, [menuMsg.id]: "⭐" }));
                setMenuMsg(null);
              }}
            >
              <Star className="h-4 w-4" /> Отметить
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[#2a2150] hover:bg-[#f6f2ff]"
              onClick={() => {
                void navigator.clipboard?.writeText(menuMsg.body);
                setError("Сообщение скопировано — можно переслать.");
                setMenuMsg(null);
              }}
            >
              <Forward className="h-4 w-4" /> Переслать
            </button>
            <button
              type="button"
              className="w-full border-t border-[#eee] px-4 py-3 text-[#8a819e]"
              onClick={() => setMenuMsg(null)}
            >
              Отмена
            </button>
          </div>
        </div>
      ) : null}

      {profileOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-0 md:items-center md:p-6"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-[#f7f3ff] shadow-2xl md:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/60 px-5 py-4">
              <button
                type="button"
                className="text-sm text-[#7a5bbf]"
                onClick={() =>
                  profileSection === "menu"
                    ? setProfileOpen(false)
                    : setProfileSection("menu")
                }
              >
                {profileSection === "menu" ? "Закрыть" : "← Назад"}
              </button>
              <h3 className="font-[family-name:var(--font-display)] text-xl text-[#5b3f9a]">
                {profileSection === "menu"
                  ? "Профиль"
                  : profileSection === "profile"
                    ? "Профиль"
                    : profileSection === "privacy"
                      ? "Конфиденциальность"
                      : profileSection === "chats"
                        ? "Вид чатов"
                        : profileSection === "gifts"
                          ? "Подарки"
                          : "Настройки"}
              </h3>
              <span className="w-14" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {profileSection === "menu" ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-white/80 px-4 py-4 text-center shadow-sm">
                    <div
                      className={cn(
                        "mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br text-lg font-semibold text-white",
                        avatarTone(me.username || me.displayName),
                      )}
                    >
                      {initials(me.displayName)}
                    </div>
                    <p className="mt-3 text-lg font-semibold text-[#2a2150]">
                      {me.displayName}
                    </p>
                    <p className="mt-1 text-base font-medium text-[#7a5bbf]">
                      @{me.username || "…"}
                    </p>
                  </div>
                  <div className="space-y-2">
                    {(
                      [
                        ["profile", "Профиль", Shield],
                        ["privacy", "Конфиденциальность", ShieldCheck],
                        ["chats", "Вид чатов", MessageCircle],
                        ["gifts", "Подарки", Gift],
                        ["settings", "Настройки", Settings],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setProfileSection(key)}
                        className="flex w-full items-center gap-3 rounded-2xl bg-white/80 px-4 py-3.5 text-left text-[#2a2150] shadow-sm"
                      >
                        <Icon className="h-5 w-5 text-[#7a5bbf]" />
                        <span className="flex-1 font-medium">{label}</span>
                        <ChevronRight className="h-4 w-4 text-[#b0a8c2]" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : profileSection === "profile" ? (
                <div className="space-y-4 text-[#2a2150]">
                  <div>
                    <p className="text-lg font-semibold">{me.displayName}</p>
                    <p className="mt-1 text-sm text-[#6f6587]">{me.email}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-[#5f5677]">
                      Юзернейм
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="text-[#7a5bbf]">@</span>
                      <input
                        value={usernameDraft}
                        onChange={(e) =>
                          setUsernameDraft(
                            e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9_]/g, "")
                              .slice(0, 32),
                          )
                        }
                        placeholder="username"
                        className="min-w-0 flex-1 rounded-2xl border border-[#e6def5] bg-white px-3 py-2.5 outline-none focus:border-[#b39af7]"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-[#8a819e]">
                      По этому юзернейму тебя найдут в поиске.
                    </p>
                    <button
                      type="button"
                      disabled={
                        usernameBusy ||
                        !usernameDraft ||
                        usernameDraft === (me.username || "")
                      }
                      onClick={() => void saveUsername()}
                      className="mt-3 w-full rounded-full bg-[linear-gradient(90deg,#7aefb0,#b9a0ff)] py-2.5 font-medium text-white disabled:opacity-40"
                    >
                      {usernameBusy ? "Сохраняем…" : "Сохранить юзернейм"}
                    </button>
                  </div>
                  <p className="text-sm text-[#6f6587]">
                    Аккаунт Pulse. Сессия держится до 2 дней без активности.
                  </p>
                </div>
              ) : profileSection === "privacy" ? (
                <p className="text-sm leading-relaxed text-[#5f5677]">
                  Сообщения видят только участники чата. Код с почты нужен при
                  каждом новом входе после истечения сессии.
                </p>
              ) : profileSection === "chats" ? (
                <p className="text-sm leading-relaxed text-[#5f5677]">
                  Стеклянные карточки, мягкий фон и прямоугольные пузыри
                  сообщений. Скоро добавим темы оформления.
                </p>
              ) : profileSection === "gifts" ? (
                <p className="text-sm leading-relaxed text-[#5f5677]">
                  Подарки появятся позже — раздел уже зарезервирован.
                </p>
              ) : (
                <p className="text-sm leading-relaxed text-[#5f5677]">
                  Уведомления, язык и другие настройки подключим в следующих
                  обновлениях.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Bottom dock — only on chat list (not inside a conversation). */}
      {mobilePane === "list" ? (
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
      ) : null}

      {/* Desktop new chat FAB */}
      <button
        type="button"
        onClick={() => void createChat()}
        className="absolute bottom-8 right-8 z-20 hidden h-14 w-14 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c4b0ff,#9ee7c8,#ffb8d2)] text-white shadow-xl shadow-purple-200/50 md:inline-flex"
        aria-label="Новый чат"
      >
        <Plus className="h-7 w-7" />
      </button>

      {dialOpen ? (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-4"
          onClick={() => setDialOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-[28px] bg-white/95 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-[family-name:var(--font-display)] text-2xl text-[#5b3f9a]">
              Позвонить
            </h3>
            <p className="mt-1 text-sm text-[#6f6587]">
              Введи email другого пользователя Pulse.
            </p>
            <input
              type="email"
              value={dialEmail}
              onChange={(e) => setDialEmail(e.target.value)}
              placeholder="friend@email.com"
              className="mt-4 w-full rounded-2xl border border-[#e6def5] bg-white px-4 py-3 outline-none focus:border-[#b39af7]"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDialOpen(false)}
                className="flex-1 rounded-full bg-[#efeaf8] py-3 text-[#5f5677]"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={dialBusy || !dialEmail.includes("@")}
                onClick={() => void startCallToEmail(dialEmail)}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[linear-gradient(90deg,#7aefb0,#b9a0ff)] py-3 font-medium text-white disabled:opacity-50"
              >
                <Phone className="h-4 w-4" />
                {dialBusy ? "…" : "Позвонить"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <CallOverlay
        token={token}
        call={activeCall}
        incoming={incomingCall}
        onAcceptIncoming={() => void acceptIncoming()}
        onRejectIncoming={() => void rejectIncoming()}
        onHangup={() => void hangupCall()}
        onCallEnded={() => setActiveCall(null)}
      />
    </div>
  );
}
