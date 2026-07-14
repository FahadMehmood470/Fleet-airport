"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  applyScheduleChangeFromRequest,
  createExtraLegFromRequest,
} from "@/app/actions/legs";
import { LEG_TYPE_LABELS } from "@fleet/shared";
import type { Database } from "@fleet/shared";

type LegOption = {
  id: string;
  sequence: number;
  leg_type: Database["public"]["Enums"]["leg_type"];
  scheduled_at: string;
  pickup_address: string;
  dropoff_address: string;
};

type Props = {
  requestId: string;
  journeyId: string;
  requestType: string;
  payloadDetails?: string;
  legs: LegOption[];
};

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FulfillRequestForm({
  requestId,
  journeyId,
  requestType,
  payloadDetails,
  legs,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const editableLegs = legs;
  const defaultLeg = editableLegs[0];

  const [legId, setLegId] = useState(defaultLeg?.id ?? "");
  const [scheduledAt, setScheduledAt] = useState(
    defaultLeg ? toDatetimeLocalValue(defaultLeg.scheduled_at) : "",
  );
  const [pickupAddress, setPickupAddress] = useState(defaultLeg?.pickup_address ?? "");
  const [dropoffAddress, setDropoffAddress] = useState(defaultLeg?.dropoff_address ?? "");
  const [notes, setNotes] = useState(payloadDetails ?? "");
  const [pickupLat, setPickupLat] = useState("");
  const [pickupLng, setPickupLng] = useState("");
  const [dropoffLat, setDropoffLat] = useState("");
  const [dropoffLng, setDropoffLng] = useState("");

  function onLegChange(nextLegId: string) {
    setLegId(nextLegId);
    const leg = editableLegs.find((l) => l.id === nextLegId);
    if (!leg) return;
    setScheduledAt(toDatetimeLocalValue(leg.scheduled_at));
    setPickupAddress(leg.pickup_address);
    setDropoffAddress(leg.dropoff_address);
  }

  function submitExtraTrip(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await createExtraLegFromRequest({
        requestId,
        journeyId,
        scheduledAt,
        pickupAddress,
        dropoffAddress,
        notes,
        pickupLat,
        pickupLng,
        dropoffLat,
        dropoffLng,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      if ("sequence" in res && res.sequence) {
        setMessage(
          `Leg ${res.sequence} created. Assign a driver and vehicle on the journey page.`,
        );
      } else {
        setMessage("Extra leg created. Assign a driver and vehicle on the journey page.");
      }
      router.refresh();
    });
  }

  function submitScheduleChange(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!legId) {
      setError("Select a leg to update.");
      return;
    }
    startTransition(async () => {
      const res = await applyScheduleChangeFromRequest({
        requestId,
        journeyId,
        legId,
        scheduledAt,
        pickupAddress,
        dropoffAddress,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      setMessage("Schedule updated on the selected leg.");
      router.refresh();
    });
  }

  if (requestType === "extra_trip") {
    return (
      <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="font-medium text-slate-900">Fulfill extra trip</h2>
        <p className="mt-1 text-sm text-slate-600">
          Creates a new leg on the journey. Assign driver and vehicle manually afterward.
        </p>
        <form onSubmit={submitExtraTrip} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Scheduled time</label>
            <input
              type="datetime-local"
              required
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Pickup address</label>
              <input
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Dropoff address</label>
              <input
                required
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Notes (optional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-600">
                Pickup coordinates (optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder="Lat"
                  value={pickupLat}
                  onChange={(e) => setPickupLat(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Lng"
                  value={pickupLng}
                  onChange={(e) => setPickupLng(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-600">
                Dropoff coordinates (optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder="Lat"
                  value={dropoffLat}
                  onChange={(e) => setDropoffLat(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Lng"
                  value={dropoffLng}
                  onChange={(e) => setDropoffLng(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </div>
            </div>
          </div>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          {message && <p className="text-sm text-emerald-700">{message}</p>}
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {pending ? "Creating leg…" : "Create extra leg"}
          </button>
        </form>
      </div>
    );
  }

  if (requestType === "change_schedule") {
    return (
      <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="font-medium text-slate-900">Apply schedule change</h2>
        <p className="mt-1 text-sm text-slate-600">
          Updates an existing leg on the journey. Locked legs cannot be selected.
        </p>
        <form onSubmit={submitScheduleChange} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Leg to update</label>
            <select
              required
              value={legId}
              onChange={(e) => onLegChange(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {editableLegs.map((leg) => (
                <option key={leg.id} value={leg.id}>
                  Leg {leg.sequence}: {LEG_TYPE_LABELS[leg.leg_type]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Scheduled time</label>
            <input
              type="datetime-local"
              required
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Pickup address</label>
              <input
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Dropoff address</label>
              <input
                required
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          {message && <p className="text-sm text-emerald-700">{message}</p>}
          <button
            type="submit"
            disabled={pending || editableLegs.length === 0}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Apply schedule change"}
          </button>
        </form>
      </div>
    );
  }

  return null;
}
