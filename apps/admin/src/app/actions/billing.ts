"use server";

import { revalidatePath } from "next/cache";
import { dbInsert, dbUpdate } from "@/lib/supabase/db";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requireAdmin } from "@/lib/auth";
import type { Database } from "@fleet/shared";

type InvoiceStatus = Database["public"]["Enums"]["invoice_status"];
type JourneyInvoiceRow = Pick<
  Database["public"]["Tables"]["journeys"]["Row"],
  "invoice_status"
>;

export async function addChargeLine(input: {
  journeyId: string;
  description: string;
  amount: number;
  currency?: string;
  legId?: string | null;
}) {
  await requireAdmin();
  const supabase = await createAdminDataClient();

  const { data: journeyData } = await supabase
    .from("journeys")
    .select("invoice_status")
    .eq("id", input.journeyId)
    .single();

  const journey = journeyData as JourneyInvoiceRow | null;
  if (!journey) return { error: "Journey not found." };
  if (journey.invoice_status === "invoiced") {
    return { error: "Cannot add charges after the journey is marked invoiced." };
  }

  const amt = Number(input.amount);
  if (!Number.isFinite(amt) || amt < 0) return { error: "Invalid amount." };

  const line: Database["public"]["Tables"]["charge_lines"]["Insert"] = {
    journey_id: input.journeyId,
    description: input.description.trim(),
    amount: amt,
    currency: (input.currency ?? "GBP").trim() || "GBP",
    leg_id: input.legId ?? null,
  };
  const { error } = await dbInsert(supabase, "charge_lines", line);

  if (error) return { error: error.message };

  revalidatePath(`/journeys/${input.journeyId}`);
  return { success: true as const };
}

export async function setJourneyInvoiceStatus(input: {
  journeyId: string;
  invoiceStatus: InvoiceStatus;
}) {
  await requireAdmin();
  const supabase = await createAdminDataClient();

  const { data: journeyData } = await supabase
    .from("journeys")
    .select("invoice_status")
    .eq("id", input.journeyId)
    .single();

  const journey = journeyData as JourneyInvoiceRow | null;
  if (!journey) return { error: "Journey not found." };

  const cur = journey.invoice_status;
  const next = input.invoiceStatus;

  if (next === "finalized" && cur !== "draft") {
    return { error: "Can only finalize from draft." };
  }
  if (next === "invoiced" && cur !== "finalized") {
    return { error: "Can only mark invoiced after finalized." };
  }
  if (next === "draft") {
    return { error: "Cannot move invoice back to draft." };
  }

  const { error } = await dbUpdate(supabase, "journeys", { invoice_status: next }).eq(
    "id",
    input.journeyId,
  );

  if (error) return { error: error.message };

  revalidatePath(`/journeys/${input.journeyId}`);
  revalidatePath("/journeys");
  return { success: true as const };
}
