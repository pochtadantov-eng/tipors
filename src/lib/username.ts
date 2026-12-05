import { sql } from "./db";

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[^a-z0-9_]/g, "");
}

export function isValidUsername(username: string): boolean {
  return USERNAME_RE.test(username);
}

/** Build a candidate from email or display name. */
export function suggestUsername(seed: string): string {
  const base = normalizeUsername(
    seed.includes("@") ? seed.split("@")[0] || seed : seed,
  ).slice(0, 24);
  if (base.length >= 3) return base;
  return `user_${base || "pulse"}`.slice(0, 32);
}

export async function usernameTaken(
  username: string,
  exceptUserId?: string,
): Promise<boolean> {
  const rows = exceptUserId
    ? await sql<{ id: string }>(
        `SELECT id FROM profiles
         WHERE lower(username) = $1 AND id <> $2
         LIMIT 1`,
        [username, exceptUserId],
      )
    : await sql<{ id: string }>(
        `SELECT id FROM profiles WHERE lower(username) = $1 LIMIT 1`,
        [username],
      );
  return rows.length > 0;
}

/** Assign a unique username if the profile has none. */
export async function ensureUsername(
  userId: string,
  seed: string,
): Promise<string | null> {
  const existing = await sql<{ username: string | null }>(
    `SELECT username FROM profiles WHERE id = $1`,
    [userId],
  );
  const current = existing[0]?.username;
  if (current) return current;

  let candidate = suggestUsername(seed);
  if (!isValidUsername(candidate)) {
    candidate = `u_${userId.replace(/[^a-z0-9]/gi, "").slice(-8)}`.toLowerCase();
  }

  for (let i = 0; i < 12; i++) {
    const tryName =
      i === 0
        ? candidate
        : `${candidate.slice(0, 24)}_${(i + Math.floor(Math.random() * 90)).toString(36)}`.slice(
            0,
            32,
          );
    if (!isValidUsername(tryName)) continue;
    if (await usernameTaken(tryName)) continue;
    try {
      await sql(`UPDATE profiles SET username = $2 WHERE id = $1 AND username IS NULL`, [
        userId,
        tryName,
      ]);
      const again = await sql<{ username: string | null }>(
        `SELECT username FROM profiles WHERE id = $1`,
        [userId],
      );
      return again[0]?.username ?? null;
    } catch {
      // Unique race — try another candidate.
    }
  }
  return null;
}

export async function setUsername(
  userId: string,
  raw: string,
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const username = normalizeUsername(raw);
  if (!isValidUsername(username)) {
    return { ok: false, error: "invalid_username" };
  }
  if (await usernameTaken(username, userId)) {
    return { ok: false, error: "username_taken" };
  }
  try {
    await sql(`UPDATE profiles SET username = $2 WHERE id = $1`, [
      userId,
      username,
    ]);
  } catch {
    return { ok: false, error: "username_taken" };
  }
  return { ok: true, username };
}
