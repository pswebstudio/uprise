"use client";

import { useState } from "react";
import { saveScoreWeights } from "@/actions/settings";
import { Submit, useRun } from "@/components/client-ui";

type Part = { key: string; label: string; help: string; weight: number; value: number | null };

export function ScoreConfig({ parts }: { parts: Part[] }) {
  const { run, pending } = useRun();
  const [w, setW] = useState(Object.fromEntries(parts.map((p) => [p.key, p.weight])));
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveScoreWeights(w), "Score weights updated");
      }}
    >
      {parts.map((p) => (
        <div key={p.key}>
          <div className="flex items-center justify-between text-[13px]">
            <label htmlFor={`w-${p.key}`} className="font-medium">
              {p.label}
            </label>
            <span className="tabular-nums text-muted">
              {p.value === null ? "no data yet" : `${p.value}%`} · weight {total ? Math.round((w[p.key] / total) * 100) : 0}%
            </span>
          </div>
          <input id={`w-${p.key}`} type="range" min={0} max={100} step={5} value={w[p.key]} onChange={(e) => setW((s) => ({ ...s, [p.key]: Number(e.target.value) }))} className="mt-1 w-full accent-[var(--accent)]" />
          <p className="text-[11.5px] text-muted">{p.help}</p>
        </div>
      ))}
      <p className="rounded-lg bg-surface2 p-3 text-[12px] text-muted">The score is a weighted average over a rolling 14-day window. Components with no data are skipped rather than counted as zero, and resisted urges never lower your score.</p>
      <div className="flex justify-end">
        <Submit pending={pending}>Save weights</Submit>
      </div>
    </form>
  );
}
