"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createManagedUser } from "@/app/actions/users";
import { swalError, swalSuccess } from "@/lib/swal";
import { USER_ROLE_LABELS, MIN_PASSWORD_LENGTH } from "@fleet/shared";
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
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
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
        await swalError("Could not create user", res.error);
        return;
      }
      await swalSuccess("User created", `${fullName} can now sign in.`);
      setEmail("");
      setPassword("");
      setFullName("");
      setPhone("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="fleet-card p-6">
      <h2 className="font-display text-lg font-semibold text-slate-900">Add user</h2>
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
            className="fleet-input"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Email</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="fleet-input"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Password</label>
          <input
            required
            type="password"
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="fleet-input"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="fleet-input"
          >
            {assignableRoles.map((r) => (
              <option key={r} value={r}>
                {USER_ROLE_LABELS[r as keyof typeof USER_ROLE_LABELS] ?? r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Phone</label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="fleet-input"
          />
        </div>
        {role === "driver" && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Driver home country
            </label>
            <select
              value={driverHomeCountry}
              onChange={(e) => setDriverHomeCountry(e.target.value as "GB" | "SA")}
              className="fleet-input"
            >
              <option value="GB">United Kingdom</option>
              <option value="SA">Saudi Arabia</option>
            </select>
          </div>
        )}
      </div>
      <button type="submit" disabled={pending} className="fleet-btn-primary mt-4">
        {pending ? "Creating…" : "Create user"}
      </button>
    </form>
  );
}
