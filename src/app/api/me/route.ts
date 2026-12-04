import { requireUser } from "@/lib/session";

export async function GET(request: Request) {
  const user = await requireUser(request);
  if (user instanceof Response) return user;
  return Response.json(user, {
    headers: { "cache-control": "private, no-store" },
  });
}
