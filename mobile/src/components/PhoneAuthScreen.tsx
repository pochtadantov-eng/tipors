import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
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
  resolveApiBase,
  setStoredApiBase,
} from "../lib/api";
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from "../lib/countries";
import { SilkBackground } from "./SilkBackground";
import { TypingDots } from "./TypingDots";

type Props = {
  busy: boolean;
  error: string | null;
  onContinue: (phone: string, dial: string) => void;
};

export function PhoneAuthScreen({ busy, error, onContinue }: Props) {
  const insets = useSafeAreaInsets();
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const [phone, setPhone] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [server, setServer] = useState(getApiBase());
  const [showServer, setShowServer] = useState(false);

  useEffect(() => {
    void resolveApiBase().then(setServer);
  }, []);

  useEffect(() => {
    if (error && /сервер|connect|fetch|network/i.test(error)) {
      setShowServer(true);
    }
  }, [error]);

  const canContinue = useMemo(
    () => phone.replace(/\D/g, "").length >= 8 && !busy,
    [phone, busy],
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + 12 }]}>
      <SilkBackground />

      <View style={styles.content}>
        <Pressable
          onLongPress={() => setShowServer((v) => !v)}
          delayLongPress={450}
          style={styles.logoWrap}
        >
          <View style={styles.bubble}>
            <BlurView intensity={35} tint="light" style={StyleSheet.absoluteFill} />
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
          <Text style={styles.hint}>Enter your phone number to continue</Text>
        </Pressable>

        <Pressable style={styles.glass} onPress={() => setPickerOpen(true)}>
          <BlurView intensity={28} tint="light" style={StyleSheet.absoluteFill} />
          <View style={styles.glassInner}>
            <Text style={styles.flag}>{country.flag}</Text>
            <Text style={styles.glassText}>{country.name}</Text>
            <Text style={styles.chevron}>▾</Text>
          </View>
        </Pressable>

        <View style={styles.glass}>
          <BlurView intensity={28} tint="light" style={StyleSheet.absoluteFill} />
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
            />
            {phone ? (
              <Pressable onPress={() => setPhone("")} hitSlop={10}>
                <Text style={styles.clear}>✕</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {showServer ? (
          <View style={styles.serverBox}>
            <Text style={styles.serverLabel}>API сервер (публичный URL)</Text>
            <TextInput
              style={styles.serverInput}
              autoCapitalize="none"
              autoCorrect={false}
              value={server}
              onChangeText={setServer}
              placeholder="https://…"
              placeholderTextColor="rgba(70,60,100,0.4)"
            />
            <Pressable
              onPress={() => {
                void setStoredApiBase(server.trim() || null);
              }}
            >
              <Text style={styles.serverSave}>Сохранить адрес</Text>
            </Pressable>
          </View>
        ) : null}

        <Pressable
          disabled={!canContinue}
          onPress={() => {
            void setStoredApiBase(server.trim() || null);
            onContinue(phone.trim(), country.dial);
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
              {busy ? "…" : "Continue  →"}
            </Text>
          </LinearGradient>
        </Pressable>

        <Text style={styles.legal}>
          By continuing, you agree to our{" "}
          <Text style={styles.link}>Terms</Text> and{" "}
          <Text style={styles.link}>Privacy Policy</Text>.{"\n"}
          Your number is secure and won’t be shared.
        </Text>
      </View>

      <LinearGradient
        colors={["transparent", "rgba(180,160,255,0.35)", "rgba(140,230,200,0.45)"]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[styles.waveLine, { marginBottom: Math.max(insets.bottom, 16) }]}
      />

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
  content: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "center",
    gap: 14,
  },
  logoWrap: { alignItems: "center", marginBottom: 18, gap: 6 },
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
  link: {
    color: "#7a5bbf",
    textDecorationLine: "underline",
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
