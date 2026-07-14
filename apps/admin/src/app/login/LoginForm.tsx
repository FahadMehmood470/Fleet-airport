"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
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
  const searchParams = useSearchParams();
  const queryError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(queryErrorMessage(queryError));
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setLoading(false);
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      setError("Sign-in succeeded but no session was created. Try again.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      setError(profileError.message);
      setLoading(false);
      return;
    }

    const role = (profile as { role: string } | null)?.role;
    if (!role || !STAFF_ROLE_SET.has(role)) {
      await supabase.auth.signOut();
      setError(
        "This account does not have staff access. Customer and driver accounts use the mobile apps.",
      );
      setLoading(false);
      return;
    }

    window.location.assign("/journeys");
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      setError("Enter your email above, then click forgot password.");
      return;
    }

    setResetting(true);
    setError(null);
    setResetSent(false);

    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=/login/update-password`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo },
    );

    setResetting(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }

    setResetSent(true);
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-semibold text-slate-900">Fleet Airport</h1>
        <p className="mt-1 text-sm text-slate-600">Admin dispatch dashboard</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              suppressHydrationWarning
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none ring-brand-500 focus:ring-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              suppressHydrationWarning
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none ring-brand-500 focus:ring-2"
            />
          </div>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          {resetSent && (
            <p className="text-sm text-green-700" role="status">
              Password reset email sent. Open the link, then set a new password.
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            suppressHydrationWarning
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={handleForgotPassword}
            className="w-full text-sm text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline disabled:opacity-60"
          >
            {resetting ? "Sending reset email…" : "Forgot password?"}
          </button>
        </form>
      </div>
    </div>
  );
}
