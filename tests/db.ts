// In-process Postgres for tests: applies the real migrations, then loads the dataset.
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../src/db/schema";

export async function setupTestDb() {
  process.env.DATABASE_URL = "pglite:memory";
  process.env.JWT_SECRET ??= "test-secret-test-secret-test-secret-123";
  const client = new PGlite();
  for (const f of readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort()) {
    for (const stmt of readFileSync(`drizzle/${f}`, "utf8").split("--> statement-breakpoint")) {
      if (stmt.trim()) await client.exec(stmt);
    }
  }
  const db = drizzle(client, { schema });
  // neon-http's batch runs statements together; give the test db the same method.
  (db as unknown as { batch: (q: Promise<unknown>[]) => Promise<unknown[]> }).batch = async (qs) => {
    const out = [];
    for (const q of qs) out.push(await q);
    return out;
  };
  (globalThis as Record<string, unknown>).__twiggyTestDb = db;
  const { seed } = await import("../scripts/seed");
  await seed();
  return db;
}
