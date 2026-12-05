import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import {
  createSession,
  normalizeEmail,
  sessionCookieHeader,
  verifyPassword,
} from "@/lib/mobile-auth";
import { consumeEmailOtp } from "@/lib/otp";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { ensureWelcomeConversation, upsertProfile } from "@/lib/session";
import { ensureUsername } from "@/lib/username";

const schema = z.object({
  email: z.string().email().max(200),
  code: z.string().trim().min(4).max(10),
  password: z.string().min(1).max(128),
  mode: z.enum(["register", "login", "reset"]),
});

/** Step 2: prove inbox + re-check password, then issue a session. */
export async function POST(request: Request) {
  const limited = await rateLimit(`email-verify:${clientKey(request)}`, 12, 60_000);
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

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

  const email = normalizeEmail(parsed.data.email);
  const emailLimited = await rateLimit(`email-verify-addr:${email}`, 10, 60_000);
  if (!emailLimited.ok) return limitedResponse(emailLimited.retryAfterSec);

  const otpPurpose =
    parsed.data.mode === "register"
      ? "register"
      : parsed.data.mode === "reset"
        ? "reset"
        : "login";
  const consumed = await consumeEmailOtp(
    email,
    parsed.data.code,
    otpPurpose,
  );
  if (!consumed.ok) {
    const map = {
      invalid: "otp_invalid",
      expired: "otp_expired",
      locked: "otp_locked",
    } as const;
    const status = consumed.reason === "locked" ? 429 : 401;
    return Response.json({ error: map[consumed.reason] }, { status });
  }

  let userId: string;
  let displayName: string;
  let created = false;

  if (parsed.data.mode === "register") {
    if (!consumed.passwordHash) {
      return Response.json({ error: "otp_invalid" }, { status: 401 });
    }
    const passwordMatches = await verifyPassword(
      parsed.data.password,
      consumed.passwordHash,
    );
    if (!passwordMatches) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }

    const existing = await sql<{ id: string; password_hash: string | null }>(
      `SELECT id, password_hash FROM profiles WHERE lower(trim(email)) = $1`,
      [email],
    );
    if (existing[0]?.password_hash) {
      return Response.json({ error: "email_taken" }, { status: 409 });
    }

    displayName = consumed.displayName?.trim() || email.split("@")[0] || "User";
    if (existing[0]) {
      // Claim shell profile (email without password).
      userId = existing[0].id;
      await sql(
        `UPDATE profiles
         SET password_hash = $2, display_name = $3, email = $4, last_seen_at = NOW()
         WHERE id = $1`,
        [userId, consumed.passwordHash, displayName, email],
      );
      await ensureWelcomeConversation(userId, displayName);
      await audit(userId, "auth.register_claim");
    } else {
      userId = id("usr");
      await upsertProfile(userId, displayName, email, consumed.passwordHash);
      await ensureWelcomeConversation(userId, displayName);
      await audit(userId, "auth.register");
      created = true;
    }
  } else if (parsed.data.mode === "reset") {
    if (!consumed.passwordHash) {
      return Response.json({ error: "otp_invalid" }, { status: 401 });
    }
    const passwordMatches = await verifyPassword(
      parsed.data.password,
      consumed.passwordHash,
    );
    if (!passwordMatches) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    const rows = await sql<{ id: string; display_name: string }>(
      `SELECT id, display_name FROM profiles WHERE lower(trim(email)) = $1`,
      [email],
    );
    const row = rows[0];
    displayName =
      consumed.displayName?.trim() ||
      row?.display_name ||
      email.split("@")[0] ||
      "User";
    if (row) {
      userId = row.id;
      await sql(
        `UPDATE profiles SET password_hash = $2, email = $3, display_name = COALESCE(display_name, $4), last_seen_at = NOW() WHERE id = $1`,
        [userId, consumed.passwordHash, email, displayName],
      );
      await audit(userId, "auth.password_reset");
    } else {
      userId = id("usr");
      await upsertProfile(userId, displayName, email, consumed.passwordHash);
      await ensureWelcomeConversation(userId, displayName);
      await audit(userId, "auth.password_reset_create");
      created = true;
    }
  } else {
    const rows = await sql<{
      id: string;
      display_name: string;
      email: string | null;
      password_hash: string | null;
    }>(
      `SELECT id, display_name, email, password_hash FROM profiles WHERE lower(trim(email)) = $1`,
      [email],
    );
    const row = rows[0];
    if (!row?.password_hash) {
      return Response.json(
        { error: row ? "password_not_set" : "account_not_found" },
        { status: 401 },
      );
    }
    const passwordMatches = await verifyPassword(
      parsed.data.password,
      row.password_hash,
    );
    if (!passwordMatches) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    userId = row.id;
    displayName = row.display_name;
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      userId,
    ]);
    await audit(userId, "auth.login");
  }

  const username = await ensureUsername(userId, email || displayName);
  const token = await createSession(userId);
  return Response.json(
    {
      token,
      created,
      user: { id: userId, displayName, username, email },
    },
    {
      status: created ? 201 : 200,
      headers: {
        "set-cookie": sessionCookieHeader(token),
        "cache-control": "private, no-store",
      },
    },
  );
}
