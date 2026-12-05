/** Legacy password-only login is disabled — email code required on every sign-in. */
export async function POST() {
  return Response.json(
    {
      error: "email_code_required",
      message: "Use /api/auth/email/start then /api/auth/email/verify",
    },
    { status: 410 },
  );
}
