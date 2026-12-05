import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql } from "./db";
import { id } from "./ids";

/** Kick the user out after 2 days without activity (sliding window). */
export const SESSION_IDLE_MS = 2 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = "pulse_session";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Normalize user-entered secrets (trim autofill whitespace). */
export function normalizePassword(password: string): string {
  return password.normalize("NFKC").trim();
}

/** Canonical email for lookup/storage. */
export function normalizeEmail(email: string): string {
  return email
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .toLowerCase();
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(normalizePassword(password), 10);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  const normalized = normalizePassword(password);
  if (await bcrypt.compare(normalized, passwordHash)) return true;
  // Legacy hashes may have been stored before trimming.
  if (normalized !== password && (await bcrypt.compare(password, passwordHash))) {
    return true;
  }
  return false;
}

function idleExpiryIso(): string {
  return new Date(Date.now() + SESSION_IDLE_MS).toISOString();
}

export function sessionCookieHeader(token: string): string {
  const maxAge = Math.floor(SESSION_IDLE_MS / 1000);
  const secure =
    Boolean(process.env.CURSOR_APP_ID) ||
    Boolean(process.env.VERCEL) ||
    process.env.NODE_ENV === "production";
  return [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function readBearerToken(authorization: string | null): string | null {
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  return token || null;
}

export function readCookieToken(request: Request): string | null {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      try {
        return decodeURIComponent(rest.join("=")) || null;
      } catch {
        return rest.join("=") || null;
      }
    }
  }
  return null;
}

export function readSessionToken(request: Request): string | null {
  return (
    readBearerToken(request.headers.get("authorization")) ||
    readCookieToken(request)
  );
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");

  await sql(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [id("ses"), userId, hashToken(token), idleExpiryIso()],
  );

  return token;
}

type SessionUserRow = {
  id: string;
  displayName: string;
  username: string | null;
  email: string | null;
  phone: string | null;
};

/** Validate token, slide expiry by 2 idle days, return user or null. */
export async function userFromToken(
  token: string | null,
): Promise<SessionUserRow | null> {
  if (!token) return null;

  const rows = await sql<{
    user_id: string;
    display_name: string;
    username: string | null;
    email: string | null;
    phone: string | null;
  }>(
    `UPDATE sessions s
     SET expires_at = $2
     FROM profiles p
     WHERE s.token_hash = $1
       AND s.expires_at > NOW()
       AND p.id = s.user_id
     RETURNING s.user_id, p.display_name, p.username, p.email, p.phone`,
    [hashToken(token), idleExpiryIso()],
  );

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.user_id,
    displayName: row.display_name,
    username: row.username,
    email: row.email,
    phone: row.phone,
  };
}

export async function userFromRequest(
  request: Request,
): Promise<SessionUserRow | null> {
  const bearer = readBearerToken(request.headers.get("authorization"));
  if (bearer) {
    const fromBearer = await userFromToken(bearer);
    if (fromBearer) return fromBearer;
  }
  const cookie = readCookieToken(request);
  // Stale Bearer in localStorage must not hide a still-valid cookie session.
  if (cookie && cookie !== bearer) {
    return userFromToken(cookie);
  }
  return null;
}

export async function userFromBearer(
  authorization: string | null,
): Promise<SessionUserRow | null> {
  return userFromToken(readBearerToken(authorization));
}

/** Revoke Bearer and/or cookie session. */
export async function revokeSession(
  authorization: string | null,
  request?: Request,
): Promise<boolean> {
  const tokens = new Set<string>();
  const bearer = readBearerToken(authorization);
  if (bearer) tokens.add(bearer);
  if (request) {
    const cookie = readCookieToken(request);
    if (cookie) tokens.add(cookie);
  }
  if (tokens.size === 0) return false;

  let revoked = false;
  for (const token of tokens) {
    const rows = await sql<{ id: string }>(
      `DELETE FROM sessions WHERE token_hash = $1 RETURNING id`,
      [hashToken(token)],
    );
    if (rows.length > 0) revoked = true;
  }
  return revoked;
}
