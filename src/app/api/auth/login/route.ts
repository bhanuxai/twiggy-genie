import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { checkPassword, publicUser, sessionCookie, signToken } from "@/lib/auth";
import { error, json, parseBody } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const body = await parseBody(req, loginSchema);
  if ("response" in body) return body.response;
  const { email, password } = body.data;

  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  // Same message for unknown email and wrong password, so emails can't be probed.
  if (!user?.passwordHash || !(await checkPassword(password, user.passwordHash))) {
    return error(401, "Wrong email or password");
  }
  const token = await signToken(user.id);
  return json({ token, user: publicUser(user) }, 200, { "Set-Cookie": sessionCookie(token) });
}
