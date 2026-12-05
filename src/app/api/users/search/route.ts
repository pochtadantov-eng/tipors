import { sql } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { normalizeUsername } from "@/lib/username";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";

/** Search Pulse users by username (and display name prefix). */
export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const limited = await rateLimit(
    `user-search:${clientKey(request)}`,
    40,
    60_000,
  );
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

  const url = new URL(request.url);
  const raw = (url.searchParams.get("q") || "").trim();
  if (raw.length < 1) {
    return Response.json({ users: [] });
  }

  const q = normalizeUsername(raw.replace(/^@/, "")) || raw.toLowerCase();
  if (q.length < 1) {
    return Response.json({ users: [] });
  }

  const rows = await sql<{
    id: string;
    display_name: string;
    username: string;
  }>(
    `SELECT id, display_name, username
     FROM profiles
     WHERE id <> $1
       AND id <> 'usr_pulse_ai'
       AND password_hash IS NOT NULL
       AND username IS NOT NULL
       AND (
         lower(username) LIKE $2 || '%'
         OR lower(display_name) LIKE $2 || '%'
       )
     ORDER BY
       CASE WHEN lower(username) = $2 THEN 0
            WHEN lower(username) LIKE $2 || '%' THEN 1
            ELSE 2 END,
       username ASC
     LIMIT 12`,
    [user.id, q],
  );

  return Response.json(
    {
      users: rows.map((r) => ({
        id: r.id,
        displayName: r.display_name,
        username: r.username,
      })),
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
