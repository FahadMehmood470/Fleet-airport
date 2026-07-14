"use client";

import { useState, useTransition } from "react";
import { createJourney, type CreateJourneyInput } from "@/app/actions/journeys";
import type { Database } from "@fleet/shared";

type Customer = { id: string; full_name: string };
type Country = Database["public"]["Enums"]["country_code"];

export function CreateJourneyForm({ customers }: { customers: Customer[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);

    const input: CreateJourneyInput = {
      customerId: fd.get("customerId") as string,
      country: fd.get("country") as Country,
      notes: (fd.get("notes") as string) || undefined,
      flightNumber: fd.get("flightNumber") as string,
      airline: (fd.get("airline") as string) || undefined,
      arrivalAirport: (fd.get("arrivalAirport") as string) || undefined,
      departureAirport: (fd.get("departureAirport") as string) || undefined,
      scheduledArrival: (fd.get("scheduledArrival") as string) || undefined,
      scheduledDeparture: (fd.get("scheduledDeparture") as string) || undefined,
      leg1: {
        scheduledAt: fd.get("leg1scheduledAt") as string,
        pickupAddress: fd.get("leg1pickup") as string,
        dropoffAddress: fd.get("leg1dropoff") as string,
      },
      leg2: {
        scheduledAt: fd.get("leg2scheduledAt") as string,
        pickupAddress: fd.get("leg2pickup") as string,
        dropoffAddress: fd.get("leg2dropoff") as string,
      },
      leg3: {
        scheduledAt: fd.get("leg3scheduledAt") as string,
        pickupAddress: fd.get("leg3pickup") as string,
        dropoffAddress: fd.get("leg3dropoff") as string,
      },
    };

    startTransition(async () => {
      const result = await createJourney(input);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-medium text-slate-900">Customer & region</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Customer</label>
            <select
              name="customerId"
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Country</label>
            <select
              name="country"
              required
              defaultValue="GB"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="GB">United Kingdom</option>
              <option value="SA">Saudi Arabia</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium">Notes</label>
            <textarea
              name="notes"
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-medium text-slate-900">Flight</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Flight number</label>
            <input
              name="flightNumber"
              required
              placeholder="BA123"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Airline</label>
            <input
              name="airline"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Arrival airport</label>
            <input
              name="arrivalAirport"
              placeholder="LHR"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Departure airport</label>
            <input
              name="departureAirport"
              placeholder="RUH"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Scheduled arrival</label>
            <input
              type="datetime-local"
              name="scheduledArrival"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Scheduled departure</label>
            <input
              type="datetime-local"
              name="scheduledDeparture"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      <LegFields title="Leg 1 — Airport → Hotel" prefix="leg1" />
      <LegFields title="Leg 2 — Hotel → Hotel" prefix="leg2" />
      <LegFields title="Leg 3 — Hotel → Airport" prefix="leg3" />

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create journey"}
      </button>
    </form>
  );
}

function LegFields({ title, prefix }: { title: string; prefix: string }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="text-lg font-medium text-slate-900">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium">Scheduled date & time</label>
          <input
            type="datetime-local"
            name={`${prefix}scheduledAt`}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Pickup address</label>
          <input
            name={`${prefix}pickup`}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">Dropoff address</label>
          <input
            name={`${prefix}dropoff`}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>
    </section>
  );
}
