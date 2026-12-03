"use client";

import { useRef } from "react";
import type { ChangeEvent } from "react";
import { Download, FileUp, RefreshCw } from "lucide-react";
import { importHoldingsCsv, refreshMarketPrices } from "@/actions/investments";
import { useRun, useToast } from "@/components/client-ui";

export function InvestmentTools({
  marketDataEnabled,
  lastUpdatedAt,
}: {
  marketDataEnabled: boolean;
  lastUpdatedAt: string | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { run, pending } = useRun();
  const toast = useToast();

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".csv")) {
      toast("error", "Please choose a CSV file.");
      input.value = "";
      return;
    }
    if (file.size > 1_000_000) {
      toast("error", "CSV files must be smaller than 1 MB.");
      input.value = "";
      return;
    }

    try {
      const csv = await file.text();
      run(
        () => importHoldingsCsv(csv),
        undefined,
        (result) => toast("success", "Imported " + (result?.imported ?? 0) + " holdings. Skipped " + (result?.skipped ?? 0) + " existing or duplicate rows."),
      );
    } catch {
      toast("error", "Could not read this CSV file.");
    } finally {
      input.value = "";
    }
  }

  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold">Portfolio tools</p>
        <p className="mt-1 text-[12px] text-muted">
          Import broker-exported holdings or refresh market quotes.
          {lastUpdatedAt ? " Last quote update: " + new Date(lastUpdatedAt).toLocaleString("en-IN") + "." : " No market quotes have been fetched yet."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFileChange} aria-label="Choose holdings CSV file" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => inputRef.current?.click()} disabled={pending}>
          <FileUp size={14} /> Import CSV
        </button>
        <a className="btn btn-ghost btn-sm" href="/templates/uprise-holdings-template.csv" download>
          <Download size={14} /> CSV template
        </a>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={pending || !marketDataEnabled}
          title={marketDataEnabled ? "Fetch prices for your holdings" : "Configure INDIANAPI_API_KEY on the server first"}
          onClick={() => run(
            () => refreshMarketPrices(),
            undefined,
            (result) => toast((result?.failed ?? 0) === 0 ? "success" : "error", (result?.updated ?? 0) + " prices updated; " + (result?.failed ?? 0) + " unavailable."),
          )}
        >
          <RefreshCw size={14} className={pending ? "animate-spin" : ""} /> Refresh prices
        </button>
      </div>
      {!marketDataEnabled && (
        <p className="text-[11.5px] text-muted sm:basis-full">
          Automatic prices need an IndianAPI key configured as INDIANAPI_API_KEY in your hosting environment. See INVESTMENTS_DATA_SETUP.md.
        </p>
      )}
    </div>
  );
}
