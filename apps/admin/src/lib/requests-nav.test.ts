import { describe, expect, it } from "vitest";
import { isUuid, requestsListHref } from "./requests-nav";

describe("isUuid", () => {
  it("accepts lowercase version-4 style UUIDs", () => {
    expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
  });

  it("accepts uppercase UUIDs", () => {
    expect(isUuid("6BA7B810-9DAD-11D1-80B4-00C04FD430C8")).toBe(true);
  });

  it("rejects version 0 and 6 in the version nibble", () => {
    expect(isUuid("550e8400-e29b-06d4-a716-446655440000")).toBe(false);
    expect(isUuid("550e8400-e29b-61d4-a716-446655440000")).toBe(false);
  });

  it("rejects invalid variant nibble", () => {
    expect(isUuid("550e8400-e29b-41d4-c716-446655440000")).toBe(false);
  });

  it("rejects non-UUID strings and empty input", () => {
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("550e8400-e29b-41d4-a716")).toBe(false);
  });
});

describe("requestsListHref", () => {
  const jid = "550e8400-e29b-41d4-a716-446655440000";

  it("returns /requests when no options", () => {
    expect(requestsListHref({})).toBe("/requests");
  });

  it("adds status=pending when pendingOnly", () => {
    expect(requestsListHref({ pendingOnly: true })).toBe("/requests?status=pending");
  });

  it("adds journey when journeyId is set", () => {
    expect(requestsListHref({ journeyId: jid })).toBe(`/requests?journey=${jid}`);
  });

  it("combines pending and journey", () => {
    expect(requestsListHref({ pendingOnly: true, journeyId: jid })).toBe(
      `/requests?status=pending&journey=${jid}`,
    );
  });

  it("ignores empty journeyId", () => {
    expect(requestsListHref({ journeyId: "" })).toBe("/requests");
    expect(requestsListHref({ pendingOnly: true, journeyId: "" })).toBe(
      "/requests?status=pending",
    );
  });
});
