import { eq } from "drizzle-orm";
import { WhatIfClient } from "@/components/what-if-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, financialProfiles, shareHoldings, shareTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { startOfMonth, todayIn } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";

export const metadata = { title: "What-If Simulator" };

export default async function WhatIfPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);
  const monthStart = startOfMonth(today);

  const [cashRows, holdings, transactions, profileRows] = await batchQueries([
    () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, user.id)),
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () => db.select().from(financialProfiles).where(eq(financialProfiles.userId, user.id)).limit(1),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  for (const c of cashRows) {
    if (c.entryDate >= monthStart && c.entryDate <= today) {
      if (c.type === "income") monthlyIncome += c.amount;
      else monthlyExpenses += c.amount;
    }
  }

  return (
    <div>
      <PageHeader
        title="What-If Financial Simulator"
        subtitle="Explore hypothetical savings, expense, income, and investment scenarios using your current baseline."
      />
      <WhatIfClient
        baseline={{
          monthlyIncome,
          monthlyExpenses,
          portfolioValue: portfolio.totalCurrentValue,
          emergencyFund: profileRows[0]?.emergencyFund ?? 0,
        }}
      />
    </div>
  );
}
