import { CreateUserForm } from "@/components/CreateUserForm";
import { DeleteUserButton } from "@/components/DeleteUserButton";
import { requireUserManager } from "@/lib/auth";
import { assignableRolesFor, canDeleteUser } from "@/lib/roles";
import { createAdminDataClient } from "@/lib/supabase/admin-data";
import { USER_ROLE_LABELS } from "@fleet/shared";
import type { Database } from "@fleet/shared";

type ProfileRow = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "id" | "full_name" | "email" | "role" | "phone" | "created_at"
>;

export default async function UsersPage() {
  const { user: actor, profile: actorProfile } = await requireUserManager();
  const supabase = await createAdminDataClient();

  const { data: rows } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, phone, created_at")
    .order("created_at", { ascending: false });

  const users = (rows ?? []) as ProfileRow[];
  const assignableRoles = assignableRolesFor(actorProfile.role);

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-900">User management</h1>
      <p className="mt-1 text-sm text-slate-600">
        Manage staff, drivers, and customer accounts. Deleting a user removes their login.
      </p>

      <div className="mt-8">
        <CreateUserForm assignableRoles={assignableRoles} />
      </div>

      <section className="mt-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => {
              const deletable = canDeleteUser(
                actorProfile.role,
                actor.id,
                u.role,
                u.id,
              );
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{u.full_name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {USER_ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{u.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(u.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <DeleteUserButton
                      userId={u.id}
                      userName={u.full_name}
                      canDelete={deletable}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!users.length && (
          <p className="px-4 py-8 text-center text-sm text-slate-500">No users yet.</p>
        )}
      </section>
    </div>
  );
}
