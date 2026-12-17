"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Compass, Sparkles, Target, TrendingUp } from "lucide-react";
import { Lines } from "@/components/charts";
import { Field } from "@/components/client-ui";
import { Card, Progress, Stat } from "@/components/ui";

const HORIZONS = [1, 3, 5, 10] as const;
const money = (n: number) => Math.round(n).toLocaleString("en-IN");

function projectCompound(initial: number, monthly: number, annualPct: number, years: number) {
  const r = annualPct / 100 / 12;
  let bal = initial;
  for (let m = 0; m < years * 12; m += 1) {
    bal = bal * (1 + r) + monthly;
  }
  return Math.round(bal);
}

export function FutureSelfClient({
  baseline,
}: {
  baseline: {
    currentSavings: number;
    portfolioValue: number;
    monthlySavings: number;
    habitConsistencyPct: number | null;
    activeGoalsCount: number;
    avgGoalProgress: number;
    visionOneYear: string;
    visionThreeYears: string;
    visionFiveYears: string;
  };
}) {
  const [horizon, setHorizon] = useState<(typeof HORIZONS)[number]>(5);
  const [monthlySavings, setMonthlySavings] = useState<number>(Math.max(0, Math.round(baseline.monthlySavings)));
  const [monthlyInvest, setMonthlyInvest] = useState<number>(0);
  const [habitTargetPct, setHabitTargetPct] = useState<number>(baseline.habitConsistencyPct ?? 75);

  const currentNetWorth = Math.round(baseline.currentSavings + baseline.portfolioValue);
  const totalMonthly = Math.max(0, monthlySavings + monthlyInvest);

  const scenarios = useMemo(() => {
    const conservativeRate = 6;
    const expectedRate = 10;
    const bestRate = 14;

    const chart: { label: string; conservative: number; expected: number; best: number }[] = [];
    for (let y = 0; y <= horizon; y += 1) {
      chart.push({
        label: y === 0 ? "Now" : `Yr ${y}`,
        conservative: projectCompound(currentNetWorth, totalMonthly * 0.85, conservativeRate, y),
        expected: projectCompound(currentNetWorth, totalMonthly, expectedRate, y),
        best: projectCompound(currentNetWorth, totalMonthly * 1.15, bestRate, y),
      });
    }

    const last = chart[chart.length - 1];
    const baseHabit = baseline.habitConsistencyPct ?? 50;
    const annualHabitActions = Math.round((habitTargetPct / 100) * 365);
    const projectedHabitScore = {
      conservative: Math.max(20, Math.min(100, Math.round(baseHabit * 0.9))),
      expected: Math.max(20, Math.min(100, Math.round((baseHabit + habitTargetPct) / 2))),
      best: Math.max(20, Math.min(100, Math.round(Math.min(100, habitTargetPct + 8)))),
    };

    return {
      chart,
      conservative: last.conservative,
      expected: last.expected,
      best: last.best,
      annualHabitActions,
      projectedHabitScore,
    };
  }, [horizon, currentNetWorth, totalMonthly, baseline.habitConsistencyPct, habitTargetPct]);

  const actions = [
    totalMonthly === 0
      ? "Set a positive monthly savings or investment contribution above ₹0 to unlock compounding."
      : `Adding ₹2,500/mo more would raise your ${horizon}-year expected projection to ₹${money(
          projectCompound(currentNetWorth, totalMonthly + 2500, 10, horizon),
        )}.`,
    baseline.habitConsistencyPct !== null && baseline.habitConsistencyPct < 75
      ? `Lifting 30-day habit consistency from ${baseline.habitConsistencyPct}% to 80% adds ~${Math.round(
          ((80 - baseline.habitConsistencyPct) / 100) * 365,
        )} completed habit days per year.`
      : "Maintain your current habit streak while focusing on your highest-leverage goal.",
    baseline.activeGoalsCount > 0
      ? `You have ${baseline.activeGoalsCount} active goal(s) averaging ${baseline.avgGoalProgress}% progress, completing one this quarter compounds momentum.`
      : "Create 1–2 concrete goals in Goals & Future Vision to anchor your 1–5 year direction.",
  ];

  const visionText =
    horizon === 1
      ? baseline.visionOneYear
      : horizon <= 3
        ? baseline.visionThreeYears
        : baseline.visionFiveYears;

  return (
    <div className="space-y-6">
      <div className="card flex items-start gap-2.5 border-warn/40 bg-warn/5 px-4 py-3 text-[12.5px]">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warn" />
        <p className="text-muted">
          <span className="font-medium text-fg">Assumptions &amp; estimates:</span> Financial scenarios use fixed
          hypothetical annual returns (Conservative 6%, Expected 10%, Best-case 14%) and are not guaranteed. Personal
          growth projections are speculative estimates derived from your measurable 30-day habit trend.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[9px] border border-line bg-bg p-0.5">
          {HORIZONS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => setHorizon(h)}
              className={`rounded-[7px] px-3 py-1.5 text-[12.5px] font-medium transition ${
                horizon === h ? "bg-surface2 text-fg shadow-sm" : "text-muted hover:text-fg"
              }`}
            >
              {h} {h === 1 ? "Year" : "Years"}
            </button>
          ))}
        </div>
        <span className="text-[12px] text-muted">
          Current position: ₹{money(currentNetWorth)} · 30d habit consistency:{" "}
          {baseline.habitConsistencyPct !== null ? `${baseline.habitConsistencyPct}%` : "No recent data"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Current position" value={`₹${money(currentNetWorth)}`} sub="Savings + investments" icon={Compass} />
        <Stat label={`Conservative (${horizon}y)`} value={`₹${money(scenarios.conservative)}`} sub="6% return · 0.85x savings" icon={TrendingUp} />
        <Stat label={`Expected (${horizon}y)`} value={`₹${money(scenarios.expected)}`} sub="10% return · current pace" icon={Sparkles} tone="accent" />
        <Stat label={`Best-case (${horizon}y)`} value={`₹${money(scenarios.best)}`} sub="14% return · 1.15x savings" icon={Target} tone="accent" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Projection levers">
          <div className="space-y-4">
            <Field label="Monthly savings (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={monthlySavings}
                onChange={(e) => setMonthlySavings(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
            </Field>
            <Field label="Extra monthly investment (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={monthlyInvest}
                onChange={(e) => setMonthlyInvest(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
            </Field>
            <Field label={`Target habit consistency (${habitTargetPct}%)`} hint="Speculative personal growth target">
              <input
                type="range"
                min="20"
                max="100"
                step="5"
                value={habitTargetPct}
                onChange={(e) => setHabitTargetPct(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </Field>

            <div className="space-y-2 border-t border-line pt-3 text-[12.5px]">
              <p className="font-medium">Personal consistency projection ({horizon}y)</p>
              <div className="flex justify-between text-muted">
                <span>Conservative / Expected / Best</span>
                <span className="font-medium text-fg tabular-nums">
                  {scenarios.projectedHabitScore.conservative}% / {scenarios.projectedHabitScore.expected}% /{" "}
                  {scenarios.projectedHabitScore.best}%
                </span>
              </div>
              <Progress value={scenarios.projectedHabitScore.expected} />
              <p className="text-[11.5px] text-muted">
                ~{scenarios.annualHabitActions.toLocaleString()} consistent days/year at {habitTargetPct}%
              </p>
            </div>
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title={`${horizon}-Year wealth scenarios (hypothetical)`}>
            <Lines
              data={scenarios.chart}
              series={[
                { key: "best", name: "Best-case (14%)" },
                { key: "expected", name: "Expected (10%)" },
                { key: "conservative", name: "Conservative (6%)" },
              ]}
              height={240}
            />
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Actions to improve outcome">
              <ul className="space-y-2 text-[13px]">
                {actions.map((a) => (
                  <li key={a} className="rounded-lg bg-surface2/50 px-3 py-2">
                    {a}
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="Your recorded future vision">
              {visionText ? (
                <p className="text-[13px] leading-relaxed text-muted">{visionText}</p>
              ) : (
                <p className="text-[13px] text-muted">
                  You haven&apos;t written a {horizon <= 1 ? "1-year" : horizon <= 3 ? "3-year" : "5-year"} vision yet.
                  Add one in Goals &amp; Future Vision to connect numbers with direction.
                </p>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
