import Link from "next/link";

const links: { href: string; label: string; managerOnly?: boolean }[] = [
  { href: "/journeys", label: "Journeys" },
  { href: "/requests", label: "Requests" },
  { href: "/vehicles", label: "Vehicles" },
  { href: "/users", label: "Users", managerOnly: true },
];

export function AdminNav({
  userName,
  pendingRequestCount = 0,
  canManageUsers = false,
}: {
  userName: string;
  pendingRequestCount?: number;
  canManageUsers?: boolean;
}) {
  const visibleLinks = links.filter((link) => !link.managerOnly || canManageUsers);
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <div className="flex items-center gap-8">
          <Link href="/journeys" className="text-lg font-semibold text-brand-700">
            Fleet Airport
          </Link>
          <nav className="flex items-center gap-4">
            {visibleLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-600"
              >
                {link.label}
                {link.href === "/requests" && pendingRequestCount > 0 ? (
                  <span
                    className="min-w-[1.25rem] rounded-full bg-amber-100 px-1.5 py-0.5 text-center text-xs font-semibold text-amber-900 tabular-nums"
                    title={`${pendingRequestCount} pending request${pendingRequestCount === 1 ? "" : "s"}`}
                  >
                    {pendingRequestCount > 99 ? "99+" : pendingRequestCount}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-600">{userName}</span>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="text-sm font-medium text-slate-600 hover:text-slate-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
