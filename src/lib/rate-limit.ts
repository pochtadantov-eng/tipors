import { createHash } from "node:crypto";
import { sql } from "@/lib/db";

/**
 * Shared fixed-window limiter stored in Postgres/PGlite so every instance
 * sees the same counters (unlike in-memory Maps on serverless).
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ ok: true } | { ok: false; retryAfterSec: number }> {
  const resetAt = new Date(Date.now() + windowMs);
  const rows = await sql<{ hit_count: number; reset_at: string | Date }>(
    `INSERT INTO rate_limit_buckets (bucket_key, hit_count, reset_at)
     VALUES ($1, 1, $2)
     ON CONFLICT (bucket_key) DO UPDATE
     SET
       hit_count = CASE
         WHEN rate_limit_buckets.reset_at <= NOW() THEN 1
         ELSE rate_limit_buckets.hit_count + 1
       END,
       reset_at = CASE
         WHEN rate_limit_buckets.reset_at <= NOW() THEN EXCLUDED.reset_at
         ELSE rate_limit_buckets.reset_at
       END
     RETURNING hit_count, reset_at`,
    [key, resetAt.toISOString()],
  );

  const row = rows[0];
  if (!row) return { ok: true };

  if (row.hit_count > limit) {
    const end =
      typeof row.reset_at === "string"
        ? Date.parse(row.reset_at)
        : row.reset_at.getTime();
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((end - Date.now()) / 1000)),
    };
  }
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
