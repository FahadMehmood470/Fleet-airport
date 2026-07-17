"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  approveCustomerRequestWithOptionalCharge,
  updateCustomerRequest,
} from "@/app/actions/requests";
import { swalConfirm, swalError, swalSuccess } from "@/lib/swal";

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
  const [pending, startTransition] = useTransition();

  if (status !== "pending") {
    return null;
  }

  function reject() {
    startTransition(async () => {
      const ok = await swalConfirm({
        title: "Reject this request?",
        text: "The customer will see this request as rejected.",
        confirmText: "Reject",
        danger: true,
      });
      if (!ok) return;

      const res = await updateCustomerRequest({
        id: requestId,
        status: "rejected",
        adminNotes: notes || null,
      });
      if ("error" in res && res.error) {
        await swalError("Reject failed", res.error);
        return;
      }
      await swalSuccess("Rejected", "Request marked as rejected.");
      router.push("/requests");
      router.refresh();
    });
  }

  function approve() {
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
        await swalError("Approve failed", res.error);
        return;
      }
      await swalSuccess("Approved", "You can fulfill this on the journey page next.");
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
          className="fleet-input"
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
              className="fleet-input"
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
              className="fleet-input"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Currency</label>
            <select
              value={chargeCurrency}
              onChange={(e) => setChargeCurrency(e.target.value)}
              className="fleet-input"
            >
              <option value="GBP">GBP</option>
              <option value="SAR">SAR</option>
              <option value="USD">USD</option>
            </select>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={approve}
          className="fleet-btn-primary"
        >
          Approve
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={reject}
          className="fleet-btn-secondary"
        >
          Reject
        </button>
        <a
          href={`/journeys/${journeyId}`}
          className="inline-flex items-center rounded-xl px-4 py-2.5 text-sm font-semibold text-brand-600 hover:underline"
        >
          Open journey
        </a>
      </div>
    </div>
  );
}
