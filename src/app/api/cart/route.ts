import { z } from "zod";
import { authed } from "@/lib/route";
import { addToCart, clearCart, viewCart } from "@/lib/commerce/service";
import { GuardrailError } from "@/lib/commerce/guardrails";

const addSchema = z.object({ dish_id: z.string().min(1), quantity: z.number().int().min(0).max(20), replace_cart: z.boolean().optional() });

export const GET = authed(async (_req, user) => viewCart(user));

// Sets a dish's quantity in the cart (0 removes it).
export const POST = authed(async (req, user) => {
  const body = addSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new GuardrailError("Send dish_id and quantity (0 to 20)", "bad_input");
  return addToCart(user, body.data.dish_id, body.data.quantity, body.data.replace_cart);
});

export const DELETE = authed(async (_req, user) => clearCart(user));
