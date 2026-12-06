import { asc, desc, eq } from "drizzle-orm";
import { CashFlowManager } from "@/components/cash-flow-manager";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowBudgets, cashFlowEntries } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { startOfMonth, todayIn } from "@/lib/dates";

export const metadata = { title: "Daily Cash Flow" };

export default async function CashFlowPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const monthStart = startOfMonth(today);

  const [entries, budgets] = await batchQueries([
    () =>
      db
        .select()
        .from(cashFlowEntries)
        .where(eq(cashFlowEntries.userId, user.id))
        .orderBy(desc(cashFlowEntries.entryDate), desc(cashFlowEntries.createdAt)),
    () =>
      db
        .select()
        .from(cashFlowBudgets)
        .where(eq(cashFlowBudgets.userId, user.id))
        .orderBy(asc(cashFlowBudgets.category)),
  ] as const);

  return (
    <div>
      <PageHeader
        title="Daily Cash Flow"
        subtitle="Track daily income and expenses, category budgets, burn rate, and cumulative net cash flow."
      />
      <CashFlowManager entries={entries} budgets={budgets} today={today} monthStart={monthStart} />
    </div>
  );
}
