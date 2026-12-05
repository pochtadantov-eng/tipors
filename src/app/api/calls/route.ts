import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/session";
import { limitedResponse, rateLimit } from "@/lib/rate-limit";
import { listIncomingCalls } from "@/lib/calls";

const startSchema = z.object({
  calleeId: z.string().min(1).max(80).optional(),
  calleeEmail: z.string().email().max(200).optional(),
});

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const incoming = await listIncomingCalls(user.id);
  return Response.json(
    { incoming },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const limited = await rateLimit(`call-start:${user.id}`, 8, 60_000);
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = startSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  let calleeId = parsed.data.calleeId ?? null;
  if (!calleeId && parsed.data.calleeEmail) {
    const email = parsed.data.calleeEmail.toLowerCase();
    const rows = await sql<{ id: string }>(
      `SELECT id FROM profiles
       WHERE lower(email) = $1 AND id <> $2 AND password_hash IS NOT NULL
       LIMIT 1`,
      [email, user.id],
    );
    calleeId = rows[0]?.id ?? null;
  }
  if (!calleeId || calleeId === user.id) {
    return Response.json({ error: "user_not_found" }, { status: 404 });
  }

  // One ringing call at a time per pair.
  await sql(
    `UPDATE calls SET status = 'missed', ended_at = NOW()
     WHERE status = 'ringing'
       AND ((caller_id = $1 AND callee_id = $2) OR (caller_id = $2 AND callee_id = $1))`,
    [user.id, calleeId],
  );

  const callId = id("call");
  await sql(
    `INSERT INTO calls (id, caller_id, callee_id, status) VALUES ($1, $2, $3, 'ringing')`,
    [callId, user.id, calleeId],
  );
  await audit(user.id, "call.started", "call", callId, { calleeId });

  const callee = await sql<{ display_name: string; email: string | null }>(
    `SELECT display_name, email FROM profiles WHERE id = $1`,
    [calleeId],
  );

  return Response.json(
    {
      call: {
        id: callId,
        callerId: user.id,
        calleeId,
        status: "ringing",
        peerName: callee[0]?.display_name ?? "Пользователь",
        peerEmail: callee[0]?.email ?? null,
        role: "caller",
      },
    },
    { status: 201 },
  );
}
