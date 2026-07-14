"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  approveCustomerRequestWithOptionalCharge,
  updateCustomerRequest,
} from "@/app/actions/requests";

type Props = {
  requestId: string;
  journeyId: string;
  requestType: string;
  status: "pending" | "approved" | "rejected";
};

export function RequestActions({ requestId, journeyId, requestType, status }: Props) {
  const router = useRouter();
  const [notes, setNotes] = useState("");
  const [addCharge, setAddCharge] = useState(requestType === "extra_trip");
  const [chargeDesc, setChargeDesc] = useState("");
  const [chargeAmount, setChargeAmount] = useState("");
  const [chargeCurrency, setChargeCurrency] = useState("GBP");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (status !== "pending") {
    return null;
  }

  function reject() {
    setError(null);
    startTransition(async () => {
      const res = await updateCustomerRequest({
        id: requestId,
        status: "rejected",
        adminNotes: notes || null,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      router.push("/requests");
      router.refresh();
    });
  }

  function approve() {
    setError(null);
    startTransition(async () => {
      const res = await approveCustomerRequestWithOptionalCharge({
        requestId,
        adminNotes: notes || null,
        addCharge: addCharge && chargeDesc.trim() !== "" && chargeAmount.trim() !== "",
        chargeDescription: chargeDesc || undefined,
        chargeAmount: chargeAmount ? Number(chargeAmount) : undefined,
        chargeCurrency,
      });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      router.push("/requests");
      router.refresh();
    });
  }

  return (
    <div className="mt-6 space-y-4 border-t border-slate-100 pt-6">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Internal notes</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          placeholder="Visible in admin; customer sees status only (not notes in app MVP)."
        />
      </div>

      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={addCharge}
          onChange={(e) => setAddCharge(e.target.checked)}
          className="rounded border-slate-300"
        />
        Add charge line on approval (e.g. quoted extra trip)
      </label>

      {addCharge && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600">Description</label>
            <input
              value={chargeDesc}
              onChange={(e) => setChargeDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="e.g. Extra airport transfer 15 May"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Amount</label>
            <input
              value={chargeAmount}
              onChange={(e) => setChargeAmount(e.target.value)}
              type="number"
              min={0}
              step={0.01}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Currency</label>
            <select
              value={chargeCurrency}
              onChange={(e) => setChargeCurrency(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="GBP">GBP</option>
              <option value="SAR">SAR</option>
              <option value="USD">USD</option>
            </select>
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={approve}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={reject}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          Reject
        </button>
        <a
          href={`/journeys/${journeyId}`}
          className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-medium text-brand-600 hover:underline"
        >
          Open journey
        </a>
      </div>
    </div>
  );
}
