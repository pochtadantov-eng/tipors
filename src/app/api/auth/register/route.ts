import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { createSession, hashPassword } from "@/lib/mobile-auth";
import { ensureWelcomeConversation, upsertProfile } from "@/lib/session";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(128),
  displayName: z.string().trim().min(1).max(80).optional(),
});

export async function POST(request: Request) {
  const limited = rateLimit(`register:${clientKey(request)}`, 5, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "retry-after": String(limited.retryAfterSec) },
      },
    );
  }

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
  const existing = await sql(`SELECT 1 FROM profiles WHERE email = $1`, [email]);
  if (existing.length > 0) {
    return Response.json({ error: "email_taken" }, { status: 409 });
  }

  const userId = id("usr");
  const displayName =
    parsed.data.displayName?.trim() || email.split("@")[0] || "User";
  const passwordHash = await hashPassword(parsed.data.password);

  await upsertProfile(userId, displayName, email, passwordHash);
  await ensureWelcomeConversation(userId, displayName);
  const token = await createSession(userId);
  await audit(userId, "auth.register");

  return Response.json(
    {
      token,
      user: { id: userId, displayName, email },
    },
    { status: 201 },
  );
}
