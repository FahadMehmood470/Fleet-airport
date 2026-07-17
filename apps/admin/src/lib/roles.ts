import type { Database } from "@fleet/shared";
import { OPS_ADMIN_ROLES, STAFF_ROLES, USER_MANAGER_ROLES } from "@fleet/shared";

export type UserRole = Database["public"]["Enums"]["user_role"];

const STAFF_SET = new Set<string>(STAFF_ROLES);
const MANAGER_SET = new Set<string>(USER_MANAGER_ROLES);
const OPS_SET = new Set<string>(OPS_ADMIN_ROLES);

export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return role != null && STAFF_SET.has(role);
}

export function canManageUsersRole(role: UserRole | string | null | undefined): boolean {
  return role != null && MANAGER_SET.has(role);
}

export function isOpsAdminRole(role: UserRole | string | null | undefined): boolean {
  return role != null && OPS_SET.has(role);
}

export function canAssignRole(
  actorRole: UserRole,
  targetRole: UserRole,
): boolean {
  if (actorRole === "super_admin") return true;
  if (actorRole === "admin") {
    return targetRole !== "super_admin";
  }
  return false;
}

export function canDeleteUser(
  actorRole: UserRole,
  actorId: string,
  targetRole: UserRole,
  targetId: string,
): boolean {
  if (actorId === targetId) return false;
  if (targetRole === "super_admin" && actorRole !== "super_admin") return false;
  return canManageUsersRole(actorRole);
}

export const ASSIGNABLE_ROLES: UserRole[] = [
  "super_admin",
  "admin",
  "accountant",
  "driver",
  "customer",
];

export function assignableRolesFor(actorRole: UserRole): UserRole[] {
  if (actorRole === "super_admin") return ASSIGNABLE_ROLES;
  if (actorRole === "admin") {
    return ASSIGNABLE_ROLES.filter((r) => r !== "super_admin");
  }
  return [];
}
