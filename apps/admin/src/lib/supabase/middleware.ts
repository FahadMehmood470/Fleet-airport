import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@fleet/shared";
import { isStaffUser } from "@/lib/admin-access";
import { canManageUsersRole } from "@/lib/roles";

const ADMIN_PREFIXES = ["/journeys", "/requests", "/vehicles", "/users"];

function isAdminAppRoute(pathname: string) {
  return ADMIN_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie);
  });
}

async function getProfileRole(
  supabase: ReturnType<typeof createServerClient<Database>>,
  userId: string,
) {
  const { data } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  const row = data as { role: Database["public"]["Enums"]["user_role"] } | null;
  return row?.role;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");

  if (code && !pathname.startsWith("/auth/callback")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (pathname === "/" && !url.searchParams.has("next")) {
      url.searchParams.set("next", "/login/update-password");
    }
    return NextResponse.redirect(url);
  }

  if (tokenHash && type && !pathname.startsWith("/auth/confirm")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/confirm";
    if (pathname === "/" && !url.searchParams.has("next")) {
      url.searchParams.set("next", "/login/update-password");
    }
    return NextResponse.redirect(url);
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isLogin = pathname === "/login";
  const isAdminRoute = isAdminAppRoute(pathname);

  async function userIsStaff() {
    if (!user) return false;
    const profileRole = await getProfileRole(supabase, user.id);
    return isStaffUser(user, profileRole);
  }

  if (!user && (isAdminRoute || pathname === "/")) {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    copyCookies(supabaseResponse, redirect);
    return redirect;
  }

  if (user && isAdminRoute) {
    const staff = await userIsStaff();
    if (!staff) {
      await supabase.auth.signOut();
      const redirect = NextResponse.redirect(
        new URL("/login?error=not_admin", request.url),
      );
      copyCookies(supabaseResponse, redirect);
      return redirect;
    }

    if (pathname === "/users" || pathname.startsWith("/users/")) {
      const profileRole = await getProfileRole(supabase, user.id);
      if (!canManageUsersRole(profileRole)) {
        const redirect = NextResponse.redirect(new URL("/journeys", request.url));
        copyCookies(supabaseResponse, redirect);
        return redirect;
      }
    }
  }

  if (user && isLogin && !request.nextUrl.searchParams.has("error")) {
    const staff = await userIsStaff();
    if (staff) {
      const redirect = NextResponse.redirect(new URL("/journeys", request.url));
      copyCookies(supabaseResponse, redirect);
      return redirect;
    }
  }

  return supabaseResponse;
}
