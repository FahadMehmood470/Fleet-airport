import type { DbClient } from "@/lib/supabase/db";
import { assignDriverToLegCore } from "@/lib/dispatch/assign-driver-core";
import { syncJourneyFlight } from "@/lib/flights/sync-flight-core";
import { getDefaultDispatchRule } from "@/lib/integrations/leadtracker/default-dispatch-rules";
import { geocodeJourneyLegs } from "@/lib/legs/geocode-journey-legs";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

export type PostCreateAutomationResult = {
  geocoded: Array<{ sequence: number; ok: boolean; error?: string }>;
  flightSync: { attempted: boolean; ok: boolean; message?: string; error?: string };
  dispatch: {
    attempted: boolean;
    assignedSequences: number[];
    error?: string;
  };
};

/**
 * After a Leadtracker import creates a journey: geocode legs, sync flight, assign default drivers.
 * Each step is best-effort — partial success is returned in the result object.
 */
export async function runLeadtrackerPostCreateAutomation(
  supabase: DbClient,
  input: { journeyId: string; country: Country },
): Promise<PostCreateAutomationResult> {
  const geocodeResults = await geocodeJourneyLegs(supabase, input.journeyId, input.country);
  const geocoded = geocodeResults.map((r) => ({
    sequence: r.sequence,
    ok: r.ok,
    error: r.error,
  }));

  const flightSync: PostCreateAutomationResult["flightSync"] = {
    attempted: false,
    ok: false,
  };
  const aviationKey = process.env.AVIATIONSTACK_ACCESS_KEY?.trim();
  if (aviationKey) {
    flightSync.attempted = true;
    const synced = await syncJourneyFlight(supabase, aviationKey, {
      journeyId: input.journeyId,
      adjustLeg1Pickup: true,
    });
    if (synced.ok) {
      flightSync.ok = true;
      flightSync.message = synced.message;
    } else {
      flightSync.error = synced.error;
    }
  }

  const dispatch: PostCreateAutomationResult["dispatch"] = {
    attempted: false,
    assignedSequences: [],
  };
  const rule = getDefaultDispatchRule(input.country);
  if (rule) {
    dispatch.attempted = true;

    const { data: vehicle } = await supabase
      .from("vehicles")
      .select("id, country")
      .eq("id", rule.vehicleId)
      .maybeSingle();

    const vehicleRow = vehicle as { id: string; country: Country } | null;
    if (!vehicleRow) {
      dispatch.error = "Default vehicle not found.";
    } else if (vehicleRow.country !== input.country) {
      dispatch.error = "Default vehicle country does not match journey.";
    } else {
      const { data: legs, error: legsError } = await supabase
        .from("legs")
        .select("id, sequence, status")
        .eq("journey_id", input.journeyId)
        .eq("status", "scheduled")
        .order("sequence", { ascending: true });

      if (legsError) {
        dispatch.error = legsError.message;
      } else {
        for (const leg of (legs ?? []) as Array<{ id: string; sequence: number }>) {
          const assigned = await assignDriverToLegCore(supabase, {
            legId: leg.id,
            driverId: rule.driverId,
            vehicleId: rule.vehicleId,
            assignedBy: null,
            notify: true,
          });
          if (assigned.ok) {
            dispatch.assignedSequences.push(leg.sequence);
          } else if (!dispatch.error) {
            dispatch.error = `Leg ${leg.sequence}: ${assigned.error}`;
          }
        }
      }
    }
  }

  return { geocoded, flightSync, dispatch };
}

function summarizeAutomation(result: PostCreateAutomationResult): string[] {
  const parts: string[] = [];
  const geoOk = result.geocoded.filter((g) => g.ok).length;
  const geoTotal = result.geocoded.length;
  if (geoTotal > 0) {
    parts.push(`geocoded ${geoOk}/${geoTotal} legs`);
  }
  if (result.flightSync.attempted) {
    parts.push(result.flightSync.ok ? "flight synced" : "flight sync skipped");
  }
  if (result.dispatch.attempted) {
    const n = result.dispatch.assignedSequences.length;
    parts.push(n > 0 ? `driver assigned to ${n} leg(s)` : "driver assign failed");
  }
  return parts;
}

export function formatAutomationSummary(result: PostCreateAutomationResult): string | null {
  const parts = summarizeAutomation(result);
  return parts.length ? parts.join(" · ") : null;
}
