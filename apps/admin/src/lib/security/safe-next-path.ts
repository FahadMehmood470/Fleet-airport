/**
 * Allow only same-origin relative paths (blocks //, /\, protocol-relative, etc.).
 */
export function safeNextPath(next: string | null, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith("/")) return fallback;
  if (next.startsWith("//")) return fallback;
  if (next.includes("\\")) return fallback;
  if (next.includes("://")) return fallback;
  // Reject encoded tricks like /%2Fevil or /\u0000
  try {
    const decoded = decodeURIComponent(next);
    if (decoded !== next) {
      if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\")) {
        return fallback;
      }
    }
  } catch {
    return fallback;
  }
  return next;
}
