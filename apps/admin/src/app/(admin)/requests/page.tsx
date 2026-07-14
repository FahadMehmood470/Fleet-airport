import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { isUuid, requestsListHref } from "@/lib/requests-nav";
import type { Database } from "@fleet/shared";
import { REQUEST_STATUS_LABELS, REQUEST_TYPE_LABELS } from "@fleet/shared";

type RequestListRow = Pick<
  Database["public"]["Tables"]["customer_requests"]["Row"],
  "id" | "status" | "request_type" | "created_at" | "payload"
> & {
  journeys: { id: string; reference_code: string | null } | null;
  profiles: { full_name: string; email: string | null } | null;
};

export default async function RequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; filter?: string; journey?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const pendingOnly =
    params.status === "pending" || params.filter === "pending";
  const journeyFilter = isUuid(params.journey) ? params.journey : undefined;

  const supabase = await createAdminDataClient();

  const { data: journeyFocusData } = journeyFilter
    ? await supabase
        .from("journeys")
        .select("id, reference_code")
        .eq("id", journeyFilter)
        .single()
    : { data: null };
  const journeyFocus = journeyFocusData as { id: string; reference_code: string | null } | null;

  let query = supabase
    .from("customer_requests")
    .select(
      `
      id,
      status,
      request_type,
      created_at,
      payload,
      journeys ( id, reference_code ),
      profiles!customer_requests_requested_by_fkey ( full_name, email )
    `,
    )
    .order("created_at", { ascending: false });

  if (pendingOnly) {
    query = query.eq("status", "pending");
  }
  if (journeyFilter) {
    query = query.eq("journey_id", journeyFilter);
  }

  const { data: requestRows } = await query;
  const rows = (requestRows ?? []) as unknown as RequestListRow[];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Customer requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Changes and extra trips submitted from the traveler app
            {journeyFocus?.reference_code
              ? ` — filtered to journey ${journeyFocus.reference_code}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={requestsListHref({ pendingOnly: true, journeyId: journeyFilter })}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              pendingOnly
                ? "bg-brand-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Pending
          </Link>
          <Link
            href={requestsListHref({ journeyId: journeyFilter })}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              !pendingOnly
                ? "bg-brand-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All
          </Link>
          {journeyFilter ? (
            <Link
              href={pendingOnly ? "/requests?status=pending" : "/requests"}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear journey filter
            </Link>
          ) : null}
        </div>
      </div>

      {journeyFilter && !journeyFocus ? (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          No journey row matches this ID; list may still show requests with that{" "}
          <code className="rounded bg-amber-100 px-1">journey_id</code> if any exist.{" "}
          <Link href="/requests" className="font-medium text-brand-700 hover:underline">
            Clear filter
          </Link>
        </div>
      ) : null}

      {journeyFocus?.id ? (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Showing requests for journey{" "}
          <Link href={`/journeys/${journeyFocus.id}`} className="font-medium text-brand-600 hover:underline">
            {journeyFocus.reference_code}
          </Link>
          .{" "}
          <Link href="/requests" className="text-brand-600 hover:underline">
            Show all journeys
          </Link>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Journey</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows?.length ? (
              rows.map((r) => {
                const journey = r.journeys as { id: string; reference_code: string | null } | null;
                const profile = r.profiles as { full_name: string; email: string | null } | null;
                const typeLabel =
                  REQUEST_TYPE_LABELS[r.request_type] ?? r.request_type.replace(/_/g, " ");
                return (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-600">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/journeys/${journey?.id}`}
                        className="font-medium text-brand-600 hover:underline"
                      >
                        {journey?.reference_code ?? "—"}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{profile?.full_name ?? "—"}</td>
                    <td className="px-4 py-3">{typeLabel}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          r.status === "pending"
                            ? "bg-amber-100 text-amber-800"
                            : r.status === "approved"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {REQUEST_STATUS_LABELS[r.status as keyof typeof REQUEST_STATUS_LABELS] ??
                          r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/requests/${r.id}`}
                        className="text-brand-600 hover:underline"
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No requests in this view.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
