import { createClient } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import { fetchDrivingRoute } from "@/lib/directions/google";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function bearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return auth.slice(7).trim() || null;
}

/**
 * Driving ETA + polyline for a leg (customer must own the journey via RLS).
 * Query: `originLat`, `originLng` (driver position).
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

  const toPickup =
    leg.status !== "passenger_on_board" &&
    leg.status !== "completed" &&
    leg.status !== "cancelled";

  const destLatParam = searchParams.get("destLat");
  const destLngParam = searchParams.get("destLng");
  let destLat =
    destLatParam != null && Number.isFinite(Number(destLatParam))
      ? Number(destLatParam)
      : toPickup
        ? leg.pickup_lat
        : leg.dropoff_lat;
  let destLng =
    destLngParam != null && Number.isFinite(Number(destLngParam))
      ? Number(destLngParam)
      : toPickup
        ? leg.pickup_lng
        : leg.dropoff_lng;

  if (destLat == null || destLng == null) {
    return Response.json(
      { error: "Leg coordinates missing; set lat/lng on the leg or use map geocoding." },
      { status: 422 },
    );
  }

  const route = await fetchDrivingRoute(
    { lat: originLat, lng: originLng },
    { lat: destLat, lng: destLng },
  );

  if (!route.ok) {
    return Response.json({ error: route.error }, { status: 502 });
  }

  return Response.json(route.data);
}
