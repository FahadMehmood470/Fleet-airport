/**
 * Aviationstack (https://aviationstack.com/) — server-side only.
 * Free tier is limited; paid plans for production volume.
 */

export type NormalizedFlightStatus = {
  flight_status: string;
  departure_airport: string | null;
  arrival_airport: string | null;
  scheduled_departure: string | null;
  estimated_departure: string | null;
  scheduled_arrival: string | null;
  estimated_arrival: string | null;
  actual_arrival: string | null;
};

function pickTime(obj: Record<string, unknown> | undefined, key: string): string | null {
  if (!obj) return null;
  const v = obj[key];
  if (typeof v === "string" && v.length > 0) return v;
  return null;
}

function pickString(obj: Record<string, unknown> | undefined, key: string): string | null {
  if (!obj) return null;
  const v = obj[key];
  if (typeof v === "string" && v.length > 0) return v;
  return null;
}

export function normalizeFlightIata(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

/**
 * `flightDate` must be YYYY-MM-DD (scheduled **departure** date per Aviationstack).
 */
export async function fetchFlightFromAviationstack(
  accessKey: string,
  flightIata: string,
  flightDate: string,
): Promise<{ ok: true; data: NormalizedFlightStatus } | { ok: false; error: string }> {
  const url = new URL("https://api.aviationstack.com/v1/flights");
  url.searchParams.set("access_key", accessKey);
  url.searchParams.set("flight_iata", flightIata);
  url.searchParams.set("flight_date", flightDate);

  let res: Response;
  try {
    res = await fetch(url.toString(), { next: { revalidate: 0 } });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Network error" };
  }

  if (!res.ok) {
    return { ok: false, error: `Aviationstack HTTP ${res.status}` };
  }

  const json = (await res.json()) as {
    error?: { info?: string };
    data?: unknown[];
  };

  if (json.error?.info) {
    return { ok: false, error: json.error.info };
  }

  const list = json.data;
  if (!Array.isArray(list) || list.length === 0) {
    return {
      ok: false,
      error:
        "No matching flight for that number and date. Check the flight number and departure date (API uses scheduled departure date).",
    };
  }

  const f = list[0] as Record<string, unknown>;
  const dep = f.departure as Record<string, unknown> | undefined;
  const arr = f.arrival as Record<string, unknown> | undefined;
  const status = typeof f.flight_status === "string" ? f.flight_status : "unknown";

  return {
    ok: true,
    data: {
      flight_status: status,
      departure_airport: pickString(dep, "iata"),
      arrival_airport: pickString(arr, "iata"),
      scheduled_departure: pickTime(dep, "scheduled"),
      estimated_departure: pickTime(dep, "estimated") ?? pickTime(dep, "scheduled"),
      scheduled_arrival: pickTime(arr, "scheduled"),
      estimated_arrival:
        pickTime(arr, "estimated") ?? pickTime(arr, "scheduled") ?? pickTime(arr, "estimated_runway"),
      actual_arrival: pickTime(arr, "actual") ?? pickTime(arr, "actual_runway"),
    },
  };
}

export function departureDateForApi(
  scheduledDeparture: string | null,
  scheduledArrival: string | null,
  tripStart: string | null,
): string {
  const iso =
    scheduledDeparture ??
    scheduledArrival ??
    (tripStart ? `${tripStart}T12:00:00.000Z` : null);
  if (iso) return iso.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function addMinutesIso(isoBase: string, minutes: number): string {
  const d = new Date(isoBase);
  if (Number.isNaN(d.getTime())) return isoBase;
  d.setMinutes(d.getMinutes() + minutes);
  return d.toISOString();
}

/** Best available arrival instant for pickup planning. */
export function bestArrivalInstant(s: NormalizedFlightStatus): string | null {
  return s.actual_arrival ?? s.estimated_arrival ?? s.scheduled_arrival ?? null;
}
