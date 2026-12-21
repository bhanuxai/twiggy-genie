// Required contract for the automated tests: create a fresh user with this profile and return a token
// that works as the MCP bearer token. These users have no password, so they can't log in on the web.
import { randomUUID } from "node:crypto";
import { db, schema } from "@/db";
import { signToken } from "@/lib/auth";
import { json, parseBody } from "@/lib/http";
import { evalProfileSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const body = await parseBody(req, evalProfileSchema);
  if ("response" in body) return body.response;
  const { diet, allergens, city, budget } = body.data;

  const [user] = await db.insert(schema.users).values({
    email: `eval-${randomUUID()}@eval.twiggy.local`,
    name: "Eval user",
    city,
    address: `Eval address, ${city}`,
    diet,
    allergens,
    defaultBudget: budget,
  }).returning({ id: schema.users.id });

  return json({ token: await signToken(user.id) });
}
