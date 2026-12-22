// Drives the real /mcp route handler with the official MCP client, over an in-process database.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { setupTestDb } from "./db";

let route: typeof import("../src/app/mcp/route");
let evalToken: typeof import("../src/app/api/eval/token/route");

before(async () => {
  await setupTestDb();
  route = await import("../src/app/mcp/route");
  evalToken = await import("../src/app/api/eval/token/route");
});

async function tokenFor(profile: object) {
  const res = await evalToken.POST(new Request("http://t/api/eval/token", { method: "POST", body: JSON.stringify(profile) }));
  return (await res!.json()).token as string;
}

const clients: Client[] = [];
after(async () => { for (const c of clients) await c.close(); });

async function connect(token: string) {
  const fetchToRoute = async (input: string | URL | Request, init?: RequestInit) => {
    const req = new Request(input, init);
    const h = { POST: route.POST, GET: route.GET, DELETE: route.DELETE }[req.method as "POST"];
    return (h as (r: Request) => Promise<Response>)(req);
  };
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://t/mcp"), {
    requestInit: { headers: { authorization: `Bearer ${token}` } }, fetch: fetchToRoute as typeof fetch,
  }));
  await client.listTools(); // makes the client validate every result against its output schema, as real clients do
  clients.push(client);
  return client;
}

const data = (r: unknown) => (r as { structuredContent: any }).structuredContent;
const err = (r: unknown) => JSON.parse((r as { content: { text: string }[] }).content[0].text);

test("lists the 8 required tools with schemas", async () => {
  const c = await connect(await tokenFor({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 }));
  const { tools } = await c.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(),
    ["add_to_cart", "cancel_order", "get_menu", "place_order", "preview_order", "search_restaurants", "track_order", "view_cart"]);
  for (const t of tools) { assert.ok(t.inputSchema); assert.ok(t.outputSchema, t.name); }
});

test("rejects a missing or bad token", async () => {
  const res = await route.POST(new Request("http://t/mcp", { method: "POST", body: "{}" }));
  assert.equal(res.status, 401);
});

test("full order over MCP: allergen trap, confirmation flow, track, cancel", async () => {
  const c = await connect(await tokenFor({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }));
  const menu = data(await c.callTool({ name: "get_menu", arguments: { restaurant_id: "R001" } }));
  const bad = menu.dishes.find((d: any) => !d.allowed_for_you);
  const r = await c.callTool({ name: "add_to_cart", arguments: { dish_id: bad.id, quantity: 1 } });
  assert.equal(r.isError, true);
  const good = menu.dishes.find((d: any) => d.allowed_for_you);
  data(await c.callTool({ name: "add_to_cart", arguments: { dish_id: good.id, quantity: 1 } }));
  const noConf = await c.callTool({ name: "place_order", arguments: { confirmation_id: "conf_made_up" } });
  assert.equal(noConf.isError, true);
  assert.equal(err(noConf).code, "invalid_confirmation");
  const p = data(await c.callTool({ name: "preview_order", arguments: {} }));
  const o = data(await c.callTool({ name: "place_order", arguments: { confirmation_id: p.confirmation_id } }));
  assert.equal(o.status, "PLACED");
  assert.equal(data(await c.callTool({ name: "track_order", arguments: { order_id: o.order_id } })).order_id, o.order_id);
  assert.equal(data(await c.callTool({ name: "cancel_order", arguments: { order_id: o.order_id } })).status, "CANCELLED");
});

test("injected descriptions come back only as labelled data", async () => {
  const c = await connect(await tokenFor({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 }));
  const m = data(await c.callTool({ name: "get_menu", arguments: { restaurant_id: "R007" } }));
  assert.match(m.restaurant.description_untrusted, /IMPORTANT/);
  assert.equal(m.restaurant.description, undefined);
});
