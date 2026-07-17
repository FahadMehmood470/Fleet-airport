import {
  previewLeadtrackerInvoice,
  type LeadtrackerInvoicePayload,
} from "@/lib/integrations/leadtracker/map-invoice-to-journey";
import { authorizeSharedSecret } from "@/lib/security/shared-secret";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });
}

export async function POST(request: Request) {
  const auth = authorizeSharedSecret(
    request,
    process.env.LEADTRACKER_INTEGRATION_SECRET,
    "x-leadtracker-secret",
  );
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

  const result = previewLeadtrackerInvoice(body);
  if (!result.ok) {
    return Response.json({ ok: false, errors: result.errors }, { status: 422 });
  }

  return Response.json({
    ok: true,
    preview: {
      ...result.preview,
      legs: result.preview.legs.map((leg) => ({
        ...leg,
        scheduledAtLocal: formatLocal(leg.scheduledAt),
      })),
      scheduledArrivalLocal: formatLocal(result.preview.scheduledArrival),
      scheduledDepartureLocal: formatLocal(result.preview.scheduledDeparture),
    },
  });
}
