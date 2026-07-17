"use server";

import { revalidatePath } from "next/cache";
import { syncJourneyFlight } from "@/lib/flights/sync-flight-core";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requireOpsAdmin } from "@/lib/auth";

export type SyncFlightResult =
  | { success: true; message: string }
  | { success: false; error: string };

/**
 * Pull live flight data from Aviationstack and update `flights`.
 * Optionally reschedule leg 1 (airport→hotel) from new arrival ETA + buffer.
 */
export async function syncFlightFromProvider(input: {
  journeyId: string;
  adjustLeg1Pickup: boolean;
}): Promise<SyncFlightResult> {
  await requireOpsAdmin();

  const key = process.env.AVIATIONSTACK_ACCESS_KEY?.trim();
  if (!key) {
    return {
      success: false,
      error:
        "Missing AVIATIONSTACK_ACCESS_KEY in apps/admin/.env.local. Sign up at aviationstack.com and add your access key.",
    };
  }

  const supabase = await createAdminDataClient();
  const res = await syncJourneyFlight(supabase, key, {
    journeyId: input.journeyId,
    adjustLeg1Pickup: input.adjustLeg1Pickup,
  });

  if (!res.ok) {
    return { success: false, error: res.error };
  }

  revalidatePath(`/journeys/${input.journeyId}`);
  revalidatePath("/journeys");

  return { success: true, message: res.message };
}
