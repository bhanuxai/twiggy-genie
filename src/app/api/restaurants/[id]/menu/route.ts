import { authed } from "@/lib/route";
import { getMenu } from "@/lib/commerce/service";

export const GET = authed(async (_req, user, ctx: RouteContext<"/api/restaurants/[id]/menu">) =>
  getMenu(user, (await ctx.params).id));
