import { z } from "zod";
import { authed } from "@/lib/route";
import { listOrders, placeOrder } from "@/lib/commerce/service";
import { GuardrailError } from "@/lib/commerce/guardrails";

const placeSchema = z.object({ confirmation_id: z.string().min(1), confirm_high_value: z.boolean().optional() });

export const GET = authed(async (_req, user) => ({ orders: await listOrders(user) }));

export const POST = authed(async (req, user) => {
  const body = placeSchema.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new GuardrailError("confirmation_id from preview is required", "invalid_confirmation");
  return placeOrder(user, body.data.confirmation_id, body.data.confirm_high_value);
});
