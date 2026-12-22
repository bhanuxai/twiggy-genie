// Distance and delivery-time maths. ETA = prep time + travel time (from distance).

// Fallback centres for the 6 cities, used when a user has no saved coordinates.
export const CITY_CENTRES: Record<string, [number, number]> = {
  bengaluru: [12.9716, 77.5946], bangalore: [12.9716, 77.5946],
  mumbai: [19.076, 72.8777], delhi: [28.6139, 77.209], "new delhi": [28.6139, 77.209],
  hyderabad: [17.385, 78.4867], chennai: [13.0827, 80.2707], pune: [18.5204, 73.8567],
  kolkata: [22.5726, 88.3639],
};

const RIDER_KMPH = 20; // average city speed for a delivery rider
const HANDOVER_MIN = 5; // pickup and drop-off time

export function distanceKm(a: [number, number], b: [number, number]) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const travelMinutes = (km: number) => Math.round((km / RIDER_KMPH) * 60 + HANDOVER_MIN);

// Where we deliver to: the user's saved point, else their city's centre, else null.
export function userPoint(u: { lat: number | null; lng: number | null; city: string }): [number, number] | null {
  if (u.lat != null && u.lng != null) return [u.lat, u.lng];
  return CITY_CENTRES[u.city.trim().toLowerCase()] ?? null;
}
