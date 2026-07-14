import { createVehicle } from "@/app/actions/journeys";
import { requireAdmin } from "@/lib/auth";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import type { Database } from "@fleet/shared";
import { COUNTRY_LABELS } from "@fleet/shared";

type VehicleRow = Database["public"]["Tables"]["vehicles"]["Row"];

export default async function VehiclesPage() {
  await requireAdmin();
  const supabase = await createAdminDataClient();

  const { data: vehicleRows } = await supabase
    .from("vehicles")
    .select("*")
    .order("registration");
  const vehicles = (vehicleRows ?? []) as VehicleRow[];

  async function addVehicle(formData: FormData) {
    "use server";
    await createVehicle({
      registration: formData.get("registration") as string,
      makeModel: formData.get("makeModel") as string,
      country: formData.get("country") as "GB" | "SA",
      capacity: Number(formData.get("capacity") || 4),
    });
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">Vehicles</h1>
      <p className="mt-1 text-sm text-slate-600">Fleet registered for UK and Saudi Arabia</p>

      <form action={addVehicle} className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-medium text-slate-900">Add vehicle</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <input
            name="registration"
            required
            placeholder="Registration"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            name="makeModel"
            required
            placeholder="Make & model"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select name="country" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="GB">United Kingdom</option>
            <option value="SA">Saudi Arabia</option>
          </select>
          <input
            name="capacity"
            type="number"
            min={1}
            defaultValue={4}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          Add vehicle
        </button>
      </form>

      <div className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Registration</th>
              <th className="px-4 py-3 font-medium">Vehicle</th>
              <th className="px-4 py-3 font-medium">Country</th>
              <th className="px-4 py-3 font-medium">Capacity</th>
              <th className="px-4 py-3 font-medium">Active</th>
            </tr>
          </thead>
          <tbody>
            {vehicles.map((v) => (
              <tr key={v.id} className="border-b border-slate-100">
                <td className="px-4 py-3 font-medium">{v.registration}</td>
                <td className="px-4 py-3">{v.make_model}</td>
                <td className="px-4 py-3">
                  {COUNTRY_LABELS[v.country as keyof typeof COUNTRY_LABELS]}
                </td>
                <td className="px-4 py-3">{v.capacity}</td>
                <td className="px-4 py-3">{v.is_active ? "Yes" : "No"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
