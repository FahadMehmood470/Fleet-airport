export type GeocodedPoint = {
  lat: number;
  lng: number;
  formattedAddress: string | null;
};

export async function geocodeAddress(
  address: string,
  region?: string,
): Promise<{ ok: true; data: GeocodedPoint } | { ok: false; error: string }> {
  const key =
    process.env.GOOGLE_MAPS_DIRECTIONS_KEY?.trim() ??
    process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (!key) {
    return { ok: false, error: "Google Maps API key not configured on server." };
  }

  const trimmed = address.trim();
  if (!trimmed) {
    return { ok: false, error: "Address is empty." };
  }

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", trimmed);
  url.searchParams.set("key", key);
  if (region) url.searchParams.set("region", region);

  let res: Response;
  try {
    res = await fetch(url.toString(), { next: { revalidate: 0 } });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }

  if (!res.ok) {
    return { ok: false, error: `Geocoding HTTP ${res.status}` };
  }

  const json = (await res.json()) as {
    status?: string;
    error_message?: string;
    results?: Array<{
      formatted_address?: string;
      geometry?: { location?: { lat?: number; lng?: number } };
    }>;
  };

  if (json.status !== "OK" || !json.results?.[0]?.geometry?.location) {
    return {
      ok: false,
      error: json.error_message ?? json.status ?? "No geocoding result",
    };
  }

  const loc = json.results[0].geometry.location;
  if (loc.lat == null || loc.lng == null) {
    return { ok: false, error: "Incomplete geocoding response" };
  }

  return {
    ok: true,
    data: {
      lat: loc.lat,
      lng: loc.lng,
      formattedAddress: json.results[0].formatted_address ?? null,
    },
  };
}
