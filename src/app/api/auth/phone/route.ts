import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import {
  createSession,
  hashPassword,
  verifyPassword,
} from "@/lib/mobile-auth";
import { normalizePhone } from "@/lib/phone";
import { ensureWelcomeConversation } from "@/lib/session";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  phone: z.string().trim().min(8).max(20),
  countryCode: z.string().trim().min(1).max(8).optional(),
  /** Required proof — phone alone never issues a session (no SMS yet). */
  password: z.string().min(6).max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
  /**
   * register — create only (fail if phone exists)
   * login — sign in only (fail if phone missing / wrong password)
   * auto — legacy: create if new, else login
   */
  mode: z.enum(["register", "login", "auto"]).default("auto"),
});

export async function POST(request: Request) {
  const limited = rateLimit(`phone:${clientKey(request)}`, 8, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "retry-after": String(limited.retryAfterSec) },
      },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const phone = normalizePhone(parsed.data.phone, parsed.data.countryCode);
  if (!phone) {
    return Response.json({ error: "invalid_phone" }, { status: 400 });
  }

  const phoneLimited = rateLimit(`phone-num:${phone}`, 5, 60_000);
  if (!phoneLimited.ok) {
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "retry-after": String(phoneLimited.retryAfterSec) },
      },
    );
  }

  const existing = await sql<{
    id: string;
    display_name: string;
    email: string | null;
    phone: string | null;
    password_hash: string | null;
  }>(
    `SELECT id, display_name, email, phone, password_hash
     FROM profiles WHERE phone = $1`,
    [phone],
  );

  const mode = parsed.data.mode;
  let userId: string;
  let displayName: string;
  let email: string | null = null;
  let created = false;

  if (existing[0]) {
    if (mode === "register") {
      return Response.json({ error: "phone_taken" }, { status: 409 });
    }

    const row = existing[0];
    if (!row.password_hash) {
      return Response.json({ error: "password_required" }, { status: 401 });
    }
    const ok = await verifyPassword(parsed.data.password, row.password_hash);
    if (!ok) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    userId = row.id;
    displayName = row.display_name;
    email = row.email;
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      userId,
    ]);
    await audit(userId, "auth.phone_login");
  } else {
    if (mode === "login") {
      return Response.json({ error: "phone_not_found" }, { status: 404 });
    }

    userId = id("usr");
    displayName =
      parsed.data.displayName?.trim() || `User ${phone.slice(-4)}`;
    const passwordHash = await hashPassword(parsed.data.password);
    await sql(
      `INSERT INTO profiles (id, display_name, email, phone, password_hash)
       VALUES ($1, $2, NULL, $3, $4)`,
      [userId, displayName, phone, passwordHash],
    );
    await ensureWelcomeConversation(userId, displayName);
    await audit(userId, "auth.phone_register");
    created = true;
  }

  const token = await createSession(userId);

  return Response.json(
    {
      token,
      created,
      user: { id: userId, displayName, email, phone },
    },
    { status: created ? 201 : 200 },
  );
}
