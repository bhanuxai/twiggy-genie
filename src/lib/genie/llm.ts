// Minimal client for any OpenAI-compatible chat API (Groq by default). The model is a setting because
// hosted models get retired often.
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: unknown } };
export type Reply = { content: string | null; tool_calls?: ToolCall[]; usage?: { prompt: number; completion: number } };
export type LLM = (messages: Message[], tools: ToolSpec[], onText?: (chunk: string) => void) => Promise<Reply>;

// Reads an OpenAI-style server-sent stream, passing text on as it arrives and stitching tool calls together.
export async function readStream(body: ReadableStream<Uint8Array>, onText?: (chunk: string) => void): Promise<Reply> {
  let content = "", buffer = "", usage: Reply["usage"];
  const calls: ToolCall[] = [];
  const reader = body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { value, done } = await reader.read();
    buffer += done ? "\n" : decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const json = JSON.parse(data);
      if (json.error) throw new LLMError("The model stopped with an error. Try again.");
      const u = json.usage ?? json.x_groq?.usage;
      if (u) usage = { prompt: u.prompt_tokens, completion: u.completion_tokens };
      const delta = json.choices?.[0]?.delta;
      if (delta?.content) { content += delta.content; onText?.(delta.content); }
      for (const t of delta?.tool_calls ?? []) {
        const c = (calls[t.index ?? 0] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
        if (t.id) c.id = t.id;
        if (t.function?.name) c.function.name += t.function.name;
        if (t.function?.arguments) c.function.arguments += t.function.arguments;
      }
    }
    if (done) break;
  }
  if (!content && !calls.length) throw new LLMError("The model sent an empty reply. Try again.");
  return { content: content || null, tool_calls: calls.length ? calls.filter(Boolean) : undefined, usage };
}

export class LLMError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const groq: LLM = async (messages, tools, onText) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new LLMError("Genie isn't set up yet: GROQ_API_KEY is missing on the server.");
  const base = process.env.LLM_BASE_URL || "https://api.groq.com/openai/v1";
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      // An empty tools list is rejected by some providers, so leave it out.
      body: JSON.stringify({ model, messages, ...(tools.length ? { tools } : {}), temperature: 0.2, stream: true, stream_options: { include_usage: true } }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok && res.body) return readStream(res.body, onText);
    const wait = Number(res.headers.get("retry-after") ?? 2);
    // One retry for a short rate-limit pause or a bad tool call from the model.
    if (attempt === 0 && (res.status === 400 || (res.status === 429 && wait <= 15))) {
      if (res.status === 429) await sleep(wait * 1000);
      continue;
    }
    console.error("LLM error", res.status, await res.text());
    throw new LLMError(res.status === 429
      ? "Genie has hit the model's rate limit. Wait a minute and try again."
      : "Genie couldn't reach the model. Try again.");
  }
};
