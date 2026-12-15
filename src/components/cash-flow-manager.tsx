"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, Edit3, Flame, PiggyBank, Plus, Search, SlidersHorizontal, Wallet } from "lucide-react";
import { deleteCashFlowBudget, deleteCashFlowEntry, saveCashFlowBudget, saveCashFlowEntry } from "@/actions/cash-flow";
import { Bars, TrendArea } from "@/components/charts";
import { DeleteButton, Field, Modal, SegmentedLinks, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Progress, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";

export type CashFlowEntry = {
  id: string;
  entryDate: string;
  type: string;
  category: string;
  amount: number;
  description: string;
  paymentMethod: string | null;
};

export type CashFlowBudget = {
  id: string;
  category: string;
  monthlyLimit: number;
};

const INCOME_CATEGORIES = ["Salary", "Freelance", "Business", "Dividends", "Investment", "Gift", "Refund", "Other"];
const EXPENSE_CATEGORIES = ["Food", "Transport", "Bills", "Rent", "Shopping", "Health", "Entertainment", "Education", "Other"];
const PAYMENT_METHODS = ["Bank / UPI", "Card", "Cash", "Other"];

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const signedMoney = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

export function CashFlowManager({
  entries,
  budgets,
  today,
  monthStart,
}: {
  entries: CashFlowEntry[];
  budgets: CashFlowBudget[];
  today: string;
  monthStart: string;
}) {
  const { run, pending } = useRun();
  const currentMonth = today.slice(0, 7);

  const [period, setPeriod] = useState<string>(currentMonth);
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [query, setQuery] = useState<string>("");

  const [modal, setModal] = useState<{ open: boolean; edit?: CashFlowEntry }>({ open: false });
  const [budgetModal, setBudgetModal] = useState<{ open: boolean; category?: string; limit?: number }>({ open: false });
  const [formType, setFormType] = useState<"income" | "expense">("expense");

  const availableMonths = useMemo(() => {
    const s = new Set<string>([currentMonth]);
    for (const e of entries) s.add(e.entryDate.slice(0, 7));
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [entries, currentMonth]);

  const allCategories = useMemo(() => {
    const s = new Set<string>([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES]);
    for (const e of entries) s.add(e.category);
    return Array.from(s).sort();
  }, [entries]);

  const periodEntries = useMemo(
    () => entries.filter((e) => period === "all" || e.entryDate.startsWith(period)),
    [entries, period],
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return periodEntries.filter((e) => {
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      if (catFilter !== "all" && e.category !== catFilter) return false;
      if (methodFilter !== "all" && (e.paymentMethod ?? "") !== methodFilter) return false;
      if (q) {
        const hay = `${e.description} ${e.category} ${e.paymentMethod ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [periodEntries, typeFilter, catFilter, methodFilter, query]);

  const stats = useMemo(() => {
    let todayIn = 0;
    let todayOut = 0;
    let pIn = 0;
    let pOut = 0;
    let inCount = 0;
    let outCount = 0;
    const expenseDays = new Set<string>();

    for (const e of entries) {
      if (e.entryDate === today) {
        if (e.type === "income") todayIn += e.amount;
        else todayOut += e.amount;
      }
    }

    for (const e of periodEntries) {
      if (e.type === "income") {
        pIn += e.amount;
        inCount += 1;
      } else {
        pOut += e.amount;
        outCount += 1;
        expenseDays.add(e.entryDate);
      }
    }

    const activeDays = Math.max(1, expenseDays.size);
    const avgBurn = pOut / activeDays;
    const net = pIn - pOut;
    const savingsRate = pIn > 0 ? Math.round((net / pIn) * 1000) / 10 : null;

    return {
      todayIn,
      todayOut,
      todayNet: todayIn - todayOut,
      pIn,
      pOut,
      inCount,
      outCount,
      net,
      avgBurn,
      savingsRate,
    };
  }, [entries, periodEntries, today]);

  // Daily charts data
  const chartData = useMemo(() => {
    const byDate = new Map<string, { income: number; expense: number }>();
    for (const e of periodEntries) {
      const cur = byDate.get(e.entryDate) ?? { income: 0, expense: 0 };
      if (e.type === "income") cur.income += e.amount;
      else cur.expense += e.amount;
      byDate.set(e.entryDate, cur);
    }
    const sorted = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
    const cumulative = sorted.reduce<number[]>((acc, [, v]) => {
      const prev = acc.length > 0 ? acc[acc.length - 1] : 0;
      return [...acc, prev + v.income - v.expense];
    }, []);
    return sorted.map(([date, v], i) => ({
      label: fmtDate(date, { month: "short", day: "numeric" }),
      income: Math.round(v.income),
      expense: Math.round(v.expense),
      net: Math.round(cumulative[i]),
    }));
  }, [periodEntries]);

  // Category breakdown (for selected period expenses)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const e of periodEntries) {
      if (e.type !== "expense") continue;
      map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
      total += e.amount;
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([category, amount]) => ({
        category,
        amount,
        pct: total > 0 ? Math.round((amount / total) * 100) : 0,
      }));
  }, [periodEntries]);

  // Current month spending per category (for monthly budgets)
  const currentMonthSpendByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      if (e.type === "expense" && e.entryDate >= monthStart && e.entryDate <= today) {
        map.set(e.category, (map.get(e.category) ?? 0) + e.amount);
      }
    }
    return map;
  }, [entries, monthStart, today]);

  const grouped = useMemo(() => {
    const map = new Map<string, { date: string; income: number; expense: number; items: CashFlowEntry[] }>();
    for (const e of filteredEntries) {
      const g = map.get(e.entryDate) ?? { date: e.entryDate, income: 0, expense: 0, items: [] };
      if (e.type === "income") g.income += e.amount;
      else g.expense += e.amount;
      g.items.push(e);
      map.set(e.entryDate, g);
    }
    return Array.from(map.values());
  }, [filteredEntries]);

  const exportCsv = () => {
    const header = "date,type,category,amount,description,paymentMethod\n";
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = filteredEntries
      .map((e) => [e.entryDate, e.type, escape(e.category), e.amount, escape(e.description), escape(e.paymentMethod ?? "")].join(","))
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uprise-cash-flow-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openAdd = (type: "income" | "expense" = "expense") => {
    setFormType(type);
    setModal({ open: true });
  };

  const openEdit = (entry: CashFlowEntry) => {
    setFormType(entry.type === "income" ? "income" : "expense");
    setModal({ open: true, edit: entry });
  };

  const categories = formType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            aria-label="Select period"
            className="input h-9 w-40 py-1 text-[12.5px]"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m === currentMonth ? `This Month (${m})` : m}
              </option>
            ))}
            <option value="all">All Time</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setBudgetModal({ open: true, category: EXPENSE_CATEGORIES[0] })}
          >
            <SlidersHorizontal size={13} /> Set budget
          </button>
          {filteredEntries.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv}>
              <Download size={13} /> Export CSV
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openAdd("expense")}>
            <Plus size={14} /> Add entry
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Today's net"
          value={signedMoney(stats.todayNet)}
          sub={`+₹${money(stats.todayIn)} in · -₹${money(stats.todayOut)} out`}
          icon={Wallet}
          tone={stats.todayNet >= 0 ? "accent" : "danger"}
        />
        <Stat
          label={period === "all" ? "Total income" : "Period income"}
          value={`+₹${money(stats.pIn)}`}
          sub={`${stats.inCount} income entries`}
          icon={ArrowUpRight}
          tone="accent"
        />
        <Stat
          label={period === "all" ? "Total expenses" : "Period expenses"}
          value={`-₹${money(stats.pOut)}`}
          sub={`Avg ₹${money(stats.avgBurn)}/active day`}
          icon={Flame}
          tone="warn"
        />
        <Stat
          label={period === "all" ? "Net cash flow" : "Period net & savings"}
          value={signedMoney(stats.net)}
          sub={stats.savingsRate !== null ? `${stats.savingsRate}% savings rate` : "Log income to track rate"}
          icon={PiggyBank}
          tone={stats.net >= 0 ? "accent" : "danger"}
        />
      </div>

      {chartData.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Daily income vs expenses">
            <Bars
              data={chartData}
              series={[
                { key: "income", name: "Income" },
                { key: "expense", name: "Expenses", color: "var(--warn)" },
              ]}
              height={210}
            />
          </Card>
          <Card title="Cumulative net cash flow">
            <TrendArea
              data={chartData}
              series={[{ key: "net", name: "Cumulative net" }]}
              height={210}
            />
          </Card>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Expense breakdown by category">
          {categoryBreakdown.length === 0 ? (
            <p className="text-[13px] text-muted">No expenses logged in this period.</p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.slice(0, 6).map((c) => (
                <div key={c.category}>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="font-medium">{c.category}</span>
                    <span className="tabular-nums text-muted">
                      ₹{money(c.amount)} ({c.pct}%)
                    </span>
                  </div>
                  <Progress value={c.pct} className="mt-1.5" tone="warn" />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Monthly category budgets"
          action={
            <button
              type="button"
              className="text-[12px] text-muted hover:text-fg"
              onClick={() => setBudgetModal({ open: true, category: EXPENSE_CATEGORIES[0] })}
            >
              + Add budget
            </button>
          }
        >
          {budgets.length === 0 ? (
            <p className="text-[13px] text-muted">
              Set monthly spending limits per category (e.g. Food, Shopping, Bills) to monitor burn rate.
            </p>
          ) : (
            <div className="space-y-3">
              {budgets.map((b) => {
                const spent = currentMonthSpendByCat.get(b.category) ?? 0;
                const pct = Math.round((spent / b.monthlyLimit) * 100);
                const tone = pct >= 100 ? "danger" : pct >= 80 ? "warn" : undefined;
                return (
                  <div key={b.id} className="rounded-lg border border-line/70 p-2.5">
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="font-medium">{b.category}</span>
                      <div className="flex items-center gap-2">
                        <span className={`tabular-nums ${pct >= 100 ? "text-danger font-semibold" : "text-muted"}`}>
                          ₹{money(spent)} / ₹{money(b.monthlyLimit)} ({pct}%)
                        </span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon h-6 w-6"
                          title="Edit budget"
                          onClick={() => setBudgetModal({ open: true, category: b.category, limit: b.monthlyLimit })}
                        >
                          <Edit3 size={12} />
                        </button>
                        <DeleteButton action={() => deleteCashFlowBudget(b.id)} confirmText={`Remove ${b.category} budget?`} />
                      </div>
                    </div>
                    <Progress value={pct} className="mt-1.5" tone={tone} />
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Cash flow log"
        action={
          <SegmentedLinks
            value={typeFilter}
            onChange={(v) => setTypeFilter(v as "all" | "income" | "expense")}
            options={[
              { value: "all", label: "All" },
              { value: "income", label: "Income" },
              { value: "expense", label: "Expenses" },
            ]}
          />
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[180px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search description, category, method..."
              className="input h-9 pl-8 text-[12.5px]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter by category"
            className="input h-9 w-36 py-1 text-[12.5px]"
          >
            <option value="all">All categories</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            aria-label="Filter by payment method"
            className="input h-9 w-36 py-1 text-[12.5px]"
          >
            <option value="all">All methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {grouped.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No cash flow entries match"
            text="Log your daily income and expenses to track your daily net balance, category breakdown, and budgets."
            action={
              <div className="flex gap-2">
                <button type="button" className="btn btn-ghost" onClick={() => openAdd("income")}>
                  <Plus size={14} /> Add income
                </button>
                <button type="button" className="btn btn-primary" onClick={() => openAdd("expense")}>
                  <Plus size={14} /> Add expense
                </button>
              </div>
            }
          />
        ) : (
          <div className="space-y-6">
            {grouped.map((g) => {
              const net = g.income - g.expense;
              return (
                <div key={g.date} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-line pb-1.5 text-[12px]">
                    <span className="font-medium text-muted">
                      {g.date === today ? "Today" : fmtDate(g.date, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
                    </span>
                    <span className={`font-medium tabular-nums ${net >= 0 ? "text-accent" : "text-danger"}`}>
                      Net {signedMoney(net)}
                    </span>
                  </div>
                  <div className="divide-y divide-line">
                    {g.items.map((item) => {
                      const isIncome = item.type === "income";
                      return (
                        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className={`chip ${isIncome ? "text-accent" : "text-warn"}`}>{item.category}</span>
                            <div>
                              <p className="text-[13px] font-medium">{item.description}</p>
                              {item.paymentMethod && <p className="text-[11.5px] text-muted">{item.paymentMethod}</p>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`text-[13px] font-semibold tabular-nums ${isIncome ? "text-accent" : "text-fg"}`}>
                              {isIncome ? "+" : "-"}₹{money(item.amount)}
                            </span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-icon"
                              aria-label="Edit entry"
                              title="Edit entry"
                              onClick={() => openEdit(item)}
                            >
                              <Edit3 size={13} />
                            </button>
                            <DeleteButton action={() => deleteCashFlowEntry(item.id)} confirmText="Delete this cash flow entry?" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={modal.open}
        onClose={() => setModal({ open: false })}
        title={modal.edit ? "Edit cash flow entry" : "Add cash flow entry"}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveCashFlowEntry({ ...d, id: modal.edit?.id ?? "", type: formType }),
              modal.edit ? "Entry updated" : "Entry added",
              () => setModal({ open: false }),
            );
          }}
        >
          <div className="flex gap-2">
            {(["expense", "income"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFormType(t)}
                className={`flex-1 rounded-[9px] border px-3 py-2 text-[13px] font-medium capitalize transition ${
                  formType === t
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-line bg-bg text-muted hover:text-fg"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)">
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                defaultValue={modal.edit?.amount ?? ""}
                placeholder="250.00"
                className="input"
              />
            </Field>
            <Field label="Date">
              <input
                name="entryDate"
                type="date"
                required
                defaultValue={modal.edit?.entryDate ?? today}
                className="input"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <select
                name="category"
                key={formType}
                defaultValue={modal.edit && categories.includes(modal.edit.category) ? modal.edit.category : categories[0]}
                className="input"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Payment Method">
              <select name="paymentMethod" defaultValue={modal.edit?.paymentMethod ?? ""} className="input">
                <option value="">Optional</option>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Description">
            <input
              name="description"
              required
              maxLength={200}
              defaultValue={modal.edit?.description ?? ""}
              placeholder={formType === "income" ? "Monthly salary, dividend, freelance..." : "Groceries, coffee, utility bill..."}
              className="input"
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>{modal.edit ? "Save changes" : "Add entry"}</Submit>
          </div>
        </form>
      </Modal>

      <Modal open={budgetModal.open} onClose={() => setBudgetModal({ open: false })} title="Set monthly category budget">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveCashFlowBudget(d),
              "Budget saved",
              () => setBudgetModal({ open: false }),
            );
          }}
        >
          <Field label="Expense Category">
            <select name="category" defaultValue={budgetModal.category ?? EXPENSE_CATEGORIES[0]} className="input">
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Monthly Limit (₹)">
            <input
              name="monthlyLimit"
              type="number"
              step="100"
              min="1"
              required
              defaultValue={budgetModal.limit ?? ""}
              placeholder="10000"
              className="input"
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setBudgetModal({ open: false })}>
              Cancel
            </button>
            <Submit pending={pending}>Save budget</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
