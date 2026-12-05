import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "pulse_token";
const API_BASE_KEY = "pulse_api_base";

const ERROR_TEXT: Record<string, string> = {
  invalid_credentials: "Неверный пароль.",
  account_not_found:
    "В базе сейчас нет этой почты. Нажми «Сброс» или «Регистрация» — код с почты восстановит доступ.",
  password_not_set:
    "Пароль для этой почты не задан. Нажми «Сброс» или «Регистрация» и подтверди код.",
  password_required: "Для этого номера уже задан пароль. Введите его.",
  invalid_phone: "Номер телефона введён неверно.",
  invalid_body: "Проверьте телефон и пароль.",
  rate_limited: "Слишком много попыток. Попробуйте через минуту.",
  member_consent_required: "Нельзя добавить участников без их подтверждения.",
  phone_not_found: "Аккаунта с этим номером нет. Переключись на «Регистрация».",

  email_taken: "Этот email уже занят. Переключись на «Вход».",
  sms_unavailable: "SMS не настроено. Пока регистрируйся через email.",
  otp_invalid: "Неверный код из SMS.",
  otp_expired: "Код истёк. Запроси новый.",
  email_code_required: "Нужно подтверждение кодом с почты.",
  email_send_failed: "Не удалось отправить код на почту. Попробуй позже.",
  email_domain_required:
    "Resend шлёт на любые почты только после подтверждения домена. Добавь домен в Resend и поставь EMAIL_FROM с этого домена.",
  email_unavailable:
    "Почта не настроена: без кода с email войти нельзя. Нужен Resend.",

  phone_taken: "Этот номер уже зарегистрирован. Переключись на «Вход».",
};

function mapError(code: string): string {
  return ERROR_TEXT[code] ?? code;
}


function bundledApiBase(): string {
  const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;
  const fromExtra = extra?.apiUrl?.trim();
  const fromEnv = process.env.EXPO_PUBLIC_API_URL?.trim();
  // Never default to loopback on a real device — it always fails.
  const fallback =
    typeof __DEV__ !== "undefined" && __DEV__ ? "http://127.0.0.1:3847" : "";
  return (fromExtra || fromEnv || fallback).replace(/\/$/, "");
}

let cachedOverride: string | null | undefined;

export async function getStoredApiBase(): Promise<string | null> {
  if (cachedOverride !== undefined) return cachedOverride;
  cachedOverride = await SecureStore.getItemAsync(API_BASE_KEY);
  return cachedOverride;
}

export async function setStoredApiBase(url: string | null): Promise<void> {
  const cleaned = url?.trim().replace(/\/$/, "") || null;
  cachedOverride = cleaned;
  if (!cleaned) {
    await SecureStore.deleteItemAsync(API_BASE_KEY);
    return;
  }
  await SecureStore.setItemAsync(API_BASE_KEY, cleaned);
}

export async function resolveApiBase(): Promise<string> {
  const stored = await getStoredApiBase();
  return (stored || bundledApiBase()).replace(/\/$/, "");
}

/** Sync fallback for first paint — prefer env/bundle; stored override applied on next request. */
export function getApiBase(): string {
  return (cachedOverride || bundledApiBase()).replace(/\/$/, "");
}

export function isLoopbackApi(url: string): boolean {
  return /^(https?:\/\/)?(127\.0\.0\.1|localhost)(:|\/|$)/i.test(url.trim());
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (!token) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = await getToken();
  const base = await resolveApiBase();
  if (!base || isLoopbackApi(base)) {
    throw new Error(
      `Сервер недоступен (${base || "не задан"}). Укажи публичный URL API ниже и сохрани.`,
    );
  }

  const headers = new Headers(init.headers);
  headers.set("accept", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { ...init, headers });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "network_error";
    throw new Error(
      `Сервер недоступен (${base}). Укажи публичный URL API ниже. ${msg}`,
    );
  }

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error) detail = mapError(j.error);
    } catch {
      /* ignore */
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
