/** Great-circle distance in kilometres between two WGS84 points (haversine). */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Rough bounding box of Nigeria; used only to raise warnings, never errors. */
export const NIGERIA_BBOX = { minLat: 4.0, maxLat: 14.0, minLng: 2.5, maxLng: 14.8 };

export function insideNigeriaBox(lat: number, lng: number): boolean {
  return (
    lat >= NIGERIA_BBOX.minLat &&
    lat <= NIGERIA_BBOX.maxLat &&
    lng >= NIGERIA_BBOX.minLng &&
    lng <= NIGERIA_BBOX.maxLng
  );
}

/** Map centre and a default zoom for the whole country. */
export const NIGERIA_CENTER: [number, number] = [9.1, 8.2];
export const NIGERIA_BOUNDS: [[number, number], [number, number]] = [
  [3.8, 2.4],
  [14.2, 15.0],
];
