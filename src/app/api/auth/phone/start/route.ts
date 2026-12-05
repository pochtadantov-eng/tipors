import { z } from "zod";
import { sql } from "@/lib/db";
import { issuePhoneOtp } from "@/lib/otp";
import { normalizePhone } from "@/lib/phone";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";
import { sendSms, smsConfigured } from "@/lib/sms";

const schema = z.object({
  phone: z.string().trim().min(8).max(20),
  countryCode: z.string().trim().min(1).max(8).optional(),
  mode: z.enum(["register", "login"]),
});

/** Step 1: send SMS OTP. No session is issued here. */
export async function POST(request: Request) {
  if (!smsConfigured()) {
    return Response.json({ error: "sms_unavailable" }, { status: 503 });
  }

  const limited = await rateLimit(`otp-start:${clientKey(request)}`, 5, 60_000);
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

  const phoneLimited = await rateLimit(`otp-phone:${phone}`, 3, 60_000);
  if (!phoneLimited.ok) return limitedResponse(phoneLimited.retryAfterSec);

  const existing = await sql(`SELECT 1 FROM profiles WHERE phone = $1`, [phone]);
  if (parsed.data.mode === "register" && existing.length > 0) {
    return Response.json({ error: "phone_taken" }, { status: 409 });
  }
  if (parsed.data.mode === "login" && existing.length === 0) {
    return Response.json({ error: "phone_not_found" }, { status: 404 });
  }

  try {
    const code = await issuePhoneOtp(phone, parsed.data.mode);
    await sendSms(
      phone,
      `Pulse code: ${code}. Valid for 10 minutes. Do not share it.`,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "sms_send_failed";
    return Response.json(
      { error: msg === "sms_unavailable" ? "sms_unavailable" : "sms_send_failed" },
      { status: 503 },
    );
  }

  return Response.json({ ok: true, mode: parsed.data.mode });
}
