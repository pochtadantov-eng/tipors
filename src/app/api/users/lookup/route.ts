import { z } from "zod";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { normalizeUsername } from "@/lib/username";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";

const schema = z
  .object({
    email: z.string().email().max(200).optional(),
    username: z.string().trim().min(3).max(32).optional(),
  })
  .refine((v) => Boolean(v.email || v.username), {
    message: "email_or_username",
  });

/** Find another Pulse user by email or username to start a call/chat. */
export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const limited = await rateLimit(`user-lookup:${clientKey(request)}`, 30, 60_000);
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

  let rows: { id: string; display_name: string; username: string | null; email: string | null }[] =
    [];

  if (parsed.data.username) {
    const username = normalizeUsername(parsed.data.username.replace(/^@/, ""));
    rows = await sql(
      `SELECT id, display_name, username, email FROM profiles
       WHERE lower(username) = $1 AND id <> $2 AND password_hash IS NOT NULL
       LIMIT 1`,
      [username, user.id],
    );
  } else if (parsed.data.email) {
    const email = parsed.data.email.toLowerCase();
    rows = await sql(
      `SELECT id, display_name, username, email FROM profiles
       WHERE lower(email) = $1 AND id <> $2 AND password_hash IS NOT NULL
       LIMIT 1`,
      [email, user.id],
    );
  }

  const row = rows[0];
  if (!row) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }
  return Response.json({
    user: {
      id: row.id,
      displayName: row.display_name,
      username: row.username,
      email: row.email,
    },
  });
}
