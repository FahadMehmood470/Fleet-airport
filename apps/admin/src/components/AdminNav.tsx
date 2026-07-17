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
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
        <div className="flex items-center gap-8">
          <Link href="/journeys" className="font-display text-lg font-bold text-brand-700">
            Fleet Airport
          </Link>
          <nav className="flex items-center gap-1">
            {visibleLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                prefetch
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-brand-700"
              >
                {link.label}
                {link.href === "/requests" && pendingRequestCount > 0 ? (
                  <span
                    className="min-w-[1.25rem] rounded-full bg-amber-100 px-1.5 py-0.5 text-center text-xs font-bold text-amber-900 tabular-nums"
                    title={`${pendingRequestCount} pending request${pendingRequestCount === 1 ? "" : "s"}`}
                  >
                    {pendingRequestCount > 99 ? "99+" : pendingRequestCount}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-slate-800">{userName}</p>
            <p className="text-xs text-slate-500">Staff session</p>
          </div>
          <form action="/auth/signout" method="post">
            <button type="submit" className="fleet-btn-secondary !px-3 !py-2">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
