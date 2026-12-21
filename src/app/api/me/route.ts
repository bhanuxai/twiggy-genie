import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { publicUser, userFromRequest } from "@/lib/auth";
import { error, json, parseBody } from "@/lib/http";
import { profileSchema } from "@/lib/validation";

export async function GET(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return error(401, "Not logged in");
  return json({ user: publicUser(user) });
}

// Update address, diet, allergens and default budget.
export async function PATCH(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return error(401, "Not logged in");
  const body = await parseBody(req, profileSchema);
  if ("response" in body) return body.response;

  const [updated] = await db.update(schema.users).set(body.data)
    .where(eq(schema.users.id, user.id)).returning();
  return json({ user: publicUser(updated) });
}
