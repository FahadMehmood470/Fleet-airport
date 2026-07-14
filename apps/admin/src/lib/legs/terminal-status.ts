import type { Database } from "@fleet/shared";

export type LegStatus = Database["public"]["Enums"]["leg_status"];

const TERMINAL_LEG_STATUSES: LegStatus[] = ["completed", "cancelled", "no_show"];

export function isTerminalLegStatus(status: LegStatus): boolean {
  return TERMINAL_LEG_STATUSES.includes(status);
}
