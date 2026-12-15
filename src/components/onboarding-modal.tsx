"use client";

import { useState } from "react";
import { Check, Sparkles, X } from "lucide-react";
import { completeOnboardingAction } from "@/actions/onboarding";

const PRESET_HABITS = [
  "No Impulse Spending",
  "30 Min Skill Building",
  "Morning Workout",
];

export function OnboardingModal({ onComplete }: { onComplete?: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>(["Morning Workout"]);
  const [customHabit, setCustomHabit] = useState("");
  const [sipTarget, setSipTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleHabit = (name: string) => {
    setSelected((prev) => {
      if (prev.includes(name)) return prev.filter((h) => h !== name);
      if (prev.length >= 3) return prev;
      return [...prev, name];
    });
  };

  const addCustom = () => {
    const trimmed = customHabit.trim();
    if (!trimmed || selected.includes(trimmed) || selected.length >= 3) return;
    setSelected((prev) => [...prev, trimmed]);
    setCustomHabit("");
  };

  const handleFinish = async (skipTarget: boolean) => {
    setSaving(true);
    setError(null);
    const targetNum = !skipTarget && sipTarget ? Number(sipTarget) : null;
    const res = await completeOnboardingAction({
      habits: selected,
      monthlySipTarget: targetNum && Number.isFinite(targetNum) ? targetNum : null,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onComplete?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
            60-Second Setup · Step {step} of 2
          </span>
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">Pick 1–3 daily habits</h2>
              <p className="text-xs text-slate-400">Start small. You can always adjust these later.</p>
            </div>

            <div className="space-y-2">
              {PRESET_HABITS.map((h) => {
                const active = selected.includes(h);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => toggleHabit(h)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-sm transition ${
                      active
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-200"
                        : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <span>{h}</span>
                    {active && <Check className="h-4 w-4 text-emerald-400" />}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={customHabit}
                onChange={(e) => setCustomHabit(e.target.value)}
                placeholder="Add custom habit..."
                className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={addCustom}
                className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-800"
              >
                Add
              </button>
            </div>

            {selected.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selected.map((h) => (
                  <span
                    key={h}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200"
                  >
                    {h}
                    <button type="button" onClick={() => toggleHabit(h)} aria-label={`Remove ${h}`}>
                      <X className="h-3 w-3 text-slate-400 hover:text-slate-200" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={selected.length === 0}
              onClick={() => setStep(2)}
              className="w-full rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">Monthly savings / SIP target</h2>
              <p className="text-xs text-slate-400">Optional target in ₹ to track your consistency.</p>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-2.5 text-sm text-slate-400">₹</span>
              <input
                type="number"
                min={0}
                value={sipTarget}
                onChange={(e) => setSipTarget(e.target.value)}
                placeholder="10000"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-7 pr-3 text-sm text-slate-100"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(true)}
                className="flex-1 rounded-lg border border-slate-700 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Skip for now
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleFinish(false)}
                className="flex-1 rounded-lg bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Finish Setup"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
