import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Production uses Neon over HTTP. Tests set DATABASE_URL=pglite:memory and swap in an in-process
// Postgres (see tests/db.ts), so the same queries run without a network.
type DB = ReturnType<typeof drizzleNeon<typeof schema>>;
const g = globalThis as unknown as { __twiggyTestDb?: DB };
export const db: DB = url.startsWith("pglite:") ? g.__twiggyTestDb! : drizzleNeon(neon(url), { schema });
export { schema };
