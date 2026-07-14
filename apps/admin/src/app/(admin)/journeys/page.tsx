import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import type { Database } from "@fleet/shared";
import {
  COUNTRY_LABELS,
  INVOICE_STATUS_LABELS,
  JOURNEY_STATUS_LABELS,
} from "@fleet/shared";

type JourneyListRow = Pick<
  Database["public"]["Tables"]["journeys"]["Row"],
  "id" | "reference_code" | "status" | "invoice_status" | "country" | "trip_start" | "trip_end"
> & {
  profiles: { full_name: string } | null;
};

export default async function JourneysPage() {
  await requireAdmin();
  const supabase = await createAdminDataClient();

  const { data: journeyRows } = await supabase
    .from("journeys")
    .select(
      `
      id,
      reference_code,
      status,
      invoice_status,
      country,
      trip_start,
      trip_end,
      created_at,
      profiles!journeys_customer_id_fkey ( full_name )
    `,
    )
    .order("created_at", { ascending: false });

  const journeys = (journeyRows ?? []) as unknown as JourneyListRow[];

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Journeys</h1>
          <p className="mt-1 text-sm text-slate-600">
            Airport transfer packages with three scheduled legs
          </p>
        </div>
        <Link
          href="/journeys/new"
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          New journey
        </Link>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Reference</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Country</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Invoice</th>
              <th className="px-4 py-3 font-medium">Trip dates</th>
            </tr>
          </thead>
          <tbody>
            {journeys?.length ? (
              journeys.map((j) => {
                const customer = j.profiles as { full_name: string } | null;
                const inv = j.invoice_status as keyof typeof INVOICE_STATUS_LABELS;
                return (
                  <tr key={j.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/journeys/${j.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {j.reference_code}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{customer?.full_name ?? "—"}</td>
                    <td className="px-4 py-3">
                      {COUNTRY_LABELS[j.country as keyof typeof COUNTRY_LABELS]}
                    </td>
                    <td className="px-4 py-3">
                      {
                        JOURNEY_STATUS_LABELS[
                          j.status as keyof typeof JOURNEY_STATUS_LABELS
                        ]
                      }
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {INVOICE_STATUS_LABELS[inv] ?? inv}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {j.trip_start ?? "—"}
                      {j.trip_end && j.trip_end !== j.trip_start
                        ? ` → ${j.trip_end}`
                        : ""}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No journeys yet. Create your first package journey.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
