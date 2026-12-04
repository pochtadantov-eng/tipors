import { requireIdentity } from "../../cursor/identity";
import { sql } from "./db";
import { audit } from "./audit";

export type SessionUser = {
  id: string;
  displayName: string;
  email: string | null;
};

export async function requireUser(
  request: Request,
): Promise<SessionUser | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const userId = identity.sub;
  const email = identity.email?.trim() ? identity.email : null;
  const displayName =
    identity.name?.trim() ||
    email?.split("@")[0] ||
    `user_${userId.slice(0, 6)}`;

  const existing = await sql<{ id: string }>(
    "SELECT id FROM profiles WHERE id = $1",
    [userId],
  );

  if (existing.length === 0) {
    await sql(
      `INSERT INTO profiles (id, display_name, email) VALUES ($1, $2, $3)`,
      [userId, displayName, email],
    );
    await audit(userId, "profile.created");
    await ensureWelcomeConversation(userId, displayName);
  } else {
    await sql(
      `UPDATE profiles SET last_seen_at = NOW(), display_name = $2, email = COALESCE($3, email) WHERE id = $1`,
      [userId, displayName, email],
    );
  }

  return { id: userId, displayName, email };
}

async function ensureWelcomeConversation(userId: string, displayName: string) {
  const rows = await sql<{ c: string }>(
    `SELECT COUNT(*)::text AS c FROM conversation_members WHERE user_id = $1`,
    [userId],
  );
  if (Number(rows[0]?.c ?? 0) > 0) return;

  const { id } = await import("./ids");
  const conversationId = id("cnv");
  const messageId = id("msg");

  await sql(
    `INSERT INTO conversations (id, kind, title, created_by) VALUES ($1, 'group', $2, $3)`,
    [conversationId, "Общий чат", userId],
  );
  await sql(
    `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)`,
    [conversationId, userId],
  );
  await sql(
    `INSERT INTO messages (id, conversation_id, sender_id, body) VALUES ($1, $2, $3, $4)`,
    [
      messageId,
      conversationId,
      userId,
      `Привет, ${displayName}! Это твой мессенджер. Пиши сюда — сообщения сохраняются и обновляются в реальном времени.`,
    ],
  );
}

export async function assertMember(
  conversationId: string,
  userId: string,
): Promise<boolean> {
  const rows = await sql(
    `SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2`,
    [conversationId, userId],
  );
  return rows.length > 0;
}
