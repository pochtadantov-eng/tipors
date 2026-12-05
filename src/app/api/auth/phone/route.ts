import { smsConfigured } from "@/lib/sms";

/**
 * Legacy password-only phone auth is removed.
 * Use /api/auth/phone/start then /api/auth/phone/verify (SMS OTP).
 * Until Twilio secrets are configured, phone signup stays disabled.
 */
export async function POST() {
  if (!smsConfigured()) {
    return Response.json(
      {
        error: "sms_unavailable",
        message:
          "Phone signup requires SMS verification. Use email registration or configure Twilio.",
      },
      { status: 503 },
    );
  }
  return Response.json(
    {
      error: "use_otp_flow",
      message: "Call /api/auth/phone/start then /api/auth/phone/verify",
    },
    { status: 410 },
  );
}

export async function GET() {
  return Response.json({
    smsConfigured: smsConfigured(),
    flow: ["POST /api/auth/phone/start", "POST /api/auth/phone/verify"],
  });
}
