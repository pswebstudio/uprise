"use client";

import { useState } from "react";
import { EyeOff, Lightbulb, RotateCcw, Sparkles } from "lucide-react";
import { dismissInsight, restoreInsights } from "@/actions/patterns";
import { useRun } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
import type { DetectedPattern, PatternCategory } from "@/lib/patterns";

const CATEGORIES: ("All" | PatternCategory)[] = ["All", "Productivity", "Habits", "Routine", "Spending", "Goals"];

export function PatternsClient({
  patterns,
  dismissedCount,
}: {
  patterns: DetectedPattern[];
  dismissedCount: number;
}) {
  const { run, pending } = useRun();
  const [cat, setCat] = useState<"All" | PatternCategory>("All");

  const visible = patterns.filter((p) => cat === "All" || p.category === cat);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Active insights" value={patterns.length} sub="Backed by historical data" icon={Lightbulb} tone="accent" />
        <Stat label="Categories covered" value={new Set(patterns.map((p) => p.category)).size} sub="Habits, routines, tasks, cash flow" icon={Sparkles} />
        <Stat label="Dismissed" value={dismissedCount} sub="Hidden from view" icon={EyeOff} />
      </div>

      <Card
        title="Detected patterns"
        action={
          dismissedCount > 0 ? (
            <button
              type="button"
              disabled={pending}
              className="btn btn-ghost btn-sm"
              onClick={() => run(() => restoreInsights(), "Dismissed insights restored")}
            >
              <RotateCcw size={13} /> Restore dismissed ({dismissedCount})
            </button>
          ) : null
        }
      >
        <div className="mb-5 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`rounded-[8px] px-2.5 py-1 text-[12px] font-medium transition ${
                cat === c ? "bg-accent-soft text-accent" : "bg-surface2 text-muted hover:text-fg"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={Lightbulb}
            title="Not enough historical patterns yet"
            text="Keep logging habits, routines, tasks, and cash flow. Insights only appear when backed by real multi-day evidence."
          />
        ) : (
          <div className="space-y-4">
            {visible.map((p) => (
              <div key={p.key} className="rounded-xl border border-line bg-bg/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className={`chip ${p.tone === "warn" ? "text-warn" : p.tone === "info" ? "text-info" : "text-accent"}`}>
                      {p.category}
                    </span>
                    <h3 className="mt-1.5 text-[14.5px] font-semibold">{p.title}</h3>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    className="btn btn-ghost btn-sm text-muted hover:text-fg"
                    onClick={() => run(() => dismissInsight(p.key), "Insight dismissed")}
                  >
                    <EyeOff size={13} /> Dismiss
                  </button>
                </div>
                <p className="mt-1.5 text-[13px]">{p.summary}</p>
                <div className="mt-3 grid gap-2 border-t border-line/70 pt-2.5 text-[12px] md:grid-cols-2">
                  <div>
                    <span className="font-semibold text-muted">Evidence: </span>
                    <span className="text-muted">{p.evidence}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-accent">Recommendation: </span>
                    <span>{p.recommendation}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
