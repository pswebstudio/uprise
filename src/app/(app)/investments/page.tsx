import { asc, desc, eq } from "drizzle-orm";
import { InvestmentsManager } from "@/components/investments-manager";
import { InvestSwitch, PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import {
  brokerAccounts,
  investmentGoals,
  investmentImports,
  investmentWatchlist,
  portfolioSnapshots,
  shareHoldings,
  shareTransactions,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { checkProAccess } from "@/lib/gating";
import { todayIn } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";
import { getMarketDataStatus } from "@/lib/market-data";

export const metadata = { title: "Share Investments" };

export default async function InvestmentsPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);

  const [holdings, transactions, brokers, watchlist, goals, imports, snapshots] = await batchQueries([
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)).orderBy(asc(shareHoldings.symbol)),
    () =>
      db
        .select()
        .from(shareTransactions)
        .where(eq(shareTransactions.userId, user.id))
        .orderBy(desc(shareTransactions.tradeDate), desc(shareTransactions.createdAt)),
    () => db.select().from(brokerAccounts).where(eq(brokerAccounts.userId, user.id)).orderBy(asc(brokerAccounts.broker)),
    () => db.select().from(investmentWatchlist).where(eq(investmentWatchlist.userId, user.id)).orderBy(asc(investmentWatchlist.symbol)),
    () => db.select().from(investmentGoals).where(eq(investmentGoals.userId, user.id)).orderBy(desc(investmentGoals.createdAt)),
    () => db.select().from(investmentImports).where(eq(investmentImports.userId, user.id)).orderBy(desc(investmentImports.createdAt)).limit(20),
    () => db.select().from(portfolioSnapshots).where(eq(portfolioSnapshots.userId, user.id)).orderBy(asc(portfolioSnapshots.snapshotDate)),
  ] as const);

  const rawPortfolio = summarizePortfolio(holdings, transactions, brokers, today);
  // XIRR is a Pro feature: compute it, but only expose it to Pro users.
  const xirrAccess = await checkProAccess(user.id, "xirr");
  const portfolio = xirrAccess.allowed ? rawPortfolio : { ...rawPortfolio, xirrPct: null };

  // Record today's valuation snapshot only when every active holding is priced,
  // a partial/zero value would corrupt historical performance.
  if (portfolio.allPriced) {
    await db
      .insert(portfolioSnapshots)
      .values({
        userId: user.id,
        snapshotDate: today,
        investedAmount: portfolio.totalInvested,
        marketValue: portfolio.totalCurrentValue,
        realizedPnl: portfolio.totalRealizedPnl,
        unrealizedPnl: portfolio.totalUnrealizedPnl,
      })
      .onConflictDoUpdate({
        target: [portfolioSnapshots.userId, portfolioSnapshots.snapshotDate],
        set: {
          investedAmount: portfolio.totalInvested,
          marketValue: portfolio.totalCurrentValue,
          realizedPnl: portfolio.totalRealizedPnl,
          unrealizedPnl: portfolio.totalUnrealizedPnl,
        },
      });
  }
  const byId = new Map(holdings.map((h) => [h.id, h]));
  const brokerById = new Map(brokers.map((b) => [b.id, `${b.broker} (${b.accountLabel})`]));

  const txRows = transactions.map((t) => {
    const h = byId.get(t.holdingId);
    return {
      id: t.id,
      holdingId: t.holdingId,
      symbol: h?.symbol ?? "N/A",
      companyName: h?.companyName ?? "",
      brokerName: t.brokerAccountId ? brokerById.get(t.brokerAccountId) ?? "Manual" : "Manual",
      type: t.type,
      quantity: t.quantity,
      price: t.price,
      brokerage: t.brokerage ?? 0,
      taxes: t.taxes ?? 0,
      splitRatio: t.splitRatio ?? null,
      exDate: t.exDate ?? null,
      tradeDate: t.tradeDate,
      sourceRef: t.sourceRef ?? null,
      notes: t.notes,
    };
  });

  return (
    <div>
      <PageHeader
        title="Portfolio"
        subtitle="Your shares: current value, profit/loss and holdings in one place."
        actions={<InvestSwitch current="shares" />}
      />
      <InvestmentsManager
        portfolio={portfolio}
        transactions={txRows}
        brokers={brokers}
        watchlist={watchlist}
        goals={goals}
        imports={imports.map((imp) => ({
          ...imp,
          createdAt: imp.createdAt.toISOString(),
        }))}
        snapshots={snapshots}
        today={today}
        xirrLocked={!xirrAccess.allowed}
        marketStatus={getMarketDataStatus()}
      />
    </div>
  );
}
