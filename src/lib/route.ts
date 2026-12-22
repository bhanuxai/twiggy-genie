// Wraps a REST handler: requires a logged-in user and turns guardrail errors into clear 4xx replies.
import type { User } from "@/db/schema";
import { userFromRequest } from "./auth";
import { error, json } from "./http";
import { GuardrailError } from "./commerce/guardrails";

const STATUS: Record<string, number> = { not_found: 404, restaurant_closed: 409, different_restaurant: 409, invalid_confirmation: 409, cannot_cancel: 409 };

export function authed<C>(handler: (req: Request, user: User, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C) => {
    const user = await userFromRequest(req);
    if (!user) return error(401, "Not logged in");
    try {
      return json(await handler(req, user, ctx));
    } catch (e) {
      if (e instanceof GuardrailError) return json({ error: e.message, code: e.code }, STATUS[e.code] ?? 422);
      throw e;
    }
  };
}
