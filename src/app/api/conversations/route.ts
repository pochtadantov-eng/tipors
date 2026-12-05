import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { listConversations } from "@/lib/messages";
import { requireUser } from "@/lib/session";
import { limitedResponse, rateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  const conversations = await listConversations(user.id);
  return Response.json({ conversations }, {
    headers: { "cache-control": "private, no-store" },
  });
}

const createSchema = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  memberIds: z.array(z.string().min(1)).max(50).default([]),
  /** Open or create a 1:1 DM with this user (found via username search). */
  peerId: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const createLimited = await rateLimit(`cnv-create:${user.id}`, 10, 60_000);
  if (!createLimited.ok) return limitedResponse(createLimited.retryAfterSec);

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  if (parsed.data.peerId) {
    const peerId = parsed.data.peerId;
    if (peerId === user.id || peerId === "usr_pulse_ai") {
      return Response.json({ error: "invalid_body" }, { status: 400 });
    }
    const peers = await sql<{
      id: string;
      display_name: string;
      username: string | null;
    }>(
      `SELECT id, display_name, username FROM profiles
       WHERE id = $1 AND password_hash IS NOT NULL`,
      [peerId],
    );
    const peer = peers[0];
    if (!peer) {
      return Response.json({ error: "user_not_found" }, { status: 404 });
    }

    // Reuse existing DM between these two users.
    const existing = await sql<{ id: string }>(
      `SELECT c.id
       FROM conversations c
       INNER JOIN conversation_members a ON a.conversation_id = c.id AND a.user_id = $1
       INNER JOIN conversation_members b ON b.conversation_id = c.id AND b.user_id = $2
       WHERE c.kind = 'dm'
         AND (
           SELECT COUNT(*)::int FROM conversation_members m WHERE m.conversation_id = c.id
         ) = 2
       LIMIT 1`,
      [user.id, peerId],
    );
    if (existing[0]) {
      return Response.json({ id: existing[0].id, reused: true });
    }

    const conversationId = id("cnv");
    const title =
      peer.username
        ? `@${peer.username}`
        : peer.display_name;
    await sql(
      `INSERT INTO conversations (id, kind, title, created_by) VALUES ($1, 'dm', $2, $3)`,
      [conversationId, title, user.id],
    );
    await sql(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)`,
      [conversationId, user.id, peerId],
    );
    await audit(user.id, "conversation.dm", "conversation", conversationId, {
      peerId,
    });
    return Response.json({ id: conversationId }, { status: 201 });
  }

  // Other people cannot be added without their consent. Creator-only for now;
  // invites / accept flow can join members later.
  if (parsed.data.memberIds.length > 0) {
    return Response.json(
      { error: "member_consent_required" },
      { status: 403 },
    );
  }

  const conversationId = id("cnv");
  const title = parsed.data.title ?? "Новый чат";

  await sql(
    `INSERT INTO conversations (id, kind, title, created_by) VALUES ($1, $2, $3, $4)`,
    [conversationId, "group", title, user.id],
  );

  await sql(
    `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [conversationId, user.id],
  );

  await audit(user.id, "conversation.created", "conversation", conversationId, {
    memberCount: 1,
  });

  return Response.json({ id: conversationId }, { status: 201 });
}
