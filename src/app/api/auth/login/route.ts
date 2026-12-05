import { z } from "zod";
import { sql } from "@/lib/db";
import { audit } from "@/lib/audit";
import { createSession, verifyPassword } from "@/lib/mobile-auth";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const limited = rateLimit(`login:${clientKey(request)}`, 10, 60_000);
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

  const email = parsed.data.email.toLowerCase();
  const emailLimited = rateLimit(`login-email:${email}`, 8, 60_000);
  if (!emailLimited.ok) return limitedResponse(emailLimited.retryAfterSec);

  const rows = await sql<{
    id: string;
    display_name: string;
    email: string | null;
    password_hash: string | null;
  }>(
    `SELECT id, display_name, email, password_hash FROM profiles WHERE email = $1`,
    [email],
  );

  const row = rows[0];
  if (!row?.password_hash) {
    return Response.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const ok = await verifyPassword(parsed.data.password, row.password_hash);
  if (!ok) {
    return Response.json({ error: "invalid_credentials" }, { status: 401 });
  }

  const token = await createSession(row.id);
  await audit(row.id, "auth.login");

  return Response.json({
    token,
    user: {
      id: row.id,
      displayName: row.display_name,
      email: row.email,
    },
  });
}
