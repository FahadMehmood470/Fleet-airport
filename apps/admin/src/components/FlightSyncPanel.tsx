"use client";

import { useState, useTransition } from "react";
import { syncFlightFromProvider } from "@/app/actions/flights";

type Props = {
  journeyId: string;
  lastSyncedAt: string | null;
  estimatedArrival: string | null;
  actualArrival: string | null;
  flightStatus: string;
};

export function FlightSyncPanel({
  journeyId,
  lastSyncedAt,
  estimatedArrival,
  actualArrival,
  flightStatus,
}: Props) {
  const [adjustLeg1, setAdjustLeg1] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function runSync() {
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const res = await syncFlightFromProvider({
        journeyId,
        adjustLeg1Pickup: adjustLeg1,
      });
      if (res.success) setMessage(res.message);
      else setError(res.error);
    });
  }

  return (
    <div className="mt-4 border-t border-slate-100 pt-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        Live flight data (Aviationstack)
      </p>
      <p className="mt-1 text-xs text-slate-500">
        When deployed on Vercel with <code className="text-slate-600">CRON_SECRET</code> and{" "}
        <code className="text-slate-600">SUPABASE_SERVICE_ROLE_KEY</code>, active flights sync
        automatically once daily on Vercel Hobby (leg 1 pickup adjusted when still scheduled).
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Status: <span className="text-slate-800">{flightStatus}</span>
        {estimatedArrival && (
          <>
            {" "}
            · Est. arrival {new Date(estimatedArrival).toLocaleString()}
          </>
        )}
        {actualArrival && (
          <>
            {" "}
            · Actual {new Date(actualArrival).toLocaleString()}
          </>
        )}
      </p>
      {lastSyncedAt && (
        <p className="mt-1 text-xs text-slate-400">
          Last sync {new Date(lastSyncedAt).toLocaleString()}
        </p>
      )}
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={adjustLeg1}
          onChange={(e) => setAdjustLeg1(e.target.checked)}
          className="rounded border-slate-300"
        />
        Adjust leg 1 pickup time (airport→hotel) from new ETA + buffer, if leg is still
        scheduled / assigned
      </label>
      <button
        type="button"
        onClick={runSync}
        disabled={pending}
        className="mt-3 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Syncing…" : "Sync flight now"}
      </button>
      {message && (
        <p className="mt-2 text-sm text-emerald-700" role="status">
          {message}
        </p>
      )}
      {error && (
        <p className="mt-2 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
