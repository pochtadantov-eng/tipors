/** Legacy one-shot register is disabled — email ownership must be proven. */
export async function POST() {
  return Response.json(
    {
      error: "email_code_required",
      message: "Use /api/auth/email/start then /api/auth/email/verify",
    },
    { status: 410 },
  );
}
