// Minimal client for any OpenAI-compatible chat API (Groq by default). The model is a setting because
// hosted models get retired often.
export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: unknown } };
export type LLM = (messages: Message[], tools: ToolSpec[]) => Promise<{ content: string | null; tool_calls?: ToolCall[] }>;

export class LLMError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const groq: LLM = async (messages, tools) => {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new LLMError("Genie isn't set up yet: GROQ_API_KEY is missing on the server.");
  const base = process.env.LLM_BASE_URL || "https://api.groq.com/openai/v1";
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model, messages, tools, temperature: 0.2 }),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) {
      const message = (await res.json()).choices?.[0]?.message;
      if (!message) throw new LLMError("The model sent an empty reply. Try again.");
      return { content: message.content ?? null, tool_calls: message.tool_calls };
    }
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
