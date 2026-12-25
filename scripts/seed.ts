// Loads the AccioJob Twiggy dataset (data/restaurants.json, data/dishes.json) into Postgres.
// Idempotent: existing rows are updated, so it is safe to run on every deploy.
// Run: DATABASE_URL=... npm run db:seed
import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { db, schema } from "../src/db";

type RawRestaurant = {
  id: string; name: string; city: string; cuisine: string; description: string; lat: number; lng: number;
  rating: number; open_hours: string; is_open: boolean; price_band: number;
};
type RawDish = {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg"; jain_friendly: boolean;
  spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number;
};

const read = <T>(file: string): T[] => JSON.parse(readFileSync(file, "utf8"));

export async function seed() {
  const restaurants = read<RawRestaurant>("data/restaurants.json").map((r) => ({
    id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description, lat: r.lat, lng: r.lng,
    rating: r.rating, openHours: r.open_hours, priceBand: r.price_band, isOpen: r.is_open,
  }));
  const dishes = read<RawDish>("data/dishes.json").map((d) => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name,
    isVeg: d.veg_type === "veg", hasEgg: d.veg_type === "egg", isJain: d.jain_friendly && d.veg_type === "veg",
    spiceLevel: d.spice_level, allergens: d.allergens.map((a) => a.trim().toLowerCase()),
    price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
  }));

  for (let i = 0; i < restaurants.length; i += 100) {
    await db.insert(schema.restaurants).values(restaurants.slice(i, i + 100)).onConflictDoUpdate({
      target: schema.restaurants.id,
      set: {
        name: sql`excluded.name`, city: sql`excluded.city`, cuisine: sql`excluded.cuisine`, description: sql`excluded.description`,
        lat: sql`excluded.lat`, lng: sql`excluded.lng`, rating: sql`excluded.rating`, openHours: sql`excluded.open_hours`,
        priceBand: sql`excluded.price_band`, isOpen: sql`excluded.is_open`,
      },
    });
  }
  for (let i = 0; i < dishes.length; i += 250) {
    await db.insert(schema.dishes).values(dishes.slice(i, i + 250)).onConflictDoUpdate({
      target: schema.dishes.id,
      set: {
        restaurantId: sql`excluded.restaurant_id`, name: sql`excluded.name`, isVeg: sql`excluded.is_veg`, hasEgg: sql`excluded.has_egg`,
        isJain: sql`excluded.is_jain`, spiceLevel: sql`excluded.spice_level`, allergens: sql`excluded.allergens`,
        price: sql`excluded.price`, prepMinutes: sql`excluded.prep_minutes`, rating: sql`excluded.rating`,
      },
    });
  }
  const users = await seedDemoUsers();
  return { restaurants: restaurants.length, dishes: dishes.length, users };
}

// Public test logins listed in the README, one per kind of food profile. Each deploy resets their password
// and profile, so a reviewer who changed them still finds them as documented. Orders and carts are kept.
export const DEMO_PASSWORD = "twiggy-demo-2026";
export const DEMO_USERS = [
  { email: "veg.demo@example.com", name: "Asha (veg, peanut allergy)", city: "Bengaluru", diet: "veg", allergens: ["peanut"], defaultBudget: 300 },
  { email: "nonveg.demo@example.com", name: "Rahul (non-veg)", city: "Mumbai", diet: "nonveg", allergens: [], defaultBudget: 600 },
  { email: "jain.demo@example.com", name: "Meera (Jain, gluten-free)", city: "Hyderabad", diet: "jain", allergens: ["gluten"], defaultBudget: 400 },
] as const;

async function seedDemoUsers() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const u of DEMO_USERS) {
    const row = { ...u, allergens: [...u.allergens], passwordHash };
    await db.insert(schema.users).values(row).onConflictDoUpdate({ target: schema.users.email, set: row });
  }
  return DEMO_USERS.length;
}

// On Vercel this runs before every build. A failure is reported but doesn't block the deploy.
if (process.argv[1]?.endsWith("seed.ts")) {
  const soft = process.argv.includes("--soft");
  if (!process.env.DATABASE_URL) {
    console.log("seed: DATABASE_URL not set, skipping");
  } else {
    seed().then((n) => console.log(`seed: ${n.restaurants} restaurants, ${n.dishes} dishes, ${n.users} demo users`))
      .catch((e) => { console.error("seed failed:", e.message); process.exit(soft ? 0 : 1); });
  }
}
