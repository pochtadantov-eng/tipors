import { listMessages } from "@/lib/messages";
import { assertMember, requireUser } from "@/lib/session";
import { clientKey, limitedResponse, rateLimit } from "@/lib/rate-limit";

type Ctx = { params: Promise<{ id: string }> };

/** SSE stream: polls membership-scoped messages. Fine for ~1k users on one conversation. */
export async function GET(request: Request, ctx: Ctx) {
  const limited = await rateLimit(`sse:${clientKey(request)}`, 20, 60_000);
  if (!limited.ok) return limitedResponse(limited.retryAfterSec);

  const user = await requireUser(request);
  if (user instanceof Response) return user;

  const userLimited = await rateLimit(`sse-user:${user.id}`, 30, 60_000);
  if (!userLimited.ok) return limitedResponse(userLimited.retryAfterSec);

  const { id: conversationId } = await ctx.params;
  if (!(await assertMember(conversationId, user.id))) {
    return Response.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  let cursor = url.searchParams.get("after");

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      send("ready", { ok: true });

      const tick = async () => {
        if (closed) return;
        try {
          const messages = await listMessages(conversationId, cursor, 100);
          if (messages.length > 0) {
            cursor = messages[messages.length - 1]!.created_at;
            send("messages", { messages });
          } else {
            send("ping", { t: Date.now() });
          }
        } catch (error) {
          send("error", { message: "poll_failed" });
          console.error("[stream]", error);
        }
      };

      const interval = setInterval(() => {
        void tick();
      }, 1200);

      void tick();

      request.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
