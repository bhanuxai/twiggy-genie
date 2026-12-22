import { authed } from "@/lib/route";
import { trackOrder } from "@/lib/commerce/service";

export const GET = authed(async (_req, user, ctx: RouteContext<"/api/orders/[id]">) => trackOrder(user, (await ctx.params).id));
