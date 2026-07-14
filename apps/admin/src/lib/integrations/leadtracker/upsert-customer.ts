import { randomBytes } from "crypto";
import { dbInsert } from "@/lib/supabase/db";
import type { DbClient } from "@/lib/supabase/db";
import { sendCustomerPasswordInvite } from "@/lib/integrations/leadtracker/send-customer-invite";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export type UpsertCustomerResult =
  | { ok: true; customerId: string; created: boolean; inviteSent: boolean; inviteError?: string }
  | { ok: false; error: string };

export async function upsertCustomerByEmail(
  supabase: DbClient,
  input: { email: string; fullName: string; phone?: string | null },
): Promise<UpsertCustomerResult> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim() || email.split("@")[0] || "Customer";

  if (!email || !isValidEmail(email)) {
    return { ok: false, error: "A valid customer email is required." };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("profiles")
    .select("id, role")
    .ilike("email", email)
    .maybeSingle();

  if (lookupError) {
    return { ok: false, error: lookupError.message };
  }

  const row = existing as { id: string; role: string } | null;
  if (row) {
    if (row.role !== "customer") {
      return {
        ok: false,
        error: `Email ${email} belongs to a ${row.role} account, not a customer.`,
      };
    }
    return { ok: true, customerId: row.id, created: false, inviteSent: false };
  }

  const password = randomBytes(24).toString("base64url");
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "customer" },
  });

  if (authError || !authData.user) {
    return { ok: false, error: authError?.message ?? "Failed to create auth user." };
  }

  const userId = authData.user.id;
  const { error: profileError } = await dbInsert(supabase, "profiles", {
    id: userId,
    role: "customer",
    full_name: fullName,
    email,
    phone: input.phone?.trim() || null,
  });

  if (profileError) {
    await supabase.auth.admin.deleteUser(userId);
    return { ok: false, error: profileError.message };
  }

  const invite = await sendCustomerPasswordInvite(supabase, email);

  return {
    ok: true,
    customerId: userId,
    created: true,
    inviteSent: invite.ok,
    inviteError: invite.ok ? undefined : invite.error,
  };
}
