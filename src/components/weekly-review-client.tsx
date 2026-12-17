"use client";

import { useState } from "react";
import { BookOpen, CheckCircle2, Circle, RefreshCw, Save, Sparkles, Timer, TrendingUp, Wallet } from "lucide-react";
import { generateWeeklyReview, saveReviewInsights, toggleReviewPriority } from "@/actions/weekly-review";
import { Submit, useRun } from "@/components/client-ui";
import { Card, Delta, EmptyState, Stat } from "@/components/ui";
import { fmtDate, fmtMinutes } from "@/lib/dates";
import type { WeeklyPriority, WeeklySummaryData } from "@/lib/weekly-review";

type StoredReview = {
  id: string;
  weekStart: string;
  weekEnd: string;
  summary: WeeklySummaryData;
  savedInsights: string | null;
  priorities: WeeklyPriority[];
};

const money = (n: number) => Math.round(n).toLocaleString("en-IN");

export function WeeklyReviewClient({
  reviews,
  currentWeekStart,
  lastWeekStart,
}: {
  reviews: StoredReview[];
  currentWeekStart: string;
  lastWeekStart: string;
}) {
  const { run, pending } = useRun();
  const [selectedId, setSelectedId] = useState<string>(reviews[0]?.id ?? "");
  const active = reviews.find((r) => r.id === selectedId) ?? reviews[0] ?? null;
  const activeIndex = active ? reviews.findIndex((r) => r.id === active.id) : -1;
  const prev = activeIndex >= 0 ? reviews[activeIndex + 1] ?? null : null;

  const [insightsDraft, setInsightsDraft] = useState<string>(active?.savedInsights ?? "");

  const selectReview = (r: StoredReview) => {
    setSelectedId(r.id);
    setInsightsDraft(r.savedInsights ?? "");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {reviews.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => selectReview(r)}
              className={`rounded-[9px] border px-3 py-1.5 text-[12.5px] font-medium transition ${
                active?.id === r.id
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-line bg-surface text-muted hover:text-fg"
              }`}
            >
              {fmtDate(r.weekStart)} – {fmtDate(r.weekEnd)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pending}
            className="btn btn-ghost btn-sm"
            onClick={() =>
              run(() => generateWeeklyReview(lastWeekStart), "Previous week report updated", (res) => {
                if (res?.id) setSelectedId(res.id);
              })
            }
          >
            <RefreshCw size={13} className={pending ? "animate-spin" : ""} /> Generate last week
          </button>
          <button
            type="button"
            disabled={pending}
            className="btn btn-primary btn-sm"
            onClick={() =>
              run(() => generateWeeklyReview(currentWeekStart), "This week report updated", (res) => {
                if (res?.id) setSelectedId(res.id);
              })
            }
          >
            <Sparkles size={13} /> Refresh this week
          </button>
        </div>
      </div>

      {!active ? (
        <EmptyState
          icon={Sparkles}
          title="No weekly review generated yet"
          text="Generate your first weekly life review from your real habits, routines, tasks, journal, and cash flow."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => run(() => generateWeeklyReview(currentWeekStart), "Weekly review generated")}
            >
              Generate this week&apos;s review
            </button>
          }
        />
      ) : (
        <>
          {active.summary.hasIncompleteData && (
            <div className="card border-warn/40 bg-warn/5 px-4 py-2.5 text-[12.5px] text-muted">
              Some categories have incomplete records for this week (e.g. habits, cash flow, or journal). Metrics below reflect only recorded data.
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat
              label="Habit completion"
              value={active.summary.habitPct !== null ? `${active.summary.habitPct}%` : "N/A"}
              sub={
                prev && active.summary.habitPct !== null && prev.summary.habitPct !== null ? (
                  <Delta current={active.summary.habitPct} previous={prev.summary.habitPct} suffix="%" />
                ) : (
                  `${active.summary.habitsCompleted}/${active.summary.habitsDue} done`
                )
              }
              icon={TrendingUp}
              tone="accent"
            />
            <Stat
              label="Tasks completed"
              value={active.summary.tasksCompleted}
              sub={
                prev ? (
                  <Delta current={active.summary.tasksCompleted} previous={prev.summary.tasksCompleted} />
                ) : (
                  `${active.summary.tasksPending} pending`
                )
              }
              icon={CheckCircle2}
            />
            <Stat
              label="Focus time"
              value={fmtMinutes(active.summary.focusMinutes)}
              sub={`${active.summary.focusSessions} sessions`}
              icon={Timer}
            />
            <Stat
              label="Weekly savings"
              value={`₹${money(active.summary.weeklySavings)}`}
              sub={`+₹${money(active.summary.weeklyIncome)} in · -₹${money(active.summary.weeklyExpenses)} out`}
              icon={Wallet}
              tone={active.summary.weeklySavings >= 0 ? "accent" : "danger"}
            />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Personal Growth">
              <ul className="space-y-2 text-[13px]">
                <li className="flex justify-between">
                  <span className="text-muted">Habits completed</span>
                  <span className="font-medium tabular-nums">
                    {active.summary.habitsCompleted}/{active.summary.habitsDue}
                    {active.summary.habitPct !== null ? ` (${active.summary.habitPct}%)` : ""}
                  </span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Routine consistency</span>
                  <span className="font-medium tabular-nums">
                    {active.summary.routineDone}/{active.summary.routinePlanned}
                    {active.summary.routinePct !== null ? ` (${active.summary.routinePct}%)` : ""}
                  </span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Active goals progress</span>
                  <span className="font-medium tabular-nums">
                    {active.summary.avgGoalProgress}% across {active.summary.activeGoals} goal(s)
                  </span>
                </li>
              </ul>
            </Card>

            <Card title="Financial Overview">
              <ul className="space-y-2 text-[13px]">
                <li className="flex justify-between">
                  <span className="text-muted">Weekly income</span>
                  <span className="font-medium text-accent tabular-nums">+₹{money(active.summary.weeklyIncome)}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Weekly expenses</span>
                  <span className="font-medium text-warn tabular-nums">-₹{money(active.summary.weeklyExpenses)}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Weekly savings</span>
                  <span className="font-medium tabular-nums">₹{money(active.summary.weeklySavings)}</span>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted">Investment contributions</span>
                  <span className="font-medium tabular-nums">₹{money(active.summary.investmentContributions)}</span>
                </li>
              </ul>
            </Card>

            <Card title="Personal Reflection">
              <div className="space-y-3 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <BookOpen size={14} /> Journal entries
                  </span>
                  <span className="font-medium tabular-nums">{active.summary.journalEntries}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Goal milestones reached</span>
                  <span className="font-medium tabular-nums">{active.summary.milestonesReached}</span>
                </div>
                {active.summary.highlights.length > 0 && (
                  <div className="border-t border-line pt-2.5">
                    <p className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-muted">Highlights</p>
                    <ul className="space-y-1 text-[12.5px] text-muted">
                      {active.summary.highlights.map((h) => (
                        <li key={h}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Next Week · Suggested Priorities">
              <div className="space-y-2">
                {active.priorities.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => toggleReviewPriority({ reviewId: active.id, priorityId: p.id }))}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-line/70 px-3 py-2 text-left text-[13px] transition hover:bg-surface2/50"
                  >
                    <span className="flex items-center gap-2">
                      {p.completed ? (
                        <CheckCircle2 size={15} className="shrink-0 text-accent" />
                      ) : (
                        <Circle size={15} className="shrink-0 text-muted" />
                      )}
                      <span className={p.completed ? "line-through text-muted" : ""}>{p.title}</span>
                    </span>
                    <span className="chip chip-muted">{p.source}</span>
                  </button>
                ))}
              </div>
            </Card>
          </div>

          <Card title="Save important insights">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(() => saveReviewInsights({ reviewId: active.id, savedInsights: insightsDraft }), "Insights saved");
              }}
            >
              <textarea
                rows={3}
                value={insightsDraft}
                onChange={(e) => setInsightsDraft(e.target.value)}
                placeholder="Write key takeaways from this week to remember next week..."
                className="input"
              />
              <div className="flex justify-end">
                <Submit pending={pending}>
                  <Save size={13} /> Save insights
                </Submit>
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
