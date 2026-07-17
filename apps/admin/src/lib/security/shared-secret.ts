import { timingSafeEqual } from "crypto";

function equalString(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, "utf8");
    const bufB = Buffer.from(b, "utf8");
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Constant-time compare for shared secrets (cron / integration headers).
 * Accepts `Authorization: Bearer <secret>` or a dedicated header value.
 */
export function authorizeSharedSecret(
  request: Request,
  secret: string | undefined,
  headerName: string,
): boolean | "missing" {
  const expected = secret?.trim();
  if (!expected) return "missing";

  const auth = request.headers.get("authorization")?.trim();
  const bearer = auth?.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : null;
  const header = request.headers.get(headerName)?.trim() ?? null;

  if (bearer && equalString(bearer, expected)) return true;
  if (header && equalString(header, expected)) return true;
  return false;
}
