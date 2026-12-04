"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format, isToday, parseISO } from "date-fns";
import { ru } from "date-fns/locale";
import { MessageCirclePlus, Send, Radio } from "lucide-react";
import { cn } from "@/lib/utils";

type Me = { id: string; displayName: string; email: string | null };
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

function formatTime(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return format(d, "HH:mm");
  return format(d, "d MMM, HH:mm", { locale: ru });
}

export function ChatApp() {
  const [me, setMe] = useState<Me | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"loading" | "live" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<string | null>(null);

  const active = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/conversations", { cache: "no-store" });
    if (!res.ok) throw new Error("Не удалось загрузить чаты");
    const data = (await res.json()) as { conversations: Conversation[] };
    setConversations(data.conversations);
    setActiveId((prev) => prev ?? data.conversations[0]?.id ?? null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const meRes = await fetch("/api/me", { cache: "no-store" });
        if (!meRes.ok) throw new Error("Нужен вход через Cursor (private/team app)");
        const meJson = (await meRes.json()) as Me;
        if (cancelled) return;
        setMe(meJson);
        await loadConversations();
        if (!cancelled) setStatus("live");
      } catch (e) {
        if (!cancelled) {
          setStatus("error");
          setError(e instanceof Error ? e.message : "Ошибка загрузки");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    cursorRef.current = null;
    setMessages([]);

    (async () => {
      const res = await fetch(`/api/conversations/${activeId}/messages`, {
        cache: "no-store",
      });
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { messages: Message[] };
      if (cancelled) return;
      setMessages(data.messages);
      cursorRef.current = data.messages.at(-1)?.created_at ?? null;
    })();

    const after = () =>
      cursorRef.current
        ? `?after=${encodeURIComponent(cursorRef.current)}`
        : "";
    const es = new EventSource(`/api/conversations/${activeId}/stream${after()}`);

    es.addEventListener("messages", (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as {
        messages: Message[];
      };
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const next = [...prev];
        for (const m of payload.messages) {
          if (!seen.has(m.id)) next.push(m);
        }
        return next;
      });
      if (payload.messages.length) {
        cursorRef.current = payload.messages.at(-1)!.created_at;
      }
      void loadConversations();
    });

    es.onerror = () => {
      /* browser reconnects EventSource automatically */
    };

    return () => {
      cancelled = true;
      es.close();
    };
  }, [activeId, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!activeId || !draft.trim() || sending) return;
    setSending(true);
    const body = draft.trim();
    setDraft("");
    try {
      const res = await fetch(`/api/conversations/${activeId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error("Не отправилось");
      const data = (await res.json()) as { message: Message };
      setMessages((prev) =>
        prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
      );
      cursorRef.current = data.message.created_at;
      await loadConversations();
    } catch {
      setDraft(body);
      setError("Сообщение не отправлено — попробуй ещё раз");
    } finally {
      setSending(false);
    }
  }

  async function createChat() {
    const title = window.prompt("Название чата", "Новый чат");
    if (!title?.trim()) return;
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: title.trim() }),
    });
    if (!res.ok) {
      setError("Не удалось создать чат");
      return;
    }
    const data = (await res.json()) as { id: string };
    await loadConversations();
    setActiveId(data.id);
  }

  if (status === "loading") {
    return (
      <div className="grid min-h-screen place-items-center text-[var(--muted)]">
        Подключаем сессию…
      </div>
    );
  }

  if (status === "error" && !me) {
    return (
      <div className="mx-auto grid min-h-screen max-w-lg place-items-center px-6 text-center">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--ink)]">
            Pulse
          </h1>
          <p className="mt-3 text-[var(--muted)]">{error}</p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Для продакшена публикуй как private или team — вход через Cursor.
          </p>
        </div>
      </div>
    );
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
              {me?.displayName}
              {me?.email ? ` · ${me.email}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void createChat()}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] text-[var(--accent)] hover:bg-[var(--bg-soft)]"
            aria-label="Новый чат"
            title="Новый чат"
          >
            <MessageCirclePlus className="h-5 w-5" />
          </button>
        </header>

        <div className="flex items-center gap-2 px-4 py-2 text-xs text-[var(--muted)]">
          <Radio className="h-3.5 w-3.5 text-[var(--accent)]" />
          Live · SSE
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
                    activeId === c.id
                      ? "bg-[var(--bg-soft)]"
                      : "hover:bg-[var(--bg-soft)]/60",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">
                      {c.title || "Без названия"}
                    </span>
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
            Сообщения только для участников · действия пишутся в audit log
          </p>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {!activeId ? (
            <p className="text-[var(--muted)]">Слева выбери или создай чат.</p>
          ) : messages.length === 0 ? (
            <p className="text-[var(--muted)]">Пока тихо — напиши первое сообщение.</p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === me?.id;
              return (
                <div
                  key={m.id}
                  className={cn("flex", mine ? "justify-end" : "justify-start")}
                >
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

        <form
          onSubmit={(e) => void onSend(e)}
          className="flex gap-2 border-t border-[var(--line)] p-3"
        >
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
