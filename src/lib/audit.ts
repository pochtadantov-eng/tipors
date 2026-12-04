import { sql } from "./db";
import { id } from "./ids";

export async function audit(
  actorId: string | null,
  action: string,
  targetType?: string,
  targetId?: string,
  meta?: Record<string, unknown>,
) {
  await sql(
    `INSERT INTO audit_events (id, actor_id, action, target_type, target_id, meta_json)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id("aud"),
      actorId,
      action,
      targetType ?? null,
      targetId ?? null,
      meta ? JSON.stringify(meta) : null,
    ],
  );
}
