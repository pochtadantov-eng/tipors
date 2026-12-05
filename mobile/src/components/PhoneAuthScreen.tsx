import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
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
import { SilkBackground } from "./SilkBackground";
import { TypingDots } from "./TypingDots";

export type AuthMode = "register" | "login" | "reset";
type AuthStep = "credentials" | "code";

type Props = {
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
};

export function PhoneAuthScreen({ busy, error, onStart, onVerify }: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [mode, setMode] = useState<AuthMode>("register");
  const [step, setStep] = useState<AuthStep>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");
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

  const canCredentials = useMemo(
    () =>
      email.includes("@") &&
      password.trim().length >=
        (mode === "register" || mode === "reset" ? 8 : 1) &&
      !busy &&
      !needsPublicServer,
    [email, password, busy, needsPublicServer, mode],
  );

  const canCode = useMemo(
    () => code.trim().length >= 4 && !busy && !needsPublicServer,
    [code, busy, needsPublicServer],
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
              {step === "credentials"
                ? mode === "reset"
                  ? "Новый пароль + код с почты"
                  : "Email + пароль, затем код из письма"
                : `Код отправлен на ${email}`}
            </Text>
          </View>

          {step === "credentials" ? (
            <>
              <View style={styles.tabs}>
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
                  onPress={() => setMode("reset")}
                  style={[styles.tab, mode === "reset" && styles.tabActive]}
                >
                  <Text
                    style={[
                      styles.tabText,
                      mode === "reset" && styles.tabTextActive,
                    ]}
                  >
                    Сброс
                  </Text>
                </Pressable>
              </View>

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
                  <TextInput
                    style={styles.phoneInput}
                    placeholder="Email"
                    placeholderTextColor="rgba(70,60,100,0.45)"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={email}
                    onChangeText={setEmail}
                    autoComplete="email"
                    textContentType="emailAddress"
                  />
                </View>
              </View>

              <View style={styles.glass}>
                <BlurView
                  intensity={28}
                  tint="light"
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.glassInner}>
                  <TextInput
                    style={styles.phoneInput}
                    placeholder={
                      mode === "register" || mode === "reset"
                        ? "Пароль (min 8)"
                        : "Пароль"
                    }
                    placeholderTextColor="rgba(70,60,100,0.45)"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                    autoComplete={
                      mode === "register" || mode === "reset"
                        ? "password-new"
                        : "password"
                    }
                    textContentType={
                      mode === "register" || mode === "reset"
                        ? "newPassword"
                        : "password"
                    }
                  />
                </View>
              </View>
            </>
          ) : (
            <View style={styles.glass}>
              <BlurView
                intensity={28}
                tint="light"
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.glassInner}>
                <TextInput
                  style={[styles.phoneInput, styles.codeInput]}
                  placeholder="Код из письма"
                  placeholderTextColor="rgba(70,60,100,0.45)"
                  keyboardType="number-pad"
                  value={code}
                  onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 8))}
                  textContentType="oneTimeCode"
                />
              </View>
            </View>
          )}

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
              placeholder="https://…"
              placeholderTextColor="rgba(70,60,100,0.4)"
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
            disabled={step === "credentials" ? !canCredentials : !canCode}
            onPress={() => {
              void setStoredApiBase(server.trim() || null);
              if (step === "credentials") {
                void onStart(
                  email.trim(),
                  password.trim(),
                  mode,
                  displayName.trim() || undefined,
                ).then((result) => {
                  if (result.needsCode) setStep("code");
                });
              } else {
                void onVerify(
                  email.trim(),
                  code.trim(),
                  password.trim(),
                  mode,
                );
              }
            }}
            style={({ pressed }) => [
              styles.ctaWrap,
              ((step === "credentials" ? !canCredentials : !canCode) ||
                pressed) && { opacity: 0.72 },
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
                  : step === "credentials"
                    ? "Получить код  →"
                    : "Подтвердить  →"}
              </Text>
            </LinearGradient>
          </Pressable>

          {step === "code" ? (
            <Pressable
              onPress={() => {
                setStep("credentials");
                setCode("");
              }}
            >
              <Text style={styles.back}>← Назад</Text>
            </Pressable>
          ) : null}

          <Text style={styles.legal}>
            Без кода с почты сессия не выдаётся — чужой email занять нельзя.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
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
  phoneInput: {
    flex: 1,
    fontSize: 16,
    color: "#2f2548",
    paddingVertical: 14,
  },
  codeInput: {
    textAlign: "center",
    letterSpacing: 6,
    fontSize: 22,
    fontWeight: "600",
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
  back: {
    textAlign: "center",
    color: "#7a5bbf",
    fontWeight: "600",
    paddingVertical: 4,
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
});
