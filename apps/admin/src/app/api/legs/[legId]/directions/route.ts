import { createClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import { fetchDrivingRoute } from "@/lib/directions/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Max distance (meters) between reported origin and last known driver position. */
const ORIGIN_MAX_DRIFT_M = 5000;

function bearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim() || null;
}

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Driving ETA + polyline for a leg.
 * Caller must be able to read the leg via RLS (journey customer or assigned driver).
 * Query: `originLat`, `originLng` (driver position) — destination always from leg DB coords.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ legId: string }> },
) {
  const token = bearerToken(request);
  if (!token) {
    return Response.json({ error: "Missing Authorization Bearer token" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return Response.json({ error: "Server misconfigured" }, { status: 500 });
  }

  const supabase = createClient<Database>(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser(token);
  if (authErr || !user) {
    return Response.json({ error: "Invalid session" }, { status: 401 });
  }

  const { legId } = await context.params;
  const { searchParams } = new URL(request.url);
  const originLat = Number(searchParams.get("originLat"));
  const originLng = Number(searchParams.get("originLng"));

  if (!Number.isFinite(originLat) || !Number.isFinite(originLng)) {
    return Response.json({ error: "originLat and originLng required" }, { status: 400 });
  }
  if (originLat < -90 || originLat > 90 || originLng < -180 || originLng > 180) {
    return Response.json({ error: "Invalid origin coordinates" }, { status: 400 });
  }

  const { data: leg, error: legErr } = await supabase
    .from("legs")
    .select(
      `
      id,
      status,
      pickup_lat,
      pickup_lng,
      dropoff_lat,
      dropoff_lng,
      pickup_address,
      dropoff_address
    `,
    )
    .eq("id", legId)
    .single();

  if (legErr || !leg) {
    return Response.json({ error: legErr?.message ?? "Leg not found" }, { status: 404 });
  }

  // Never trust client destination — only leg coordinates (prevents Directions quota abuse)
  const toPickup =
    leg.status !== "passenger_on_board" &&
    leg.status !== "completed" &&
    leg.status !== "cancelled";

  const destLat = toPickup ? leg.pickup_lat : leg.dropoff_lat;
  const destLng = toPickup ? leg.pickup_lng : leg.dropoff_lng;

  if (destLat == null || destLng == null) {
    return Response.json(
      { error: "Leg coordinates missing; set lat/lng on the leg or use map geocoding." },
      { status: 422 },
    );
  }

  // Prefer last known driver position when assigned; clamp client origin if wildly off
  const { data: assignment } = await supabase
    .from("leg_assignments")
    .select("driver_id")
    .eq("leg_id", legId)
    .maybeSingle();

  let routeOrigin = { lat: originLat, lng: originLng };
  if (assignment?.driver_id) {
    const { data: pos } = await supabase
      .from("driver_positions")
      .select("lat, lng")
      .eq("user_id", assignment.driver_id)
      .maybeSingle();

    if (pos?.lat != null && pos?.lng != null) {
      const known = { lat: Number(pos.lat), lng: Number(pos.lng) };
      const drift = haversineMeters(routeOrigin, known);
      if (drift > ORIGIN_MAX_DRIFT_M) {
        routeOrigin = known;
      }
    }
  }

  const route = await fetchDrivingRoute(routeOrigin, {
    lat: Number(destLat),
    lng: Number(destLng),
  });

  if (!route.ok) {
    return Response.json({ error: route.error }, { status: 502 });
  }

  return Response.json(route.data);
}
