// Order-status simulator. Serverless functions can't run timers, so the status is worked out from
// how long ago the order was placed. Reading the order always gives the right status for "now".
export const LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof LIFECYCLE)[number] | "CANCELLED";

// Minutes after placing when each stage starts. Prep and travel come from the order's own ETA.
export function stageTimes(prepMinutes: number, etaMinutes: number) {
  return { PLACED: 0, ACCEPTED: 1, PREPARING: 2, OUT_FOR_DELIVERY: 2 + prepMinutes, DELIVERED: Math.max(etaMinutes, 3 + prepMinutes) };
}

export function currentStatus(o: { placedAt: Date; cancelledAt: Date | null; prepMinutes: number; etaMinutes: number }, now = new Date()) {
  if (o.cancelledAt) return { status: "CANCELLED" as OrderStatus, minutesLeft: 0 };
  const elapsed = (now.getTime() - o.placedAt.getTime()) / 60000;
  const times = stageTimes(o.prepMinutes, o.etaMinutes);
  let status: OrderStatus = "PLACED";
  for (const s of LIFECYCLE) if (elapsed >= times[s]) status = s;
  return { status, minutesLeft: Math.max(0, Math.ceil(times.DELIVERED - elapsed)) };
}

// Once the rider has the food it can't be cancelled.
export const canCancel = (s: OrderStatus) => s === "PLACED" || s === "ACCEPTED" || s === "PREPARING";
