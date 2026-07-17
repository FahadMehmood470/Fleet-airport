"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requireOpsAdmin } from "@/lib/auth";
import { assignDriverToLegCore } from "@/lib/dispatch/assign-driver-core";
import {
  createJourneyCore,
  type JourneyLegInput,
} from "@/lib/journeys/create-journey-core";
import { dbInsert } from "@/lib/supabase/db";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

export type CreateJourneyInput = {
  customerId: string;
  country: Country;
  notes?: string;
  flightNumber: string;
  airline?: string;
  arrivalAirport?: string;
  departureAirport?: string;
  scheduledArrival?: string;
  scheduledDeparture?: string;
  leg1: JourneyLegInput;
  leg2: JourneyLegInput;
  leg3: JourneyLegInput;
};

export async function createJourney(input: CreateJourneyInput) {
  const { user } = await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const result = await createJourneyCore(supabase, input, user.id);
  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePath("/journeys");
  redirect(`/journeys/${result.id}`);
}

export async function assignDriverToLeg(input: {
  legId: string;
  driverId: string;
  vehicleId: string;
  journeyId: string;
}) {
  const { user } = await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const result = await assignDriverToLegCore(supabase, {
    legId: input.legId,
    driverId: input.driverId,
    vehicleId: input.vehicleId,
    assignedBy: user.id,
    notify: true,
  });

  if (!result.ok) {
    return { error: result.error };
  }

  revalidatePath(`/journeys/${input.journeyId}`);
  return { success: true };
}

export async function createVehicle(input: {
  registration: string;
  makeModel: string;
  country: Country;
  capacity?: number;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const { error } = await dbInsert(supabase, "vehicles", {
    registration: input.registration,
    make_model: input.makeModel,
    country: input.country,
    capacity: input.capacity ?? 4,
  });

  if (error) return { error: error.message };

  revalidatePath("/vehicles");
  return { success: true };
}
