const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Validates a journey id from query params before using it in filters. */
export function isUuid(value: string | undefined): value is string {
  return !!value && UUID_RE.test(value);
}

/** Build `/requests` URLs with optional pending filter and journey scope. */
export function requestsListHref(opts: { pendingOnly?: boolean; journeyId?: string }) {
  const q = new URLSearchParams();
  if (opts.pendingOnly) q.set("status", "pending");
  if (opts.journeyId) q.set("journey", opts.journeyId);
  const s = q.toString();
  return s ? `/requests?${s}` : "/requests";
}
