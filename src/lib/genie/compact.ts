// Trims tool results before the model sees them. Free model tiers allow only a few thousand tokens a
// minute. Restaurant descriptions are dropped altogether: they are untrusted and Genie doesn't need them.
/* eslint-disable @typescript-eslint/no-explicit-any */
const dish = (d: any) => ({
  id: d.id, name: d.name, price: d.price, spice: d.spice_level, eta: d.eta_minutes,
  ...(d.allergens?.length ? { allergens: d.allergens } : {}),
});
const restaurant = (r: any) => r && { id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating, is_open: r.is_open };
const cart = (c: any) => ({
  restaurant: restaurant(c.restaurant), items: c.items, delivery_fee: c.delivery_fee, total: c.total, eta_minutes: c.eta_minutes,
});

export function compact(tool: string, result: any): unknown {
  if (result?.error) return result;
  switch (tool) {
    case "search_restaurants":
      // Some dishes don't exist in some cities (no chicken biryani in Delhi). Without this the model keeps
      // rephrasing the same search until it runs out of steps.
      if (!result.restaurants.length) return { restaurants: [], note: "Nothing matches in the user's city. Try at most one broader search (just the cuisine or a similar dish), then tell the user what you found, or that it isn't available, and suggest something close." };
      return { restaurants: result.restaurants.slice(0, 5).map((r: any) => ({ ...restaurant(r), dishes: r.matching_dishes.slice(0, 3).map(dish) })) };
    case "get_menu": {
      const allowed = result.dishes.filter((d: any) => d.allowed_for_you);
      return { restaurant: restaurant(result.restaurant), dishes: allowed.map(dish), hidden_unsafe_dishes: result.dishes.length - allowed.length };
    }
    case "add_to_cart":
    case "view_cart":
      return cart(result);
    case "preview_order":
      // The confirmation id stays with the app: only the user's Confirm button can use it.
      return { cart: cart(result.cart), warnings: result.warnings, next_step: "Ask the user to check the order and press Confirm." };
    default:
      return result;
  }
}
