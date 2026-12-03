import { asc, desc, eq } from "drizzle-orm";
import { InvestmentsManager } from "@/components/investments-manager";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { shareHoldings, shareTransactions } from "@/db/schema";
import { InvestmentTools } from "@/components/investment-tools";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { summarizePortfolio } from "@/lib/investments";

export const metadata = { title: "Share Investments" };

export default async function InvestmentsPage() {
  const user = await requireUser();
  const [holdings, transactions] = await batchQueries([
    () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, user.id)).orderBy(asc(shareHoldings.symbol)),
    () =>
      db
        .select()
        .from(shareTransactions)
        .where(eq(shareTransactions.userId, user.id))
        .orderBy(desc(shareTransactions.tradeDate), desc(shareTransactions.createdAt)),
  ] as const);

  const portfolio = summarizePortfolio(holdings, transactions);
  const quoteDates = holdings.map((holding) => holding.marketPriceUpdatedAt).filter((value): value is Date => value !== null);
  const lastUpdatedAt = quoteDates.length ? new Date(Math.max(...quoteDates.map((value) => value.getTime()))).toISOString() : null;
  const byId = new Map(holdings.map((h) => [h.id, h]));
  const txRows = transactions.map((t) => {
    const h = byId.get(t.holdingId);
    return {
      id: t.id,
      holdingId: t.holdingId,
      symbol: h?.symbol ?? "—",
      companyName: h?.companyName ?? "",
      type: t.type,
      quantity: t.quantity,
      price: t.price,
      tradeDate: t.tradeDate,
      notes: t.notes,
    };
  });

  return (
    <div>
      <PageHeader title="Share Investments" subtitle="Track your stock holdings, buy and sell trades, and portfolio P&L." />
      <div className="space-y-6">
        <InvestmentTools marketDataEnabled={Boolean(process.env.INDIANAPI_API_KEY)} lastUpdatedAt={lastUpdatedAt} />
        <InvestmentsManager portfolio={portfolio} transactions={txRows} today={todayIn(user.timezone)} />
      </div>
    </div>
  );
}
