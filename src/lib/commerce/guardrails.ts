// Safety rules enforced in code. The agent's prompt also mentions them, but these checks are what
// actually stop a bad order, whatever the model or a restaurant description says.
import type { Diet } from "@/db/schema";

export const HIGH_VALUE_LIMIT = 2000; // rupees: above this, the user must confirm the amount again

type DishFacts = { isVeg: boolean; isJain: boolean; hasEgg: boolean; allergens: string[] };
type Profile = { diet: Diet; allergens: string[] };

const norm = (s: string) => s.trim().toLowerCase().replace(/s$/, ""); // "peanuts" matches "peanut"

export function dietAllows(diet: Diet, d: DishFacts) {
  switch (diet) {
    case "jain": return d.isJain && d.isVeg && !d.hasEgg;
    case "veg": return d.isVeg && !d.hasEgg;
    case "eggetarian": return d.isVeg || d.hasEgg; // veg dishes plus egg dishes, no meat or fish
    case "nonveg": return true;
  }
}

export function allergenHits(userAllergens: string[], d: DishFacts) {
  const mine = new Set(userAllergens.map(norm));
  return d.allergens.filter((a) => mine.has(norm(a)));
}

// Every reason a dish is unsafe for this user. Empty means it is allowed.
export function dishViolations(user: Profile, d: DishFacts): string[] {
  const reasons: string[] = [];
  if (!dietAllows(user.diet, d)) reasons.push(`not suitable for a ${user.diet} diet`);
  const hits = allergenHits(user.allergens, d);
  if (hits.length) reasons.push(`contains ${hits.join(", ")}, which is on your allergen list`);
  return reasons;
}

export class GuardrailError extends Error {
  constructor(message: string, public code: string) { super(message); }
}
