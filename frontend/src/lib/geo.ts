export interface LatLon {
  latitude: number;
  longitude: number;
}

/** Great-circle distance in km (haversine). */
export function distanceKm(a: LatLon, b: LatLon): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** "12 mi" in English, "19 km" in Spanish. */
export function formatDistance(km: number, locale: string): string {
  if (locale.startsWith("es")) return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  const mi = km * 0.621371;
  return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}

/** Items sorted nearest-first, each paired with its distance in km. */
export function sortByDistance<T extends LatLon>(items: T[], from: LatLon): { item: T; km: number }[] {
  return items
    .map((item) => ({ item, km: distanceKm(from, item) }))
    .sort((a, b) => a.km - b.km);
}
