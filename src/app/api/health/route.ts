export const dynamic = "force-dynamic";

import { sql } from "drizzle-orm";
import { db } from "@/db";
import { json } from "@/lib/http";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return json({ ok: true, db: "up" });
  } catch {
    return json({ ok: false, db: "down" }, 503);
  }
}
