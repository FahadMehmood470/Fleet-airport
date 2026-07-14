import type { DbClient } from "@/lib/supabase/db";

export type SendCustomerInviteResult =
  | { ok: true }
  | { ok: false; error: string };

export function customerPasswordResetRedirectUrl(): string {
  const explicit = process.env.CUSTOMER_PASSWORD_RESET_REDIRECT_URL?.trim();
  if (explicit) return explicit;

  const base =
    process.env.FLEET_ADMIN_BASE_URL?.trim().replace(/\/$/, "") ||
    "https://fleet-airport-admin.vercel.app";
  return `${base}/auth/callback?next=/customer/set-password`;
}

/** Sends Supabase recovery email so the customer can choose a password (integration-created accounts). */
export async function sendCustomerPasswordInvite(
  supabase: DbClient,
  email: string,
): Promise<SendCustomerInviteResult> {
  const redirectTo = customerPasswordResetRedirectUrl();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}
