import { LEG_STATUS_LABELS, LEG_TYPE_LABELS } from "@fleet/shared";
import type { Database } from "@fleet/shared";

type LegStatus = Database["public"]["Enums"]["leg_status"];
type JourneyStatus = Database["public"]["Enums"]["journey_status"];

const ACTIVE_LEG_STATUSES = new Set<LegStatus>([
  "driver_assigned",
  "en_route_to_pickup",
  "arrived",
  "passenger_on_board",
  "completed",
]);

export type LeadtrackerLegStatus = {
  sequence: number;
  legType: string;
  legTypeLabel: string;
  status: LegStatus;
  statusLabel: string;
  scheduledAt: string;
  pickupAddress: string;
  dropoffAddress: string;
  driverName: string | null;
};

export type LeadtrackerJourneyStatus = {
  journeyId: string;
  referenceCode: string | null;
  adminUrl: string;
  journeyStatus: JourneyStatus;
  journeyStatusLabel: string;
  flightNumber: string | null;
  flightStatus: string | null;
  legs: LeadtrackerLegStatus[];
  legsTotal: number;
  legsCompleted: number;
  legsAssigned: number;
  allLegsAssigned: boolean;
  allLegsCompleted: boolean;
  progressLabel: string;
  transferVoucherReady: boolean;
};

function adminJourneyUrl(journeyId: string): string {
  const base =
    process.env.FLEET_ADMIN_BASE_URL?.trim().replace(/\/$/, "") ||
    "https://fleet-airport-admin.vercel.app";
  return `${base}/journeys/${journeyId}`;
}

function driverNameFromAssignment(
  assignments: unknown,
): string | null {
  if (!Array.isArray(assignments) || !assignments[0]) return null;
  const row = assignments[0] as { profiles?: { full_name?: string | null } | { full_name?: string | null }[] | null };
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  return profile?.full_name?.trim() || null;
}

export function buildLeadtrackerJourneyStatus(input: {
  journeyId: string;
  referenceCode: string | null;
  journeyStatus: JourneyStatus;
  flightNumber?: string | null;
  flightStatus?: string | null;
  legs: Array<{
    sequence: number;
    leg_type: string;
    status: LegStatus;
    scheduled_at: string;
    pickup_address: string;
    dropoff_address: string;
    leg_assignments?: unknown;
  }>;
}): LeadtrackerJourneyStatus {
  const legs = [...input.legs]
    .sort((a, b) => a.sequence - b.sequence)
    .map((leg) => ({
      sequence: leg.sequence,
      legType: leg.leg_type,
      legTypeLabel: LEG_TYPE_LABELS[leg.leg_type as keyof typeof LEG_TYPE_LABELS] ?? leg.leg_type,
      status: leg.status,
      statusLabel: LEG_STATUS_LABELS[leg.status] ?? leg.status,
      scheduledAt: leg.scheduled_at,
      pickupAddress: leg.pickup_address,
      dropoffAddress: leg.dropoff_address,
      driverName: driverNameFromAssignment(leg.leg_assignments),
    }));

  const legsTotal = legs.length;
  const legsCompleted = legs.filter((l) => l.status === "completed").length;
  const legsAssigned = legs.filter((l) => ACTIVE_LEG_STATUSES.has(l.status)).length;
  const allLegsAssigned = legsTotal > 0 && legs.every((l) => ACTIVE_LEG_STATUSES.has(l.status));
  const allLegsCompleted = legsTotal > 0 && legs.every((l) => l.status === "completed");

  let progressLabel = `${legsCompleted}/${legsTotal} legs completed`;
  if (allLegsCompleted) progressLabel = "All legs completed";
  else if (allLegsAssigned) progressLabel = `Drivers assigned · ${legsCompleted}/${legsTotal} done`;

  return {
    journeyId: input.journeyId,
    referenceCode: input.referenceCode,
    adminUrl: adminJourneyUrl(input.journeyId),
    journeyStatus: input.journeyStatus,
    journeyStatusLabel: input.journeyStatus.replace(/_/g, " "),
    flightNumber: input.flightNumber ?? null,
    flightStatus: input.flightStatus ?? null,
    legs,
    legsTotal,
    legsCompleted,
    legsAssigned,
    allLegsAssigned,
    allLegsCompleted,
    progressLabel,
    transferVoucherReady: allLegsAssigned,
  };
}
