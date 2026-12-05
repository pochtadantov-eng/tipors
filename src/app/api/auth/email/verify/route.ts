import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/mobile-auth";
import { consumeEmailOtp } from "@/lib/otp";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { ensureWelcomeConversation, upsertProfile } from "@/lib/session";

const schema = z.object({
  email: z.string().email().max(200),
  code: z.string().trim().min(4).max(10),
  mode: z.enum(["register", "login"]),
});

/** Step 2: prove inbox ownership with the emailed code, then issue a session. */
export async function POST(request: Request) {
  const limited = rateLimit(`email-verify:${clientKey(request)}`, 12, 60_000);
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

  const email = parsed.data.email.toLowerCase();
  const emailLimited = rateLimit(`email-verify-addr:${email}`, 10, 60_000);
  if (!emailLimited.ok) return limitedResponse(emailLimited.retryAfterSec);

  const consumed = await consumeEmailOtp(email, parsed.data.code, parsed.data.mode);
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
    const taken = await sql(`SELECT 1 FROM profiles WHERE email = $1`, [email]);
    if (taken.length > 0) {
      return Response.json({ error: "email_taken" }, { status: 409 });
    }
    userId = id("usr");
    displayName = consumed.displayName?.trim() || email.split("@")[0] || "User";
    await upsertProfile(userId, displayName, email, consumed.passwordHash);
    await ensureWelcomeConversation(userId, displayName);
    await audit(userId, "auth.register");
    created = true;
  } else {
    const rows = await sql<{
      id: string;
      display_name: string;
      email: string | null;
    }>(`SELECT id, display_name, email FROM profiles WHERE email = $1`, [email]);
    const row = rows[0];
    if (!row) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    userId = row.id;
    displayName = row.display_name;
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      userId,
    ]);
    await audit(userId, "auth.login");
  }

  const token = await createSession(userId);
  return Response.json(
    {
      token,
      created,
      user: { id: userId, displayName, email },
    },
    { status: created ? 201 : 200 },
  );
}
