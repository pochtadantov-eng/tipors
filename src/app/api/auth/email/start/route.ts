import { z } from "zod";
import { sql } from "@/lib/db";
import {
  hashPassword,
  normalizeEmail,
  verifyPassword,
} from "@/lib/mobile-auth";
import { issueEmailOtp } from "@/lib/otp";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { emailDeliveryReady, sendEmail } from "@/lib/email";

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
  mode: z.enum(["register", "login", "reset"]),
  displayName: z.string().trim().min(1).max(80).optional(),
});

/** Step 1: check credentials (or start reset), email a one-time code. */
export async function POST(request: Request) {
  const limited = await rateLimit(
    `email-start:${clientKey(request)}`,
    5,
    60_000,
  );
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

  if (
    (parsed.data.mode === "register" || parsed.data.mode === "reset") &&
    parsed.data.password.length < 8
  ) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!emailDeliveryReady()) {
    return Response.json({ error: "email_unavailable" }, { status: 503 });
  }

  const email = normalizeEmail(parsed.data.email);
  if (parsed.data.mode === "register" || parsed.data.mode === "reset") {
    const regIp = await rateLimit(
      `email-register-ip:${clientKey(request)}`,
      3,
      60 * 60_000,
    );
    if (!regIp.ok) return limitedResponse(regIp.retryAfterSec);
    const regEmail = await rateLimit(
      `email-register-addr:${email}`,
      2,
      60 * 60_000,
    );
    if (!regEmail.ok) return limitedResponse(regEmail.retryAfterSec);
  }

  const emailLimited = await rateLimit(
    `email-start-addr:${email}`,
    3,
    60_000,
  );
  if (!emailLimited.ok) return limitedResponse(emailLimited.retryAfterSec);

  const existing = await sql<{
    id: string;
    password_hash: string | null;
    display_name: string;
  }>(
    `SELECT id, password_hash, display_name FROM profiles
     WHERE lower(trim(email)) = $1`,
    [email],
  );

  let passwordHash: string | null = null;
  let displayName: string | null = null;
  let otpPurpose: "register" | "login" | "reset" = "login";

  if (parsed.data.mode === "register") {
    const row = existing[0];
    if (row?.password_hash) {
      return Response.json({ error: "email_taken" }, { status: 409 });
    }
    // Claim an email-only shell profile, or create a new one.
    passwordHash = await hashPassword(parsed.data.password);
    displayName =
      parsed.data.displayName?.trim() ||
      row?.display_name ||
      email.split("@")[0] ||
      "User";
    otpPurpose = "register";
  } else if (parsed.data.mode === "reset") {
    // Always allowed after inbox proof: recreate missing account or replace password.
    const row = existing[0];
    passwordHash = await hashPassword(parsed.data.password);
    displayName =
      row?.display_name ||
      parsed.data.displayName?.trim() ||
      email.split("@")[0] ||
      "User";
    otpPurpose = "reset";
  } else {
    const row = existing[0];
    if (!row) {
      return Response.json({ error: "account_not_found" }, { status: 404 });
    }
    if (!row.password_hash) {
      return Response.json({ error: "password_not_set" }, { status: 401 });
    }
    const ok = await verifyPassword(parsed.data.password, row.password_hash);
    if (!ok) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    otpPurpose = "login";
  }

  try {
    const code = await issueEmailOtp({
      email,
      purpose: otpPurpose,
      passwordHash:
        parsed.data.mode === "register" || parsed.data.mode === "reset"
          ? passwordHash
          : null,
      displayName,
    });
    await sendEmail({
      to: email,
      subject: "Pulse confirmation code",
      text: `Your Pulse code is ${code}. It expires in 10 minutes. If you did not request this, ignore the email.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "email_send_failed";
    const allowed = new Set([
      "email_unavailable",
      "email_domain_required",
      "email_send_failed",
    ]);
    return Response.json(
      { error: allowed.has(msg) ? msg : "email_send_failed" },
      { status: 503 },
    );
  }

  return Response.json({
    ok: true,
    mode: parsed.data.mode,
    email,
    delivery: "email",
    message: "code_sent",
  });
}
