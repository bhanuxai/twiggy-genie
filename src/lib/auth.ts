// Password hashing and signed tokens. The same token works for the web app and as the MCP bearer token.
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

const TOKEN_TTL = "30d";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
  return new TextEncoder().encode(s);
}

export const hashPassword = (password: string) => bcrypt.hash(password, 10);
export const checkPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

export async function signToken(userId: string) {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" })
    .setSubject(userId).setIssuedAt().setExpirationTime(TOKEN_TTL).sign(secret());
}

export async function verifyToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

// Reads "Authorization: Bearer <token>" or the session cookie, and returns the user or null.
export async function userFromRequest(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  let token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) token = readCookie(req, "twiggy_session") ?? "";
  if (!token) return null;
  const userId = await verifyToken(token);
  if (!userId) return null;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return user ?? null;
}

function readCookie(req: Request, name: string) {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.split(/;\s*/).find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

export function sessionCookie(token: string) {
  return `twiggy_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
}

// What we send back about a user: never the password hash.
export function publicUser(u: typeof schema.users.$inferSelect) {
  const { passwordHash: _hidden, ...rest } = u;
  return rest;
}
