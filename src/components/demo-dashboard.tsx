"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Circle, Lock, TrendingUp, Wallet, Sparkles } from "lucide-react";
import { DemoBanner } from "@/components/demo-banner";
import { loadDemoState } from "@/lib/demo-storage";
import type { DemoDataset } from "@/lib/demo-data";

// loadDemoState reads localStorage, so it can only run on the client. Memoize the
// snapshot (getSnapshot must return a stable reference) and read it via
// useSyncExternalStore with a null server snapshot instead of an effect.
let cachedDemo: DemoDataset | null = null;
function getDemoSnapshot(): DemoDataset {
  cachedDemo ??= loadDemoState();
  return cachedDemo;
}
const subscribeDemo = () => () => {};
const getServerDemoSnapshot = (): DemoDataset | null => null;

export function DemoDashboard() {
  const data = useSyncExternalStore<DemoDataset | null>(subscribeDemo, getDemoSnapshot, getServerDemoSnapshot);
  const [blockedMsg, setBlockedMsg] = useState<string | null>(null);

  const blockMutation = () => {
    setBlockedMsg("Create a free account to save your progress.");
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <DemoBanner />
        <div className="mx-auto max-w-5xl p-6 text-sm text-slate-400">Loading demo workspace...</div>
      </div>
    );
  }

  const today = data.generatedForDate;
  const todayCashFlow = data.cashFlow.filter((c) => c.date === today);
  const totalInvested = data.holdings.reduce((acc, h) => acc + h.invested, 0);
  const totalCurrent = data.holdings.reduce((acc, h) => acc + h.currentValue, 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <DemoBanner />

      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-emerald-400">Today&apos;s Check-In (Demo)</p>
            <h1 className="text-2xl font-bold">Your Money. Your Progress. Your Uprise.</h1>
          </div>
          <Link
            href="/login"
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            Sign In
          </Link>
        </div>

        {blockedMsg && (
          <div className="flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
            <span className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-400" />
              {blockedMsg}
            </span>
            <Link href="/signup?from=demo" className="font-semibold text-amber-300 underline">
              Sign Up Free
            </Link>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {/* Habits */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Daily Habits</h2>
              <span className="text-xs text-slate-400">30-day sample</span>
            </div>
            <div className="space-y-2.5">
              {data.habits.map((h) => {
                const doneToday = h.completedDates.includes(today);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={blockMutation}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2.5 text-left transition hover:border-slate-700"
                  >
                    <span className="flex items-center gap-2.5 text-sm">
                      {doneToday ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-500" />
                      )}
                      {h.name}
                    </span>
                    <span className="text-xs text-amber-400">{h.streak}d streak</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Today's Cash Flow */}
          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <Wallet className="h-4 w-4 text-emerald-400" />
                Today&apos;s Cash Flow
              </h2>
              <button
                type="button"
                onClick={blockMutation}
                className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                + Log Entry
              </button>
            </div>
            {todayCashFlow.length === 0 ? (
              <p className="text-sm text-slate-400">No entries logged today.</p>
            ) : (
              <div className="space-y-2">
                {todayCashFlow.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">{entry.category}</p>
                      <p className="text-xs text-slate-400">
                        {entry.note} · {entry.mode}
                      </p>
                    </div>
                    <span className={entry.type === "income" ? "text-emerald-400" : "text-rose-400"}>
                      {entry.type === "income" ? "+" : "-"}₹{entry.amount.toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Insight Slot */}
        <section className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-4 w-4" />
            Habit-to-Spend Pattern (Sample)
          </div>
          <p className="text-sm text-slate-200">
            On days you completed Morning Workout, you spent about ₹280 on food and shopping vs ₹400 on other days (30% less).
          </p>
        </section>

        {/* Sample Portfolio */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              Portfolio Overview
            </h2>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
              Sample data · ~₹{(totalCurrent / 100000).toFixed(2)}L
            </span>
          </div>
          <p className="mb-3 text-xs text-slate-400">
            Invested: ₹{totalInvested.toLocaleString("en-IN")} · Current Value: ₹{totalCurrent.toLocaleString("en-IN")} · Monthly SIP Target: ₹{data.monthlySipTarget.toLocaleString("en-IN")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {data.holdings.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-medium">{h.name}</p>
                  <p className="text-xs text-slate-400">
                    {h.kind === "mutual_fund" ? "Mutual Fund" : "Share"} · {h.label}
                  </p>
                </div>
                <span className="font-semibold text-emerald-400">
                  ₹{h.currentValue.toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
