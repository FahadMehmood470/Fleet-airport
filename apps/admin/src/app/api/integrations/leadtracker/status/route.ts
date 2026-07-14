import { buildLeadtrackerJourneyStatus } from "@/lib/integrations/leadtracker/journey-status";
import { createServiceClient } from "@/lib/supabase/service";
import type { Database } from "@fleet/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOURCE = "leadtracker";

function authorize(request: Request): boolean | "missing" {
  const secret = process.env.LEADTRACKER_INTEGRATION_SECRET?.trim();
  if (!secret) return "missing";
  const auth = request.headers.get("authorization")?.trim();
  if (auth === `Bearer ${secret}`) return true;
  return request.headers.get("x-leadtracker-secret")?.trim() === secret;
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

  let body: { sourceInvoiceId?: string };
  try {
    body = (await request.json()) as { sourceInvoiceId?: string };
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const sourceInvoiceId = String(body.sourceInvoiceId ?? "").trim();
  if (!sourceInvoiceId) {
    return Response.json({ ok: false, error: "sourceInvoiceId is required" }, { status: 400 });
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch (e) {
    const message = e instanceof Error ? e.message : "Service client unavailable";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }

  const { data: link, error: linkErr } = await supabase
    .from("integration_bookings")
    .select("journey_id")
    .eq("source", SOURCE)
    .eq("source_invoice_id", sourceInvoiceId)
    .maybeSingle();

  if (linkErr) {
    return Response.json({ ok: false, error: linkErr.message }, { status: 500 });
  }
  if (!link?.journey_id) {
    return Response.json({ ok: false, error: "No Fleet journey linked to this invoice" }, { status: 404 });
  }

  const { data: journey, error: jErr } = await supabase
    .from("journeys")
    .select(
      `
      id,
      reference_code,
      status,
      flights ( flight_number, flight_status ),
      legs (
        sequence,
        leg_type,
        status,
        scheduled_at,
        pickup_address,
        dropoff_address,
        leg_assignments (
          profiles!leg_assignments_driver_id_fkey ( full_name )
        )
      )
    `,
    )
    .eq("id", link.journey_id)
    .single();

  if (jErr || !journey) {
    return Response.json({ ok: false, error: jErr?.message ?? "Journey not found" }, { status: 404 });
  }

  const flightRow = Array.isArray(journey.flights) ? journey.flights[0] : journey.flights;
  const legs = (journey.legs ?? []) as Array<{
    sequence: number;
    leg_type: string;
    status: Database["public"]["Enums"]["leg_status"];
    scheduled_at: string;
    pickup_address: string;
    dropoff_address: string;
    leg_assignments?: unknown;
  }>;

  const status = buildLeadtrackerJourneyStatus({
    journeyId: journey.id,
    referenceCode: journey.reference_code,
    journeyStatus: journey.status as Database["public"]["Enums"]["journey_status"],
    flightNumber: (flightRow as { flight_number?: string | null } | null)?.flight_number ?? null,
    flightStatus: (flightRow as { flight_status?: string | null } | null)?.flight_status ?? null,
    legs,
  });

  return Response.json({ ok: true, status });
}
