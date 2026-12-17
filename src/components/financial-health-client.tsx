"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Info, Landmark, PiggyBank, ShieldCheck, SlidersHorizontal, TrendingUp } from "lucide-react";
import { saveFinancialProfile } from "@/actions/financial-health";
import { TrendArea } from "@/components/charts";
import { Field, Modal, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Progress, Stat } from "@/components/ui";
import type { FinancialHealthReport, FinancialProfile } from "@/lib/financial-health";

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 });

export function FinancialHealthClient({
  report,
  profile,
}: {
  report: FinancialHealthReport;
  profile: FinancialProfile;
}) {
  const { run, pending } = useRun();
  const [modalOpen, setModalOpen] = useState(false);

  const scoreTone =
    report.score === null ? "text-muted" : report.score >= 75 ? "text-accent" : report.score >= 50 ? "text-warn" : "text-danger";

  return (
    <div className="space-y-6">
      {report.isIncomplete && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-warn/40 bg-warn/5 px-4 py-3 text-[13px]">
          <div className="flex items-start gap-2.5">
            <Info size={16} className="mt-0.5 shrink-0 text-warn" />
            <div>
              <p className="font-medium">
                {report.hasAnyData ? "Score calculated from partial data" : "No financial records yet"}
              </p>
              <p className="text-[12px] text-muted">
                Missing factors are excluded rather than penalized. Add: {report.missingFactors.join(", ")}.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(true)}>
            <SlidersHorizontal size={13} /> Update financial profile
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-center justify-between text-[12px] font-medium text-muted">
            Overall Health Score
            <ShieldCheck size={15} className={scoreTone} />
          </div>
          <div className={`mt-2 text-3xl font-semibold tabular-nums tracking-tight ${scoreTone}`}>
            {report.score !== null ? `${report.score} / 100` : "N/A"}
          </div>
          <div className="mt-0.5 text-[12px] text-muted">
            {report.score === null ? "Add records to compute" : report.isIncomplete ? "Based on available data" : "All factors included"}
          </div>
        </div>
        <Stat
          label="Monthly Savings Rate"
          value={report.savingsRate !== null ? `${report.savingsRate}%` : "N/A"}
          sub={`₹${money(report.monthlySavings)} net this month`}
          icon={PiggyBank}
          tone={report.savingsRate !== null && report.savingsRate >= 20 ? "accent" : "warn"}
        />
        <Stat
          label="Emergency Fund"
          value={`₹${money(report.emergencyFund)}`}
          sub={report.emergencyMonths !== null ? `${report.emergencyMonths} months covered` : "Click profile to set"}
          icon={Landmark}
        />
        <Stat
          label="Investments"
          value={`₹${money(report.portfolioValue)}`}
          sub={report.dtiRatio !== null ? `DTI ${report.dtiRatio}%` : `Debt ₹${money(report.totalDebt)}`}
          icon={TrendingUp}
          tone="accent"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          title="Category breakdown"
          className="lg:col-span-2"
          action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModalOpen(true)}>
              <SlidersHorizontal size={13} /> Edit reserves &amp; debt
            </button>
          }
        >
          <div className="space-y-4">
            {report.categories.map((c) => (
              <div key={c.key} className="rounded-xl border border-line/70 p-3.5">
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium">
                    {c.label} <span className="text-[11.5px] font-normal text-muted">({c.weight}% weight)</span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    {c.hasData && c.score !== null ? `${c.score}/100` : "Not recorded"}
                  </span>
                </div>
                <Progress
                  value={c.score ?? 0}
                  className="mt-2"
                  tone={!c.hasData ? undefined : (c.score ?? 0) < 45 ? "danger" : (c.score ?? 0) < 70 ? "warn" : undefined}
                />
                <p className="mt-2 text-[12px] text-muted">{c.summary}</p>
                <p className="mt-0.5 text-[11.5px] text-muted/80">{c.explanation}</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-6">
          <Card title="Signals & indicators">
            {report.positives.length === 0 && report.negatives.length === 0 ? (
              <p className="text-[13px] text-muted">Log cash flow, investments, or reserves to surface positive and negative signals.</p>
            ) : (
              <div className="space-y-4 text-[13px]">
                {report.positives.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-accent">Positive</p>
                    <ul className="space-y-1.5">
                      {report.positives.map((p) => (
                        <li key={p} className="flex items-start gap-2">
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-accent" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {report.negatives.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11.5px] font-semibold uppercase tracking-wide text-warn">Needs attention</p>
                    <ul className="space-y-1.5">
                      {report.negatives.map((n) => (
                        <li key={n} className="flex items-start gap-2">
                          <AlertCircle size={14} className="mt-0.5 shrink-0 text-warn" />
                          <span>{n}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card title="Practical suggestions">
            {report.suggestions.length === 0 ? (
              <p className="text-[13px] text-accent">Strong financial habits across all tracked categories.</p>
            ) : (
              <ul className="space-y-2 text-[13px]">
                {report.suggestions.map((s) => (
                  <li key={s} className="rounded-lg bg-surface2/50 px-3 py-2">
                    {s}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card title="Monthly financial health history (last 6 months)">
        {report.history.every((h) => h.score === null) ? (
          <EmptyState
            icon={TrendingUp}
            title="No monthly history yet"
            text="As you record income and expenses in Daily Cash Flow, your monthly score history will appear here."
          />
        ) : (
          <TrendArea
            data={report.history}
            series={[{ key: "score", name: "Financial Health Score" }]}
            domain={[0, 100]}
            height={220}
          />
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Financial reserves & debt profile">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveFinancialProfile(d),
              "Financial profile updated",
              () => setModalOpen(false),
            );
          }}
        >
          <Field label="Emergency Fund Balance (₹)" hint="Liquid cash reserved for emergencies">
            <input
              name="emergencyFund"
              type="number"
              step="0.01"
              min="0"
              defaultValue={profile?.emergencyFund ?? 0}
              required
              className="input"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Monthly Debt Payment (₹)">
              <input
                name="monthlyDebtPayment"
                type="number"
                step="0.01"
                min="0"
                defaultValue={profile?.monthlyDebtPayment ?? 0}
                required
                className="input"
              />
            </Field>
            <Field label="Total Outstanding Debt (₹)">
              <input
                name="totalDebt"
                type="number"
                step="0.01"
                min="0"
                defaultValue={profile?.totalDebt ?? 0}
                required
                className="input"
              />
            </Field>
          </div>
          <Field label="Target Savings Rate (%)" hint="Used to benchmark your monthly savings">
            <input
              name="targetSavingsRate"
              type="number"
              min="1"
              max="90"
              defaultValue={profile?.targetSavingsRate ?? 20}
              required
              className="input"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Save &amp; recalculate</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
