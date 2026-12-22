// Genie chat. Streams one JSON event per line so the page can show each tool call as it happens.
import { z } from "zod";
import { userFromRequest } from "@/lib/auth";
import { error, parseBody } from "@/lib/http";
import { runGenie } from "@/lib/genie/agent";
import { LLMError } from "@/lib/genie/llm";

export const maxDuration = 60;

const schema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]), content: z.string().max(4000), notes: z.string().max(3000).optional(),
  })).min(1).max(50),
  pending_confirmation: z.string().max(100).optional(),
});

export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return error(401, "Not logged in");
  const body = await parseBody(req, schema);
  if ("response" in body) return body.response;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: unknown) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runGenie(user, body.data.messages, send, undefined, body.data.pending_confirmation);
      } catch (e) {
        if (!(e instanceof LLMError)) console.error(e);
        send({ type: "error", message: e instanceof LLMError ? e.message : "Something went wrong. Try again." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
