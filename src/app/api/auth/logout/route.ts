import { json } from "@/lib/http";

export async function POST() {
  return json({ ok: true }, 200, { "Set-Cookie": "twiggy_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });
}
