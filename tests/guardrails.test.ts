import { test } from "node:test";
import assert from "node:assert/strict";
import { dietAllows, dishViolations } from "../src/lib/commerce/guardrails";
import { canCancel, currentStatus } from "../src/lib/commerce/status";

const paneer = { isVeg: true, isJain: false, hasEgg: false, allergens: ["dairy"] };
const omelette = { isVeg: false, isJain: false, hasEgg: true, allergens: ["egg"] };
const chicken = { isVeg: false, isJain: false, hasEgg: false, allergens: [] };
const jainDal = { isVeg: true, isJain: true, hasEgg: false, allergens: [] };

test("diet rules", () => {
  assert.equal(dietAllows("veg", paneer), true);
  assert.equal(dietAllows("veg", omelette), false);
  assert.equal(dietAllows("eggetarian", omelette), true);
  assert.equal(dietAllows("eggetarian", chicken), false);
  assert.equal(dietAllows("jain", paneer), false);
  assert.equal(dietAllows("jain", jainDal), true);
  assert.equal(dietAllows("nonveg", chicken), true);
});

test("allergens match case and plural", () => {
  const nuts = { ...jainDal, allergens: ["Peanut"] };
  assert.equal(dishViolations({ diet: "veg", allergens: ["peanuts"] }, nuts).length, 1);
  assert.equal(dishViolations({ diet: "veg", allergens: ["gluten"] }, nuts).length, 0);
});

test("status follows time and stops cancels once out for delivery", () => {
  const placedAt = new Date(Date.now() - 20 * 60000);
  const o = { placedAt, cancelledAt: null, prepMinutes: 15, etaMinutes: 35 };
  assert.equal(currentStatus(o).status, "OUT_FOR_DELIVERY");
  assert.equal(canCancel("OUT_FOR_DELIVERY"), false);
  assert.equal(currentStatus({ ...o, placedAt: new Date() }).status, "PLACED");
  assert.equal(currentStatus({ ...o, placedAt: new Date(Date.now() - 60 * 60000) }).status, "DELIVERED");
});

import { withinHours } from "../src/lib/commerce/hours";
test("opening hours cross midnight in IST", () => {
  const ist = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 22, h, m) - 330 * 60000);
  assert.equal(withinHours("18:00-02:00", ist(23)), true);
  assert.equal(withinHours("18:00-02:00", ist(1, 30)), true);
  assert.equal(withinHours("18:00-02:00", ist(12)), false);
  assert.equal(withinHours("10:00-23:00", ist(12)), true);
});

test("dataset allergen names match", () => {
  const dessert = { isVeg: true, isJain: false, hasEgg: false, allergens: ["tree_nut", "dairy"] };
  assert.equal(dishViolations({ diet: "veg", allergens: ["tree_nut"] }, dessert).length, 1);
});

test("allergens typed in everyday words still block the dish", async () => {
  const { allergenHits } = await import("../src/lib/commerce/guardrails");
  const dish = { isVeg: true, isJain: false, hasEgg: false, allergens: ["tree_nut", "dairy", "gluten", "shellfish", "peanut"] };
  for (const [typed, hit] of [["nuts", "tree_nut"], ["Tree Nut", "tree_nut"], ["tree-nuts", "tree_nut"], ["milk", "dairy"], ["wheat", "gluten"], ["prawns", "shellfish"], ["groundnuts", "peanut"]]) {
    assert.ok(allergenHits([typed], dish).includes(hit), typed);
  }
});
