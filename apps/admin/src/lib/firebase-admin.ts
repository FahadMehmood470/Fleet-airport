import type { App } from "firebase-admin/app";
import type { Messaging } from "firebase-admin/messaging";

let app: App | null = null;
let messaging: Messaging | null = null;

export function isFirebaseConfigured(): boolean {
  return !!process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
}

/** Lazy-init Firebase Admin from `FIREBASE_SERVICE_ACCOUNT_JSON` (single-line JSON). */
export async function getFirebaseMessaging(): Promise<Messaging | null> {
  if (messaging) return messaging;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getMessaging } = await import("firebase-admin/messaging");

  if (!getApps().length) {
    const serviceAccount = JSON.parse(raw) as Record<string, unknown>;
    app = initializeApp({
      credential: cert(serviceAccount as Parameters<typeof cert>[0]),
    });
  }

  messaging = getMessaging(app ?? getApps()[0]);
  return messaging;
}
