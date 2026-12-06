import { eq } from "drizzle-orm";
import { FutureSelfClient } from "@/components/future-self-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, financialProfiles, futureVision, shareHoldings, shareTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, startOfMonth } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";
import { avgPct, consistencySeries } from "@/lib/metrics";

export const metadata = { title: "Future Self Simulator" };

export default async function FutureSelfPage() {
  const user = await requireUser();
  const [snap, cashRows, holdings, transactions, profileRows, visionRows] = await batchQueries([
    () => loadSnapshot(user, 60),
    () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, user.id)),
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () => db.select().from(financialProfiles).where(eq(financialProfiles.userId, user.id)).limit(1),
    () => db.select().from(futureVision).where(eq(futureVision.userId, user.id)).limit(1),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  const monthStart = startOfMonth(snap.today);
  let inc = 0;
  let exp = 0;
  for (const c of cashRows) {
    if (c.entryDate >= monthStart && c.entryDate <= snap.today) {
      if (c.type === "income") inc += c.amount;
      else exp += c.amount;
    }
  }

  const habitConsistencyPct = avgPct(consistencySeries(snap, addDays(snap.today, -29), snap.today));
  const activeGoals = snap.goals.filter((g) => g.status === "active");
  const avgGoalProgress = activeGoals.length
    ? Math.round(activeGoals.reduce((a, g) => a + g.progress, 0) / activeGoals.length)
    : 0;

  return (
    <div>
      <PageHeader
        title="Future Self Simulator"
        subtitle="Explore 1, 3, 5, and 10-year projections grounded in your real savings, investments, and habit trends."
      />
      <FutureSelfClient
        baseline={{
          currentSavings: profileRows[0]?.emergencyFund ?? 0,
          portfolioValue: portfolio.totalCurrentValue,
          monthlySavings: Math.max(0, inc - exp),
          habitConsistencyPct,
          activeGoalsCount: activeGoals.length,
          avgGoalProgress,
          visionOneYear: visionRows[0]?.oneYear ?? "",
          visionThreeYears: visionRows[0]?.threeYears ?? "",
          visionFiveYears: visionRows[0]?.fiveYears ?? "",
        }}
      />
    </div>
  );
}
