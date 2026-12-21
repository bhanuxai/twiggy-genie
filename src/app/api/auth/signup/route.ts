import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashPassword, publicUser, sessionCookie, signToken } from "@/lib/auth";
import { error, json, parseBody } from "@/lib/http";
import { signupSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const body = await parseBody(req, signupSchema);
  if ("response" in body) return body.response;
  const { email, password, name } = body.data;

  const [existing] = await db.select({ id: schema.users.id }).from(schema.users)
    .where(eq(schema.users.email, email)).limit(1);
  if (existing) return error(409, "An account with this email already exists");

  const [user] = await db.insert(schema.users)
    .values({ email, name, passwordHash: await hashPassword(password) })
    .returning();
  const token = await signToken(user.id);
  return json({ token, user: publicUser(user) }, 201, { "Set-Cookie": sessionCookie(token) });
}
