import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider } from "../src/state/auth";

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#171e1b" },
          headerTintColor: "#e8f0eb",
          contentStyle: { backgroundColor: "#0f1412" },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[id]" options={{ title: "Чат" }} />
      </Stack>
    </AuthProvider>
  );
}
