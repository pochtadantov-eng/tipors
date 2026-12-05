import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { requireUser } from "@/lib/session";
import { getCallForUser } from "@/lib/calls";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id: callId } = await ctx.params;
  const call = await getCallForUser(callId, user.id);
  if (!call) return Response.json({ error: "not_found" }, { status: 404 });

  const role = call.caller_id === user.id ? "caller" : "callee";
  const peerName =
    role === "caller" ? call.callee_name : call.caller_name;

  return Response.json(
    {
      call: {
        id: call.id,
        callerId: call.caller_id,
        calleeId: call.callee_id,
        status: call.status,
        peerName: peerName ?? "Пользователь",
        role,
      },
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function PATCH(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const { id: callId } = await ctx.params;
  const call = await getCallForUser(callId, user.id);
  if (!call) return Response.json({ error: "not_found" }, { status: 404 });

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }
  const action =
    typeof json === "object" && json && "action" in json
      ? String((json as { action: string }).action)
      : "";

  if (action === "accept") {
    if (call.callee_id !== user.id || call.status !== "ringing") {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    await sql(
      `UPDATE calls SET status = 'active', answered_at = NOW() WHERE id = $1`,
      [callId],
    );
    return Response.json({ ok: true, status: "active" });
  }

  if (action === "reject") {
    if (call.callee_id !== user.id || call.status !== "ringing") {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }
    await sql(
      `UPDATE calls SET status = 'rejected', ended_at = NOW() WHERE id = $1`,
      [callId],
    );
    return Response.json({ ok: true, status: "rejected" });
  }

  if (action === "hangup") {
    if (!["ringing", "active"].includes(call.status)) {
      return Response.json({ ok: true, status: call.status });
    }
    const next = call.status === "ringing" ? "missed" : "ended";
    await sql(
      `UPDATE calls SET status = $2, ended_at = NOW() WHERE id = $1`,
      [callId, next],
    );
    await sql(
      `INSERT INTO call_signals (id, call_id, from_user_id, kind, payload)
       VALUES ($1, $2, $3, 'hangup', '{}'::jsonb)`,
      [id("sig"), callId, user.id],
    );
    return Response.json({ ok: true, status: next });
  }

  return Response.json({ error: "invalid_body" }, { status: 400 });
}
