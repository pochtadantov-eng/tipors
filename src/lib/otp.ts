import { createHash, randomInt } from "node:crypto";
import { sql } from "./db";
import { id } from "./ids";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashOtp(subject: string, code: string): string {
  return createHash("sha256")
    .update(`${subject}:${code}`)
    .digest("hex");
}

export async function issueEmailOtp(opts: {
  email: string;
  purpose: "register" | "login" | "reset";
  passwordHash?: string | null;
  displayName?: string | null;
}): Promise<string> {
  const code = generateOtpCode();
  const expires = new Date(Date.now() + OTP_TTL_MS).toISOString();
  await sql(`DELETE FROM email_otps WHERE email = $1`, [opts.email]);
  await sql(
    `INSERT INTO email_otps
      (id, email, code_hash, purpose, password_hash, display_name, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id("eotp"),
      opts.email,
      hashOtp(opts.email, code),
      opts.purpose,
      opts.passwordHash ?? null,
      opts.displayName ?? null,
      expires,
    ],
  );
  return code;
}

export async function consumeEmailOtp(
  email: string,
  code: string,
  purpose: "register" | "login" | "reset",
): Promise<
  | {
      ok: true;
      passwordHash: string | null;
      displayName: string | null;
    }
  | { ok: false; reason: "invalid" | "expired" | "locked" }
> {
  const rows = await sql<{
    id: string;
    code_hash: string;
    purpose: string;
    password_hash: string | null;
    display_name: string | null;
    attempts: number;
    expires_at: string;
  }>(
    `SELECT id, code_hash, purpose, password_hash, display_name, attempts,
            expires_at::text
     FROM email_otps WHERE email = $1
     ORDER BY created_at DESC LIMIT 1`,
    [email],
  );
  const row = rows[0];
  if (!row) return { ok: false, reason: "invalid" };
  if (row.purpose !== purpose) return { ok: false, reason: "invalid" };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql(`DELETE FROM email_otps WHERE id = $1`, [row.id]);
    return { ok: false, reason: "expired" };
  }
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "locked" };

  const match = row.code_hash === hashOtp(email, code.trim());
  if (!match) {
    await sql(`UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1`, [
      row.id,
    ]);
    return { ok: false, reason: "invalid" };
  }

  await sql(`DELETE FROM email_otps WHERE email = $1`, [email]);
  return {
    ok: true,
    passwordHash: row.password_hash,
    displayName: row.display_name,
  };
}

export async function issuePhoneOtp(
  phone: string,
  purpose: "register" | "login",
): Promise<string> {
  const code = generateOtpCode();
  const expires = new Date(Date.now() + OTP_TTL_MS).toISOString();
  await sql(`DELETE FROM phone_otps WHERE phone = $1`, [phone]);
  await sql(
    `INSERT INTO phone_otps (id, phone, code_hash, purpose, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [id("otp"), phone, hashOtp(phone, code), purpose, expires],
  );
  return code;
}

export async function consumePhoneOtp(
  phone: string,
  code: string,
  purpose: "register" | "login",
): Promise<"ok" | "invalid" | "expired" | "locked"> {
  const rows = await sql<{
    id: string;
    code_hash: string;
    purpose: string;
    attempts: number;
    expires_at: string;
  }>(
    `SELECT id, code_hash, purpose, attempts, expires_at::text
     FROM phone_otps WHERE phone = $1
     ORDER BY created_at DESC LIMIT 1`,
    [phone],
  );
  const row = rows[0];
  if (!row) return "invalid";
  if (row.purpose !== purpose) return "invalid";
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql(`DELETE FROM phone_otps WHERE id = $1`, [row.id]);
    return "expired";
  }
  if (row.attempts >= MAX_ATTEMPTS) return "locked";

  const ok = row.code_hash === hashOtp(phone, code.trim());
  if (!ok) {
    await sql(`UPDATE phone_otps SET attempts = attempts + 1 WHERE id = $1`, [
      row.id,
    ]);
    return "invalid";
  }

  await sql(`DELETE FROM phone_otps WHERE phone = $1`, [phone]);
  return "ok";
}
