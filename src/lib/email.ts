/** Resend email delivery for ownership codes. */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Local PGlite only — never on published host. */
export function allowLocalLogTransport(): boolean {
  return (
    !process.env.CURSOR_APP_ID &&
    !process.env.VERCEL &&
    !process.env.DATABASE_URL
  );
}

/** True when we can deliver a code (Resend or local console fallback). */
export function emailDeliveryReady(): boolean {
  return emailConfigured() || allowLocalLogTransport();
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
    console.error("[email] resend_failed", res.status, body.slice(0, 300));
    const lower = body.toLowerCase();
    if (
      lower.includes("only send testing emails") ||
      lower.includes("verify a domain") ||
      lower.includes("domain is not verified") ||
      lower.includes("not verified")
    ) {
      throw new Error("email_domain_required");
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error("email_send_failed");
    }
    throw new Error("email_send_failed");
  }
}
