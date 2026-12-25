// Genie with a scripted model, over the real MCP tools and an in-process database.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { setupTestDb } from "./db";
import type { LLM, Message, ToolCall } from "../src/lib/genie/llm";

let db: Awaited<ReturnType<typeof setupTestDb>>;
let runGenie: typeof import("../src/lib/genie/agent").runGenie;
let schema: typeof import("../src/db/schema");

before(async () => {
  db = await setupTestDb();
  ({ runGenie } = await import("../src/lib/genie/agent"));
  schema = await import("../src/db/schema");
});

async function newUser() {
  const [u] = await db.insert(schema.users).values({ email: `${crypto.randomUUID()}@t.local`, city: "Bengaluru", diet: "veg", allergens: ["peanut"] }).returning();
  return u;
}

const call = (name: string, args: object = {}): ToolCall => ({ id: crypto.randomUUID(), type: "function", function: { name, arguments: JSON.stringify(args) } });

function scripted(...calls: ToolCall[][]) {
  const seen: { messages: Message[]; tools: string[] }[] = [];
  const llm: LLM = async (messages, tools) => {
    seen.push({ messages: structuredClone(messages), tools: tools.map((t) => t.function.name) });
    const next = calls[seen.length - 1];
    return next ? { content: null, tool_calls: next } : { content: "Done" };
  };
  return { llm, seen };
}

test("model never gets place_order, and can't place an order by calling it anyway", async () => {
  const user = await newUser();
  const { llm, seen } = scripted([call("search_restaurants", { query: null, max_price: 300 })], [call("place_order", { confirmation_id: "x" })]);
  const events: any[] = [];
  await runGenie(user, [{ role: "user", content: "lunch" }], (e) => events.push(e), llm);
  assert.equal(seen[0].tools.length, 7);
  assert.ok(!seen[0].tools.includes("place_order"));
  const ends = events.filter((e) => e.type === "tool_end");
  assert.deepEqual(ends.map((e) => e.ok), [true, false]);
  assert.equal((await db.select().from(schema.orders).where(eq(schema.orders.userId, user.id))).length, 0);
});

test("preview goes to the app with its id, but the model never sees the id or descriptions", async () => {
  const user = await newUser();
  const svc = await import("../src/lib/commerce/service");
  const [found] = await svc.searchRestaurants(user, {});
  const { llm, seen } = scripted(
    [call("get_menu", { restaurant_id: found.id })],
    [call("add_to_cart", { dish_id: found.matching_dishes[0].id, quantity: 1 })],
    [call("preview_order")],
  );
  const events: any[] = [];
  await runGenie(user, [{ role: "user", content: "order it" }], (e) => events.push(e), llm);
  const preview = events.find((e) => e.type === "preview").preview;
  assert.match(preview.confirmation_id, /^conf_/);
  const toModel = JSON.stringify(seen.at(-1)!.messages);
  assert.ok(!toModel.includes(preview.confirmation_id));
  assert.ok(!toModel.includes("description_untrusted"));
  assert.ok(events.some((e) => e.type === "cart_changed"));
});

test("past orders are remembered for that user only", async () => {
  const user = await newUser();
  const svc = await import("../src/lib/commerce/service");
  const [found] = await svc.searchRestaurants(user, {});
  const dish = found.matching_dishes[0];
  await svc.addToCart(user, dish.id, 1);
  await svc.placeOrder(user, (await svc.previewOrder(user)).confirmation_id);
  for (const [who, remembered] of [[user, true], [await newUser(), false]] as const) {
    const { llm, seen } = scripted();
    await runGenie(who, [{ role: "user", content: "hi" }], () => {}, llm);
    assert.equal((seen[0].messages[0].content as string).includes(`They ordered before: ${dish.name}`), remembered);
  }
});

test("a typed yes places the previewed order without the model; other wording does not", async () => {
  const user = await newUser();
  const svc = await import("../src/lib/commerce/service");
  const { isYes } = await import("../src/lib/genie/agent");
  for (const t of ["yes", "Yes, place the order!", "haan", "ok confirm", "yes 2350"]) assert.ok(isYes(t), t);
  for (const t of ["no", "yes but make it two", "okra curry", "don't order it", "yesterday's order"]) assert.ok(!isYes(t), t);
  const [found] = await svc.searchRestaurants(user, {});
  await svc.addToCart(user, found.matching_dishes[0].id, 1);
  const preview = await svc.previewOrder(user);
  const { llm, seen } = scripted();
  const events: any[] = [];
  await runGenie(user, [{ role: "user", content: "yes" }], (e) => events.push(e), llm, preview.confirmation_id);
  assert.equal(seen.length, 0);
  assert.equal(events.find((e) => e.type === "order").order.status, "PLACED");
});

test("above ₹2000 a plain yes is not enough", async () => {
  const user = await newUser();
  const svc = await import("../src/lib/commerce/service");
  const [found] = await svc.searchRestaurants(user, {});
  const dish = [...found.matching_dishes].sort((a, b) => b.price - a.price)[0];
  const cart = await svc.addToCart(user, dish.id, 20);
  assert.ok(cart.total > 2000);
  const preview = await svc.previewOrder(user);
  const events: any[] = [];
  const say = (content: string) => runGenie(user, [{ role: "user", content }], (e) => events.push(e), scripted().llm, preview.confirmation_id);
  await say("yes");
  assert.ok(!events.some((e) => e.type === "order"));
  await say(`yes ${cart.total}`);
  assert.ok(events.some((e) => e.type === "order"));
});

test("a search that finds nothing: the model is told, and after the step limit it must answer without tools", async () => {
  const user = await newUser();
  const search = () => [call("search_restaurants", { query: "unicorn kebab" })];
  const base = scripted(search(), search(), search(), search(), search(), search(), search());
  // Like a real model given no tools: it can only reply with text.
  const llm: LLM = async (messages, tools) => (tools.length ? base.llm(messages, tools) : { content: "No unicorn kebab nearby. Want a paneer tikka instead?" });
  const events: any[] = [];
  await runGenie(user, [{ role: "user", content: "unicorn kebab" }], (e) => events.push(e), llm);
  assert.equal(base.seen.length, 6);
  assert.match(JSON.stringify(base.seen[1].messages.at(-1)), /Nothing matches in the user's city/);
  assert.equal(events.filter((e) => e.type === "tool_start").length, 6);
  assert.equal(events.find((e) => e.type === "text").text, "No unicorn kebab nearby. Want a paneer tikka instead?");
});
