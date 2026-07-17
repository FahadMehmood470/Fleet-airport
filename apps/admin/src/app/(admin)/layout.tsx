import { AdminNav } from "@/components/AdminNav";
import { requireAdmin } from "@/lib/auth";
import { canManageUsersRole } from "@/lib/roles";
import { createAdminDataClient } from "@/lib/supabase/admin-data";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Run auth + badge count together so layout waits once, not twice sequentially
  const [{ profile }, supabase] = await Promise.all([
    requireAdmin(),
    createAdminDataClient(),
  ]);

  const { count: pendingRequestCount } = await supabase
    .from("customer_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <div className="min-h-screen">
      <AdminNav
        userName={profile.full_name}
        pendingRequestCount={pendingRequestCount ?? 0}
        canManageUsers={canManageUsersRole(profile.role)}
      />
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
