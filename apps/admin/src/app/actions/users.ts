"use server";

import { revalidatePath } from "next/cache";
import { MIN_PASSWORD_LENGTH } from "@fleet/shared";
import { requireUserManager } from "@/lib/auth";
import {
  assignableRolesFor,
  canAssignRole,
  canDeleteUser,
  type UserRole,
} from "@/lib/roles";
import { createServiceClient } from "@/lib/supabase/service";
import { dbInsert } from "@/lib/supabase/db";
import type { Database } from "@fleet/shared";

type Country = Database["public"]["Enums"]["country_code"];

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function createManagedUser(input: {
  email: string;
  password: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  driverHomeCountry?: Country;
}) {
  const { user: actor, profile: actorProfile } = await requireUserManager();

  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const password = input.password;
  const role = input.role;

  if (!email || !isValidEmail(email)) {
    return { error: "Enter a valid email address." };
  }
  if (!fullName) return { error: "Full name is required." };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (!assignableRolesFor(actorProfile.role).includes(role)) {
    return { error: "You cannot create a user with that role." };
  }
  if (!canAssignRole(actorProfile.role, role)) {
    return { error: "You cannot create a user with that role." };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch (e) {
    return {
      error:
        e instanceof Error
          ? e.message
          : "Service role key required to create users. Set SUPABASE_SERVICE_ROLE_KEY.",
    };
  }

  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
  });

  if (authError || !authData.user) {
    return { error: authError?.message ?? "Failed to create auth user." };
  }

  const userId = authData.user.id;

  const { error: profileError } = await dbInsert(supabase, "profiles", {
    id: userId,
    role,
    full_name: fullName,
    email,
    phone: input.phone?.trim() || null,
  });

  if (profileError) {
    await supabase.auth.admin.deleteUser(userId);
    return { error: profileError.message };
  }

  if (role === "driver") {
    const { error: driverError } = await dbInsert(supabase, "driver_profiles", {
      id: userId,
      home_country: input.driverHomeCountry ?? null,
    });
    if (driverError) {
      await supabase.auth.admin.deleteUser(userId);
      return { error: driverError.message };
    }
  }

  revalidatePath("/users");
  return { success: true as const, userId };
}

export async function deleteManagedUser(input: { userId: string }) {
  const { user: actor, profile: actorProfile } = await requireUserManager();

  let supabase;
  try {
    supabase = createServiceClient();
  } catch (e) {
    return {
      error:
        e instanceof Error
          ? e.message
          : "Service role key required to delete users. Set SUPABASE_SERVICE_ROLE_KEY.",
    };
  }

  const { data: targetData, error: targetError } = await supabase
    .from("profiles")
    .select("id, role, full_name")
    .eq("id", input.userId)
    .single();

  if (targetError || !targetData) {
    return { error: targetError?.message ?? "User not found." };
  }

  const target = targetData as {
    id: string;
    role: UserRole;
    full_name: string;
  };

  if (!canDeleteUser(actorProfile.role, actor.id, target.role, target.id)) {
    return { error: "You cannot delete this user." };
  }

  if (target.role === "super_admin") {
    const { count } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "super_admin");

    if ((count ?? 0) <= 1) {
      return { error: "Cannot delete the last super admin." };
    }
  }

  const { error: deleteError } = await supabase.auth.admin.deleteUser(target.id);
  if (deleteError) {
    return { error: deleteError.message };
  }

  revalidatePath("/users");
  return { success: true as const };
}
