import { sql } from "./db";

export type CallRow = {
  id: string;
  caller_id: string;
  callee_id: string;
  status: string;
  created_at: string;
  caller_name?: string;
  callee_name?: string;
};

export async function getCallForUser(
  callId: string,
  userId: string,
): Promise<CallRow | null> {
  const rows = await sql<CallRow>(
    `SELECT c.id, c.caller_id, c.callee_id, c.status, c.created_at::text,
            pc.display_name AS caller_name,
            pe.display_name AS callee_name
     FROM calls c
     INNER JOIN profiles pc ON pc.id = c.caller_id
     INNER JOIN profiles pe ON pe.id = c.callee_id
     WHERE c.id = $1 AND (c.caller_id = $2 OR c.callee_id = $2)`,
    [callId, userId],
  );
  return rows[0] ?? null;
}

export async function listIncomingCalls(userId: string) {
  return sql<CallRow>(
    `SELECT c.id, c.caller_id, c.callee_id, c.status, c.created_at::text,
            pc.display_name AS caller_name,
            pe.display_name AS callee_name
     FROM calls c
     INNER JOIN profiles pc ON pc.id = c.caller_id
     INNER JOIN profiles pe ON pe.id = c.callee_id
     WHERE c.callee_id = $1 AND c.status = 'ringing'
       AND c.created_at > NOW() - INTERVAL '2 minutes'
     ORDER BY c.created_at DESC
     LIMIT 5`,
    [userId],
  );
}
