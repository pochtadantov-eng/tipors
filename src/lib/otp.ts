import { createHash, randomInt } from "node:crypto";
import { sql } from "./db";
import { id } from "./ids";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function generateOtpCode(): string {
  return String(randomInt(100000, 1000000));
}

export function hashOtp(phone: string, code: string): string {
  return createHash("sha256")
    .update(`${phone}:${code}`)
    .digest("hex");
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
