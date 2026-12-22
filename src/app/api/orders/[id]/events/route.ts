// G3: pushes order status to the page over Server-Sent Events. A serverless request can't stay open for a
// whole delivery, so it ends before the time limit and the browser's EventSource reconnects by itself.
import { userFromRequest } from "@/lib/auth";
import { error } from "@/lib/http";
import { trackOrder } from "@/lib/commerce/service";
import { GuardrailError } from "@/lib/commerce/guardrails";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await userFromRequest(req);
  if (!user) return error(401, "Not logged in");
  const { id } = await ctx.params;
  let first;
  try {
    first = await trackOrder(user, id);
  } catch (e) {
    if (e instanceof GuardrailError) return error(404, e.message);
    throw e;
  }
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let order = first;
      const until = Date.now() + 50_000;
      try {
        while (!req.signal.aborted) {
          controller.enqueue(encoder.encode(`retry: 2000\ndata: ${JSON.stringify(order)}\n\n`));
          if (order.status === "DELIVERED" || order.status === "CANCELLED" || Date.now() > until) break;
          await new Promise((r) => setTimeout(r, 3000));
          order = await trackOrder(user, id);
        }
        controller.close();
      } catch {
        // The browser went away, or the database hiccuped: EventSource will reconnect.
        try { controller.close(); } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
