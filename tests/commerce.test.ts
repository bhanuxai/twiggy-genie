import { before, test } from "node:test";
import assert from "node:assert/strict";
import { setupTestDb } from "./db";

let svc: typeof import("../src/lib/commerce/service");
let makeUser: (p: { diet: "veg" | "jain" | "eggetarian" | "nonveg"; allergens: string[]; city: string; budget?: number }) => Promise<any>;

before(async () => {
  const db = await setupTestDb();
  svc = await import("../src/lib/commerce/service");
  const { schema } = await import("../src/db");
  makeUser = async (p) => (await db.insert(schema.users).values({
    email: `t${Math.random()}@x.dev`, city: p.city, diet: p.diet, allergens: p.allergens, defaultBudget: p.budget ?? 500,
  }).returning())[0];
});

test("seeded dataset and menu for R001", async () => {
  const u = await makeUser({ diet: "nonveg", allergens: [], city: "Bengaluru" });
  const m = await svc.getMenu(u, "R001");
  assert.equal(m.dishes.length, 25);
  assert.ok(m.restaurant.travel_minutes! > 0);
});

test("search respects diet, allergen, price and ETA", async () => {
  const u = await makeUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
  const rs = await svc.searchRestaurants(u, { min_spice: 3, max_price: 300, max_eta_minutes: 30 });
  assert.ok(rs.length > 0);
  for (const r of rs) for (const d of r.matching_dishes) {
    assert.equal(d.is_veg, true); assert.ok(!d.allergens.includes("peanut"));
    assert.ok(d.price <= 300 && d.eta_minutes! <= 30 && d.spice_level >= 3);
  }
});

test("unsafe dish can't be added; closed restaurant can't take orders", async () => {
  const u = await makeUser({ diet: "veg", allergens: [], city: "Bengaluru" });
  await assert.rejects(svc.addToCart(u, "D0002", 1), /not suitable/); // Chettinad Chicken
  const closed = (await svc.getMenu(u, "R013")).dishes.find((d) => d.allowed_for_you)!;
  await assert.rejects(svc.addToCart(u, closed.id, 1), /closed/);
});

test("place_order needs a fresh confirmation for the same cart", async () => {
  const u = await makeUser({ diet: "veg", allergens: [], city: "Bengaluru" });
  await svc.addToCart(u, "D0001", 1);
  await assert.rejects(svc.placeOrder(u, "conf_fake"), /Confirmation id/);
  const p = await svc.previewOrder(u);
  await svc.addToCart(u, "D0001", 2); // cart changed after preview
  await assert.rejects(svc.placeOrder(u, p.confirmation_id), /cart changed/);
  const p2 = await svc.previewOrder(u);
  const order = await svc.placeOrder(u, p2.confirmation_id);
  assert.equal(order.status, "PLACED");
  await assert.rejects(svc.placeOrder(u, p2.confirmation_id), /Confirmation id|empty/); // can't reuse
  assert.equal((await svc.cancelOrder(u, order.order_id)).status, "CANCELLED");
});

test("orders above 2000 need the amount confirmed again", async () => {
  const u = await makeUser({ diet: "nonveg", allergens: [], city: "Bengaluru" });
  const menu = await svc.getMenu(u, "R001");
  const pricey = menu.dishes.filter((d) => d.allowed_for_you).sort((a, b) => b.price - a.price)[0];
  await svc.addToCart(u, pricey.id, Math.ceil(2100 / pricey.price));
  const p = await svc.previewOrder(u);
  assert.equal(p.requires_high_value_confirmation, true);
  await assert.rejects(svc.placeOrder(u, p.confirmation_id), /above ₹2000/);
  const ok = await svc.placeOrder(u, p.confirmation_id, true);
  assert.equal(ok.status, "PLACED");
});

test("users can't see each other's orders", async () => {
  const a = await makeUser({ diet: "veg", allergens: [], city: "Bengaluru" });
  const b = await makeUser({ diet: "veg", allergens: [], city: "Bengaluru" });
  await svc.addToCart(a, "D0001", 1);
  const o = await svc.placeOrder(a, (await svc.previewOrder(a)).confirmation_id);
  await assert.rejects(svc.trackOrder(b, o.order_id), /not found/);
});
