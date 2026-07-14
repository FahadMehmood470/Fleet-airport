import { syncJourneyFlight } from "./sync-flight-core";
import type { DbClient } from "@/lib/supabase/db";

/** Aviationstack statuses treated as finished — skip further polling. */
export const TERMINAL_FLIGHT_STATUSES = new Set([
  "landed",
  "arrived",
  "cancelled",
  "incident",
  "diverted",
]);

const DEFAULT_MAX_PER_RUN = 15;
const MIN_MINUTES_BETWEEN_SYNC = 15;

export type ActiveFlightCandidate = {
  journeyId: string;
  flightId: string;
  lastSyncedAt: string | null;
  flightStatus: string;
};

export function isFlightEligibleForSync(
  flight: { flight_status: string; last_synced_at: string | null },
  nowMs = Date.now(),
): boolean {
  if (TERMINAL_FLIGHT_STATUSES.has(flight.flight_status.toLowerCase())) {
    return false;
  }
  if (!flight.last_synced_at) return true;
  const ageMs = nowMs - new Date(flight.last_synced_at).getTime();
  return ageMs >= MIN_MINUTES_BETWEEN_SYNC * 60_000;
}

/** Pick journeys to sync, oldest `last_synced_at` first (nulls first). */
export function selectJourneysToSync(
  rows: ActiveFlightCandidate[],
  max: number,
): string[] {
  const eligible = rows.filter((r) =>
    isFlightEligibleForSync({
      flight_status: r.flightStatus,
      last_synced_at: r.lastSyncedAt,
    }),
  );
  eligible.sort((a, b) => {
    if (!a.lastSyncedAt && !b.lastSyncedAt) return 0;
    if (!a.lastSyncedAt) return -1;
    if (!b.lastSyncedAt) return 1;
    return new Date(a.lastSyncedAt).getTime() - new Date(b.lastSyncedAt).getTime();
  });
  return eligible.slice(0, max).map((r) => r.journeyId);
}

export type BatchSyncResult = {
  scanned: number;
  synced: number;
  failed: number;
  skipped: number;
  results: Array<{ journeyId: string; ok: boolean; message: string }>;
};

/**
 * Sync flights for in-progress / upcoming journeys (service role).
 * Respects Aviationstack quota via `maxPerRun` and per-flight cooldown.
 */
export async function syncAllActiveFlights(
  supabase: DbClient,
  accessKey: string,
  opts?: { maxPerRun?: number; adjustLeg1Pickup?: boolean },
): Promise<BatchSyncResult> {
  const maxPerRun = opts?.maxPerRun ?? DEFAULT_MAX_PER_RUN;
  const adjustLeg1Pickup = opts?.adjustLeg1Pickup ?? true;

  const today = new Date();
  const windowStart = new Date(today);
  windowStart.setDate(windowStart.getDate() - 1);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + 14);
  const startIso = windowStart.toISOString().slice(0, 10);
  const endIso = windowEnd.toISOString().slice(0, 10);

  const { data: journeys, error } = await supabase
    .from("journeys")
    .select("id, status, trip_start, trip_end, flights ( id, flight_status, last_synced_at )")
    .in("status", ["confirmed", "in_progress"])
    .lte("trip_start", endIso)
    .or(`trip_end.gte.${startIso},trip_end.is.null`);

  if (error) {
    return {
      scanned: 0,
      synced: 0,
      failed: 1,
      skipped: 0,
      results: [{ journeyId: "", ok: false, message: error.message }],
    };
  }

  const candidates: ActiveFlightCandidate[] = [];
  for (const j of journeys ?? []) {
    const flight = Array.isArray(j.flights) ? j.flights[0] : j.flights;
    if (!flight?.id) continue;
    candidates.push({
      journeyId: j.id,
      flightId: flight.id,
      lastSyncedAt: flight.last_synced_at,
      flightStatus: flight.flight_status ?? "scheduled",
    });
  }

  const journeyIds = selectJourneysToSync(candidates, maxPerRun);
  const skipped = candidates.length - journeyIds.length;

  const results: BatchSyncResult["results"] = [];
  let synced = 0;
  let failed = 0;

  for (const journeyId of journeyIds) {
    const res = await syncJourneyFlight(supabase, accessKey, {
      journeyId,
      adjustLeg1Pickup,
    });
    if (res.ok) {
      synced += 1;
      results.push({ journeyId, ok: true, message: res.message });
    } else {
      failed += 1;
      results.push({ journeyId, ok: false, message: res.error });
    }
  }

  return {
    scanned: candidates.length,
    synced,
    failed,
    skipped,
    results,
  };
}
