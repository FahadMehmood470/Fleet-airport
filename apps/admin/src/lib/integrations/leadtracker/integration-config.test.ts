import { describe, expect, it } from "vitest";
import {
  getLeadtrackerIntegrationChecks,
  leadtrackerIntegrationReady,
} from "./integration-config";

describe("getLeadtrackerIntegrationChecks", () => {
  it("reports configured flags from env", () => {
    const checks = getLeadtrackerIntegrationChecks({
      LEADTRACKER_INTEGRATION_SECRET: "secret",
      GOOGLE_MAPS_DIRECTIONS_KEY: "maps",
      AVIATIONSTACK_ACCESS_KEY: "",
      SUPABASE_SERVICE_ROLE_KEY: "service",
      LEADTRACKER_DEFAULT_DRIVER_ID_GB: "d1",
      LEADTRACKER_DEFAULT_VEHICLE_ID_GB: "v1",
    } as NodeJS.ProcessEnv);

    expect(checks.integrationSecret).toBe(true);
    expect(checks.googleMaps).toBe(true);
    expect(checks.aviationStack).toBe(false);
    expect(checks.supabaseServiceRole).toBe(true);
    expect(checks.defaultDispatchGb).toBe(true);
    expect(checks.defaultDispatchSa).toBe(false);
    expect(leadtrackerIntegrationReady(checks)).toBe(true);
  });

  it("is not ready without secret or service role", () => {
    const checks = getLeadtrackerIntegrationChecks({} as NodeJS.ProcessEnv);
    expect(leadtrackerIntegrationReady(checks)).toBe(false);
  });
});
