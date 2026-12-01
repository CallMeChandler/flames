import { env } from "@/lib/env";
import { getSessionUser } from "@/lib/authorization/actor";
import { devBus } from "@/lib/realtime";
import { userChannel, type RealtimeEvent } from "@/lib/realtime/events";

export const dynamic = "force-dynamic";

/** LOCAL DEVELOPMENT SUBSTITUTE for Ably: Server-Sent Events from the in-process bus. */
export async function GET(req: Request) {
  if (env().REALTIME_PROVIDER !== "dev") return new Response(null, { status: 404 });
  const user = await getSessionUser();
  if (!user) return new Response(null, { status: 401 });
  const channel = userChannel(user.userId);
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (ev: RealtimeEvent) =>
        controller.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`));
      const ping = setInterval(() => controller.enqueue(enc.encode(`: ping\n\n`)), 25_000);
      devBus().on(channel, send);
      controller.enqueue(enc.encode(`: connected\n\n`));
      cleanup = () => {
        clearInterval(ping);
        devBus().off(channel, send);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
    },
  });
}
