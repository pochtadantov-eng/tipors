import { getIdentity, requireIdentity } from "../../cursor/identity";
import { sql } from "./db";
import { audit } from "./audit";
import { userFromBearer } from "./mobile-auth";

export type SessionUser = {
  id: string;
  displayName: string;
  email: string | null;
  phone?: string | null;
};

export async function requireUser(
  request: Request,
): Promise<SessionUser | Response> {
  // IPA / mobile: Authorization Bearer <session>
  const bearerUser = await userFromBearer(request.headers.get("authorization"));
  if (bearerUser) {
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      bearerUser.id,
    ]);
    return bearerUser;
  }

  // Web (Cursor private/team app)
  const identity = await requireIdentity(request);
  if (identity instanceof Response) {
    // If Cursor identity missing, still 401 (mobile should send Bearer)
    return identity;
  }

  const userId = identity.sub;
  const email = identity.email?.trim() ? identity.email : null;
  const displayName =
    identity.name?.trim() ||
    email?.split("@")[0] ||
    `user_${userId.slice(0, 6)}`;

  await upsertProfile(userId, displayName, email);
  return { id: userId, displayName, email };
}

export async function upsertProfile(
  userId: string,
  displayName: string,
  email: string | null,
  passwordHash?: string | null,
) {
  const existing = await sql<{ id: string }>(
    "SELECT id FROM profiles WHERE id = $1",
    [userId],
  );

  if (existing.length === 0) {
    await sql(
      `INSERT INTO profiles (id, display_name, email, password_hash)
       VALUES ($1, $2, $3, $4)`,
      [userId, displayName, email, passwordHash ?? null],
    );
    await audit(userId, "profile.created");
    await ensureWelcomeConversation(userId, displayName);
  } else {
    await sql(
      `UPDATE profiles
       SET last_seen_at = NOW(),
           display_name = $2,
           email = COALESCE($3, email),
           password_hash = COALESCE($4, password_hash)
       WHERE id = $1`,
      [userId, displayName, email, passwordHash ?? null],
    );
  }
}

export async function ensureWelcomeConversation(
  userId: string,
  displayName: string,
) {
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

/** Optional probe — does not 401. */
export async function peekUser(request: Request): Promise<SessionUser | null> {
  const bearerUser = await userFromBearer(request.headers.get("authorization"));
  if (bearerUser) return bearerUser;
  const identity = await getIdentity(request);
  if (!identity.verified) return null;
  return {
    id: identity.sub,
    displayName: identity.name || identity.email || identity.sub,
    email: identity.email || null,
  };
}
