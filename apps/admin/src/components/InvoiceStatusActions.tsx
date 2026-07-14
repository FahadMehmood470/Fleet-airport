"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setJourneyInvoiceStatus } from "@/app/actions/billing";
import type { Database } from "@fleet/shared";

type Invoice = Database["public"]["Enums"]["invoice_status"];

type Props = {
  journeyId: string;
  invoiceStatus: Invoice;
};

export function InvoiceStatusActions({ journeyId, invoiceStatus }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function go(next: Invoice) {
    setError(null);
    startTransition(async () => {
      const res = await setJourneyInvoiceStatus({ journeyId, invoiceStatus: next });
      if ("error" in res && res.error) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {invoiceStatus === "draft" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => go("finalized")}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60"
        >
          Finalize charges
        </button>
      )}
      {invoiceStatus === "finalized" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => go("invoiced")}
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100 disabled:opacity-60"
        >
          Mark invoiced (sent to accounting)
        </button>
      )}
      {invoiceStatus === "invoiced" && (
        <span className="text-sm text-emerald-700">Invoice recorded externally.</span>
      )}
      {error && (
        <span className="text-sm text-red-600" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
