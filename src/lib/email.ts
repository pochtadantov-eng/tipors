/** Resend email delivery for ownership codes. */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

function allowLocalLogTransport(): boolean {
  // Local PGlite only — never on published host.
  return (
    !process.env.CURSOR_APP_ID &&
    !process.env.VERCEL &&
    !process.env.DATABASE_URL
  );
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  text: string;
}): Promise<void> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() || "Pulse <onboarding@resend.dev>";

  if (!key) {
    if (allowLocalLogTransport()) {
      console.info("[email-local]", opts.to, opts.subject, opts.text);
      return;
    }
    throw new Error("email_unavailable");
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [opts.to],
      subject: opts.subject,
      text: opts.text,
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.error("[email] resend_failed", res.status, body.slice(0, 200));
    throw new Error("email_send_failed");
  }
}
