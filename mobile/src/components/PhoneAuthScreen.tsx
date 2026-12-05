import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getApiBase,
  isLoopbackApi,
  resolveApiBase,
  setStoredApiBase,
} from "../lib/api";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "../lib/countries";
import { SilkBackground } from "./SilkBackground";
import { TypingDots } from "./TypingDots";

export type AuthMode = "register" | "login";

type Props = {
  busy: boolean;
  error: string | null;
  onContinue: (
    phone: string,
    dial: string,
    password: string,
    mode: AuthMode,
    displayName?: string,
  ) => void;
};

export function PhoneAuthScreen({ busy, error, onContinue }: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [mode, setMode] = useState<AuthMode>("register");
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [server, setServer] = useState(getApiBase());
  const [serverSaved, setServerSaved] = useState(false);

  useEffect(() => {
    void resolveApiBase().then(setServer);
  }, []);

  useEffect(() => {
    if (error) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      });
    }
  }, [error]);

  const needsPublicServer = !server.trim() || isLoopbackApi(server);

  const canContinue = useMemo(
    () =>
      phone.replace(/\D/g, "").length >= 8 &&
      password.trim().length >= 6 &&
      !busy &&
      !needsPublicServer,
    [phone, password, busy, needsPublicServer],
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <SilkBackground />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 24) + 40 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          bounces
        >
          <View style={styles.logoWrap}>
            <View style={styles.bubble}>
              <BlurView
                intensity={35}
                tint="light"
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient
                colors={[
                  "rgba(255,255,255,0.55)",
                  "rgba(200,180,255,0.25)",
                  "rgba(160,230,210,0.3)",
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <TypingDots />
            </View>
            <Text style={styles.brand}>Pulse</Text>
            <Text style={styles.welcome}>Welcome to Pulse</Text>
            <Text style={styles.hint}>
              {mode === "register"
                ? "Создай аккаунт по номеру телефона"
                : "Войди по номеру и паролю"}
            </Text>
          </View>

          <View style={styles.tabs}>
            <Pressable
              onPress={() => setMode("register")}
              style={[styles.tab, mode === "register" && styles.tabActive]}
            >
              <Text
                style={[
                  styles.tabText,
                  mode === "register" && styles.tabTextActive,
                ]}
              >
                Регистрация
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode("login")}
              style={[styles.tab, mode === "login" && styles.tabActive]}
            >
              <Text
                style={[
                  styles.tabText,
                  mode === "login" && styles.tabTextActive,
                ]}
              >
                Вход
              </Text>
            </Pressable>
          </View>

          <Pressable style={styles.glass} onPress={() => setPickerOpen(true)}>
            <BlurView
              intensity={28}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.glassInner}>
              <Text style={styles.flag}>{country.flag}</Text>
              <Text style={styles.glassText}>{country.name}</Text>
              <Text style={styles.chevron}>▾</Text>
            </View>
          </Pressable>

          {mode === "register" ? (
            <View style={styles.glass}>
              <BlurView
                intensity={28}
                tint="light"
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.glassInner}>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="Имя в чатах"
                  placeholderTextColor="rgba(70,60,100,0.45)"
                  value={displayName}
                  onChangeText={setDisplayName}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.glass}>
            <BlurView
              intensity={28}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.glassInner}>
              <Text style={styles.phoneIcon}>☎</Text>
              <Text style={styles.dial}>+{country.dial}</Text>
              <TextInput
                style={styles.phoneInput}
                placeholder="Phone number"
                placeholderTextColor="rgba(70,60,100,0.45)"
                keyboardType="phone-pad"
                value={phone}
                onChangeText={(t) => setPhone(t.replace(/[^\d\s\-()]/g, ""))}
                autoComplete="tel"
                textContentType="telephoneNumber"
                onFocus={() => {
                  setTimeout(
                    () =>
                      scrollRef.current?.scrollTo({ y: 160, animated: true }),
                    80,
                  );
                }}
              />
              {phone ? (
                <Pressable onPress={() => setPhone("")} hitSlop={10}>
                  <Text style={styles.clear}>✕</Text>
                </Pressable>
              ) : null}
            </View>
          </View>

          <View style={styles.glass}>
            <BlurView
              intensity={28}
              tint="light"
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.glassInner}>
              <Text style={styles.phoneIcon}>••</Text>
              <TextInput
                style={styles.phoneInput}
                placeholder={
                  mode === "register"
                    ? "Придумай пароль (min 6)"
                    : "Пароль"
                }
                placeholderTextColor="rgba(70,60,100,0.45)"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                autoComplete={mode === "register" ? "password-new" : "password"}
                textContentType={
                  mode === "register" ? "newPassword" : "password"
                }
                onFocus={() => {
                  setTimeout(
                    () => scrollRef.current?.scrollToEnd({ animated: true }),
                    80,
                  );
                }}
              />
            </View>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.serverBox}>
            <Text style={styles.serverLabel}>
              API сервер (публичный URL приложения)
            </Text>
            <TextInput
              style={styles.serverInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={server}
              onChangeText={(t) => {
                setServer(t);
                setServerSaved(false);
              }}
              placeholder="https://your-app.cursor.app"
              placeholderTextColor="rgba(70,60,100,0.4)"
              onFocus={() => {
                setTimeout(
                  () => scrollRef.current?.scrollToEnd({ animated: true }),
                  80,
                );
              }}
            />
            {needsPublicServer ? (
              <Text style={styles.serverHint}>
                На телефоне localhost не работает. Вставь URL опубликованного
                Pulse и нажми «Сохранить».
              </Text>
            ) : null}
            <Pressable
              onPress={() => {
                void setStoredApiBase(server.trim() || null).then(() => {
                  setServerSaved(true);
                });
              }}
            >
              <Text style={styles.serverSave}>
                {serverSaved ? "Адрес сохранён ✓" : "Сохранить адрес"}
              </Text>
            </Pressable>
          </View>

          <Pressable
            disabled={!canContinue}
            onPress={() => {
              void setStoredApiBase(server.trim() || null);
              onContinue(
                phone.trim(),
                country.dial,
                password.trim(),
                mode,
                displayName.trim() || undefined,
              );
            }}
            style={({ pressed }) => [
              styles.ctaWrap,
              (!canContinue || pressed) && { opacity: 0.72 },
            ]}
          >
            <LinearGradient
              colors={["#b9a0ff", "#8ee6c4"]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.cta}
            >
              <Text style={styles.ctaText}>
                {busy
                  ? "…"
                  : mode === "register"
                    ? "Создать аккаунт  →"
                    : "Войти  →"}
              </Text>
            </LinearGradient>
          </Pressable>

          <Text style={styles.legal}>
            {mode === "register"
              ? "SMS-код подключим отдельно. Сейчас номер + пароль создают профиль."
              : "Входи тем паролем, который задал при регистрации."}
          </Text>

          <LinearGradient
            colors={[
              "transparent",
              "rgba(180,160,255,0.35)",
              "rgba(140,230,200,0.45)",
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.waveLine}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={pickerOpen} animationType="slide" transparent>
        <Pressable style={styles.modalBg} onPress={() => setPickerOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Country</Text>
            <FlatList
              data={COUNTRIES}
              keyExtractor={(item) => item.code + item.dial}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.sheetRow}
                  onPress={() => {
                    setCountry(item);
                    setPickerOpen(false);
                  }}
                >
                  <Text style={styles.flag}>{item.flag}</Text>
                  <Text style={styles.sheetName}>{item.name}</Text>
                  <Text style={styles.sheetDial}>+{item.dial}</Text>
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f3eefc" },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: 28,
    paddingTop: 12,
    gap: 14,
    flexGrow: 1,
    justifyContent: "center",
  },
  logoWrap: { alignItems: "center", marginBottom: 10, gap: 6 },
  bubble: {
    width: 78,
    height: 78,
    borderRadius: 28,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.7)",
    marginBottom: 8,
  },
  brand: {
    fontSize: 42,
    fontFamily: "Georgia",
    color: "#5b3f9a",
    fontWeight: "600",
    letterSpacing: 0.5,
  },
  welcome: {
    fontSize: 22,
    fontFamily: "Georgia",
    color: "#3d2f5c",
    marginTop: 10,
  },
  hint: {
    fontSize: 14,
    color: "rgba(70,60,100,0.55)",
    textAlign: "center",
  },
  tabs: {
    flexDirection: "row",
    gap: 8,
    padding: 4,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.4)",
  },
  tab: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  tabText: {
    color: "rgba(70,60,100,0.55)",
    fontWeight: "600",
  },
  tabTextActive: {
    color: "#5b3f9a",
  },
  glass: {
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.65)",
    backgroundColor: "rgba(255,255,255,0.28)",
  },
  glassInner: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  flag: { fontSize: 22 },
  glassText: {
    flex: 1,
    fontSize: 16,
    color: "#2f2548",
    fontWeight: "500",
  },
  chevron: { color: "rgba(70,60,100,0.45)", fontSize: 16 },
  phoneIcon: { fontSize: 16, color: "rgba(70,60,100,0.5)" },
  dial: { color: "#2f2548", fontWeight: "600", fontSize: 16 },
  phoneInput: {
    flex: 1,
    fontSize: 16,
    color: "#2f2548",
    paddingVertical: 14,
  },
  clear: {
    width: 22,
    height: 22,
    textAlign: "center",
    lineHeight: 20,
    borderRadius: 11,
    overflow: "hidden",
    color: "rgba(70,60,100,0.45)",
    backgroundColor: "rgba(70,60,100,0.08)",
  },
  ctaWrap: { marginTop: 6, borderRadius: 999, overflow: "hidden" },
  cta: {
    paddingVertical: 16,
    alignItems: "center",
    borderRadius: 999,
  },
  ctaText: {
    color: "#fff",
    fontSize: 18,
    fontFamily: "Georgia",
    fontWeight: "600",
  },
  legal: {
    textAlign: "center",
    color: "rgba(70,60,100,0.5)",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  error: {
    color: "#c4475a",
    textAlign: "center",
    fontSize: 13,
  },
  serverBox: {
    borderRadius: 16,
    padding: 12,
    backgroundColor: "rgba(255,255,255,0.45)",
    gap: 6,
  },
  serverLabel: { fontSize: 12, color: "rgba(70,60,100,0.65)" },
  serverHint: {
    fontSize: 12,
    color: "#c4475a",
    lineHeight: 16,
  },
  serverInput: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(90,70,140,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#2f2548",
    backgroundColor: "rgba(255,255,255,0.7)",
  },
  serverSave: {
    color: "#7a5bbf",
    fontWeight: "600",
    textAlign: "center",
    paddingVertical: 4,
  },
  waveLine: {
    height: 3,
    marginHorizontal: 40,
    marginTop: 10,
    borderRadius: 2,
    opacity: 0.7,
  },
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(40,30,60,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "62%",
    backgroundColor: "#fbf8ff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 14,
    paddingBottom: 28,
  },
  sheetTitle: {
    fontSize: 18,
    fontFamily: "Georgia",
    textAlign: "center",
    color: "#3d2f5c",
    marginBottom: 8,
  },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(70,60,100,0.12)",
  },
  sheetName: { flex: 1, color: "#2f2548", fontSize: 16 },
  sheetDial: { color: "rgba(70,60,100,0.55)", fontSize: 15 },
});
