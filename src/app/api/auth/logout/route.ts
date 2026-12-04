import { revokeSession, userFromBearer } from "@/lib/mobile-auth";
import { audit } from "@/lib/audit";
import { rateLimit, clientKey } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = rateLimit(`logout:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "retry-after": String(limited.retryAfterSec) },
      },
    );
  }

  const auth = request.headers.get("authorization");
  const user = await userFromBearer(auth);
  const revoked = await revokeSession(auth);
  if (user) {
    await audit(user.id, "auth.logout");
  }

  return Response.json({ ok: revoked });
}
