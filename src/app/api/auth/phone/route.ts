import { z } from "zod";
import { sql } from "@/lib/db";
import { id } from "@/lib/ids";
import { audit } from "@/lib/audit";
import { createSession } from "@/lib/mobile-auth";
import { ensureWelcomeConversation } from "@/lib/session";

const schema = z.object({
  phone: z.string().trim().min(8).max(20),
  countryCode: z.string().trim().min(1).max(8).optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
});

function normalizePhone(raw: string, countryCode?: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  if (raw.trim().startsWith("+")) return `+${digits}`;
  const cc = (countryCode || "").replace(/\D/g, "");
  if (cc) return `+${cc}${digits.replace(new RegExp(`^${cc}`), "")}`;
  return `+${digits}`;
}

export async function POST(request: Request) {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const phone = normalizePhone(parsed.data.phone, parsed.data.countryCode);
  if (!phone) {
    return Response.json({ error: "invalid_phone" }, { status: 400 });
  }

  const existing = await sql<{
    id: string;
    display_name: string;
    email: string | null;
    phone: string | null;
  }>(`SELECT id, display_name, email, phone FROM profiles WHERE phone = $1`, [
    phone,
  ]);

  let userId: string;
  let displayName: string;
  let email: string | null = null;
  let created = false;

  if (existing[0]) {
    userId = existing[0].id;
    displayName = existing[0].display_name;
    email = existing[0].email;
    await sql(`UPDATE profiles SET last_seen_at = NOW() WHERE id = $1`, [
      userId,
    ]);
    await audit(userId, "auth.phone_login");
  } else {
    userId = id("usr");
    displayName =
      parsed.data.displayName?.trim() ||
      `User ${phone.slice(-4)}`;
    await sql(
      `INSERT INTO profiles (id, display_name, email, phone)
       VALUES ($1, $2, NULL, $3)`,
      [userId, displayName, phone],
    );
    await ensureWelcomeConversation(userId, displayName);
    await audit(userId, "auth.phone_register");
    created = true;
  }

  const token = await createSession(userId);

  return Response.json(
    {
      token,
      created,
      user: { id: userId, displayName, email, phone },
    },
    { status: created ? 201 : 200 },
  );
}
