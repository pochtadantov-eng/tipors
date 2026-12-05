import {
  clearSessionCookieHeader,
  revokeSession,
  userFromRequest,
} from "@/lib/mobile-auth";
import { audit } from "@/lib/audit";
import { rateLimit, clientKey } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const limited = await rateLimit(`logout:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: "rate_limited" },
      {
        status: 429,
        headers: { "retry-after": String(limited.retryAfterSec) },
      },
    );
  }

  const user = await userFromRequest(request);
  const revoked = await revokeSession(
    request.headers.get("authorization"),
    request,
  );
  if (user) {
    await audit(user.id, "auth.logout");
  }

  return Response.json(
    { ok: revoked },
    { headers: { "set-cookie": clearSessionCookieHeader() } },
  );
}
