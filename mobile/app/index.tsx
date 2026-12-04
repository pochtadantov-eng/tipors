import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Link } from "expo-router";
import { api } from "../src/lib/api";
import type { Conversation } from "../src/lib/types";
import { useAuth } from "../src/state/auth";

export default function HomeScreen() {
  const { user, ready, login, register, logout } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);

  const load = useCallback(async () => {
    if (!user) return;
    const data = await api<{ conversations: Conversation[] }>("/api/conversations");
    setConversations(data.conversations);
  }, [user]);

  useEffect(() => {
    if (user) void load().catch(() => setError("Не удалось загрузить чаты"));
  }, [user, load]);

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#3ecf8e" />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.auth}>
        <Text style={styles.brand}>Pulse</Text>
        <Text style={styles.sub}>iOS-мессенджер · IPA через GitHub Actions</Text>

        {mode === "register" ? (
          <TextInput
            style={styles.input}
            placeholder="Имя"
            placeholderTextColor="#8fa399"
            value={name}
            onChangeText={setName}
          />
        ) : null}
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor="#8fa399"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Пароль (мин. 8)"
          placeholderTextColor="#8fa399"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Pressable
          style={styles.primary}
          disabled={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            const run =
              mode === "login"
                ? login(email.trim(), password)
                : register(email.trim(), password, name.trim() || email.split("@")[0] || "User");
            void run
              .catch((e: unknown) =>
                setError(e instanceof Error ? e.message : "Ошибка"),
              )
              .finally(() => setBusy(false));
          }}
        >
          <Text style={styles.primaryText}>
            {busy ? "…" : mode === "login" ? "Войти" : "Регистрация"}
          </Text>
        </Pressable>

        <Pressable onPress={() => setMode(mode === "login" ? "register" : "login")}>
          <Text style={styles.switch}>
            {mode === "login" ? "Создать аккаунт" : "Уже есть аккаунт — войти"}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.listWrap}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brandSm}>Pulse</Text>
          <Text style={styles.sub}>{user.displayName}</Text>
        </View>
        <Pressable onPress={() => void logout()}>
          <Text style={styles.switch}>Выйти</Text>
        </Pressable>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        ListEmptyComponent={
          <Text style={styles.sub}>Чатов пока нет — создай на вебе или напиши API.</Text>
        }
        renderItem={({ item }) => (
          <Link href={`/chat/${item.id}`} asChild>
            <Pressable style={styles.card}>
              <Text style={styles.cardTitle}>{item.title || "Чат"}</Text>
              <Text style={styles.cardBody} numberOfLines={1}>
                {item.last_body || "Нет сообщений"}
              </Text>
            </Pressable>
          </Link>
        )}
        refreshing={false}
        onRefresh={() => void load()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#0f1412" },
  auth: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#0f1412",
    gap: 10,
  },
  listWrap: { flex: 1, backgroundColor: "#0f1412", paddingTop: 56 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brand: { fontSize: 40, color: "#e8f0eb", fontWeight: "700" },
  brandSm: { fontSize: 28, color: "#e8f0eb", fontWeight: "700" },
  sub: { color: "#8fa399", marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: "rgba(232,240,235,0.12)",
    backgroundColor: "#171e1b",
    color: "#e8f0eb",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  primary: {
    backgroundColor: "#3ecf8e",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 6,
  },
  primaryText: { color: "#062216", fontWeight: "700" },
  switch: { color: "#3ecf8e", textAlign: "center", marginTop: 8 },
  error: { color: "#e86b6b" },
  card: {
    backgroundColor: "#171e1b",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(232,240,235,0.08)",
  },
  cardTitle: { color: "#e8f0eb", fontSize: 16, fontWeight: "600" },
  cardBody: { color: "#8fa399", marginTop: 4 },
});
