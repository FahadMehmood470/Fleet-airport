"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { swalError, swalSuccess } from "@/lib/swal";
import { STAFF_ROLES } from "@fleet/shared";

const STAFF_ROLE_SET = new Set<string>(STAFF_ROLES);

function queryErrorMessage(error: string | null) {
  if (!error) return null;
  if (error === "not_admin") {
    return "This account does not have staff access (Super admin, Admin, or Accountant). Sign out everywhere, then sign in again after a role change.";
  }
  if (error === "auth_callback") {
    return "Sign-in link expired or invalid. Request a new reset email.";
  }
  if (error === "auth_confirm") {
    return "Confirmation link expired or invalid.";
  }
  return decodeURIComponent(error);
}

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(queryErrorMessage(queryError));
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      await swalError("Sign in failed", signInError.message);
      return;
    }

    const user = data.user;
    if (!user) {
      setError("Sign-in succeeded but no session was created. Try again.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      setError(profileError.message);
      setLoading(false);
      await swalError("Profile error", profileError.message);
      return;
    }

    const role = (profile as { role: string } | null)?.role;
    if (!role || !STAFF_ROLE_SET.has(role)) {
      await supabase.auth.signOut();
      const msg =
        "This account does not have staff access. Customer and driver accounts use the mobile apps.";
      setError(msg);
      setLoading(false);
      await swalError("No staff access", msg);
      return;
    }

    // Soft navigation is much faster than a full page reload
    router.replace("/journeys");
    router.refresh();
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      const msg = "Enter your email above, then click forgot password.";
      setError(msg);
      await swalError("Email required", msg);
      return;
    }

    setResetting(true);
    setError(null);

    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=/login/update-password`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo },
    );

    setResetting(false);
    if (resetError) {
      setError(resetError.message);
      await swalError("Reset failed", resetError.message);
      return;
    }

    await swalSuccess(
      "Check your email",
      "We sent a password reset link. Open it, set a new password, then sign in.",
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-300/30 blur-3xl" />
        <div className="absolute -right-16 bottom-10 h-80 w-80 rounded-full bg-indigo-300/25 blur-3xl" />
      </div>

      <div className="fleet-card w-full max-w-md p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
          Operations
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold text-slate-900">Fleet Airport</h1>
        <p className="mt-2 text-sm text-slate-600">Admin dispatch dashboard</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              suppressHydrationWarning
              className="fleet-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              suppressHydrationWarning
              className="fleet-input"
            />
          </div>
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            suppressHydrationWarning
            className="fleet-btn-primary w-full !py-3"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={handleForgotPassword}
            className="w-full text-sm font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline disabled:opacity-60"
          >
            {resetting ? "Sending reset email…" : "Forgot password?"}
          </button>
        </form>
      </div>
    </div>
  );
}
