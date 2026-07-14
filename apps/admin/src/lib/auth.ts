import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type { Database } from "@fleet/shared";
import { isUserManager, roleFromAppMetadata } from "@/lib/admin-access";
import { canManageUsersRole, isStaffRole } from "@/lib/roles";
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
  const metaRole = roleFromAppMetadata(user);

  // Profile DB role wins — demoted users lose access even if JWT still says staff
  if (profile && isStaffRole(profile.role)) {
    return { user, profile };
  }

  // Bootstrap only: staff JWT with no profile row yet
  if (!profile && metaRole && isStaffRole(metaRole)) {
    return {
      user,
      profile: {
        id: user.id,
        role: metaRole,
        full_name: user.email?.split("@")[0] ?? "Staff",
        email: user.email ?? null,
      },
    };
  }

  await supabase.auth.signOut();
  redirect("/login?error=not_admin");
}

export async function requireUserManager(): Promise<{ user: User; profile: AdminProfile }> {
  const session = await requireAdmin();
  if (!canManageUsersRole(session.profile.role) && !isUserManager(session.user, session.profile.role)) {
    redirect("/journeys");
  }
  return session;
}
