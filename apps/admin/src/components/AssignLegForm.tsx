"use client";

import { useTransition } from "react";
import { assignDriverToLeg } from "@/app/actions/journeys";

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
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      await assignDriverToLeg({
        legId,
        journeyId,
        driverId: fd.get("driverId") as string,
        vehicleId: fd.get("vehicleId") as string,
      });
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
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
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
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        >
          <option value="">Select…</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.registration} — {v.make_model}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
      >
        {pending ? "Saving…" : "Assign"}
      </button>
    </form>
  );
}
