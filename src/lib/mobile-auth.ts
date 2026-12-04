import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sql } from "./db";
import { id } from "./ids";

const SESSION_DAYS = 30;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date();
  expires.setDate(expires.getDate() + SESSION_DAYS);

  await sql(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [id("ses"), userId, hashToken(token), expires.toISOString()],
  );

  return token;
}

/** Revoke the Bearer session on logout. Returns true if a row was deleted. */
export async function revokeSession(
  authorization: string | null,
): Promise<boolean> {
  if (!authorization?.startsWith("Bearer ")) return false;
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return false;
  const rows = await sql<{ id: string }>(
    `DELETE FROM sessions WHERE token_hash = $1 RETURNING id`,
    [hashToken(token)],
  );
  return rows.length > 0;
}

export async function userFromBearer(
  authorization: string | null,
): Promise<{
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
} | null> {
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return null;

  const rows = await sql<{
    user_id: string;
    display_name: string;
    email: string | null;
    phone: string | null;
  }>(
    `SELECT s.user_id, p.display_name, p.email, p.phone
     FROM sessions s
     INNER JOIN profiles p ON p.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [hashToken(token)],
  );

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.user_id,
    displayName: row.display_name,
    email: row.email,
    phone: row.phone,
  };
}
