import Link from "next/link";
import { notFound } from "next/navigation";
import { AddChargeLineForm } from "@/components/AddChargeLineForm";
import { AssignLegForm } from "@/components/AssignLegForm";
import { LegCoordinatesForm } from "@/components/LegCoordinatesForm";
import { FlightSyncPanel } from "@/components/FlightSyncPanel";
import { InvoiceStatusActions } from "@/components/InvoiceStatusActions";
import { requireAdmin } from "@/lib/auth";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { requestsListHref } from "@/lib/requests-nav";
import type { Database } from "@fleet/shared";
import {
  COUNTRY_LABELS,
  INVOICE_STATUS_LABELS,
  JOURNEY_STATUS_LABELS,
  LEG_STATUS_LABELS,
  LEG_TYPE_LABELS,
} from "@fleet/shared";
import { isTerminalLegStatus } from "@/lib/legs/terminal-status";

type JourneyDetail = Database["public"]["Tables"]["journeys"]["Row"] & {
  profiles: { full_name: string; phone: string | null; email: string | null } | null;
  flights:
    | Database["public"]["Tables"]["flights"]["Row"]
    | Database["public"]["Tables"]["flights"]["Row"][]
    | null;
  legs: Array<
    Database["public"]["Tables"]["legs"]["Row"] & {
      leg_assignments: Array<{
        driver_id: string;
        vehicle_id: string;
        profiles: { full_name: string } | null;
        vehicles: { registration: string; make_model: string } | null;
      }> | null;
    }
  >;
  charge_lines: Database["public"]["Tables"]["charge_lines"]["Row"][];
};

export default async function JourneyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const supabase = await createAdminDataClient();

  const { data: journeyData } = await supabase
    .from("journeys")
    .select(
      `
      *,
      profiles!journeys_customer_id_fkey ( full_name, phone, email ),
      flights (*),
      legs (
        *,
        leg_assignments (
          driver_id,
          vehicle_id,
          profiles!leg_assignments_driver_id_fkey ( full_name ),
          vehicles ( registration, make_model )
        )
      ),
      charge_lines ( id, description, amount, currency, leg_id, created_at )
    `,
    )
    .eq("id", id)
    .single();

  if (!journeyData) notFound();
  const journey = journeyData as JourneyDetail;

  const [{ count: pendingReqCount }, { count: totalReqCount }, { data: unfulfilledRequests }] =
    await Promise.all([
    supabase
      .from("customer_requests")
      .select("*", { count: "exact", head: true })
      .eq("journey_id", id)
      .eq("status", "pending"),
    supabase
      .from("customer_requests")
      .select("*", { count: "exact", head: true })
      .eq("journey_id", id),
    supabase
      .from("customer_requests")
      .select("id, request_type")
      .eq("journey_id", id)
      .eq("status", "approved")
      .is("fulfilled_leg_id", null)
      .in("request_type", ["extra_trip", "change_schedule"]),
  ]);

  const { data: drivers } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "driver")
    .order("full_name");

  const { data: vehicles } = await supabase
    .from("vehicles")
    .select("id, registration, make_model")
    .eq("is_active", true)
    .eq("country", journey.country)
    .order("registration");

  const customer = journey.profiles as {
    full_name: string;
    phone: string | null;
    email: string | null;
  } | null;

  const flight = Array.isArray(journey.flights)
    ? journey.flights[0]
    : journey.flights;

  const legs = (journey.legs ?? []).sort(
    (a: { sequence: number }, b: { sequence: number }) => a.sequence - b.sequence,
  );

  const legSeqById = new Map(
    legs.map((l: { id: string; sequence: number }) => [l.id, l.sequence]),
  );

  const chargeLines = [...(journey.charge_lines ?? [])].sort(
    (a: { created_at: string }, b: { created_at: string }) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  const invoiceStatus = journey.invoice_status;
  const canAddCharges = invoiceStatus !== "invoiced";

  return (
    <div>
      <Link href="/journeys" className="text-sm text-brand-600 hover:underline">
        ← Back to journeys
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-semibold text-slate-900">
          {journey.reference_code}
        </h1>
        <p className="mt-1 text-slate-600">
          {customer?.full_name} ·{" "}
          {COUNTRY_LABELS[journey.country as keyof typeof COUNTRY_LABELS]} ·{" "}
          {JOURNEY_STATUS_LABELS[journey.status as keyof typeof JOURNEY_STATUS_LABELS]}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <span className="font-medium text-slate-700">Customer requests:</span>
          <Link
            href={requestsListHref({ journeyId: id, pendingOnly: true })}
            className="text-brand-600 hover:underline"
          >
            Pending
            {(pendingReqCount ?? 0) > 0 ? ` (${pendingReqCount})` : ""}
          </Link>
          <span className="text-slate-300">·</span>
          <Link
            href={requestsListHref({ journeyId: id })}
            className="text-brand-600 hover:underline"
          >
            All{(totalReqCount ?? 0) > 0 ? ` (${totalReqCount})` : ""}
          </Link>
        </div>
        {(unfulfilledRequests?.length ?? 0) > 0 && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <span className="font-medium">Approved requests need fulfillment:</span>{" "}
            {(unfulfilledRequests ?? []).map((r, i) => {
              const row = r as { id: string; request_type: string };
              return (
                <span key={row.id}>
                  {i > 0 ? ", " : ""}
                  <Link href={`/requests/${row.id}`} className="font-medium underline">
                    {row.request_type.replace(/_/g, " ")}
                  </Link>
                </span>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Customer</h2>
          <dl className="mt-3 space-y-1 text-sm text-slate-600">
            <div>{customer?.email ?? "—"}</div>
            <div>{customer?.phone ?? "—"}</div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-medium text-slate-900">Flight</h2>
          {flight ? (
            <>
            <dl className="mt-3 space-y-1 text-sm text-slate-600">
              <div>
                <span className="font-medium text-slate-700">Flight: </span>
                {flight.flight_number}
              </div>
              {flight.airline && (
                <div>
                  <span className="font-medium text-slate-700">Airline: </span>
                  {flight.airline}
                </div>
              )}
              <div>
                <span className="font-medium text-slate-700">Route: </span>
                {flight.departure_airport ?? "?"} → {flight.arrival_airport ?? "?"}
              </div>
              {flight.scheduled_arrival && (
                <div>
                  <span className="font-medium text-slate-700">Scheduled arrival: </span>
                  {new Date(flight.scheduled_arrival).toLocaleString()}
                </div>
              )}
              {flight.estimated_arrival && (
                <div>
                  <span className="font-medium text-slate-700">Est. arrival: </span>
                  {new Date(flight.estimated_arrival).toLocaleString()}
                </div>
              )}
              {flight.actual_arrival && (
                <div>
                  <span className="font-medium text-slate-700">Actual arrival: </span>
                  {new Date(flight.actual_arrival).toLocaleString()}
                </div>
              )}
              <div>
                <span className="font-medium text-slate-700">API status: </span>
                {flight.flight_status}
              </div>
              {flight.last_synced_at && (
                <div>
                  <span className="font-medium text-slate-700">Last API sync: </span>
                  {new Date(flight.last_synced_at).toLocaleString()}
                </div>
              )}
            </dl>
            <FlightSyncPanel
              journeyId={journey.id}
              lastSyncedAt={flight.last_synced_at}
              estimatedArrival={flight.estimated_arrival}
              actualArrival={flight.actual_arrival}
              flightStatus={flight.flight_status}
            />
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No flight linked.</p>
          )}
        </section>
      </div>

      <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-medium text-slate-900">Billing</h2>
        <p className="mt-1 text-sm text-slate-600">
          Charge lines for this journey. Finalize when quotes are agreed, then mark invoiced when
          recorded in accounting — after that, lines are read-only here.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium text-slate-700">Invoice status:</span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
            {INVOICE_STATUS_LABELS[invoiceStatus] ?? invoiceStatus}
          </span>
        </div>
        <InvoiceStatusActions journeyId={journey.id} invoiceStatus={invoiceStatus} />
        <div className="mt-6">
          <h3 className="text-sm font-medium text-slate-800">Charge lines</h3>
          {chargeLines.length ? (
            <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {chargeLines.map(
                (line: {
                  id: string;
                  description: string;
                  amount: number;
                  currency: string;
                  leg_id: string | null;
                  created_at: string;
                }) => (
                  <li key={line.id} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                    <div>
                      <div className="font-medium text-slate-900">{line.description}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(line.created_at).toLocaleString()}
                        {line.leg_id
                          ? ` · Leg ${legSeqById.get(line.leg_id) ?? "?"}`
                          : ""}
                      </div>
                    </div>
                    <div className="tabular-nums text-slate-800">
                      {line.amount.toFixed(2)} {line.currency}
                    </div>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">No charge lines yet.</p>
          )}
        </div>
        <AddChargeLineForm journeyId={journey.id} canAddCharges={canAddCharges} />
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-medium text-slate-900">Legs & dispatch</h2>
        <div className="mt-4 space-y-4">
          {legs.map((leg) => {
            const assignment = leg.leg_assignments?.[0];
            const locked = isTerminalLegStatus(leg.status);
            return (
              <div
                key={leg.id}
                className={`rounded-xl border p-6 ${
                  locked
                    ? "border-slate-200 bg-slate-50"
                    : "border-slate-200 bg-white"
                }`}
              >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-medium text-slate-900">
                      Leg {leg.sequence}: {LEG_TYPE_LABELS[leg.leg_type]}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          locked
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {LEG_STATUS_LABELS[leg.status]}
                      </span>
                      {locked && (
                        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                          Locked
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">
                    {new Date(leg.scheduled_at).toLocaleString()}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {leg.pickup_address} → {leg.dropoff_address}
                  </p>
                  {assignment?.profiles && (
                    <p className="mt-2 text-sm text-brand-700">
                      Assigned: {assignment.profiles.full_name}
                      {assignment.vehicles
                        ? ` · ${assignment.vehicles.registration}`
                        : ""}
                    </p>
                  )}
                  {locked ? (
                    <p className="mt-3 text-xs text-slate-500">
                      This leg is finished. Dispatch and map coordinates cannot be changed.
                      {leg.pickup_lat != null && leg.pickup_lng != null && (
                        <>
                          {" "}
                          Pickup: {leg.pickup_lat}, {leg.pickup_lng}
                        </>
                      )}
                      {leg.dropoff_lat != null && leg.dropoff_lng != null && (
                        <>
                          {" "}
                          · Dropoff: {leg.dropoff_lat}, {leg.dropoff_lng}
                        </>
                      )}
                    </p>
                  ) : (
                    <>
                      <AssignLegForm
                        legId={leg.id}
                        journeyId={journey.id}
                        drivers={drivers ?? []}
                        vehicles={vehicles ?? []}
                        currentDriverId={assignment?.driver_id}
                        currentVehicleId={assignment?.vehicle_id}
                      />
                      <LegCoordinatesForm
                        key={`${leg.id}-${leg.pickup_lat}-${leg.pickup_lng}-${leg.dropoff_lat}-${leg.dropoff_lng}`}
                        legId={leg.id}
                        journeyId={journey.id}
                        pickupAddress={leg.pickup_address}
                        dropoffAddress={leg.dropoff_address}
                        pickupLat={leg.pickup_lat}
                        pickupLng={leg.pickup_lng}
                        dropoffLat={leg.dropoff_lat}
                        dropoffLng={leg.dropoff_lng}
                      />
                    </>
                  )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
