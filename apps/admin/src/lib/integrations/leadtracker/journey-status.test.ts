import { describe, expect, it } from "vitest";
import { buildLeadtrackerJourneyStatus } from "./journey-status";

describe("buildLeadtrackerJourneyStatus", () => {
  it("summarizes leg progress and assignment readiness", () => {
    const status = buildLeadtrackerJourneyStatus({
      journeyId: "j1",
      referenceCode: "JNY-TEST",
      journeyStatus: "confirmed",
      flightNumber: "GF123",
      flightStatus: "scheduled",
      legs: [
        {
          sequence: 1,
          leg_type: "airport_to_hotel",
          status: "completed",
          scheduled_at: "2026-08-12T19:45:00.000Z",
          pickup_address: "JED",
          dropoff_address: "Hotel A",
          leg_assignments: [{ profiles: { full_name: "Ali Driver" } }],
        },
        {
          sequence: 2,
          leg_type: "hotel_to_hotel",
          status: "driver_assigned",
          scheduled_at: "2026-08-15T14:00:00.000Z",
          pickup_address: "Hotel A",
          dropoff_address: "Hotel B",
          leg_assignments: [{ profiles: { full_name: "Ali Driver" } }],
        },
        {
          sequence: 3,
          leg_type: "hotel_to_airport",
          status: "scheduled",
          scheduled_at: "2026-08-19T23:10:00.000Z",
          pickup_address: "Hotel B",
          dropoff_address: "JED",
        },
      ],
    });

    expect(status.progressLabel).toBe("1/3 legs completed");
    expect(status.allLegsAssigned).toBe(false);
    expect(status.transferVoucherReady).toBe(false);
    expect(status.legs[0].driverName).toBe("Ali Driver");
  });
});
