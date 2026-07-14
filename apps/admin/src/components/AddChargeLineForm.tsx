"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addChargeLine } from "@/app/actions/billing";

type Props = {
  journeyId: string;
  canAddCharges: boolean;
};

export function AddChargeLineForm({ journeyId, canAddCharges }: Props) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("GBP");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canAddCharges) return;
    setError(null);
    startTransition(async () => {
      const res = await addChargeLine({
        journeyId,
        description,
        amount: Number(amount),
        currency,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      setDescription("");
      setAmount("");
      router.refresh();
    });
  }

  if (!canAddCharges) {
    return (
      <p className="text-sm text-slate-500">
        Charges are locked after the journey is marked <strong>Invoiced</strong>.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-4">
      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
        <input
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">Amount</label>
        <input
          required
          type="number"
          min={0}
          step={0.01}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600">Currency</label>
        <select
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="GBP">GBP</option>
          <option value="SAR">SAR</option>
          <option value="USD">USD</option>
        </select>
      </div>
      <div className="sm:col-span-4">
        {error && (
          <p className="mb-2 text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add line"}
        </button>
      </div>
    </form>
  );
}
