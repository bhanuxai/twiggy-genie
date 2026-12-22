import { authed } from "@/lib/route";
import { cancelOrder } from "@/lib/commerce/service";

export const POST = authed(async (_req, user, ctx: RouteContext<"/api/orders/[id]/cancel">) => cancelOrder(user, (await ctx.params).id));
