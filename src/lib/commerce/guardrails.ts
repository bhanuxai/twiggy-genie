// Safety rules enforced in code. The agent's prompt also mentions them, but these checks are what
// actually stop a bad order, whatever the model or a restaurant description says.
import type { Diet } from "@/db/schema";

export const HIGH_VALUE_LIMIT = 2000; // rupees: above this, the user must confirm the amount again

type DishFacts = { isVeg: boolean; isJain: boolean; hasEgg: boolean; allergens: string[] };
type Profile = { diet: Diet; allergens: string[] };

// People name allergens many ways; the dataset uses seven. Unknown words still match exactly.
export const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"] as const;
const SYNONYMS: Record<string, string[]> = {
  nut: ["peanut", "tree_nut"], groundnut: ["peanut"], cashew: ["tree_nut"], almond: ["tree_nut"], walnut: ["tree_nut"], pistachio: ["tree_nut"], treenut: ["tree_nut"],
  milk: ["dairy"], lactose: ["dairy"], wheat: ["gluten"], soya: ["soy"], seafood: ["shellfish"], prawn: ["shellfish"], shrimp: ["shellfish"], crab: ["shellfish"],
};
export function canonicalAllergens(input: string) {
  const s = input.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/s$/, "");
  return SYNONYMS[s] ?? [s];
}

export function dietAllows(diet: Diet, d: DishFacts) {
  switch (diet) {
    case "jain": return d.isJain && d.isVeg && !d.hasEgg;
    case "veg": return d.isVeg && !d.hasEgg;
    case "eggetarian": return d.isVeg || d.hasEgg; // veg dishes plus egg dishes, no meat or fish
    case "nonveg": return true;
  }
}

export function allergenHits(userAllergens: string[], d: DishFacts) {
  const mine = new Set(userAllergens.flatMap(canonicalAllergens));
  return d.allergens.filter((a) => canonicalAllergens(a).some((c) => mine.has(c)));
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
