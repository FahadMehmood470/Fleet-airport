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

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-700",
  confirmed: "bg-blue-100 text-blue-800",
  in_progress: "bg-indigo-100 text-indigo-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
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
    .order("created_at", { ascending: false })
    .limit(100);

  const journeys = (journeyRows ?? []) as unknown as JourneyListRow[];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">
            Dispatch
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold text-slate-900">Journeys</h1>
          <p className="mt-1 text-sm text-slate-600">
            Airport transfer packages with scheduled legs
          </p>
        </div>
        <Link href="/journeys/new" className="fleet-btn-primary">
          New journey
        </Link>
      </div>

      <div className="fleet-card overflow-hidden">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">Reference</th>
              <th className="px-4 py-3 font-semibold">Customer</th>
              <th className="px-4 py-3 font-semibold">Country</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold">Invoice</th>
              <th className="px-4 py-3 font-semibold">Trip dates</th>
            </tr>
          </thead>
          <tbody>
            {journeys?.length ? (
              journeys.map((j) => {
                const customer = j.profiles as { full_name: string } | null;
                const inv = j.invoice_status as keyof typeof INVOICE_STATUS_LABELS;
                return (
                  <tr
                    key={j.id}
                    className="border-b border-slate-100 transition hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/journeys/${j.id}`}
                        prefetch
                        className="font-semibold text-brand-600 hover:underline"
                      >
                        {j.reference_code}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">{customer?.full_name ?? "—"}</td>
                    <td className="px-4 py-3.5">
                      {COUNTRY_LABELS[j.country as keyof typeof COUNTRY_LABELS]}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`fleet-badge ${STATUS_BADGE[j.status] ?? "bg-slate-100 text-slate-700"}`}
                      >
                        {
                          JOURNEY_STATUS_LABELS[
                            j.status as keyof typeof JOURNEY_STATUS_LABELS
                          ]
                        }
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {INVOICE_STATUS_LABELS[inv] ?? inv}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {j.trip_start ?? "—"}
                      {j.trip_end ? ` → ${j.trip_end}` : ""}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-slate-500">
                  No journeys yet. Create one to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
