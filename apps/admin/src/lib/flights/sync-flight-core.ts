import { dbUpdate, type DbClient } from "@/lib/supabase/db";
import {
  addMinutesIso,
  bestArrivalInstant,
  departureDateForApi,
  fetchFlightFromAviationstack,
  normalizeFlightIata,
} from "./aviationstack";

export type SyncJourneyFlightResult =
  | { ok: true; message: string; journeyId: string }
  | { ok: false; error: string; journeyId: string };

/**
 * Pull Aviationstack data for one journey and update `flights` (+ optional leg 1 pickup).
 * Uses the provided Supabase client (admin session or service role).
 */
export async function syncJourneyFlight(
  supabase: DbClient,
  accessKey: string,
  input: { journeyId: string; adjustLeg1Pickup: boolean },
): Promise<SyncJourneyFlightResult> {
  const journeyId = input.journeyId;

  const { data: journey, error: jErr } = await supabase
    .from("journeys")
    .select("id, trip_start, flights (*), legs ( id, sequence, leg_type, status, scheduled_at )")
    .eq("id", journeyId)
    .single();

  if (jErr || !journey) {
    return { ok: false, error: jErr?.message ?? "Journey not found.", journeyId };
  }

  const flightRow = Array.isArray(journey.flights) ? journey.flights[0] : journey.flights;
  if (!flightRow?.id || !flightRow.flight_number) {
    return { ok: false, error: "No flight row to sync.", journeyId };
  }

  const flightIata = normalizeFlightIata(flightRow.flight_number);
  const flightDate = departureDateForApi(
    flightRow.scheduled_departure ?? null,
    flightRow.scheduled_arrival ?? null,
    journey.trip_start ?? null,
  );

  const api = await fetchFlightFromAviationstack(accessKey, flightIata, flightDate);
  if (!api.ok) {
    return { ok: false, error: api.error, journeyId };
  }

  const normalized = api.data;

  const { error: uErr } = await dbUpdate(supabase, "flights", {
    flight_status: normalized.flight_status,
    departure_airport: normalized.departure_airport ?? flightRow.departure_airport,
    arrival_airport: normalized.arrival_airport ?? flightRow.arrival_airport,
    scheduled_departure: normalized.scheduled_departure ?? flightRow.scheduled_departure,
    estimated_departure: normalized.estimated_departure ?? flightRow.estimated_departure,
    scheduled_arrival: normalized.scheduled_arrival ?? flightRow.scheduled_arrival,
    estimated_arrival: normalized.estimated_arrival ?? flightRow.estimated_arrival,
    actual_arrival: normalized.actual_arrival ?? flightRow.actual_arrival,
    last_synced_at: new Date().toISOString(),
  }).eq("id", flightRow.id);

  if (uErr) {
    return { ok: false, error: uErr.message, journeyId };
  }

  let message = `Flight synced (${normalized.flight_status}).`;

  if (input.adjustLeg1Pickup) {
    const legs = (journey.legs ?? []) as Array<{
      id: string;
      sequence: number;
      leg_type: string;
      status: string;
    }>;
    const leg1 = legs.find((l) => l.sequence === 1 && l.leg_type === "airport_to_hotel");
    const adjustable =
      leg1 && (leg1.status === "scheduled" || leg1.status === "driver_assigned");

    if (leg1 && adjustable) {
      const arrive = bestArrivalInstant(normalized);
      if (arrive) {
        const buffer = flightRow.pickup_buffer_minutes ?? 45;
        const newPickup = addMinutesIso(arrive, buffer);
        const { error: lErr } = await dbUpdate(supabase, "legs", {
          scheduled_at: newPickup,
        }).eq("id", leg1.id);
        if (lErr) {
          message += ` Leg 1 not updated: ${lErr.message}`;
        } else {
          message += ` Leg 1 pickup → arrival + ${buffer} min.`;
        }
      }
    }
  }

  return { ok: true, message, journeyId };
}
