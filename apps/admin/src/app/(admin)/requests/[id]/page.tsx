import Link from "next/link";
import { notFound } from "next/navigation";
import { FulfillRequestForm } from "@/components/FulfillRequestForm";
import { RequestActions } from "@/components/RequestActions";
import { requireAdmin } from "@/lib/auth";
import { isTerminalLegStatus } from "@/lib/legs/terminal-status";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requestsListHref } from "@/lib/requests-nav";
import {
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
} from "@fleet/shared";
import type { Database, Json } from "@fleet/shared";

type RequestDetail = Database["public"]["Tables"]["customer_requests"]["Row"] & {
  journeys: { id: string; reference_code: string | null } | null;
  profiles: { full_name: string; email: string | null } | null;
};

function formatPayload(payload: Json): string {
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(payload);
  }
}

function payloadDetails(payload: Json): string | undefined {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const details = (payload as { details?: unknown }).details;
    if (typeof details === "string") return details;
  }
  return undefined;
}

export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createAdminDataClient();

  const { data: requestData } = await supabase
    .from("customer_requests")
    .select(
      `
      id,
      status,
      request_type,
      created_at,
      payload,
      admin_notes,
      fulfilled_leg_id,
      fulfilled_at,
      journey_id,
      journeys ( id, reference_code ),
      profiles!customer_requests_requested_by_fkey ( full_name, email )
    `,
    )
    .eq("id", id)
    .single();

  if (!requestData) notFound();
  const req = requestData as unknown as RequestDetail;

  const journey = req.journeys;
  const profile = req.profiles;
  const typeLabel =
    REQUEST_TYPE_LABELS[req.request_type] ?? req.request_type.replace(/_/g, " ");
  const statusLabel =
    REQUEST_STATUS_LABELS[req.status as keyof typeof REQUEST_STATUS_LABELS] ?? req.status;

  const needsFulfillment =
    req.status === "approved" &&
    !req.fulfilled_leg_id &&
    (req.request_type === "extra_trip" || req.request_type === "change_schedule");

  let editableLegs: Array<{
    id: string;
    sequence: number;
    leg_type: Database["public"]["Enums"]["leg_type"];
    scheduled_at: string;
    pickup_address: string;
    dropoff_address: string;
  }> = [];

  if (needsFulfillment && journey?.id) {
    const { data: legRows } = await supabase
      .from("legs")
      .select("id, sequence, leg_type, scheduled_at, pickup_address, dropoff_address, status")
      .eq("journey_id", journey.id)
      .order("sequence");

    editableLegs = (legRows ?? [])
      .filter(
        (leg) =>
          !isTerminalLegStatus(
            (leg as { status: Database["public"]["Enums"]["leg_status"] }).status,
          ),
      )
      .map((leg) => {
        const row = leg as {
          id: string;
          sequence: number;
          leg_type: Database["public"]["Enums"]["leg_type"];
          scheduled_at: string;
          pickup_address: string;
          dropoff_address: string;
        };
        return row;
      });
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/requests" className="text-brand-600 hover:underline">
          ← All requests
        </Link>
        {journey?.id && (
          <>
            <span className="text-slate-300">·</span>
            <Link href={`/journeys/${journey.id}`} className="text-brand-600 hover:underline">
              Journey {journey.reference_code ?? journey.id.slice(0, 8)}
            </Link>
            <span className="text-slate-300">·</span>
            <Link
              href={requestsListHref({ journeyId: journey.id })}
              className="text-brand-600 hover:underline"
            >
              Requests for this journey
            </Link>
          </>
        )}
      </div>

      <div className="mt-4">
        <h1 className="text-2xl font-semibold text-slate-900">Customer request</h1>
        <p className="mt-1 text-sm text-slate-600">
          Submitted {new Date(req.created_at).toLocaleString()}
        </p>
        {needsFulfillment && (
          <p className="mt-2 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
            Needs fulfillment — approved but not applied to legs yet
          </p>
        )}
        {req.fulfilled_at && (
          <p className="mt-2 text-sm text-emerald-700">
            Fulfilled {new Date(req.fulfilled_at).toLocaleString()}
            {req.fulfilled_leg_id && journey?.id && (
              <>
                {" "}
                ·{" "}
                <Link href={`/journeys/${journey.id}`} className="font-medium hover:underline">
                  View journey
                </Link>
              </>
            )}
          </p>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Summary</h2>
          <dl className="mt-3 space-y-2 text-sm text-slate-600">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Type</dt>
              <dd>{typeLabel}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</dt>
              <dd>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    req.status === "pending"
                      ? "bg-amber-100 text-amber-800"
                      : req.status === "approved"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {statusLabel}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Customer
              </dt>
              <dd>
                {profile?.full_name ?? "—"}
                {profile?.email ? ` · ${profile.email}` : ""}
              </dd>
            </div>
            {req.admin_notes && (
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Internal notes
                </dt>
                <dd className="whitespace-pre-wrap text-slate-700">{req.admin_notes}</dd>
              </div>
            )}
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Payload (from app)</h2>
          <pre className="mt-3 max-h-80 overflow-auto rounded-lg bg-slate-50 p-4 text-xs text-slate-800">
            {formatPayload(req.payload)}
          </pre>
        </section>
      </div>

      {journey?.id && req.status === "pending" && (
        <RequestActions
          requestId={req.id}
          journeyId={journey.id}
          requestType={req.request_type}
          status="pending"
        />
      )}

      {needsFulfillment && journey?.id && (
        <FulfillRequestForm
          requestId={req.id}
          journeyId={journey.id}
          requestType={req.request_type}
          payloadDetails={payloadDetails(req.payload)}
          legs={editableLegs}
        />
      )}

      {req.status !== "pending" && journey?.id && !needsFulfillment && (
        <div className="mt-6 border-t border-slate-100 pt-6">
          <Link
            href={`/journeys/${journey.id}`}
            className="text-sm font-medium text-brand-600 hover:underline"
          >
            Open journey (billing & legs)
          </Link>
        </div>
      )}
    </div>
  );
}
