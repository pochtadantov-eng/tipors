import { sql } from "./db";

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_name: string;
};

export type ConversationRow = {
  id: string;
  kind: string;
  title: string | null;
  created_at: string;
  last_body: string | null;
  last_at: string | null;
};

export async function listConversations(userId: string) {
  return sql<ConversationRow>(
    `SELECT c.id, c.kind, c.title, c.created_at::text,
            (
              SELECT m.body FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC LIMIT 1
            ) AS last_body,
            (
              SELECT m.created_at::text FROM messages m
              WHERE m.conversation_id = c.id
              ORDER BY m.created_at DESC LIMIT 1
            ) AS last_at
     FROM conversations c
     INNER JOIN conversation_members cm ON cm.conversation_id = c.id
     WHERE cm.user_id = $1
     ORDER BY COALESCE(
       (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1),
       c.created_at
     ) DESC`,
    [userId],
  );
}

export async function listMessages(
  conversationId: string,
  afterIso?: string | null,
  limit = 80,
) {
  if (afterIso) {
    return sql<MessageRow>(
      `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.created_at::text,
              p.display_name AS sender_name
       FROM messages m
       INNER JOIN profiles p ON p.id = m.sender_id
       WHERE m.conversation_id = $1 AND m.created_at > $2::timestamptz
       ORDER BY m.created_at ASC
       LIMIT $3`,
      [conversationId, afterIso, limit],
    );
  }
  return sql<MessageRow>(
    `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.created_at::text,
            p.display_name AS sender_name
     FROM messages m
     INNER JOIN profiles p ON p.id = m.sender_id
     WHERE m.conversation_id = $1
     ORDER BY m.created_at ASC
     LIMIT $2`,
    [conversationId, limit],
  );
}
