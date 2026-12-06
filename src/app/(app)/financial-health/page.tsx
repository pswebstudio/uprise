import { eq } from "drizzle-orm";
import { FinancialHealthClient } from "@/components/financial-health-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, financialProfiles, shareHoldings, shareTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { computeFinancialHealth } from "@/lib/financial-health";
import { summarizePortfolio } from "@/lib/investments";

export const metadata = { title: "Financial Health" };

export default async function FinancialHealthPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);

  const [cashRows, holdings, transactions, profileRows] = await batchQueries([
    () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, user.id)),
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () => db.select().from(financialProfiles).where(eq(financialProfiles.userId, user.id)).limit(1),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  const profile = profileRows[0] ?? null;
  const report = computeFinancialHealth({ cashRows, portfolio, profile, today });

  return (
    <div>
      <PageHeader
        title="Financial Health"
        subtitle="Real-time score from your cash flow, emergency reserves, investments, and debt obligations."
      />
      <FinancialHealthClient report={report} profile={profile} />
    </div>
  );
}
