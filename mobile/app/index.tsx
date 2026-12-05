import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link } from "expo-router";
import { api } from "../src/lib/api";
import type { Conversation } from "../src/lib/types";
import { useAuth } from "../src/state/auth";
import { PhoneAuthScreen } from "../src/components/PhoneAuthScreen";

export default function HomeScreen() {
  const { user, ready, startEmailAuth, verifyEmailAuth, logout } = useAuth();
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
        <ActivityIndicator color="#7a5bbf" />
      </View>
    );
  }

  if (!user) {
    return (
      <PhoneAuthScreen
        busy={busy}
        error={error}
        onStart={async (email, password, mode, displayName) => {
          setBusy(true);
          setError(null);
          try {
            await startEmailAuth(email, password, mode, displayName);
          } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Ошибка");
            throw e;
          } finally {
            setBusy(false);
          }
        }}
        onVerify={async (email, code, mode) => {
          setBusy(true);
          setError(null);
          try {
            await verifyEmailAuth(email, code, mode);
          } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Ошибка");
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }

  return (
    <View style={styles.listWrap}>
      <View style={styles.header}>
        <View>
          <Text style={styles.brandSm}>Pulse</Text>
          <Text style={styles.sub}>
            {user.displayName}
            {user.phone ? ` · ${user.phone}` : ""}
          </Text>
        </View>
        <Pressable onPress={() => void logout()}>
          <Text style={styles.switch}>Выйти</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorPad}>{error}</Text> : null}

      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        ListEmptyComponent={
          <Text style={styles.sub}>Чатов пока нет — напиши первому в общем чате.</Text>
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
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f3eefc",
  },
  listWrap: { flex: 1, backgroundColor: "#0f1412", paddingTop: 56 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandSm: { fontSize: 28, color: "#e8f0eb", fontWeight: "700" },
  sub: { color: "#8fa399", marginBottom: 8 },
  switch: { color: "#3ecf8e", textAlign: "center", marginTop: 8 },
  errorPad: { color: "#e86b6b", paddingHorizontal: 16 },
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
