import { dbInsert } from "@/lib/supabase/db";
import type { DbClient } from "@/lib/supabase/db";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

export type JourneyLegInput = {
  scheduledAt: string;
  pickupAddress: string;
  dropoffAddress: string;
  notes?: string;
};

export type CreateJourneyCoreInput = {
  customerId: string;
  country: Country;
  notes?: string;
  flightNumber: string;
  airline?: string;
  arrivalAirport?: string;
  departureAirport?: string;
  scheduledArrival?: string;
  scheduledDeparture?: string;
  externalSource?: string;
  externalReference?: string;
  leg1: JourneyLegInput;
  leg2: JourneyLegInput;
  leg3: JourneyLegInput;
};

function toIso(datetimeLocal: string | undefined): string | null {
  if (!datetimeLocal) return null;
  return new Date(datetimeLocal).toISOString();
}

export type CreateJourneyCoreResult =
  | { ok: true; id: string; referenceCode: string | null }
  | { ok: false; error: string };

export async function createJourneyCore(
  supabase: DbClient,
  input: CreateJourneyCoreInput,
  createdBy?: string | null,
): Promise<CreateJourneyCoreResult> {
  const tripDates = [
    input.leg1.scheduledAt,
    input.leg2.scheduledAt,
    input.leg3.scheduledAt,
  ]
    .map((d) => d.slice(0, 10))
    .sort();

  const { data: journey, error: journeyError } = await dbInsert(supabase, "journeys", {
    customer_id: input.customerId,
    country: input.country,
    notes: input.notes ?? null,
    status: "confirmed",
    trip_start: tripDates[0],
    trip_end: tripDates[tripDates.length - 1],
    created_by: createdBy ?? null,
    external_source: input.externalSource ?? null,
    external_reference: input.externalReference ?? null,
  })
    .select("id, reference_code")
    .single();

  const created = journey as { id: string; reference_code: string | null } | null;
  if (journeyError || !created) {
    return { ok: false, error: journeyError?.message ?? "Failed to create journey" };
  }

  const { error: flightError } = await dbInsert(supabase, "flights", {
    journey_id: created.id,
    flight_number: input.flightNumber,
    airline: input.airline ?? null,
    arrival_airport: input.arrivalAirport ?? null,
    departure_airport: input.departureAirport ?? null,
    scheduled_arrival: toIso(input.scheduledArrival),
    scheduled_departure: toIso(input.scheduledDeparture),
  });

  if (flightError) {
    return { ok: false, error: flightError.message };
  }

  const legs = [
    { ...input.leg1, sequence: 1, leg_type: "airport_to_hotel" as const },
    { ...input.leg2, sequence: 2, leg_type: "hotel_to_hotel" as const },
    { ...input.leg3, sequence: 3, leg_type: "hotel_to_airport" as const },
  ];

  const { error: legsError } = await dbInsert(
    supabase,
    "legs",
    legs.map((leg) => ({
      journey_id: created.id,
      sequence: leg.sequence,
      leg_type: leg.leg_type,
      scheduled_at: toIso(leg.scheduledAt)!,
      pickup_address: leg.pickupAddress,
      dropoff_address: leg.dropoffAddress,
      notes: leg.notes ?? null,
    })),
  );

  if (legsError) {
    return { ok: false, error: legsError.message };
  }

  return { ok: true, id: created.id, referenceCode: created.reference_code };
}
