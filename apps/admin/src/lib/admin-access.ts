import type { User } from "@supabase/supabase-js";

import type { Database } from "@fleet/shared";

import { canManageUsersRole, isStaffRole } from "@/lib/roles";

type AppRole = Database["public"]["Enums"]["user_role"];

const VALID_ROLES: AppRole[] = [
  "super_admin",
  "admin",
  "accountant",
  "driver",
  "customer",
];

export function roleFromAppMetadata(user: User): AppRole | null {
  const role = (user.app_metadata as { role?: string } | undefined)?.role;

  if (role && VALID_ROLES.includes(role as AppRole)) {
    return role as AppRole;
  }

  return null;
}

/** Profile role is source of truth; JWT metadata is fallback only if profile missing. */
export function isStaffUser(user: User, profileRole?: AppRole | null): boolean {
  if (profileRole != null) {
    return isStaffRole(profileRole);
  }

  const metaRole = roleFromAppMetadata(user);
  return metaRole != null && isStaffRole(metaRole);
}

/** @deprecated Use isStaffUser — kept for middleware import name. */
export function isAdminUser(user: User, profileRole?: AppRole | null): boolean {
  return isStaffUser(user, profileRole);
}

export function isUserManager(user: User, profileRole?: AppRole | null): boolean {
  if (profileRole != null) {
    return canManageUsersRole(profileRole);
  }

  const metaRole = roleFromAppMetadata(user);
  return metaRole != null && canManageUsersRole(metaRole);
}
