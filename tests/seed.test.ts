// The README's test logins exist after seeding, and seeding twice doesn't duplicate or break them.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { inArray } from "drizzle-orm";
import { setupTestDb } from "./db";

let db: Awaited<ReturnType<typeof setupTestDb>>;
before(async () => { db = await setupTestDb(); });

test("demo logins from the README work, also after a second seed", async () => {
  const { seed, DEMO_USERS, DEMO_PASSWORD } = await import("../scripts/seed");
  const schema = await import("../src/db/schema");
  const { checkPassword } = await import("../src/lib/auth");
  await seed();
  const rows = await db.select().from(schema.users).where(inArray(schema.users.email, DEMO_USERS.map((u) => u.email)));
  assert.equal(rows.length, 3);
  for (const r of rows) assert.ok(await checkPassword(DEMO_PASSWORD, r.passwordHash!));
  assert.deepEqual(rows.find((r) => r.email === "veg.demo@example.com")!.allergens, ["peanut"]);
});
