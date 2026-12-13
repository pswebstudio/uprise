import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { MutualFundsManager } from "@/components/mutual-funds-manager";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { mutualFundHoldings, mutualFundTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { summarizeMutualFunds } from "@/lib/mutual-funds";

export const metadata = { title: "Mutual Funds" };

export default async function MutualFundsPage() {
  const user = await requireUser();
  const today = todayIn(user.timezone);

  const [holdings, transactions] = await batchQueries([
    () => db.select().from(mutualFundHoldings).where(eq(mutualFundHoldings.userId, user.id)).orderBy(asc(mutualFundHoldings.schemeName)),
    () =>
      db
        .select()
        .from(mutualFundTransactions)
        .where(eq(mutualFundTransactions.userId, user.id))
        .orderBy(desc(mutualFundTransactions.tradeDate), desc(mutualFundTransactions.createdAt)),
  ] as const);

  const portfolio = summarizeMutualFunds(holdings, transactions);
  const schemeById = new Map(holdings.map((h) => [h.id, h.schemeName]));

  return (
    <div>
      <PageHeader
        title="Mutual Funds"
        subtitle="Funds you own. Add units + buy NAV, then today's NAV to see profit or loss."
        actions={
          <Link href="/investments" className="btn btn-ghost">
            <TrendingUp size={15} /> Shares portfolio
          </Link>
        }
      />
      <MutualFundsManager
        portfolio={portfolio}
        transactions={transactions.map((t) => ({
          id: t.id,
          holdingId: t.holdingId,
          schemeName: schemeById.get(t.holdingId) ?? "—",
          type: t.type,
          units: t.units,
          nav: t.nav,
          tradeDate: t.tradeDate,
          notes: t.notes,
        }))}
        today={today}
      />
    </div>
  );
}
