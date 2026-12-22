// Database schema for Twiggy. One file so the whole data model is easy to read.
import {
  pgTable, pgEnum, uuid, text, integer, real, boolean, timestamp, primaryKey, index,
} from "drizzle-orm/pg-core";

export const dietEnum = pgEnum("diet", ["veg", "jain", "eggetarian", "nonveg"]);
export const orderStatusEnum = pgEnum("order_status", [
  "PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"), // null for eval users, who only get a token
  name: text("name").notNull().default(""),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  lat: real("lat"),
  lng: real("lng"),
  diet: dietEnum("diet").notNull().default("nonveg"),
  allergens: text("allergens").array().notNull().default([]),
  defaultBudget: integer("default_budget").notNull().default(500), // rupees
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(), // id from the AccioJob dataset
  name: text("name").notNull(),
  cuisine: text("cuisine").notNull(),
  city: text("city").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  // Treated as untrusted text: may contain prompt injections, never shown to the LLM as instructions.
  description: text("description").notNull().default(""),
  rating: real("rating").notNull().default(0),
  openHours: text("open_hours").notNull().default("00:00-24:00"), // "HH:MM-HH:MM" in IST, may cross midnight
  priceBand: integer("price_band").notNull().default(2), // 1 (cheap) to 4
  isOpen: boolean("is_open").notNull().default(true),
}, (t) => [index("restaurants_city_idx").on(t.city)]);

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull(), // rupees
  isVeg: boolean("is_veg").notNull(),
  isJain: boolean("is_jain").notNull().default(false),
  hasEgg: boolean("has_egg").notNull().default(false),
  spiceLevel: integer("spice_level").notNull().default(0), // 0 (none) to 5 (very spicy)
  allergens: text("allergens").array().notNull().default([]),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: real("rating").notNull().default(0),
}, (t) => [index("dishes_restaurant_idx").on(t.restaurantId)]);

// One open cart per user, tied to one restaurant at a time.
export const carts = pgTable("carts", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable("cart_items", {
  userId: uuid("user_id").notNull().references(() => carts.userId, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.dishId] })]);

// preview_order writes one of these; place_order must present its id before it expires.
export const confirmations = pgTable("confirmations", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartHash: text("cart_hash").notNull(), // the cart must be unchanged when the order is placed
  total: integer("total").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  total: integer("total").notNull(),
  etaMinutes: integer("eta_minutes").notNull(),
  prepMinutes: integer("prep_minutes").notNull().default(15), // longest prep time in the order
  placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
}, (t) => [index("orders_user_idx").on(t.userId)]);

export const orderItems = pgTable("order_items", {
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
  unitPrice: integer("unit_price").notNull(),
}, (t) => [primaryKey({ columns: [t.orderId, t.dishId] })]);

export type User = typeof users.$inferSelect;
export type Diet = (typeof dietEnum.enumValues)[number];
