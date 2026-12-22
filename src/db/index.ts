import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Production uses Neon over HTTP. Tests set DATABASE_URL=pglite:memory and swap in an in-process
// Postgres (see tests/db.ts), so the same queries run without a network.
type DB = ReturnType<typeof drizzleNeon<typeof schema>>;
const g = globalThis as unknown as { __twiggyTestDb?: DB; __twiggyDb?: DB };

function connect(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  if (url.startsWith("pglite:")) return g.__twiggyTestDb!;
  return (g.__twiggyDb ??= drizzleNeon(neon(url), { schema }));
}

// Connects on first use, so `next build` works without a database.
export const db = new Proxy({} as DB, {
  get: (_t, prop) => {
    const real = connect() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});
export { schema };
