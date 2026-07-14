import { describe, expect, it } from "vitest";
import {
  buildLeadtrackerJourneyPlan,
  selectInboundOutboundFlights,
  type LeadtrackerInvoicePayload,
} from "./map-invoice-to-journey";

const basePayload = (): LeadtrackerInvoicePayload => ({
  sourceInvoiceId: "1",
  customerName: "Test User",
  customerEmail: "test@example.com",
  orderType: "Umrah",
  details: {
    flights: [
      {
        airlineCode: "SV",
        airlineNumber: "100",
        depAirport: "LHR",
        depDate: "2026-06-01",
        depTime: "10:00",
        arrAirport: "JED",
        arrDate: "2026-06-01",
        arrTime: "18:00",
      },
      {
        airlineCode: "SV",
        airlineNumber: "101",
        depAirport: "JED",
        depDate: "2026-06-10",
        depTime: "20:00",
        arrAirport: "LHR",
        arrDate: "2026-06-10",
        arrTime: "23:00",
      },
    ],
    hotels: [
      { hotelName: "Hotel A", city: "Makkah", checkIn: "2026-06-01", checkOut: "2026-06-05" },
      { hotelName: "Hotel B", city: "Madinah", checkIn: "2026-06-05", checkOut: "2026-06-10" },
    ],
  },
});

describe("selectInboundOutboundFlights", () => {
  it("picks earliest arrival and latest departure across segments", () => {
    const flights = basePayload().details.flights!;
    const selected = selectInboundOutboundFlights(flights);
    expect(selected?.inbound.arrAirport).toBe("JED");
    expect(selected?.outbound.depAirport).toBe("JED");
  });

  it("uses Saudi endpoints when routing via a connection hub", () => {
    const flights = [
      {
        airlineCode: "EY",
        airlineNumber: "62",
        depAirport: "LHR",
        depDate: "2026-09-14",
        depTime: "10:00",
        arrAirport: "AUH",
        arrDate: "2026-09-14",
        arrTime: "19:35",
      },
      {
        airlineCode: "EY",
        airlineNumber: "611",
        depAirport: "AUH",
        depDate: "2026-09-14",
        depTime: "22:00",
        arrAirport: "JED",
        arrDate: "2026-09-14",
        arrTime: "23:30",
      },
      {
        airlineCode: "EY",
        airlineNumber: "610",
        depAirport: "JED",
        depDate: "2026-09-19",
        depTime: "08:10",
        arrAirport: "AUH",
        arrDate: "2026-09-19",
        arrTime: "10:00",
      },
      {
        airlineCode: "EY",
        airlineNumber: "61",
        depAirport: "AUH",
        depDate: "2026-09-19",
        depTime: "12:00",
        arrAirport: "LHR",
        arrDate: "2026-09-19",
        arrTime: "18:00",
      },
    ];
    const selected = selectInboundOutboundFlights(flights);
    expect(selected?.inbound.arrAirport).toBe("JED");
    expect(selected?.outbound.depAirport).toBe("JED");
  });
});

describe("buildLeadtrackerJourneyPlan", () => {
  it("builds three legs for a typical two-hotel umrah booking", () => {
    const result = buildLeadtrackerJourneyPlan(basePayload());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.legs).toHaveLength(3);
    expect(result.preview.legs[0].pickupAddress).toBe("JED");
    expect(result.preview.legs[1].dropoffAddress).toContain("Hotel B");
    expect(result.preview.country).toBe("SA");
  });

  it("uses ziaraat leg for single hotel with ziaraat flags", () => {
    const payload = basePayload();
    payload.details.hotels = [
      { hotelName: "Solo Hotel", city: "Makkah", checkIn: "2026-06-02", checkOut: "2026-06-08" },
    ];
    payload.details.other = { makkah: { on: true }, madinah: { on: true } };
    const result = buildLeadtrackerJourneyPlan(payload);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.legs[1].dropoffAddress).toContain("Ziaraat");
  });

  it("rejects missing return departure", () => {
    const payload = basePayload();
    payload.details.flights = [
      {
        airlineCode: "SV",
        airlineNumber: "100",
        arrAirport: "JED",
        arrDate: "2026-06-01",
        arrTime: "18:00",
      },
    ];
    const result = buildLeadtrackerJourneyPlan(payload);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.some((e) => e.includes("departure"))).toBe(true);
  });
});
