import { describe, expect, it } from "vitest";
import {
  isFlightEligibleForSync,
  selectJourneysToSync,
  TERMINAL_FLIGHT_STATUSES,
} from "./sync-active-flights";

describe("isFlightEligibleForSync", () => {
  const now = Date.parse("2026-05-16T12:00:00.000Z");

  it("skips terminal statuses", () => {
    for (const s of TERMINAL_FLIGHT_STATUSES) {
      expect(
        isFlightEligibleForSync({ flight_status: s, last_synced_at: null }, now),
      ).toBe(false);
    }
  });

  it("allows active status when never synced", () => {
    expect(
      isFlightEligibleForSync({ flight_status: "active", last_synced_at: null }, now),
    ).toBe(true);
  });

  it("skips when synced within cooldown", () => {
    expect(
      isFlightEligibleForSync(
        {
          flight_status: "active",
          last_synced_at: "2026-05-16T11:50:00.000Z",
        },
        now,
      ),
    ).toBe(false);
  });

  it("allows when last sync older than cooldown", () => {
    expect(
      isFlightEligibleForSync(
        {
          flight_status: "scheduled",
          last_synced_at: "2026-05-16T11:00:00.000Z",
        },
        now,
      ),
    ).toBe(true);
  });
});

describe("selectJourneysToSync", () => {
  it("prioritizes never-synced and respects max", () => {
    const ids = selectJourneysToSync(
      [
        {
          journeyId: "a",
          flightId: "1",
          lastSyncedAt: "2026-05-16T10:00:00.000Z",
          flightStatus: "active",
        },
        {
          journeyId: "b",
          flightId: "2",
          lastSyncedAt: null,
          flightStatus: "active",
        },
        {
          journeyId: "c",
          flightId: "3",
          lastSyncedAt: null,
          flightStatus: "landed",
        },
      ],
      1,
    );
    expect(ids).toEqual(["b"]);
  });
});
