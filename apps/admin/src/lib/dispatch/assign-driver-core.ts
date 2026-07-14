import { dbUpdate, dbUpsert, type DbClient } from "@/lib/supabase/db";
import { notifyDriverLegAssigned } from "@/lib/notifications";
import { isTerminalLegStatus } from "@/lib/legs/terminal-status";
import type { Database } from "@fleet/shared";

export type AssignDriverCoreResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Assign driver + vehicle to a leg and mark it driver_assigned.
 * Used by admin UI and Leadtracker post-import automation.
 */
export async function assignDriverToLegCore(
  supabase: DbClient,
  input: {
    legId: string;
    driverId: string;
    vehicleId: string;
    assignedBy?: string | null;
    notify?: boolean;
  },
): Promise<AssignDriverCoreResult> {
  const { data: legRow, error: legLookupError } = await supabase
    .from("legs")
    .select("status")
    .eq("id", input.legId)
    .single();

  const legStatus = legRow as { status: Database["public"]["Enums"]["leg_status"] } | null;
  if (legLookupError || !legStatus) {
    return { ok: false, error: legLookupError?.message ?? "Leg not found" };
  }
  if (isTerminalLegStatus(legStatus.status)) {
    return { ok: false, error: "This leg is locked and cannot be reassigned." };
  }

  const { error: assignError } = await dbUpsert(
    supabase,
    "leg_assignments",
    {
      leg_id: input.legId,
      driver_id: input.driverId,
      vehicle_id: input.vehicleId,
      assigned_by: input.assignedBy ?? null,
    },
    { onConflict: "leg_id" },
  );

  if (assignError) {
    return { ok: false, error: assignError.message };
  }

  const { error: legError } = await dbUpdate(supabase, "legs", {
    status: "driver_assigned",
  }).eq("id", input.legId);

  if (legError) {
    return { ok: false, error: legError.message };
  }

  if (input.notify !== false) {
    const { data: legData } = await supabase
      .from("legs")
      .select("sequence, pickup_address, scheduled_at, journeys ( reference_code )")
      .eq("id", input.legId)
      .single();

    const leg = legData as {
      sequence: number;
      pickup_address: string;
      scheduled_at: string;
      journeys: { reference_code: string | null } | null;
    } | null;

    if (leg) {
      const journey = Array.isArray(leg.journeys) ? leg.journeys[0] : leg.journeys;
      await notifyDriverLegAssigned(supabase, {
        driverId: input.driverId,
        journeyReference: journey?.reference_code ?? null,
        legSequence: leg.sequence,
        pickupAddress: leg.pickup_address,
        scheduledAt: leg.scheduled_at,
      });
    }
  }

  return { ok: true };
}
