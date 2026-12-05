import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { requireUser } from "@/lib/session";
import { getCallForUser } from "@/lib/calls";
import { limitedResponse, rateLimit } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

const postSchema = z.object({
  kind: z.enum(["offer", "answer", "ice"]),
  payload: z.record(z.string(), z.unknown()),
});

export async function GET(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id: callId } = await ctx.params;
  const call = await getCallForUser(callId, user.id);
  if (!call) return Response.json({ error: "not_found" }, { status: 404 });

  const url = new URL(request.url);
  const after = url.searchParams.get("after");

  const signals = after
    ? await sql<{
        id: string;
        from_user_id: string;
        kind: string;
        payload: unknown;
        created_at: string;
      }>(
        `SELECT id, from_user_id, kind, payload, created_at::text
         FROM call_signals
         WHERE call_id = $1 AND created_at > $2::timestamptz AND from_user_id <> $3
         ORDER BY created_at ASC
         LIMIT 100`,
        [callId, after, user.id],
      )
    : await sql<{
        id: string;
        from_user_id: string;
        kind: string;
        payload: unknown;
        created_at: string;
      }>(
        `SELECT id, from_user_id, kind, payload, created_at::text
         FROM call_signals
         WHERE call_id = $1 AND from_user_id <> $2
         ORDER BY created_at ASC
         LIMIT 100`,
        [callId, user.id],
      );

  return Response.json(
    {
      status: call.status,
      signals: signals.map((s) => ({
        id: s.id,
        kind: s.kind,
        payload: s.payload,
        createdAt: s.created_at,
        fromUserId: s.from_user_id,
      })),
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id: callId } = await ctx.params;
  const call = await getCallForUser(callId, user.id);
  if (!call) return Response.json({ error: "not_found" }, { status: 404 });
  if (!["ringing", "active"].includes(call.status)) {
    return Response.json({ error: "call_ended" }, { status: 409 });
  }

  const limited = await rateLimit(`call-signal:${user.id}`, 120, 60_000);
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = postSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const signalId = id("sig");
  await sql(
    `INSERT INTO call_signals (id, call_id, from_user_id, kind, payload)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      signalId,
      callId,
      user.id,
      parsed.data.kind,
      JSON.stringify(parsed.data.payload),
    ],
  );

  return Response.json({ ok: true, id: signalId }, { status: 201 });
}
