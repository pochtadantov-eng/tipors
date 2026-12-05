import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { createSession, sessionCookieHeader } from "@/lib/mobile-auth";
import { consumePhoneOtp } from "@/lib/otp";
import { normalizePhone } from "@/lib/phone";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { ensureWelcomeConversation } from "@/lib/session";
import { smsConfigured } from "@/lib/sms";

const schema = z.object({
  phone: z.string().trim().min(8).max(20),
  countryCode: z.string().trim().min(1).max(8).optional(),
  code: z.string().trim().min(4).max(10),
  mode: z.enum(["register", "login"]),
  displayName: z.string().trim().min(1).max(80).optional(),
});

/** Step 2: prove SMS OTP, then create/login session. */
export async function POST(request: Request) {
  if (!smsConfigured()) {
    return Response.json({ error: "sms_unavailable" }, { status: 503 });
  }

  const limited = await rateLimit(`otp-verify:${clientKey(request)}`, 10, 60_000);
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

  const phone = normalizePhone(parsed.data.phone, parsed.data.countryCode);
  if (!phone) {
    return Response.json({ error: "invalid_phone" }, { status: 400 });
  }

  const phoneLimited = await rateLimit(`otp-verify-phone:${phone}`, 8, 60_000);
  if (!phoneLimited.ok) return limitedResponse(phoneLimited.retryAfterSec);

  const result = await consumePhoneOtp(phone, parsed.data.code, parsed.data.mode);
  if (result === "expired") {
    return Response.json({ error: "otp_expired" }, { status: 401 });
  }
  if (result === "locked") {
    return Response.json({ error: "otp_locked" }, { status: 429 });
  }
  if (result !== "ok") {
    return Response.json({ error: "otp_invalid" }, { status: 401 });
  }

  const existing = await sql<{
    id: string;
    display_name: string;
    email: string | null;
    phone: string | null;
  }>(`SELECT id, display_name, email, phone FROM profiles WHERE phone = $1`, [
    phone,
  ]);

  let userId: string;
  let displayName: string;
  let email: string | null = null;
  let created = false;

  if (parsed.data.mode === "register") {
    if (existing[0]) {
      return Response.json({ error: "phone_taken" }, { status: 409 });
    }
    userId = id("usr");
    displayName =
      parsed.data.displayName?.trim() || `User ${phone.slice(-4)}`;
    await sql(
      `INSERT INTO profiles (id, display_name, email, phone)
       VALUES ($1, $2, NULL, $3)`,
      [userId, displayName, phone],
    );
    await ensureWelcomeConversation(userId, displayName);
    await audit(userId, "auth.phone_register");
    created = true;
  } else {
    if (!existing[0]) {
      return Response.json({ error: "phone_not_found" }, { status: 404 });
    }
    userId = existing[0].id;
    displayName = existing[0].display_name;
    email = existing[0].email;
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      userId,
    ]);
    await audit(userId, "auth.phone_login");
  }

  const { ensureUsername } = await import("@/lib/username");
  const username = await ensureUsername(userId, phone || displayName);
  const token = await createSession(userId);
  return Response.json(
    {
      token,
      created,
      user: { id: userId, displayName, username, email, phone },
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
