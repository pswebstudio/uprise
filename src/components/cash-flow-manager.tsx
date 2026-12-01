"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Edit3, Plus, Wallet } from "lucide-react";
import { deleteCashFlowEntry, saveCashFlowEntry } from "@/actions/cash-flow";
import { DeleteButton, Field, Modal, SegmentedLinks, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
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

const INCOME_CATEGORIES = ["Salary", "Freelance", "Business", "Dividends", "Investment", "Gift", "Refund", "Other"];
const EXPENSE_CATEGORIES = ["Food", "Transport", "Bills", "Rent", "Shopping", "Health", "Entertainment", "Education", "Other"];
const PAYMENT_METHODS = ["Bank / UPI", "Card", "Cash", "Other"];

const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const signedMoney = (n: number) => `${n >= 0 ? "+" : "-"}₹${money(Math.abs(n))}`;

export function CashFlowManager({
  entries,
  today,
  monthStart,
}: {
  entries: CashFlowEntry[];
  today: string;
  monthStart: string;
}) {
  const { run, pending } = useRun();
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");
  const [modal, setModal] = useState<{ open: boolean; edit?: CashFlowEntry; defaultType?: "income" | "expense" }>({ open: false });
  const [formType, setFormType] = useState<"income" | "expense">("expense");

  const stats = useMemo(() => {
    let todayIn = 0;
    let todayOut = 0;
    let monthIn = 0;
    let monthOut = 0;

    for (const e of entries) {
      if (e.entryDate === today) {
        if (e.type === "income") todayIn += e.amount;
        else todayOut += e.amount;
      }
      if (e.entryDate >= monthStart && e.entryDate <= today) {
        if (e.type === "income") monthIn += e.amount;
        else monthOut += e.amount;
      }
    }

    return {
      todayIn,
      todayOut,
      todayNet: todayIn - todayOut,
      monthIn,
      monthOut,
      monthNet: monthIn - monthOut,
    };
  }, [entries, today, monthStart]);

  const grouped = useMemo(() => {
    const filtered = entries.filter((e) => filter === "all" || e.type === filter);
    const map = new Map<string, { date: string; income: number; expense: number; items: CashFlowEntry[] }>();
    for (const e of filtered) {
      const g = map.get(e.entryDate) ?? { date: e.entryDate, income: 0, expense: 0, items: [] };
      if (e.type === "income") g.income += e.amount;
      else g.expense += e.amount;
      g.items.push(e);
      map.set(e.entryDate, g);
    }
    return Array.from(map.values());
  }, [entries, filter]);

  const openAdd = (type: "income" | "expense" = "expense") => {
    setFormType(type);
    setModal({ open: true, defaultType: type });
  };

  const openEdit = (entry: CashFlowEntry) => {
    setFormType(entry.type === "income" ? "income" : "expense");
    setModal({ open: true, edit: entry });
  };

  const categories = formType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Today's net"
          value={signedMoney(stats.todayNet)}
          sub={`+₹${money(stats.todayIn)} in · -₹${money(stats.todayOut)} out`}
          icon={Wallet}
          tone={stats.todayNet >= 0 ? "accent" : "danger"}
        />
        <Stat label="This month income" value={`+₹${money(stats.monthIn)}`} sub="Month to date" icon={ArrowUpRight} tone="accent" />
        <Stat label="This month expenses" value={`-₹${money(stats.monthOut)}`} sub="Month to date" icon={ArrowDownLeft} tone="warn" />
        <Stat
          label="Monthly net cash flow"
          value={signedMoney(stats.monthNet)}
          sub={stats.monthNet >= 0 ? "Net surplus" : "Net deficit"}
          icon={Wallet}
          tone={stats.monthNet >= 0 ? "accent" : "danger"}
        />
      </div>

      <Card
        title="Daily cash flow log"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedLinks
              value={filter}
              onChange={(v) => setFilter(v as "all" | "income" | "expense")}
              options={[
                { value: "all", label: "All" },
                { value: "income", label: "Income" },
                { value: "expense", label: "Expenses" },
              ]}
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => openAdd("expense")}>
              <Plus size={14} /> Add entry
            </button>
          </div>
        }
      >
        {grouped.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No cash flow entries yet"
            text="Log your daily income and expenses to track your daily net balance and monthly savings."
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

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₹)">
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                defaultValue={modal.edit?.amount ?? ""}
                placeholder="25.00"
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

          <div className="grid gap-3 sm:grid-cols-2">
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
    </div>
  );
}
