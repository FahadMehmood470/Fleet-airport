import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import { isUserManager } from "@/lib/admin-access";
import { canManageUsersRole, isOpsAdminRole, isStaffRole } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export type AdminProfile = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "role" | "full_name" | "email"
>;

export async function requireAdmin(): Promise<{ user: User; profile: AdminProfile }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profileData } = await supabase
    .from("profiles")
    .select("id, role, full_name, email")
    .eq("id", user.id)
    .maybeSingle();

  const profile = profileData as AdminProfile | null;

  // Profile DB role is required — never grant staff access from JWT metadata alone
  if (profile && isStaffRole(profile.role)) {
    return { user, profile };
  }

  await supabase.auth.signOut();
  redirect("/login?error=not_admin");
}

export async function requireOpsAdmin(): Promise<{ user: User; profile: AdminProfile }> {
  const session = await requireAdmin();
  if (!isOpsAdminRole(session.profile.role)) {
    redirect("/journeys?error=ops_required");
  }
  return session;
}

export async function requireUserManager(): Promise<{ user: User; profile: AdminProfile }> {
  const session = await requireAdmin();
  if (!canManageUsersRole(session.profile.role) && !isUserManager(session.user, session.profile.role)) {
    redirect("/journeys");
  }
  return session;
}
