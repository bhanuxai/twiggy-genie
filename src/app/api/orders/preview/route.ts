import { authed } from "@/lib/route";
import { previewOrder } from "@/lib/commerce/service";

export const POST = authed(async (_req, user) => previewOrder(user));
