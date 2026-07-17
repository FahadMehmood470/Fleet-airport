import Link from "next/link";
import { CreateJourneyForm } from "@/components/CreateJourneyForm";
import type { Database } from "@fleet/shared";
import { requireOpsAdmin } from "@/lib/auth";
import { createAdminDataClient } from "@/lib/supabase/admin-data";

type CustomerOption = Pick<Database["public"]["Tables"]["profiles"]["Row"], "id" | "full_name">;

export default async function NewJourneyPage() {
  await requireOpsAdmin();
  const supabase = await createAdminDataClient();

  const { data: customerRows } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "customer")
    .order("full_name");
  const customers = (customerRows ?? []) as CustomerOption[];

  return (
    <div>
      <Link href="/journeys" className="text-sm text-brand-600 hover:underline">
        ← Back to journeys
      </Link>
      <h1 className="mt-4 text-2xl font-semibold text-slate-900">New journey</h1>
      <p className="mt-1 text-sm text-slate-600">
        Create a 3-leg airport package with flight details.
      </p>
      {!customers.length && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No customers found. Add a customer profile in Supabase first (see README).
        </p>
      )}
      <div className="mt-8">
        <CreateJourneyForm customers={customers} />
      </div>
    </div>
  );
}
