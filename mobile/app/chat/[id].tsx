import { useLocalSearchParams, Stack } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../src/lib/api";
import type { Message } from "../../src/lib/types";
import { useAuth } from "../../src/state/auth";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [title, setTitle] = useState("Чат");
  const cursor = useRef<string | null>(null);
  const listRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    (async () => {
      const data = await api<{ messages: Message[] }>(
        `/api/conversations/${id}/messages`,
      );
      if (cancelled) return;
      setMessages(data.messages);
      cursor.current = data.messages.at(-1)?.created_at ?? null;

      const conv = await api<{
        conversations: { id: string; title: string | null }[];
      }>("/api/conversations");
      const mine = conv.conversations.find((c) => c.id === id);
      if (mine?.title) setTitle(mine.title);
    })().catch(() => undefined);

    const timer = setInterval(() => {
      void (async () => {
        const q = cursor.current
          ? `?after=${encodeURIComponent(cursor.current)}`
          : "";
        const data = await api<{ messages: Message[] }>(
          `/api/conversations/${id}/messages${q}`,
        );
        if (!data.messages.length) return;
        setMessages((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const next = [...prev];
          for (const m of data.messages) if (!seen.has(m.id)) next.push(m);
          return next;
        });
        cursor.current = data.messages.at(-1)!.created_at;
      })().catch(() => undefined);
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id]);

  async function send() {
    if (!id || !draft.trim()) return;
    const body = draft.trim();
    setDraft("");
    const data = await api<{ message: Message }>(
      `/api/conversations/${id}/messages`,
      { method: "POST", body: JSON.stringify({ body }) },
    );
    setMessages((prev) =>
      prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
    );
    cursor.current = data.message.created_at;
    listRef.current?.scrollToEnd({ animated: true });
  }

  return (
    <KeyboardAvoidingView
      style={styles.wrap}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      <Stack.Screen options={{ title }} />
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.sender_id === user?.id;
          return (
            <View style={[styles.bubble, mine ? styles.me : styles.them]}>
              {!mine ? <Text style={styles.name}>{item.sender_name}</Text> : null}
              <Text style={styles.body}>{item.body}</Text>
            </View>
          );
        }}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder="Сообщение…"
          placeholderTextColor="#8fa399"
        />
        <Pressable style={styles.send} onPress={() => void send()}>
          <Text style={styles.sendText}>↑</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#0f1412" },
  bubble: {
    maxWidth: "85%",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  me: { alignSelf: "flex-end", backgroundColor: "#1f3d32" },
  them: { alignSelf: "flex-start", backgroundColor: "#222a26" },
  name: { color: "#3ecf8e", fontSize: 12, marginBottom: 2 },
  body: { color: "#e8f0eb", fontSize: 15 },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(232,240,235,0.1)",
  },
  input: {
    flex: 1,
    backgroundColor: "#171e1b",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#e8f0eb",
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#3ecf8e",
    alignItems: "center",
    justifyContent: "center",
  },
  sendText: { color: "#062216", fontSize: 20, fontWeight: "700" },
});
