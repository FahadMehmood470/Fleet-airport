import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";

export type AppRole = Database["public"]["Enums"]["user_role"];

export function roleFromAppMetadata(user: User): AppRole | null {
  const role = (user.app_metadata as { role?: string } | undefined)?.role;
  if (
    role === "super_admin" ||
    role === "admin" ||
    role === "accountant" ||
    role === "customer" ||
    role === "driver"
  ) {
    return role;
  }
  return null;
}

/** Prefer profiles.role over JWT app_metadata so demotions take effect immediately. */
export async function resolveUserRole(
  supabase: SupabaseClient<Database>,
  user: User,
): Promise<AppRole | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role) return profile.role;

  return roleFromAppMetadata(user);
}
