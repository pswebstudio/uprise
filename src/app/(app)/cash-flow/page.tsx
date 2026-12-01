import { desc, eq } from "drizzle-orm";
import { CashFlowManager } from "@/components/cash-flow-manager";
import { PageHeader } from "@/components/ui";
import { db } from "@/db";
import { cashFlowEntries } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { startOfMonth, todayIn } from "@/lib/dates";

export const metadata = { title: "Daily Cash Flow" };

export default async function CashFlowPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const monthStart = startOfMonth(today);

  const entries = await db
    .select()
    .from(cashFlowEntries)
    .where(eq(cashFlowEntries.userId, user.id))
    .orderBy(desc(cashFlowEntries.entryDate), desc(cashFlowEntries.createdAt));

  return (
    <div>
      <PageHeader title="Daily Cash Flow" subtitle="Track your daily income, expenses, and monthly net balance." />
      <CashFlowManager entries={entries} today={today} monthStart={monthStart} />
    </div>
  );
}
