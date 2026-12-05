import { z } from "zod";
import { requireUser } from "@/lib/session";
import {
  readSessionToken,
  sessionCookieHeader,
} from "@/lib/mobile-auth";
import { setUsername } from "@/lib/username";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const headers: Record<string, string> = {
    "cache-control": "private, no-store",
  };
  const token = readSessionToken(request);
  if (token) {
    // Slide the browser cookie with the same 2-day idle window.
    headers["set-cookie"] = sessionCookieHeader(token);
  }

  return Response.json(user, { headers });
}

const patchSchema = z.object({
  username: z.string().trim().min(3).max(32),
});

/** Update public username (shown in profile, used in search). */
export async function PATCH(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const limited = await rateLimit(
    `me-patch:${clientKey(request)}`,
    10,
    60_000,
  );
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_username" }, { status: 400 });
  }

  const result = await setUsername(user.id, parsed.data.username);
  if (!result.ok) {
    const status = result.error === "username_taken" ? 409 : 400;
    return Response.json({ error: result.error }, { status });
  }

  return Response.json(
    {
      ...user,
      username: result.username,
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}
