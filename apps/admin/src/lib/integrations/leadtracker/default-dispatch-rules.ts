import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

export type DefaultDispatchRule = {
  driverId: string;
  vehicleId: string;
};

export type DefaultDispatchRules = Partial<Record<Country, DefaultDispatchRule>>;

function readRule(country: Country): DefaultDispatchRule | null {
  const driverId = process.env[`LEADTRACKER_DEFAULT_DRIVER_ID_${country}`]?.trim();
  const vehicleId = process.env[`LEADTRACKER_DEFAULT_VEHICLE_ID_${country}`]?.trim();
  if (!driverId || !vehicleId) return null;
  return { driverId, vehicleId };
}

/** Parse optional per-country default driver/vehicle from Vercel env. */
export function getDefaultDispatchRules(): DefaultDispatchRules {
  return {
    SA: readRule("SA") ?? undefined,
    GB: readRule("GB") ?? undefined,
  };
}

export function getDefaultDispatchRule(country: Country): DefaultDispatchRule | null {
  return getDefaultDispatchRules()[country] ?? null;
}
