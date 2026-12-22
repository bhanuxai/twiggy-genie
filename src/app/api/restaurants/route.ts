import { authed } from "@/lib/route";
import { searchRestaurants } from "@/lib/commerce/service";

// GET /api/restaurants?query=&cuisine=&veg_only=true&max_price=&min_rating=&max_eta_minutes=&max_spice=&city=
export const GET = authed(async (req, user) => {
  const p = new URL(req.url).searchParams;
  const num = (k: string) => (p.get(k) ? Number(p.get(k)) : undefined);
  return { restaurants: await searchRestaurants(user, {
    query: p.get("query") ?? undefined, cuisine: p.get("cuisine") ?? undefined, city: p.get("city") ?? undefined,
    veg_only: p.get("veg_only") === "true", max_price: num("max_price"), min_rating: num("min_rating"),
    max_eta_minutes: num("max_eta_minutes"), min_spice: num("min_spice"), max_spice: num("max_spice"), limit: num("limit"),
  }) };
});
