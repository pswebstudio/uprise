"use client";

import { useState } from "react";
import { Check, Crown } from "lucide-react";

export function PricingClient() {
  const [annual, setAnnual] = useState(true);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleUpgrade = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/billing/create-subscription?plan=${annual ? "annual" : "monthly"}`);
      if (res.redirected) {
        window.location.href = res.url;
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string; subscriptionId?: string } | null;
      if (!res.ok) {
        setMessage(data?.error ?? "Unable to start checkout. Please sign in or configure Razorpay test keys.");
      } else if (data?.subscriptionId) {
        setMessage(`Subscription created (${data.subscriptionId}). Complete payment in Razorpay.`);
      }
    } catch {
      setMessage("Network error while starting checkout.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 text-slate-100">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Simple, Transparent Pricing</h1>
        <p className="mt-2 text-sm text-slate-400">
          Start free forever. Upgrade when you want unlimited holdings, XIRR, and automated SIP tracking.
        </p>

        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900 p-1 text-xs">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-full px-3 py-1.5 font-medium transition ${
              !annual ? "bg-slate-800 text-white" : "text-slate-400"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-full px-3 py-1.5 font-medium transition ${
              annual ? "bg-emerald-500 text-slate-950 font-semibold" : "text-slate-400"
            }`}
          >
            Annual · Save 27%
          </button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Starter */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-lg font-bold">Starter</h2>
          <p className="mt-1 text-xs text-slate-400">Free forever</p>
          <p className="mt-4 text-3xl font-bold">₹0</p>
          <ul className="mt-5 space-y-2.5 text-sm text-slate-300">
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Up to 5 active habits with streak tracking</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Unlimited cash-flow logging</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Up to 5 holdings (shares + mutual funds)</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Basic net-worth summary &amp; AMFI NAV sync</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> One insight per week</li>
          </ul>
        </div>

        {/* Uprise Pro */}
        <div className="rounded-2xl border border-emerald-500/50 bg-emerald-500/5 p-6">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Crown className="h-4 w-4 text-amber-400" />
              Uprise Pro
            </h2>
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
              Save 27% on Annual
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {annual ? "Billed annually (incl. applicable GST)" : "Billed monthly (incl. applicable GST)"}
          </p>
          <p className="mt-4 text-3xl font-bold">
            {annual ? "₹1,299" : "₹149"}
            <span className="text-sm font-normal text-slate-400">{annual ? "/year" : "/month"}</span>
          </p>
          <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Unlimited habits, goals &amp; custom streak freezes</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Unlimited holdings</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Recurring SIP auto-logger &amp; CSV bulk import</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> XIRR analytics &amp; full AI Weekly Review</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> All insights with history &amp; PDF/CSV reports</li>
          </ul>
          <button
            type="button"
            disabled={loading}
            onClick={handleUpgrade}
            className="mt-6 block w-full rounded-lg bg-emerald-500 py-2.5 text-center text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? "Starting Checkout..." : "Upgrade to Uprise Pro"}
          </button>
          {message && (
            <p className="mt-3 text-center text-xs text-amber-300">{message}</p>
          )}
        </div>
      </div>

      <p className="text-center text-xs text-slate-500">
        All listed prices are inclusive of applicable GST. Existing data is never deleted if you downgrade.
      </p>
    </div>
  );
}
