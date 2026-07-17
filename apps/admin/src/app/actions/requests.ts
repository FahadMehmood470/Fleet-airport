"use server";

import { revalidatePath } from "next/cache";
import { dbInsert, dbUpdate } from "@/lib/supabase/db";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requireOpsAdmin } from "@/lib/auth";
import type { Database } from "@fleet/shared";

type RequestStatus = Database["public"]["Enums"]["request_status"];

export async function updateCustomerRequest(input: {
  id: string;
  status: RequestStatus;
  adminNotes: string | null;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const { error } = await dbUpdate(supabase, "customer_requests", {
    status: input.status,
    admin_notes: input.adminNotes?.trim() || null,
  }).eq("id", input.id);

  if (error) return { error: error.message };

  const { data: rowData } = await supabase
    .from("customer_requests")
    .select("journey_id")
    .eq("id", input.id)
    .single();

  const row = rowData as { journey_id: string } | null;

  revalidatePath("/requests", "layout");
  revalidatePath("/requests");
  revalidatePath(`/requests/${input.id}`);
  if (row?.journey_id) {
    revalidatePath(`/journeys/${row.journey_id}`);
  }
  return { success: true as const };
}

/**
 * Approve a request and optionally add a charge line (e.g. quoted extra trip).
 */
export async function approveCustomerRequestWithOptionalCharge(input: {
  requestId: string;
  adminNotes: string | null;
  addCharge: boolean;
  chargeDescription?: string;
  chargeAmount?: number;
  chargeCurrency?: string;
}) {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const { data: reqData, error: rErr } = await supabase
    .from("customer_requests")
    .select("id, journey_id, status, request_type")
    .eq("id", input.requestId)
    .single();

  const req = reqData as Pick<
    Database["public"]["Tables"]["customer_requests"]["Row"],
    "id" | "journey_id" | "status" | "request_type"
  > | null;

  if (rErr || !req) return { error: rErr?.message ?? "Request not found." };
  if (req.status !== "pending") {
    return { error: "Only pending requests can be approved." };
  }

  const { error: uErr } = await dbUpdate(supabase, "customer_requests", {
    status: "approved",
    admin_notes: input.adminNotes?.trim() || null,
  }).eq("id", input.requestId);

  if (uErr) return { error: uErr.message };

  if (input.addCharge && input.chargeDescription?.trim() && input.chargeAmount != null) {
    const amt = Number(input.chargeAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      return { error: "Invalid charge amount." };
    }
    const { error: cErr } = await dbInsert(supabase, "charge_lines", {
      journey_id: req.journey_id,
      description: input.chargeDescription.trim(),
      amount: amt,
      currency: (input.chargeCurrency ?? "GBP").trim() || "GBP",
    });
    if (cErr) return { error: cErr.message };
  }

  revalidatePath("/requests", "layout");
  revalidatePath("/requests");
  revalidatePath(`/requests/${input.requestId}`);
  revalidatePath(`/journeys/${req.journey_id}`);
  return { success: true as const };
}
