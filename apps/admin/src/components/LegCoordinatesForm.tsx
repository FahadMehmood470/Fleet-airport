"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { geocodeLegFromAddresses, updateLegCoordinates } from "@/app/actions/legs";
import { LegMapPicker } from "@/components/LegMapPicker";
import { InlineAlert } from "@/components/ui/InlineAlert";

type Props = {
  legId: string;
  journeyId: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat: number | null;
  pickupLng: number | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
};

function formatCoord(value: number | null): string {
  return value == null ? "" : String(value);
}

function hasCoords(lat: number | null, lng: number | null): boolean {
  return lat != null && lng != null;
}

function parseOptional(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function LegCoordinatesForm({
  legId,
  journeyId,
  pickupAddress,
  dropoffAddress,
  pickupLat,
  pickupLng,
  dropoffLat,
  dropoffLng,
}: Props) {
  const router = useRouter();
  const [pickupLatValue, setPickupLatValue] = useState(formatCoord(pickupLat));
  const [pickupLngValue, setPickupLngValue] = useState(formatCoord(pickupLng));
  const [dropoffLatValue, setDropoffLatValue] = useState(formatCoord(dropoffLat));
  const [dropoffLngValue, setDropoffLngValue] = useState(formatCoord(dropoffLng));
  const [activePoint, setActivePoint] = useState<"pickup" | "dropoff">("pickup");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pickupPoint = useMemo(() => {
    const lat = parseOptional(pickupLatValue);
    const lng = parseOptional(pickupLngValue);
    return lat != null && lng != null ? { lat, lng } : null;
  }, [pickupLatValue, pickupLngValue]);

  const dropoffPoint = useMemo(() => {
    const lat = parseOptional(dropoffLatValue);
    const lng = parseOptional(dropoffLngValue);
    return lat != null && lng != null ? { lat, lng } : null;
  }, [dropoffLatValue, dropoffLngValue]);

  const onPointChange = useCallback((point: "pickup" | "dropoff", coords: { lat: number; lng: number }) => {
    if (point === "pickup") {
      setPickupLatValue(String(coords.lat));
      setPickupLngValue(String(coords.lng));
    } else {
      setDropoffLatValue(String(coords.lat));
      setDropoffLngValue(String(coords.lng));
    }
  }, []);

  function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await updateLegCoordinates({
        legId,
        journeyId,
        pickupLat: pickupLatValue,
        pickupLng: pickupLngValue,
        dropoffLat: dropoffLatValue,
        dropoffLng: dropoffLngValue,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        const { swalError } = await import("@/lib/swal");
        await swalError("Save failed", res.error);
        return;
      }
      setMessage("Coordinates saved.");
      const { swalSuccess } = await import("@/lib/swal");
      await swalSuccess("Coordinates saved", "Live map and ETA can use these points now.");
      router.refresh();
    });
  }

  function geocode() {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await geocodeLegFromAddresses({ legId, journeyId });
      if ("error" in res && res.error) {
        setError(res.error);
        const { swalError } = await import("@/lib/swal");
        await swalError("Geocode failed", res.error);
        return;
      }
      if ("pickup" in res && res.pickup && "dropoff" in res && res.dropoff) {
        setPickupLatValue(String(res.pickup.lat));
        setPickupLngValue(String(res.pickup.lng));
        setDropoffLatValue(String(res.dropoff.lat));
        setDropoffLngValue(String(res.dropoff.lng));
        setMessage("Coordinates geocoded from addresses.");
        const { swalSuccess } = await import("@/lib/swal");
        await swalSuccess("Geocoded", "Pickup and dropoff were filled from the addresses.");
      }
      router.refresh();
    });
  }

  const pickupReady = hasCoords(pickupLat, pickupLng);
  const dropoffReady = hasCoords(dropoffLat, dropoffLng);

  return (
    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-medium text-slate-900">Map coordinates</h4>
          <p className="mt-1 text-xs text-slate-600">
            Used for live driver tracking and road ETA. Leave blank to fall back to device
            geocoding in the customer app.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span
            className={`rounded-full px-2 py-0.5 font-medium ${
              pickupReady ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
            }`}
          >
            Pickup {pickupReady ? "set" : "missing"}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 font-medium ${
              dropoffReady ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
            }`}
          >
            Dropoff {dropoffReady ? "set" : "missing"}
          </span>
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-500">
        {pickupAddress} → {dropoffAddress}
      </p>

      <div className="mt-4">
        <LegMapPicker
          pickup={pickupPoint}
          dropoff={dropoffPoint}
          activePoint={activePoint}
          onActivePointChange={setActivePoint}
          onPointChange={onPointChange}
        />
      </div>

      <form onSubmit={save} className="mt-4 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-600">
              Pickup
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                placeholder="Lat"
                value={pickupLatValue}
                onChange={(e) => setPickupLatValue(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              />
              <input
                type="number"
                step="any"
                placeholder="Lng"
                value={pickupLngValue}
                onChange={(e) => setPickupLngValue(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-600">
              Dropoff
            </p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                placeholder="Lat"
                value={dropoffLatValue}
                onChange={(e) => setDropoffLatValue(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              />
              <input
                type="number"
                step="any"
                placeholder="Lng"
                value={dropoffLngValue}
                onChange={(e) => setDropoffLngValue(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        {error && <InlineAlert tone="error">{error}</InlineAlert>}
        {message && <InlineAlert tone="success">{message}</InlineAlert>}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save coordinates"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={geocode}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
          >
            {pending ? "Working…" : "Geocode from addresses"}
          </button>
        </div>
      </form>
    </div>
  );
}
