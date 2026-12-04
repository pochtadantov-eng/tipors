import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { listMessages } from "@/lib/messages";
import { assertMember, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const { id: conversationId } = await ctx.params;
  if (!(await assertMember(conversationId, user.id))) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const after = url.searchParams.get("after");
  const messages = await listMessages(conversationId, after);
  return Response.json({ messages }, {
    headers: { "cache-control": "private, no-store" },
  });
}

const postSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export async function POST(request: Request, ctx: Ctx) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const { id: conversationId } = await ctx.params;
  if (!(await assertMember(conversationId, user.id))) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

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

  const messageId = id("msg");
  await sql(
    `INSERT INTO messages (id, conversation_id, sender_id, body) VALUES ($1, $2, $3, $4)`,
    [messageId, conversationId, user.id, parsed.data.body],
  );

  await audit(user.id, "message.created", "conversation", conversationId, {
    messageId,
    length: parsed.data.body.length,
  });

  const rows = await listMessages(conversationId);
  const message = rows.find((m) => m.id === messageId);
  return Response.json({ message }, { status: 201 });
}
