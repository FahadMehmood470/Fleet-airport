"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { assignDriverToLeg } from "@/app/actions/journeys";
import { swalError, swalSuccess } from "@/lib/swal";

type Driver = { id: string; full_name: string };
type Vehicle = { id: string; registration: string; make_model: string };

export function AssignLegForm({
  legId,
  journeyId,
  drivers,
  vehicles,
  currentDriverId,
  currentVehicleId,
}: {
  legId: string;
  journeyId: string;
  drivers: Driver[];
  vehicles: Vehicle[];
  currentDriverId?: string;
  currentVehicleId?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await assignDriverToLeg({
        legId,
        journeyId,
        driverId: fd.get("driverId") as string,
        vehicleId: fd.get("vehicleId") as string,
      });
      if (res && typeof res === "object" && "error" in res && res.error) {
        await swalError("Assignment failed", String(res.error));
        return;
      }
      await swalSuccess("Assigned", "Driver and vehicle are linked to this leg.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap items-end gap-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">Driver</label>
        <select
          name="driverId"
          required
          defaultValue={currentDriverId ?? ""}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
        >
          <option value="">Select…</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">Vehicle</label>
        <select
          name="vehicleId"
          required
          defaultValue={currentVehicleId ?? ""}
          className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
        >
          <option value="">Select…</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.registration} — {v.make_model}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" disabled={pending} className="fleet-btn-primary !py-2">
        {pending ? "Saving…" : "Assign"}
      </button>
    </form>
  );
}
