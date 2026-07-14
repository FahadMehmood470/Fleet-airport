import { dbInsert } from "@/lib/supabase/db";
import { createJourneyCore } from "@/lib/journeys/create-journey-core";
import {
  mapLeadtrackerInvoiceToJourney,
  type LeadtrackerInvoicePayload,
} from "@/lib/integrations/leadtracker/map-invoice-to-journey";
import { upsertCustomerByEmail } from "@/lib/integrations/leadtracker/upsert-customer";
import {
  formatAutomationSummary,
  runLeadtrackerPostCreateAutomation,
} from "@/lib/integrations/leadtracker/post-create-automation";
import { createServiceClient } from "@/lib/supabase/service";
import type { Json } from "@fleet/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOURCE = "leadtracker";

function authorize(request: Request): boolean | "missing" {
  const secret = process.env.LEADTRACKER_INTEGRATION_SECRET?.trim();
  if (!secret) return "missing";
  const auth = request.headers.get("authorization")?.trim();
  if (auth === `Bearer ${secret}`) return true;
  const headerSecret = request.headers.get("x-leadtracker-secret")?.trim();
  return headerSecret === secret;
}

function adminJourneyUrl(journeyId: string): string {
  const base =
    process.env.FLEET_ADMIN_BASE_URL?.trim().replace(/\/$/, "") ||
    "https://fleet-airport-admin.vercel.app";
  return `${base}/journeys/${journeyId}`;
}

export async function POST(request: Request) {
  const auth = authorize(request);
  if (auth === "missing") {
    return Response.json(
      { ok: false, error: "Integration secret not configured on Fleet server" },
      { status: 503 },
    );
  }
  if (!auth) {
    return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: LeadtrackerInvoicePayload;
  try {
    body = (await request.json()) as LeadtrackerInvoicePayload;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.sourceInvoiceId?.trim()) {
    return Response.json(
      { ok: false, error: "sourceInvoiceId is required" },
      { status: 400 },
    );
  }

  const sourceInvoiceId = String(body.sourceInvoiceId).trim();

  let supabase;
  try {
    supabase = createServiceClient();
  } catch (e) {
    const message = e instanceof Error ? e.message : "Service client unavailable";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }

  const { data: existingLink } = await supabase
    .from("integration_bookings")
    .select("journey_id, journeys ( reference_code )")
    .eq("source", SOURCE)
    .eq("source_invoice_id", sourceInvoiceId)
    .maybeSingle();

  const linked = existingLink as {
    journey_id: string;
    journeys: { reference_code: string | null } | null;
  } | null;

  if (linked?.journey_id) {
    return Response.json({
      ok: true,
      idempotent: true,
      journeyId: linked.journey_id,
      referenceCode: linked.journeys?.reference_code ?? null,
      adminUrl: adminJourneyUrl(linked.journey_id),
      customerCreated: false,
      customerInviteSent: false,
    });
  }

  const mapped = mapLeadtrackerInvoiceToJourney(body);
  if (!mapped.ok) {
    return Response.json({ ok: false, errors: mapped.errors }, { status: 422 });
  }

  const customer = await upsertCustomerByEmail(supabase, {
    email: body.customerEmail,
    fullName: body.customerName,
    phone: body.customerPhone,
  });
  if (!customer.ok) {
    return Response.json({ ok: false, error: customer.error }, { status: 422 });
  }

  const journeyInput = { ...mapped.input, customerId: customer.customerId };
  const created = await createJourneyCore(supabase, journeyInput, null);
  if (!created.ok) {
    return Response.json({ ok: false, error: created.error }, { status: 500 });
  }

  const { error: linkError } = await dbInsert(supabase, "integration_bookings", {
    source: SOURCE,
    source_invoice_id: sourceInvoiceId,
    journey_id: created.id,
    source_payload: JSON.parse(JSON.stringify(body)) as Json,
  });

  if (linkError) {
    return Response.json({ ok: false, error: linkError.message }, { status: 500 });
  }

  const automation = await runLeadtrackerPostCreateAutomation(supabase, {
    journeyId: created.id,
    country: journeyInput.country,
  });
  const automationSummary = formatAutomationSummary(automation);

  return Response.json({
    ok: true,
    idempotent: false,
    journeyId: created.id,
    referenceCode: created.referenceCode,
    adminUrl: adminJourneyUrl(created.id),
    customerCreated: customer.created,
    customerInviteSent: customer.created && customer.inviteSent,
    customerInviteError: customer.inviteError ?? null,
    automation,
    automationSummary,
  });
}
