"use client";

import Link from "next/link";
import { Crown, X } from "lucide-react";

export function UpgradeModal({
  open,
  reason,
  onClose,
}: {
  open: boolean;
  reason?: string;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-400">
            <Crown className="h-4 w-4" />
            Uprise Pro Feature
          </span>
          <button type="button" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4 text-slate-400 hover:text-slate-200" />
          </button>
        </div>
        <h2 className="text-lg font-bold">Unlock Unlimited Discipline &amp; Analytics</h2>
        <p className="mt-2 text-sm text-slate-300">
          {reason ?? "Upgrade to Uprise Pro to unlock CSV bulk import, XIRR analytics, recurring SIP auto-logger, full AI weekly review, and unlimited holdings & habits."}
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-700 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
          >
            Not now
          </button>
          <Link
            href="/pricing"
            className="flex-1 rounded-lg bg-emerald-500 py-2 text-center text-sm font-semibold text-slate-950 hover:bg-emerald-400"
          >
            View Plans (₹149/mo)
          </Link>
        </div>
      </div>
    </div>
  );
}
