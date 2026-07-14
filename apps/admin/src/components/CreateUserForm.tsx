"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createManagedUser } from "@/app/actions/users";
import { USER_ROLE_LABELS } from "@fleet/shared";
import type { Database } from "@fleet/shared";

type UserRole = Database["public"]["Enums"]["user_role"];

export function CreateUserForm({ assignableRoles }: { assignableRoles: UserRole[] }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<UserRole>(assignableRoles[0] ?? "customer");
  const [driverHomeCountry, setDriverHomeCountry] = useState<"GB" | "SA">("GB");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createManagedUser({
        email,
        password,
        fullName,
        role,
        phone: phone || undefined,
        driverHomeCountry: role === "driver" ? driverHomeCountry : undefined,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      setEmail("");
      setPassword("");
      setFullName("");
      setPhone("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="font-medium text-slate-900">Add user</h2>
      <p className="mt-1 text-sm text-slate-600">
        Creates a login and profile. Drivers also get a driver profile record.
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Full name</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Email</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Password</label>
          <input
            required
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {USER_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Phone (optional)</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        {role === "driver" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Driver home country</label>
            <select
              value={driverHomeCountry}
              onChange={(e) => setDriverHomeCountry(e.target.value as "GB" | "SA")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="GB">United Kingdom</option>
              <option value="SA">Saudi Arabia</option>
            </select>
          </div>
        )}
      </div>
      {error && (
        <p className="mt-3 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create user"}
      </button>
    </form>
  );
}
