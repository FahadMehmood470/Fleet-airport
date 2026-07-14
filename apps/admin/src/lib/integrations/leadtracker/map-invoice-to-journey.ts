import type { CreateJourneyCoreInput, JourneyLegInput } from "@/lib/journeys/create-journey-core";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

const ARRIVAL_BUFFER_MINUTES = 45;
const DEPARTURE_BUFFER_HOURS = 3;
const SA_AIRPORT_CODES = new Set(["JED", "MED", "RUH", "DMM", "TUU", "AHB", "ELQ", "GIZ", "HAS", "TIF"]);

export type LeadtrackerFlight = {
  airlineCode?: string;
  airlineNumber?: string;
  depDate?: string;
  depAirport?: string;
  arrDate?: string;
  arrAirport?: string;
  depTime?: string;
  arrTime?: string;
};

export type LeadtrackerHotel = {
  hotelName?: string;
  city?: string;
  checkIn?: string;
  checkOut?: string;
};

export type LeadtrackerTransport = {
  description?: string;
  pickupDate?: string;
  pickupTime?: string;
};

export type LeadtrackerInvoicePayload = {
  sourceInvoiceId: string;
  invoiceNumber?: string | null;
  internalReference?: string | null;
  orderType?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  details: {
    destination?: string;
    flights?: LeadtrackerFlight[];
    hotels?: LeadtrackerHotel[];
    transport?: LeadtrackerTransport[];
    other?: {
      makkah?: { on?: boolean };
      madinah?: { on?: boolean };
    };
  };
};

export type JourneyLegPreview = JourneyLegInput & {
  sequence: number;
  legType: "airport_to_hotel" | "hotel_to_hotel" | "hotel_to_airport";
};

export type JourneyPlanPreview = {
  country: Country;
  flightNumber: string;
  airline?: string;
  arrivalAirport?: string;
  departureAirport?: string;
  scheduledArrival: string;
  scheduledDeparture: string;
  notes?: string;
  legs: JourneyLegPreview[];
  warnings: string[];
};

export type BuildJourneyPlanResult =
  | { ok: true; preview: JourneyPlanPreview; input: Omit<CreateJourneyCoreInput, "customerId"> }
  | { ok: false; errors: string[] };

export type MapInvoiceResult =
  | { ok: true; input: CreateJourneyCoreInput }
  | { ok: false; errors: string[] };

function formatHotelAddress(hotel: LeadtrackerHotel): string {
  const parts = [hotel.hotelName, hotel.city].filter(Boolean);
  return parts.join(", ") || "Hotel";
}

export function combineDateTime(
  date?: string,
  time?: string,
  fallbackTime = "12:00",
): string | null {
  if (!date) return null;
  const t = (time && time.length >= 4 ? time : fallbackTime).slice(0, 5);
  const iso = new Date(`${date}T${t}:00`);
  if (Number.isNaN(iso.getTime())) return null;
  return iso.toISOString();
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function subtractHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() - hours * 3_600_000).toISOString();
}

function midDateBetween(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  return new Date(start + (end - start) / 2).toISOString();
}

function inferCountry(payload: LeadtrackerInvoicePayload): Country {
  const orderType = (payload.orderType || "").toLowerCase();
  if (orderType.includes("umrah") || orderType.includes("hajj")) return "SA";

  const destination = (payload.details.destination || "").toLowerCase();
  if (
    destination.includes("makkah") ||
    destination.includes("madinah") ||
    destination.includes("jeddah") ||
    destination.includes("saudi")
  ) {
    return "SA";
  }

  const flights = payload.details.flights || [];
  for (const f of flights) {
    const codes = [f.arrAirport, f.depAirport].filter(Boolean) as string[];
    for (const code of codes) {
      if (SA_AIRPORT_CODES.has(code.toUpperCase())) return "SA";
    }
  }

  return "GB";
}

function flightNumber(flight: LeadtrackerFlight): string {
  const code = (flight.airlineCode || "").trim();
  const num = (flight.airlineNumber || "").trim();
  return `${code}${num}`.trim() || "TBC";
}

function ziaraatNotes(details: LeadtrackerInvoicePayload["details"]): string | undefined {
  const parts: string[] = [];
  if (details.other?.makkah?.on) parts.push("Makkah Ziaraat");
  if (details.other?.madinah?.on) parts.push("Madinah Ziaraat");
  return parts.length ? parts.join(" · ") : undefined;
}

function hasZiaraat(details: LeadtrackerInvoicePayload["details"]): boolean {
  return !!(details.other?.makkah?.on || details.other?.madinah?.on);
}

function flightArrivalTs(flight: LeadtrackerFlight): number | null {
  const iso = combineDateTime(flight.arrDate, flight.arrTime, "14:00");
  return iso ? new Date(iso).getTime() : null;
}

function flightDepartureTs(flight: LeadtrackerFlight): number | null {
  const iso = combineDateTime(flight.depDate, flight.depTime, "18:00");
  return iso ? new Date(iso).getTime() : null;
}

function touchesSaAirport(flight: LeadtrackerFlight): boolean {
  const codes = [flight.arrAirport, flight.depAirport].filter(Boolean) as string[];
  return codes.some((c) => SA_AIRPORT_CODES.has(c.toUpperCase()));
}

export function selectInboundOutboundFlights(flights: LeadtrackerFlight[]): {
  inbound: LeadtrackerFlight;
  outbound: LeadtrackerFlight;
} | null {
  if (flights.length === 0) return null;

  const withArrival = flights
    .map((f) => ({ f, ts: flightArrivalTs(f) }))
    .filter((x) => x.f.arrAirport?.trim() && x.ts != null)
    .sort((a, b) => a.ts! - b.ts!);

  const withDeparture = flights
    .map((f) => ({ f, ts: flightDepartureTs(f) }))
    .filter((x) => x.f.depAirport?.trim() && x.ts != null)
    .sort((a, b) => b.ts! - a.ts!);

  // Umrah/Hajj via a hub (e.g. LHR→AUH→JED): use Saudi endpoints, not the connection airport.
  if (flights.some(touchesSaAirport)) {
    const saArrivals = withArrival.filter((x) =>
      SA_AIRPORT_CODES.has(x.f.arrAirport!.trim().toUpperCase()),
    );
    const saDepartures = withDeparture.filter((x) =>
      SA_AIRPORT_CODES.has(x.f.depAirport!.trim().toUpperCase()),
    );
    if (saArrivals.length && saDepartures.length) {
      return { inbound: saArrivals[0].f, outbound: saDepartures[0].f };
    }
  }

  const inbound = withArrival[0]?.f;
  const outbound = withDeparture[0]?.f;

  if (inbound && outbound) return { inbound, outbound };

  if (flights.length === 1) {
    const only = flights[0];
    if (only.arrAirport?.trim() && only.depAirport?.trim()) {
      return { inbound: only, outbound: only };
    }
  }

  if (inbound) return { inbound, outbound: inbound };
  if (outbound) return { inbound: outbound, outbound };

  return { inbound: flights[0], outbound: flights[flights.length - 1] };
}

function ziaraatDropoffLabel(details: LeadtrackerInvoicePayload["details"]): string {
  const parts: string[] = [];
  if (details.other?.makkah?.on) parts.push("Makkah");
  if (details.other?.madinah?.on) parts.push("Madinah");
  return parts.length ? `Ziaraat (${parts.join(" & ")})` : "Ziaraat tour";
}

function planLeg2(
  payload: LeadtrackerInvoicePayload,
  ctx: {
    firstHotel: LeadtrackerHotel | undefined;
    secondHotel: LeadtrackerHotel | null;
    transport: LeadtrackerTransport[];
    leg1Scheduled: string;
    scheduledDeparture: string;
  },
): { leg: JourneyLegInput; warnings: string[] } {
  const warnings: string[] = [];
  const leg2Notes = ziaraatNotes(payload.details);
  const { firstHotel, secondHotel, transport, leg1Scheduled, scheduledDeparture } = ctx;

  if (secondHotel && firstHotel) {
    return {
      warnings,
      leg: {
        scheduledAt:
          combineDateTime(secondHotel.checkIn, "14:00", "14:00") ||
          combineDateTime(firstHotel.checkOut, "11:00", "11:00") ||
          midDateBetween(leg1Scheduled, scheduledDeparture),
        pickupAddress: formatHotelAddress(firstHotel),
        dropoffAddress: formatHotelAddress(secondHotel),
        notes: leg2Notes,
      },
    };
  }

  const hotelAddr = firstHotel ? formatHotelAddress(firstHotel) : "Hotel";

  if (transport[0]?.pickupDate) {
    return {
      warnings,
      leg: {
        scheduledAt:
          combineDateTime(transport[0].pickupDate, transport[0].pickupTime, "10:00") ||
          midDateBetween(leg1Scheduled, scheduledDeparture),
        pickupAddress: hotelAddr,
        dropoffAddress: transport[0].description?.trim() || hotelAddr,
        notes: leg2Notes,
      },
    };
  }

  if (hasZiaraat(payload.details) && firstHotel) {
    const ziaraatDay =
      combineDateTime(firstHotel.checkOut, "09:00", "09:00") ||
      midDateBetween(leg1Scheduled, scheduledDeparture);
    return {
      warnings,
      leg: {
        scheduledAt: ziaraatDay,
        pickupAddress: hotelAddr,
        dropoffAddress: ziaraatDropoffLabel(payload.details),
        notes: leg2Notes,
      },
    };
  }

  if (firstHotel?.checkIn && firstHotel.checkOut) {
    warnings.push(
      "Single-hotel booking: leg 2 is scheduled mid-stay — adjust pickup/dropoff in Fleet admin if a specific excursion applies.",
    );
    return {
      warnings,
      leg: {
        scheduledAt: midDateBetween(
          combineDateTime(firstHotel.checkIn, "14:00", "14:00") || leg1Scheduled,
          combineDateTime(firstHotel.checkOut, "11:00", "11:00") || scheduledDeparture,
        ),
        pickupAddress: hotelAddr,
        dropoffAddress: hotelAddr,
        notes: leg2Notes || "Mid-stay transfer (verify in Fleet admin)",
      },
    };
  }

  warnings.push(
    "No second hotel or transport line — leg 2 uses a placeholder schedule. Update in Fleet admin after import.",
  );
  return {
    warnings,
    leg: {
      scheduledAt: midDateBetween(leg1Scheduled, scheduledDeparture),
      pickupAddress: hotelAddr,
      dropoffAddress: hotelAddr,
      notes: leg2Notes || "Transfer details TBC",
    },
  };
}

export function buildLeadtrackerJourneyPlan(
  payload: LeadtrackerInvoicePayload,
): BuildJourneyPlanResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const email = payload.customerEmail?.trim().toLowerCase();
  if (!email) errors.push("Customer email is required.");
  if (!payload.customerName?.trim()) errors.push("Customer name is required.");

  const flights = payload.details.flights || [];
  const hotels = payload.details.hotels || [];
  const transport = payload.details.transport || [];

  if (flights.length === 0) errors.push("At least one flight is required.");
  if (hotels.length === 0 && transport.length === 0) {
    errors.push("At least one hotel or transport line is required.");
  }

  const selected = selectInboundOutboundFlights(flights);
  if (!selected) errors.push("Could not identify flight segments.");

  if (errors.length) return { ok: false, errors };

  const { inbound, outbound } = selected!;
  const arrivalAirport = inbound.arrAirport?.trim();
  const departureAirport = outbound.depAirport?.trim();
  if (!arrivalAirport) errors.push("Inbound arrival airport is required.");
  if (!departureAirport) errors.push("Return departure airport is required.");

  const scheduledArrival = combineDateTime(inbound.arrDate, inbound.arrTime, "14:00");
  const scheduledDeparture = combineDateTime(outbound.depDate, outbound.depTime, "18:00");
  if (!scheduledArrival) errors.push("Could not determine inbound arrival datetime.");
  if (!scheduledDeparture) errors.push("Could not determine return departure datetime.");

  if (flights.length > 1 && inbound === outbound) {
    warnings.push(
      "Multiple flight rows found but inbound and outbound resolved to the same segment — verify airports and dates on the quote.",
    );
  }

  if (
    inferCountry(payload) === "SA" &&
    arrivalAirport &&
    !SA_AIRPORT_CODES.has(arrivalAirport.toUpperCase())
  ) {
    warnings.push(
      `Inbound airport ${arrivalAirport} is not a Saudi airport — add or fix flight rows (expected JED or MED, not a connection hub).`,
    );
  }

  if (arrivalAirport && departureAirport && arrivalAirport === departureAirport) {
    warnings.push(
      `Arrival and departure airport are both ${arrivalAirport} — check flight dep/arr columns on the quote.`,
    );
  }

  if (new Date(scheduledDeparture!).getTime() <= new Date(scheduledArrival!).getTime()) {
    errors.push("Return departure must be after inbound arrival.");
  }

  if (errors.length) return { ok: false, errors };

  const firstHotel = hotels[0];
  const lastHotel = hotels[hotels.length - 1] ?? firstHotel;
  const secondHotel = hotels.length >= 2 ? hotels[1] : null;

  const leg1Scheduled = addMinutes(scheduledArrival!, ARRIVAL_BUFFER_MINUTES);
  const leg2Plan = planLeg2(payload, {
    firstHotel,
    secondHotel,
    transport,
    leg1Scheduled,
    scheduledDeparture: scheduledDeparture!,
  });
  warnings.push(...leg2Plan.warnings);

  const leg3Scheduled = subtractHours(scheduledDeparture!, DEPARTURE_BUFFER_HOURS);
  const leg3Pickup = lastHotel ? formatHotelAddress(lastHotel) : leg2Plan.leg.pickupAddress;

  const noteParts = [
    payload.invoiceNumber ? `Leadtracker invoice ${payload.invoiceNumber}` : null,
    payload.internalReference ? `ref ${payload.internalReference}` : null,
  ].filter(Boolean);

  const legs: JourneyLegPreview[] = [
    {
      sequence: 1,
      legType: "airport_to_hotel",
      scheduledAt: leg1Scheduled,
      pickupAddress: arrivalAirport!,
      dropoffAddress: firstHotel ? formatHotelAddress(firstHotel) : "Hotel",
    },
    {
      sequence: 2,
      legType: "hotel_to_hotel",
      ...leg2Plan.leg,
    },
    {
      sequence: 3,
      legType: "hotel_to_airport",
      scheduledAt: leg3Scheduled,
      pickupAddress: leg3Pickup,
      dropoffAddress: departureAirport!,
    },
  ];

  const preview: JourneyPlanPreview = {
    country: inferCountry(payload),
    flightNumber: flightNumber(inbound),
    airline: inbound.airlineCode?.trim() || undefined,
    arrivalAirport: arrivalAirport || undefined,
    departureAirport: departureAirport || undefined,
    scheduledArrival: scheduledArrival!,
    scheduledDeparture: scheduledDeparture!,
    notes: noteParts.join(" · ") || undefined,
    legs,
    warnings,
  };

  const input: Omit<CreateJourneyCoreInput, "customerId"> = {
    country: preview.country,
    notes: preview.notes,
    flightNumber: preview.flightNumber,
    airline: preview.airline,
    arrivalAirport: preview.arrivalAirport,
    departureAirport: preview.departureAirport,
    scheduledArrival: preview.scheduledArrival,
    scheduledDeparture: preview.scheduledDeparture,
    externalSource: "leadtracker",
    externalReference: payload.invoiceNumber || payload.sourceInvoiceId,
    leg1: preview.legs[0],
    leg2: preview.legs[1],
    leg3: preview.legs[2],
  };

  return { ok: true, preview, input };
}

export function mapLeadtrackerInvoiceToJourney(
  payload: LeadtrackerInvoicePayload,
): MapInvoiceResult {
  const built = buildLeadtrackerJourneyPlan(payload);
  if (!built.ok) return built;
  return { ok: true, input: { ...built.input, customerId: "" } };
}

export function previewLeadtrackerInvoice(payload: LeadtrackerInvoicePayload) {
  return buildLeadtrackerJourneyPlan(payload);
}
