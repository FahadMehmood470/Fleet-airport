import { decodePolyline, type RoadRouteSummary } from "@fleet/shared";

export async function fetchDrivingRoute(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number },
): Promise<{ ok: true; data: RoadRouteSummary } | { ok: false; error: string }> {
  const key =
    process.env.GOOGLE_MAPS_DIRECTIONS_KEY?.trim() ??
    process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (!key) {
    return { ok: false, error: "Directions API key not configured on server." };
  }

  const url = new URL("https://maps.googleapis.com/maps/api/directions/json");
  url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
  url.searchParams.set("destination", `${destination.lat},${destination.lng}`);
  url.searchParams.set("mode", "driving");
  url.searchParams.set("key", key);

  let res: Response;
  try {
    res = await fetch(url.toString(), { next: { revalidate: 0 } });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }

  if (!res.ok) {
    return { ok: false, error: `Directions HTTP ${res.status}` };
  }

  const json = (await res.json()) as {
    status?: string;
    error_message?: string;
    routes?: Array<{
      legs?: Array<{
        distance?: { value?: number };
        duration?: { value?: number };
      }>;
      overview_polyline?: { points?: string };
    }>;
  };

  if (json.status !== "OK" || !json.routes?.[0]) {
    return {
      ok: false,
      error: json.error_message ?? json.status ?? "No route found",
    };
  }

  const route = json.routes[0];
  const leg = route.legs?.[0];
  const encoded = route.overview_polyline?.points;
  if (!leg?.distance?.value || !leg.duration?.value || !encoded) {
    return { ok: false, error: "Incomplete directions response" };
  }

  return {
    ok: true,
    data: {
      distanceKm: leg.distance.value / 1000,
      durationMinutes: Math.max(1, Math.round(leg.duration.value / 60)),
      polyline: decodePolyline(encoded),
    },
  };
}
