import { z } from "zod";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/mobile-auth";
import { issueEmailOtp } from "@/lib/otp";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { emailConfigured, sendEmail } from "@/lib/email";

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
  mode: z.enum(["register", "login"]),
  displayName: z.string().trim().min(1).max(80).optional(),
});

/** Step 1: check credentials, email a one-time code. No session yet. */
export async function POST(request: Request) {
  const limited = rateLimit(`email-start:${clientKey(request)}`, 8, 60_000);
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

  if (parsed.data.mode === "register" && parsed.data.password.length < 8) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!emailConfigured() && process.env.DATABASE_URL) {
    // Published / Postgres host without Resend — refuse rather than skip proof.
    return Response.json({ error: "email_unavailable" }, { status: 503 });
  }

  const email = parsed.data.email.toLowerCase();
  const emailLimited = rateLimit(`email-start-addr:${email}`, 4, 60_000);
  if (!emailLimited.ok) return limitedResponse(emailLimited.retryAfterSec);

  const existing = await sql<{
    id: string;
    password_hash: string | null;
  }>(`SELECT id, password_hash FROM profiles WHERE email = $1`, [email]);

  let passwordHash: string | null = null;
  let displayName: string | null = null;

  if (parsed.data.mode === "register") {
    if (existing[0]) {
      return Response.json({ error: "email_taken" }, { status: 409 });
    }
    passwordHash = await hashPassword(parsed.data.password);
    displayName =
      parsed.data.displayName?.trim() || email.split("@")[0] || "User";
  } else {
    const row = existing[0];
    if (!row?.password_hash) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
    const ok = await verifyPassword(parsed.data.password, row.password_hash);
    if (!ok) {
      return Response.json({ error: "invalid_credentials" }, { status: 401 });
    }
  }

  try {
    const code = await issueEmailOtp({
      email,
      purpose: parsed.data.mode,
      passwordHash,
      displayName,
    });
    await sendEmail({
      to: email,
      subject: "Pulse confirmation code",
      text: `Your Pulse code is ${code}. It expires in 10 minutes. If you did not request this, ignore the email.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "email_send_failed";
    return Response.json(
      {
        error:
          msg === "email_unavailable" ? "email_unavailable" : "email_send_failed",
      },
      { status: 503 },
    );
  }

  return Response.json({
    ok: true,
    mode: parsed.data.mode,
    email,
    message: "code_sent",
  });
}
