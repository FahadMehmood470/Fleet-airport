import { afterEach, describe, expect, it } from "vitest";
import { getDefaultDispatchRule, getDefaultDispatchRules } from "./default-dispatch-rules";

describe("default-dispatch-rules", () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
    delete process.env.LEADTRACKER_DEFAULT_DRIVER_ID_SA;
    delete process.env.LEADTRACKER_DEFAULT_VEHICLE_ID_SA;
    delete process.env.LEADTRACKER_DEFAULT_DRIVER_ID_GB;
    delete process.env.LEADTRACKER_DEFAULT_VEHICLE_ID_GB;
  });

  it("returns null when env is unset", () => {
    expect(getDefaultDispatchRule("SA")).toBeNull();
    expect(getDefaultDispatchRules()).toEqual({});
  });

  it("reads per-country driver and vehicle ids", () => {
    process.env.LEADTRACKER_DEFAULT_DRIVER_ID_SA = "driver-sa";
    process.env.LEADTRACKER_DEFAULT_VEHICLE_ID_SA = "vehicle-sa";
    process.env.LEADTRACKER_DEFAULT_DRIVER_ID_GB = "driver-gb";
    process.env.LEADTRACKER_DEFAULT_VEHICLE_ID_GB = "vehicle-gb";

    expect(getDefaultDispatchRule("SA")).toEqual({
      driverId: "driver-sa",
      vehicleId: "vehicle-sa",
    });
    expect(getDefaultDispatchRules()).toEqual({
      SA: { driverId: "driver-sa", vehicleId: "vehicle-sa" },
      GB: { driverId: "driver-gb", vehicleId: "vehicle-gb" },
    });
  });

  it("ignores partial country config", () => {
    process.env.LEADTRACKER_DEFAULT_DRIVER_ID_SA = "driver-only";
    expect(getDefaultDispatchRule("SA")).toBeNull();
  });
});
