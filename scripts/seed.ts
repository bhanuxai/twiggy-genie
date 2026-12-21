// Loads the AccioJob dataset into Postgres. Put the files in data/ as restaurants.json and dishes.json.
// Field names are mapped below in one place, so if the dataset uses different keys only `pick` lists change.
// Run: DATABASE_URL=... npm run db:seed
import { readFileSync } from "node:fs";
import { db, schema } from "../src/db";

type Row = Record<string, unknown>;

// First key that exists on the row wins.
function pick(row: Row, keys: string[]) {
  for (const k of keys) if (row[k] !== undefined && row[k] !== null && row[k] !== "") return row[k];
  return undefined;
}
const str = (v: unknown, fallback = "") => (v === undefined ? fallback : String(v));
const num = (v: unknown, fallback = 0) => (v === undefined || Number.isNaN(Number(v)) ? fallback : Number(v));
const bool = (v: unknown) => v === true || ["true", "yes", "1", "y"].includes(String(v).toLowerCase());
const list = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => String(x).trim().toLowerCase()).filter(Boolean)
    : String(v ?? "").split(/[,;|]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
const spice = (v: unknown) => {
  const words: Record<string, number> = { none: 0, mild: 1, medium: 2, hot: 3, spicy: 3, "very spicy": 3 };
  return typeof v === "string" && v.toLowerCase() in words ? words[v.toLowerCase()] : Math.min(3, num(v));
};

function load(name: string): Row[] {
  const data = JSON.parse(readFileSync(`data/${name}.json`, "utf8"));
  return Array.isArray(data) ? data : data[name] ?? data.items ?? [];
}

async function main() {
  const restaurants = load("restaurants").map((r) => ({
    id: str(pick(r, ["id", "restaurant_id"])),
    name: str(pick(r, ["name", "restaurant_name"])),
    cuisine: str(pick(r, ["cuisine", "cuisines"])),
    city: str(pick(r, ["city"])),
    lat: num(pick(r, ["lat", "latitude"])),
    lng: num(pick(r, ["lng", "lon", "longitude"])),
    description: str(pick(r, ["description", "about"])),
    rating: num(pick(r, ["rating"])),
    isOpen: pick(r, ["is_open", "open", "isOpen"]) === undefined ? true : bool(pick(r, ["is_open", "open", "isOpen"])),
  }));

  const dishes = load("dishes").map((d) => {
    const veg = pick(d, ["is_veg", "veg", "isVeg", "type"]);
    return {
      id: str(pick(d, ["id", "dish_id"])),
      restaurantId: str(pick(d, ["restaurant_id", "restaurantId"])),
      name: str(pick(d, ["name", "dish_name"])),
      description: str(pick(d, ["description"])),
      price: Math.round(num(pick(d, ["price", "price_inr"]))),
      isVeg: typeof veg === "string" && !["true", "false"].includes(veg.toLowerCase()) ? /^veg/i.test(veg) : bool(veg),
      isJain: bool(pick(d, ["is_jain", "jain", "jain_friendly", "isJain"])),
      hasEgg: bool(pick(d, ["has_egg", "egg", "contains_egg"])),
      spiceLevel: spice(pick(d, ["spice_level", "spice", "spiciness"])),
      allergens: list(pick(d, ["allergens"])),
      prepMinutes: num(pick(d, ["prep_time", "prep_minutes", "prep_time_minutes"]), 15),
      rating: num(pick(d, ["rating"])),
    };
  });

  console.log(`Seeding ${restaurants.length} restaurants and ${dishes.length} dishes`);
  for (let i = 0; i < restaurants.length; i += 100) {
    await db.insert(schema.restaurants).values(restaurants.slice(i, i + 100)).onConflictDoNothing();
  }
  for (let i = 0; i < dishes.length; i += 200) {
    await db.insert(schema.dishes).values(dishes.slice(i, i + 200)).onConflictDoNothing();
  }
  console.log("Done");
}

main().catch((e) => { console.error(e); process.exit(1); });
