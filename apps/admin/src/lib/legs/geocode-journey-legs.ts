import { dbUpdate, type DbClient } from "@/lib/supabase/db";
import { geocodeAddress } from "@/lib/geocoding/google";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

export type GeocodeLegResult = {
  legId: string;
  sequence: number;
  ok: boolean;
  error?: string;
};

function regionForCountry(country: Country): string | undefined {
  if (country === "SA") return "sa";
  if (country === "GB") return "gb";
  return undefined;
}

const AIRPORT_GEO_HINTS: Record<string, string> = {
  JED: "King Abdulaziz International Airport, Jeddah, Saudi Arabia",
  MED: "Prince Mohammad bin Abdulaziz International Airport, Medina, Saudi Arabia",
  RUH: "King Khalid International Airport, Riyadh, Saudi Arabia",
  DMM: "King Fahd International Airport, Dammam, Saudi Arabia",
  MAN: "Manchester Airport, United Kingdom",
  LHR: "Heathrow Airport, London, United Kingdom",
  LGW: "Gatwick Airport, London, United Kingdom",
  STN: "Stansted Airport, London, United Kingdom",
  BHX: "Birmingham Airport, United Kingdom",
  BAH: "Bahrain International Airport, Bahrain",
};

function addressForGeocoding(raw: string): string {
  const trimmed = raw.trim();
  const hint = AIRPORT_GEO_HINTS[trimmed.toUpperCase()];
  return hint ?? trimmed;
}

async function geocodePoint(
  address: string,
  region: string | undefined,
): Promise<{ ok: true; lat: number; lng: number } | { ok: false; error: string }> {
  const res = await geocodeAddress(addressForGeocoding(address), region);
  if (!res.ok) return res;
  return { ok: true, lat: res.data.lat, lng: res.data.lng };
}

/**
 * Geocode pickup/dropoff for all legs on a journey that are missing coordinates.
 * Best-effort: failures are returned per leg without throwing.
 */
export async function geocodeJourneyLegs(
  supabase: DbClient,
  journeyId: string,
  country: Country,
): Promise<GeocodeLegResult[]> {
  const region = regionForCountry(country);

  const { data: legs, error } = await supabase
    .from("legs")
    .select("id, sequence, pickup_address, dropoff_address, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng")
    .eq("journey_id", journeyId)
    .order("sequence", { ascending: true });

  if (error || !legs?.length) {
    return [];
  }

  const results: GeocodeLegResult[] = [];

  for (const leg of legs as Array<{
    id: string;
    sequence: number;
    pickup_address: string;
    dropoff_address: string;
    pickup_lat: number | null;
    pickup_lng: number | null;
    dropoff_lat: number | null;
    dropoff_lng: number | null;
  }>) {
    const needsPickup = leg.pickup_lat == null || leg.pickup_lng == null;
    const needsDropoff = leg.dropoff_lat == null || leg.dropoff_lng == null;

    if (!needsPickup && !needsDropoff) {
      results.push({ legId: leg.id, sequence: leg.sequence, ok: true });
      continue;
    }

    const [pickup, dropoff] = await Promise.all([
      needsPickup ? geocodePoint(leg.pickup_address, region) : Promise.resolve({ ok: true as const, lat: leg.pickup_lat!, lng: leg.pickup_lng! }),
      needsDropoff ? geocodePoint(leg.dropoff_address, region) : Promise.resolve({ ok: true as const, lat: leg.dropoff_lat!, lng: leg.dropoff_lng! }),
    ]);

    if (!pickup.ok) {
      results.push({
        legId: leg.id,
        sequence: leg.sequence,
        ok: false,
        error: `Pickup: ${pickup.error}`,
      });
      continue;
    }
    if (!dropoff.ok) {
      results.push({
        legId: leg.id,
        sequence: leg.sequence,
        ok: false,
        error: `Dropoff: ${dropoff.error}`,
      });
      continue;
    }

    const { error: updateError } = await dbUpdate(supabase, "legs", {
      pickup_lat: pickup.lat,
      pickup_lng: pickup.lng,
      dropoff_lat: dropoff.lat,
      dropoff_lng: dropoff.lng,
    }).eq("id", leg.id);

    if (updateError) {
      results.push({
        legId: leg.id,
        sequence: leg.sequence,
        ok: false,
        error: updateError.message,
      });
      continue;
    }

    results.push({ legId: leg.id, sequence: leg.sequence, ok: true });
  }

  return results;
}
