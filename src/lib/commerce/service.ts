// Twiggy commerce: search, menus, cart, preview/place/track/cancel. The REST routes, the MCP tools
// and Genie all call these functions, so the rules live in one place.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { distanceKm, travelMinutes, userPoint } from "./geo";
import { dishViolations, GuardrailError, HIGH_VALUE_LIMIT } from "./guardrails";
import { canCancel, currentStatus } from "./status";
import { isOpenNow } from "./hours";

const { restaurants, dishes, carts, cartItems, confirmations, orders, orderItems } = schema;
const CONFIRMATION_TTL_MS = 10 * 60 * 1000;
const DELIVERY_FEE = 30;

type Dish = typeof dishes.$inferSelect;
type Restaurant = typeof restaurants.$inferSelect;

// Restaurant descriptions come from outside and may contain prompt injections. We hand them back
// only as clearly labelled data, never mixed into instructions.
function publicRestaurant(r: Restaurant, user: User) {
  const here = userPoint(user);
  const km = here ? distanceKm(here, [r.lat, r.lng]) : null;
  return {
    id: r.id, name: r.name, cuisine: r.cuisine, city: r.city, rating: r.rating,
    is_open: isOpenNow(r), open_hours: r.openHours, price_band: r.priceBand,
    distance_km: km == null ? null : Math.round(km * 10) / 10,
    travel_minutes: km == null ? null : travelMinutes(km),
    description_untrusted: r.description,
  };
}

function publicDish(d: Dish, user: User, travel: number | null) {
  const blocked = dishViolations(user, d);
  return {
    id: d.id, restaurant_id: d.restaurantId, name: d.name, price: d.price, is_veg: d.isVeg, is_jain: d.isJain,
    has_egg: d.hasEgg, spice_level: d.spiceLevel, allergens: d.allergens, prep_minutes: d.prepMinutes,
    rating: d.rating, eta_minutes: travel == null ? null : d.prepMinutes + travel,
    allowed_for_you: blocked.length === 0, blocked_reasons: blocked,
  };
}

export type SearchFilters = {
  query?: string; cuisine?: string; veg_only?: boolean; max_price?: number; min_rating?: number;
  max_eta_minutes?: number; min_spice?: number; max_spice?: number; city?: string; include_closed?: boolean; limit?: number;
};

// Finds restaurants with at least one dish that matches every filter AND is safe for this user.
export async function searchRestaurants(user: User, f: SearchFilters) {
  const city = (f.city || user.city).trim();
  const conds = [];
  if (city) conds.push(sql`lower(${restaurants.city}) = ${city.toLowerCase()}`);
  if (f.cuisine) conds.push(sql`${restaurants.cuisine} ilike ${"%" + f.cuisine + "%"}`);
  if (f.min_rating != null) conds.push(sql`${restaurants.rating} >= ${f.min_rating}`);
  if (!f.include_closed) conds.push(eq(restaurants.isOpen, true));
  const rs = (await db.select().from(restaurants).where(conds.length ? and(...conds) : undefined))
    .filter((r) => f.include_closed || isOpenNow(r));
  if (!rs.length) return [];

  const ds = await db.select().from(dishes).where(inArray(dishes.restaurantId, rs.map((r) => r.id)));
  const q = f.query?.toLowerCase().trim();
  const results = [];
  for (const r of rs) {
    const pub = publicRestaurant(r, user);
    const matching = ds.filter((d) => d.restaurantId === r.id)
      .map((d) => publicDish(d, user, pub.travel_minutes))
      .filter((d) => d.allowed_for_you
        && (!f.veg_only || (d.is_veg && !d.has_egg))
        && (f.max_price == null || d.price <= f.max_price)
        && (f.min_spice == null || d.spice_level >= f.min_spice)
        && (f.max_spice == null || d.spice_level <= f.max_spice)
        && (f.max_eta_minutes == null || (d.eta_minutes != null && d.eta_minutes <= f.max_eta_minutes))
        && (!q || d.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)));
    if (matching.length) {
      results.push({ ...pub, matching_dishes: matching.sort((a, b) => b.rating - a.rating).slice(0, 5) });
    }
  }
  return results.sort((a, b) => b.rating - a.rating).slice(0, f.limit ?? 10);
}

export async function getMenu(user: User, restaurantId: string) {
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId)).limit(1);
  if (!r) throw new GuardrailError("Restaurant not found", "not_found");
  const pub = publicRestaurant(r, user);
  const ds = await db.select().from(dishes).where(eq(dishes.restaurantId, restaurantId));
  return { restaurant: pub, dishes: ds.map((d) => publicDish(d, user, pub.travel_minutes)) };
}

// ---------- cart ----------

export async function viewCart(user: User) {
  const [cart] = await db.select().from(carts).where(eq(carts.userId, user.id)).limit(1);
  const rows = await db.select({ item: cartItems, dish: dishes }).from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id)).where(eq(cartItems.userId, user.id));
  let restaurant = null as ReturnType<typeof publicRestaurant> | null;
  if (cart?.restaurantId && rows.length) {
    const [r] = await db.select().from(restaurants).where(eq(restaurants.id, cart.restaurantId)).limit(1);
    if (r) restaurant = publicRestaurant(r, user);
  }
  const items = rows.map(({ item, dish }) => ({
    dish_id: dish.id, name: dish.name, quantity: item.quantity, unit_price: dish.price, line_total: dish.price * item.quantity,
  }));
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const prep = rows.length ? Math.max(...rows.map((r) => r.dish.prepMinutes)) : 0;
  return {
    restaurant, items, subtotal,
    delivery_fee: items.length ? DELIVERY_FEE : 0,
    total: items.length ? subtotal + DELIVERY_FEE : 0,
    eta_minutes: restaurant?.travel_minutes != null && items.length ? prep + restaurant.travel_minutes : null,
    prep_minutes: prep,
  };
}

// quantity sets the line to that number; 0 removes it. Switching restaurant needs replace_cart.
export async function addToCart(user: User, dishId: string, quantity: number, replaceCart = false) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) {
    throw new GuardrailError("Quantity must be a whole number from 0 to 20", "bad_quantity");
  }
  const [d] = await db.select().from(dishes).where(eq(dishes.id, dishId)).limit(1);
  if (!d) throw new GuardrailError("Dish not found", "not_found");

  if (quantity > 0) {
    const violations = dishViolations(user, d);
    if (violations.length) throw new GuardrailError(`Can't add ${d.name}: ${violations.join("; ")}`, "unsafe_dish");
    const [r] = await db.select().from(restaurants).where(eq(restaurants.id, d.restaurantId)).limit(1);
    if (!r || !isOpenNow(r)) throw new GuardrailError(`${r?.name ?? "This restaurant"} is closed right now`, "restaurant_closed");
  }

  const [cart] = await db.select().from(carts).where(eq(carts.userId, user.id)).limit(1);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(cartItems).where(eq(cartItems.userId, user.id));
  if (cart?.restaurantId && cart.restaurantId !== d.restaurantId && n > 0 && quantity > 0) {
    if (!replaceCart) {
      throw new GuardrailError("Your cart has items from another restaurant. Set replace_cart to start a new cart.", "different_restaurant");
    }
    await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  }

  await db.insert(carts).values({ userId: user.id, restaurantId: d.restaurantId })
    .onConflictDoUpdate({ target: carts.userId, set: { restaurantId: d.restaurantId, updatedAt: new Date() } });
  if (quantity === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.userId, user.id), eq(cartItems.dishId, dishId)));
  } else {
    await db.insert(cartItems).values({ userId: user.id, dishId, quantity })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity } });
  }
  return viewCart(user);
}

export async function clearCart(user: User) {
  await db.delete(cartItems).where(eq(cartItems.userId, user.id));
  return viewCart(user);
}

// ---------- orders ----------

function cartHash(cart: Awaited<ReturnType<typeof viewCart>>) {
  const key = JSON.stringify([cart.restaurant?.id, cart.items.map((i) => [i.dish_id, i.quantity, i.unit_price]).sort()]);
  return createHash("sha256").update(key).digest("hex");
}

// Re-checks the whole cart against the user's profile. Used at preview and again at place time.
async function assertCartSafe(user: User, cart: Awaited<ReturnType<typeof viewCart>>) {
  if (!cart.items.length || !cart.restaurant) throw new GuardrailError("Your cart is empty", "empty_cart");
  if (!cart.restaurant.is_open) throw new GuardrailError(`${cart.restaurant.name} is closed right now`, "restaurant_closed");
  const ds = await db.select().from(dishes).where(inArray(dishes.id, cart.items.map((i) => i.dish_id)));
  for (const d of ds) {
    const v = dishViolations(user, d);
    if (v.length) throw new GuardrailError(`${d.name} is in your cart but is ${v.join("; ")}. Remove it first.`, "unsafe_dish");
  }
}

export async function previewOrder(user: User) {
  const cart = await viewCart(user);
  await assertCartSafe(user, cart);
  const id = `conf_${randomBytes(12).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + CONFIRMATION_TTL_MS);
  await db.insert(confirmations).values({ id, userId: user.id, cartHash: cartHash(cart), total: cart.total, expiresAt });
  const overBudget = cart.total > user.defaultBudget;
  const highValue = cart.total > HIGH_VALUE_LIMIT;
  return {
    confirmation_id: id, expires_at: expiresAt.toISOString(), cart,
    warnings: [
      ...(overBudget ? [`Total ₹${cart.total} is above your budget of ₹${user.defaultBudget}.`] : []),
      ...(highValue ? [`Total is above ₹${HIGH_VALUE_LIMIT}: place_order needs confirm_high_value set to true after the user confirms this amount again.`] : []),
    ],
    requires_high_value_confirmation: highValue,
    next_step: "Show this preview to the user and call place_order with this confirmation_id only after they say yes.",
  };
}

export async function placeOrder(user: User, confirmationId: string, confirmHighValue = false) {
  const cart = await viewCart(user);
  await assertCartSafe(user, cart);
  if (cart.total > HIGH_VALUE_LIMIT && !confirmHighValue) {
    throw new GuardrailError(`Total ₹${cart.total} is above ₹${HIGH_VALUE_LIMIT}. Ask the user to confirm the amount, then retry with confirm_high_value.`, "high_value_unconfirmed");
  }
  // Claim the confirmation atomically: it must exist, be this user's, unexpired, unused, and match this exact cart.
  const claimed = await db.update(confirmations).set({ usedAt: new Date() })
    .where(and(
      eq(confirmations.id, confirmationId), eq(confirmations.userId, user.id), isNull(confirmations.usedAt),
      gt(confirmations.expiresAt, new Date()), eq(confirmations.cartHash, cartHash(cart)),
    )).returning({ id: confirmations.id });
  if (!claimed.length) {
    throw new GuardrailError("Confirmation id is missing, expired, already used, or the cart changed since preview. Call preview_order again.", "invalid_confirmation");
  }

  const [order] = await db.insert(orders).values({
    userId: user.id, restaurantId: cart.restaurant!.id, total: cart.total,
    etaMinutes: cart.eta_minutes ?? cart.prep_minutes + 30, prepMinutes: cart.prep_minutes,
  }).returning();
  await db.batch([
    db.insert(orderItems).values(cart.items.map((i) => ({ orderId: order.id, dishId: i.dish_id, quantity: i.quantity, unitPrice: i.unit_price }))),
    db.delete(cartItems).where(eq(cartItems.userId, user.id)),
  ]);
  return trackOrder(user, order.id);
}

export async function trackOrder(user: User, orderId: string) {
  const [o] = await db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, user.id))).limit(1);
  if (!o) throw new GuardrailError("Order not found", "not_found");
  const items = await db.select({ name: dishes.name, quantity: orderItems.quantity, unit_price: orderItems.unitPrice })
    .from(orderItems).innerJoin(dishes, eq(orderItems.dishId, dishes.id)).where(eq(orderItems.orderId, o.id));
  const { status, minutesLeft } = currentStatus(o);
  return { order_id: o.id, status, minutes_left: minutesLeft, total: o.total, placed_at: o.placedAt.toISOString(), items };
}

export async function cancelOrder(user: User, orderId: string) {
  const current = await trackOrder(user, orderId);
  if (!canCancel(current.status)) {
    throw new GuardrailError(`Order is ${current.status} and can no longer be cancelled`, "cannot_cancel");
  }
  await db.update(orders).set({ cancelledAt: new Date() }).where(and(eq(orders.id, orderId), eq(orders.userId, user.id)));
  return trackOrder(user, orderId);
}

export async function listOrders(user: User) {
  const os = await db.select().from(orders).where(eq(orders.userId, user.id)).orderBy(sql`${orders.placedAt} desc`).limit(20);
  return os.map((o) => ({ order_id: o.id, restaurant_id: o.restaurantId, total: o.total, placed_at: o.placedAt.toISOString(), ...currentStatus(o) }));
}
