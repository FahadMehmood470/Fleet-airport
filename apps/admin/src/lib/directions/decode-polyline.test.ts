import { describe, expect, it } from "vitest";
import { decodePolyline } from "@fleet/shared";

describe("decodePolyline", () => {
  it("decodes a short Google-encoded polyline", () => {
    const points = decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@");
    expect(points.length).toBeGreaterThan(1);
    expect(points[0].latitude).toBeCloseTo(38.5, 0);
    expect(points[0].longitude).toBeCloseTo(-120.2, 0);
  });
});
