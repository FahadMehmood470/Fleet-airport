"use server";

import { revalidatePath } from "next/cache";
import { dbInsert, dbUpdate } from "@/lib/supabase/db";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requireOpsAdmin } from "@/lib/auth";
import { geocodeAddress } from "@/lib/geocoding/google";
import { isTerminalLegStatus } from "@/lib/legs/terminal-status";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

function parseCoord(value: string | null | undefined): number | null {
  if (value == null || value.trim() === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n;
}

function validateCoord(lat: number | null, lng: number | null): string | null {
  if (lat == null && lng == null) return null;
  if (lat == null || lng == null) {
    return "Set both latitude and longitude, or leave both empty.";
  }
  if (lat < -90 || lat > 90) return "Latitude must be between -90 and 90.";
  if (lng < -180 || lng > 180) return "Longitude must be between -180 and 180.";
  return null;
}

async function assertLegEditable(
  supabase: Awaited<ReturnType<typeof createAdminDataClient>>,
  legId: string,
): Promise<{ error: string } | { status: Database["public"]["Enums"]["leg_status"] }> {
  const { data, error } = await supabase.from("legs").select("status").eq("id", legId).single();
  if (error || !data) {
    return { error: error?.message ?? "Leg not found" };
  }
  const status = (data as { status: Database["public"]["Enums"]["leg_status"] }).status;
  if (isTerminalLegStatus(status)) {
    return { error: "This leg is locked and cannot be edited." };
  }
  return { status };
}

function regionForCountry(country: Country): string | undefined {
  if (country === "SA") return "sa";
  if (country === "GB") return "gb";
  return undefined;
}

export async function updateLegCoordinates(input: {
  legId: string;
  journeyId: string;
  pickupLat: string;
  pickupLng: string;
  dropoffLat: string;
  dropoffLng: string;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const editable = await assertLegEditable(supabase, input.legId);
  if ("error" in editable) return { error: editable.error };

  const pickup_lat = parseCoord(input.pickupLat);
  const pickup_lng = parseCoord(input.pickupLng);
  const dropoff_lat = parseCoord(input.dropoffLat);
  const dropoff_lng = parseCoord(input.dropoffLng);

  const pickupError = validateCoord(pickup_lat, pickup_lng);
  if (pickupError) return { error: `Pickup: ${pickupError}` };

  const dropoffError = validateCoord(dropoff_lat, dropoff_lng);
  if (dropoffError) return { error: `Dropoff: ${dropoffError}` };

  const { error } = await dbUpdate(supabase, "legs", {
    pickup_lat,
    pickup_lng,
    dropoff_lat,
    dropoff_lng,
  }).eq("id", input.legId);

  if (error) return { error: error.message };

  revalidatePath(`/journeys/${input.journeyId}`);
  return { success: true };
}

export async function geocodeLegFromAddresses(input: {
  legId: string;
  journeyId: string;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const editable = await assertLegEditable(supabase, input.legId);
  if ("error" in editable) return { error: editable.error };

  const { data: legData, error: legError } = await supabase
    .from("legs")
    .select(
      `
      pickup_address,
      dropoff_address,
      journeys ( country )
    `,
    )
    .eq("id", input.legId)
    .single();

  if (legError || !legData) {
    return { error: legError?.message ?? "Leg not found" };
  }

  const rawLeg = legData as {
    pickup_address: string;
    dropoff_address: string;
    journeys: { country: Country } | { country: Country }[] | null;
  };
  const journey = Array.isArray(rawLeg.journeys)
    ? rawLeg.journeys[0]
    : rawLeg.journeys;

  const region = journey?.country
    ? regionForCountry(journey.country)
    : undefined;

  const [pickup, dropoff] = await Promise.all([
    geocodeAddress(rawLeg.pickup_address, region),
    geocodeAddress(rawLeg.dropoff_address, region),
  ]);

  if (!pickup.ok) return { error: `Pickup geocode failed: ${pickup.error}` };
  if (!dropoff.ok) return { error: `Dropoff geocode failed: ${dropoff.error}` };

  const { error } = await dbUpdate(supabase, "legs", {
    pickup_lat: pickup.data.lat,
    pickup_lng: pickup.data.lng,
    dropoff_lat: dropoff.data.lat,
    dropoff_lng: dropoff.data.lng,
  }).eq("id", input.legId);

  if (error) return { error: error.message };

  revalidatePath(`/journeys/${input.journeyId}`);
  return {
    success: true,
    pickup: pickup.data,
    dropoff: dropoff.data,
  };
}

function toIso(datetimeLocal: string | undefined): string | null {
  if (!datetimeLocal?.trim()) return null;
  return new Date(datetimeLocal).toISOString();
}

async function assertRequestAwaitingFulfillment(
  supabase: Awaited<ReturnType<typeof createAdminDataClient>>,
  requestId: string,
  expectedType: "extra_trip" | "change_schedule",
) {
  const { data, error } = await supabase
    .from("customer_requests")
    .select("id, journey_id, status, request_type, fulfilled_leg_id")
    .eq("id", requestId)
    .single();

  if (error || !data) {
    return { error: error?.message ?? "Request not found" } as const;
  }

  const req = data as {
    id: string;
    journey_id: string;
    status: Database["public"]["Enums"]["request_status"];
    request_type: string;
    fulfilled_leg_id: string | null;
  };

  if (req.status !== "approved") {
    return { error: "Only approved requests can be fulfilled." } as const;
  }
  if (req.fulfilled_leg_id) {
    return { error: "This request has already been fulfilled." } as const;
  }
  if (req.request_type !== expectedType) {
    return { error: `Expected a ${expectedType.replace(/_/g, " ")} request.` } as const;
  }

  return { req } as const;
}

async function markRequestFulfilled(
  supabase: Awaited<ReturnType<typeof createAdminDataClient>>,
  requestId: string,
  legId: string,
  journeyId: string,
) {
  const { error } = await dbUpdate(supabase, "customer_requests", {
    fulfilled_leg_id: legId,
    fulfilled_at: new Date().toISOString(),
  }).eq("id", requestId);

  if (error) return { error: error.message };

  revalidatePath("/requests", "layout");
  revalidatePath("/requests");
  revalidatePath(`/requests/${requestId}`);
  revalidatePath(`/journeys/${journeyId}`);
  return { success: true as const };
}

export async function createExtraLegFromRequest(input: {
  requestId: string;
  journeyId: string;
  scheduledAt: string;
  pickupAddress: string;
  dropoffAddress: string;
  notes?: string;
  pickupLat?: string;
  pickupLng?: string;
  dropoffLat?: string;
  dropoffLng?: string;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const check = await assertRequestAwaitingFulfillment(supabase, input.requestId, "extra_trip");
  if ("error" in check) return { error: check.error };
  if (check.req.journey_id !== input.journeyId) {
    return { error: "Journey mismatch for this request." };
  }

  const scheduled_at = toIso(input.scheduledAt);
  if (!scheduled_at) return { error: "Scheduled time is required." };
  if (!input.pickupAddress.trim() || !input.dropoffAddress.trim()) {
    return { error: "Pickup and dropoff addresses are required." };
  }

  const pickup_lat = parseCoord(input.pickupLat);
  const pickup_lng = parseCoord(input.pickupLng);
  const dropoff_lat = parseCoord(input.dropoffLat);
  const dropoff_lng = parseCoord(input.dropoffLng);

  const pickupError = validateCoord(pickup_lat, pickup_lng);
  if (pickupError) return { error: `Pickup: ${pickupError}` };
  const dropoffError = validateCoord(dropoff_lat, dropoff_lng);
  if (dropoffError) return { error: `Dropoff: ${dropoffError}` };

  const { data: maxSeqData } = await supabase
    .from("legs")
    .select("sequence")
    .eq("journey_id", input.journeyId)
    .order("sequence", { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextSequence = ((maxSeqData as { sequence: number } | null)?.sequence ?? 0) + 1;

  const { data: legData, error: legError } = await dbInsert(supabase, "legs", {
    journey_id: input.journeyId,
    sequence: nextSequence,
    leg_type: "extra",
    scheduled_at,
    pickup_address: input.pickupAddress.trim(),
    dropoff_address: input.dropoffAddress.trim(),
    notes: input.notes?.trim() || null,
    pickup_lat,
    pickup_lng,
    dropoff_lat,
    dropoff_lng,
    status: "scheduled",
  })
    .select("id")
    .single();

  const leg = legData as { id: string } | null;
  if (legError || !leg) {
    return { error: legError?.message ?? "Failed to create leg" };
  }

  const fulfilled = await markRequestFulfilled(supabase, input.requestId, leg.id, input.journeyId);
  if ("error" in fulfilled) return fulfilled;

  return { success: true as const, legId: leg.id, sequence: nextSequence };
}

export async function applyScheduleChangeFromRequest(input: {
  requestId: string;
  journeyId: string;
  legId: string;
  scheduledAt: string;
  pickupAddress: string;
  dropoffAddress: string;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const check = await assertRequestAwaitingFulfillment(supabase, input.requestId, "change_schedule");
  if ("error" in check) return { error: check.error };
  if (check.req.journey_id !== input.journeyId) {
    return { error: "Journey mismatch for this request." };
  }

  const editable = await assertLegEditable(supabase, input.legId);
  if ("error" in editable) return { error: editable.error };

  const scheduled_at = toIso(input.scheduledAt);
  if (!scheduled_at) return { error: "Scheduled time is required." };
  if (!input.pickupAddress.trim() || !input.dropoffAddress.trim()) {
    return { error: "Pickup and dropoff addresses are required." };
  }

  const { data: legJourney } = await supabase
    .from("legs")
    .select("journey_id")
    .eq("id", input.legId)
    .single();

  if ((legJourney as { journey_id: string } | null)?.journey_id !== input.journeyId) {
    return { error: "Selected leg does not belong to this journey." };
  }

  const { error: updateError } = await dbUpdate(supabase, "legs", {
    scheduled_at,
    pickup_address: input.pickupAddress.trim(),
    dropoff_address: input.dropoffAddress.trim(),
  }).eq("id", input.legId);

  if (updateError) return { error: updateError.message };

  const fulfilled = await markRequestFulfilled(supabase, input.requestId, input.legId, input.journeyId);
  if ("error" in fulfilled) return fulfilled;

  return { success: true as const, legId: input.legId };
}
