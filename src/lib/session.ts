import { getIdentity } from "../../cursor/identity";
import { sql } from "./db";
import { audit } from "./audit";
import { userFromRequest } from "./mobile-auth";
import { ensureUsername } from "./username";

export type SessionUser = {
  id: string;
  displayName: string;
  username: string | null;
  email: string | null;
  phone?: string | null;
};

export async function requireUser(
  request: Request,
): Promise<SessionUser | Response> {
  // Pulse sessions only (cookie or Bearer). No Cursor-identity bypass on public app.
  const sessionUser = await userFromRequest(request);
  if (sessionUser) {
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      sessionUser.id,
    ]);
    const username =
      sessionUser.username ||
      (await ensureUsername(
        sessionUser.id,
        sessionUser.email || sessionUser.displayName || sessionUser.id,
      ));
    return { ...sessionUser, username };
  }

  return Response.json({ error: "unauthorized" }, { status: 401 });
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

/** Stable bot profile for the built-in AI assistant chat. */
export const AI_ASSISTANT_ID = "usr_pulse_ai";
export const AI_ASSISTANT_NAME = "ИИ-ассистент";
export const AI_CHAT_TITLE = "ИИ-Pampik";

export async function ensureAiAssistantProfile() {
  const existing = await sql<{ id: string }>(
    `SELECT id FROM profiles WHERE id = $1`,
    [AI_ASSISTANT_ID],
  );
  if (existing.length > 0) return;
  await sql(
    `INSERT INTO profiles (id, display_name, email, password_hash)
     VALUES ($1, $2, NULL, NULL)`,
    [AI_ASSISTANT_ID, AI_ASSISTANT_NAME],
  );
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

  await ensureAiAssistantProfile();

  const { id } = await import("./ids");
  const conversationId = id("cnv");
  const messageId = id("msg");

  await sql(
    `INSERT INTO conversations (id, kind, title, created_by) VALUES ($1, 'ai', $2, $3)`,
    [conversationId, AI_CHAT_TITLE, userId],
  );
  await sql(
    `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)`,
    [conversationId, userId],
  );
  await sql(
    `INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [conversationId, AI_ASSISTANT_ID],
  );
  await sql(
    `INSERT INTO messages (id, conversation_id, sender_id, body) VALUES ($1, $2, $3, $4)`,
    [
      messageId,
      conversationId,
      AI_ASSISTANT_ID,
      `Привет, ${displayName}! Я ИИ-ассистент Pulse. Пока я учусь — скоро стану умнее. Пиши сюда, сообщения сохраняются.`,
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
  const sessionUser = await userFromRequest(request);
  if (sessionUser) return sessionUser;
  const identity = await getIdentity(request);
  if (!identity.verified) return null;
  return {
    id: identity.sub,
    displayName: identity.name || identity.email || identity.sub,
    username: null,
    email: identity.email || null,
  };
}
