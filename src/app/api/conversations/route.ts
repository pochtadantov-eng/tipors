import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { listConversations } from "@/lib/messages";
import { requireUser } from "@/lib/session";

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
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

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

  const conversationId = id("cnv");
  const title = parsed.data.title ?? "Новый чат";
  const members = Array.from(new Set([user.id, ...parsed.data.memberIds]));

  await sql(
    `INSERT INTO conversations (id, kind, title, created_by) VALUES ($1, $2, $3, $4)`,
    [conversationId, members.length > 2 ? "group" : "dm", title, user.id],
  );

  for (const memberId of members) {
    const exists = await sql(`SELECT 1 FROM profiles WHERE id = $1`, [memberId]);
    if (exists.length === 0 && memberId !== user.id) continue;
    await sql(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [conversationId, memberId],
    );
  }

  await audit(user.id, "conversation.created", "conversation", conversationId, {
    memberCount: members.length,
  });

  return Response.json({ id: conversationId }, { status: 201 });
}
