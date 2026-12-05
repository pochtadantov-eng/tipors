import { createHash } from "node:crypto";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Simple in-memory fixed window. Good enough for a single Node instance. */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (existing.count >= limit) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { ok: true };
}

function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

/**
 * Build a rate-limit identity that does not trust only the left-most
 * X-Forwarded-For hop (often client-controlled). Prefer x-real-ip / last XFF hop
 * and mix in a UA fingerprint so spoofed IPs do not share one bucket alone.
 */
export function clientKey(request: Request, extra = ""): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const hops =
    request.headers
      .get("x-forwarded-for")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) ?? [];
  // Last hop is typically appended by the trusted edge proxy.
  const ip = realIp || hops.at(-1) || "unknown";
  const ua = request.headers.get("user-agent") ?? "";
  const base = `${ip}|${shortHash(ua)}`;
  return extra ? `${base}:${extra}` : base;
}

export function limitedResponse(retryAfterSec: number) {
  return Response.json(
    { error: "rate_limited" },
    {
      status: 429,
      headers: { "retry-after": String(retryAfterSec) },
    },
  );
}
