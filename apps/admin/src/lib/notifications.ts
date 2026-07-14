import type { DbClient } from "@/lib/supabase/db";
import { getFirebaseMessaging, isFirebaseConfigured } from "./firebase-admin";

export async function notifyDriverLegAssigned(
  supabase: DbClient,
  input: {
    driverId: string;
    journeyReference: string | null;
    legSequence: number;
    pickupAddress: string;
    scheduledAt: string;
  },
): Promise<{ sent: number; skipped?: string; errors?: string[] }> {
  if (!isFirebaseConfigured()) {
    return { sent: 0, skipped: "FIREBASE_SERVICE_ACCOUNT_JSON not configured" };
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) {
    return { sent: 0, skipped: "Firebase Admin could not initialize" };
  }

  const { data: tokens, error } = await supabase
    .from("device_push_tokens")
    .select("fcm_token")
    .eq("user_id", input.driverId);

  if (error) {
    return { sent: 0, skipped: error.message };
  }

  const registrationTokens = (tokens ?? [])
    .map((t) => t.fcm_token)
    .filter((t) => t.length > 0);

  if (registrationTokens.length === 0) {
    return { sent: 0, skipped: "Driver has no registered push tokens" };
  }

  const ref = input.journeyReference ?? "Journey";
  const when = new Date(input.scheduledAt).toLocaleString();
  const title = `New assignment · ${ref}`;
  const body = `Leg ${input.legSequence}: ${input.pickupAddress} · ${when}`;

  const errors: string[] = [];
  let sent = 0;

  for (const token of registrationTokens) {
    try {
      await messaging.send({
        token,
        notification: { title, body },
        data: {
          type: "leg_assigned",
          legSequence: String(input.legSequence),
        },
      });
      sent += 1;
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "Send failed");
    }
  }

  return { sent, errors: errors.length ? errors : undefined };
}
