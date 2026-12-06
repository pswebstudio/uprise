"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Calculator, Coins, PiggyBank, TrendingUp } from "lucide-react";
import { TrendArea } from "@/components/charts";
import { Field } from "@/components/client-ui";
import { Card, Stat } from "@/components/ui";

const money = (n: number) => Math.round(n).toLocaleString("en-IN");

export function WhatIfClient({
  baseline,
}: {
  baseline: {
    monthlyIncome: number;
    monthlyExpenses: number;
    portfolioValue: number;
    emergencyFund: number;
  };
}) {
  const [initialInvestment, setInitialInvestment] = useState<number>(Math.round(baseline.portfolioValue));
  const [monthlyContribution, setMonthlyContribution] = useState<number>(
    Math.max(0, Math.round(baseline.monthlyIncome - baseline.monthlyExpenses)),
  );
  const [annualReturn, setAnnualReturn] = useState<number>(10);
  const [years, setYears] = useState<number>(10);
  const [incomeDelta, setIncomeDelta] = useState<number>(0);
  const [expenseDelta, setExpenseDelta] = useState<number>(0);
  const [monthlyEmergencySave, setMonthlyEmergencySave] = useState<number>(0);

  const effectiveMonthlyContribution = Math.max(0, monthlyContribution + incomeDelta - expenseDelta);

  const sim = useMemo(() => {
    const r = annualReturn / 100 / 12;
    const rows: {
      year: number;
      label: string;
      contributions: number;
      projected: number;
      growth: number;
      emergencyFund: number;
    }[] = [];

    let balance = Math.max(0, initialInvestment);
    let contributed = Math.max(0, initialInvestment);
    let ef = Math.max(0, baseline.emergencyFund);

    rows.push({
      year: 0,
      label: "Now",
      contributions: Math.round(contributed),
      projected: Math.round(balance),
      growth: 0,
      emergencyFund: Math.round(ef),
    });

    for (let y = 1; y <= years; y += 1) {
      for (let m = 0; m < 12; m += 1) {
        balance = balance * (1 + r) + effectiveMonthlyContribution;
        contributed += effectiveMonthlyContribution;
        ef += Math.max(0, monthlyEmergencySave);
      }
      rows.push({
        year: y,
        label: `Yr ${y}`,
        contributions: Math.round(contributed),
        projected: Math.round(balance),
        growth: Math.round(balance - contributed),
        emergencyFund: Math.round(ef),
      });
    }

    const last = rows[rows.length - 1];
    return {
      rows,
      projectedAmount: last.projected,
      totalContributions: last.contributions,
      estimatedGrowth: last.growth,
      finalEmergencyFund: last.emergencyFund,
    };
  }, [initialInvestment, effectiveMonthlyContribution, annualReturn, years, baseline.emergencyFund, monthlyEmergencySave]);

  const applyPreset = (kind: "save-more" | "cut-expenses" | "boost-income") => {
    if (kind === "save-more") {
      setMonthlyContribution((v) => v + 5000);
    } else if (kind === "cut-expenses") {
      setExpenseDelta((v) => v - 3000);
    } else {
      setIncomeDelta((v) => v + 10000);
    }
  };

  return (
    <div className="space-y-6">
      <div className="card flex items-start gap-2.5 border-warn/40 bg-warn/5 px-4 py-3 text-[12.5px]">
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-warn" />
        <p className="text-muted">
          <span className="font-medium text-fg">Hypothetical estimate only:</span> Investment returns shown below are
          hypothetical compounding scenarios, not guaranteed returns. No actual investment transactions are executed.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Projected amount"
          value={`₹${money(sim.projectedAmount)}`}
          sub={`After ${years} year${years === 1 ? "" : "s"}`}
          icon={TrendingUp}
          tone="accent"
        />
        <Stat
          label="Total contributions"
          value={`₹${money(sim.totalContributions)}`}
          sub={`₹${money(effectiveMonthlyContribution)}/mo added`}
          icon={Coins}
        />
        <Stat
          label="Estimated growth"
          value={`₹${money(sim.estimatedGrowth)}`}
          sub={`At ${annualReturn}% hypothetical/yr`}
          icon={Calculator}
          tone="accent"
        />
        <Stat
          label="Emergency fund"
          value={`₹${money(sim.finalEmergencyFund)}`}
          sub={`+₹${money(Math.max(0, monthlyEmergencySave))}/mo reserve`}
          icon={PiggyBank}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Scenario controls"
          action={
            <button
              type="button"
              className="text-[12px] text-muted hover:text-fg"
              onClick={() => {
                setInitialInvestment(Math.round(baseline.portfolioValue));
                setMonthlyContribution(Math.max(0, Math.round(baseline.monthlyIncome - baseline.monthlyExpenses)));
                setIncomeDelta(0);
                setExpenseDelta(0);
                setMonthlyEmergencySave(0);
                setAnnualReturn(10);
                setYears(10);
              }}
            >
              Reset
            </button>
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className="btn btn-ghost btn-sm text-[11.5px]" onClick={() => applyPreset("save-more")}>
                +₹5k/mo invest
              </button>
              <button type="button" className="btn btn-ghost btn-sm text-[11.5px]" onClick={() => applyPreset("cut-expenses")}>
                -₹3k/mo expense
              </button>
              <button type="button" className="btn btn-ghost btn-sm text-[11.5px]" onClick={() => applyPreset("boost-income")}>
                +₹10k/mo income
              </button>
            </div>

            <Field label={`Initial investment (₹)`} hint={`Your current portfolio: ₹${money(baseline.portfolioValue)}`}>
              <input
                type="number"
                min="0"
                step="500"
                value={initialInvestment}
                onChange={(e) => setInitialInvestment(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
            </Field>

            <Field label="Base monthly contribution (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={monthlyContribution}
                onChange={(e) => setMonthlyContribution(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Income change (₹/mo)">
                <input
                  type="number"
                  step="500"
                  value={incomeDelta}
                  onChange={(e) => setIncomeDelta(Number(e.target.value) || 0)}
                  className="input"
                />
              </Field>
              <Field label="Expense change (₹/mo)" hint="Negative = cut">
                <input
                  type="number"
                  step="500"
                  value={expenseDelta}
                  onChange={(e) => setExpenseDelta(Number(e.target.value) || 0)}
                  className="input"
                />
              </Field>
            </div>

            <Field label={`Expected annual return (${annualReturn}% hypothetical)`}>
              <input
                type="range"
                min="1"
                max="24"
                step="0.5"
                value={annualReturn}
                onChange={(e) => setAnnualReturn(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </Field>

            <Field label={`Duration (${years} year${years === 1 ? "" : "s"})`}>
              <input
                type="range"
                min="1"
                max="40"
                step="1"
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </Field>

            <Field label="Monthly emergency fund addition (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={monthlyEmergencySave}
                onChange={(e) => setMonthlyEmergencySave(Math.max(0, Number(e.target.value) || 0))}
                className="input"
              />
            </Field>
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Projected growth vs contributions (hypothetical)">
            <TrendArea
              data={sim.rows}
              series={[
                { key: "projected", name: "Projected value" },
                { key: "contributions", name: "Total contributions" },
              ]}
              height={260}
            />
          </Card>

          <Card title="Year-by-year projection">
            <div className="max-h-80 overflow-auto">
              <table className="w-full min-w-[480px] text-left text-[12.5px]">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
                    <th className="pb-2 font-medium">Year</th>
                    <th className="pb-2 text-right font-medium">Contributions</th>
                    <th className="pb-2 text-right font-medium">Est. Growth</th>
                    <th className="pb-2 text-right font-medium">Projected Value</th>
                    <th className="pb-2 text-right font-medium">Emergency Fund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sim.rows.map((r) => (
                    <tr key={r.year}>
                      <td className="py-2 font-medium">{r.label}</td>
                      <td className="py-2 text-right tabular-nums text-muted">₹{money(r.contributions)}</td>
                      <td className="py-2 text-right tabular-nums text-accent">+₹{money(r.growth)}</td>
                      <td className="py-2 text-right font-semibold tabular-nums">₹{money(r.projected)}</td>
                      <td className="py-2 text-right tabular-nums text-muted">₹{money(r.emergencyFund)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
