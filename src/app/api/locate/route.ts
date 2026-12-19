import { locate } from "@/lib/queries";
import { fail, handleError, ok, provenance } from "@/lib/api";
import { insideNigeriaBox } from "@/lib/geo";

export const dynamic = "force-dynamic";

/**
 * GET /api/locate?lat=6.52&lng=3.38&radiusKm=50
 * PostGIS: nearest state reference points (ST_Distance on geography) and
 * projects inside the radius (ST_DWithin).
 */
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const lat = Number(p.get("lat"));
    const lng = Number(p.get("lng"));
    const radiusKm = p.get("radiusKm") === null ? 50 : Number(p.get("radiusKm"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return fail(400, "lat must be between -90 and 90 and lng between -180 and 180.");
    }
    if (!Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 300) {
      return fail(400, "radiusKm must be between 1 and 300.");
    }
    return ok({
      ...(await provenance()),
      insideNigeriaBox: insideNigeriaBox(lat, lng),
      note: "Nearest *reference points*; state boundary polygons are not part of the dataset.",
      ...(await locate(lat, lng, radiusKm)),
    });
  } catch (e) {
    return handleError(e);
  }
}
