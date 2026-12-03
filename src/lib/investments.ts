import type { shareHoldings, shareTransactions } from "@/db/schema";

export type ShareHolding = typeof shareHoldings.$inferSelect;
export type ShareTransaction = typeof shareTransactions.$inferSelect;

export type HoldingSummary = {
  id: string;
  symbol: string;
  companyName: string;
  notes: string | null;
  quantityHeld: number;
  avgBuyPrice: number;
  currentPrice: number;
  hasMarketPrice: boolean;
  marketPriceUpdatedAt: string | null;
  marketPriceSource: string | null;
  investedAmount: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  txCount: number;
};

export type PortfolioSummary = {
  holdings: HoldingSummary[];
  totalInvested: number;
  totalCurrentValue: number;
  totalUnrealizedPnl: number;
  totalRealizedPnl: number;
  totalPnl: number;
  totalPnlPct: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Computes per-holding and portfolio-wide cost basis, current value, and P&L
 * using the weighted average cost method.
 */
export function summarizePortfolio(holdings: ShareHolding[], transactions: ShareTransaction[]): PortfolioSummary {
  const byHolding = new Map<string, ShareTransaction[]>();
  for (const tx of transactions) {
    const list = byHolding.get(tx.holdingId) ?? [];
    list.push(tx);
    byHolding.set(tx.holdingId, list);
  }

  const summaries: HoldingSummary[] = holdings.map((h) => {
    const txs = [...(byHolding.get(h.id) ?? [])].sort((a, b) =>
      a.tradeDate === b.tradeDate
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : a.tradeDate.localeCompare(b.tradeDate),
    );

    let qty = 0;
    let costBasis = 0;
    let realizedPnl = 0;

    for (const tx of txs) {
      if (tx.type === "buy") {
        qty += tx.quantity;
        costBasis += tx.quantity * tx.price;
      } else {
        const avgCost = qty > 0 ? costBasis / qty : 0;
        const soldQty = Math.min(tx.quantity, qty);
        realizedPnl += soldQty * (tx.price - avgCost);
        qty = Math.max(0, qty - tx.quantity);
        costBasis = Math.max(0, costBasis - soldQty * avgCost);
      }
    }

    const quantityHeld = round4(qty);
    const avgBuyPrice = quantityHeld > 0 ? round2(costBasis / quantityHeld) : 0;
    const investedAmount = round2(costBasis);
    const hasMarketPrice = h.currentPrice !== null && h.currentPrice !== undefined;
    const currentPrice = hasMarketPrice ? round2(h.currentPrice!) : avgBuyPrice;
    const currentValue = round2(quantityHeld * currentPrice);
    const unrealizedPnl = round2(currentValue - investedAmount);
    const unrealizedPnlPct = investedAmount > 0 ? round2((unrealizedPnl / investedAmount) * 100) : 0;

    return {
      id: h.id,
      symbol: h.symbol,
      companyName: h.companyName,
      notes: h.notes,
      quantityHeld,
      avgBuyPrice,
      currentPrice,
      hasMarketPrice,
      marketPriceUpdatedAt: h.marketPriceUpdatedAt?.toISOString() ?? null,
      marketPriceSource: h.marketPriceSource,
      investedAmount,
      currentValue,
      unrealizedPnl,
      unrealizedPnlPct,
      realizedPnl: round2(realizedPnl),
      txCount: txs.length,
    };
  });

  const totalInvested = round2(summaries.reduce((a, s) => a + s.investedAmount, 0));
  const totalCurrentValue = round2(summaries.reduce((a, s) => a + s.currentValue, 0));
  const totalUnrealizedPnl = round2(totalCurrentValue - totalInvested);
  const totalRealizedPnl = round2(summaries.reduce((a, s) => a + s.realizedPnl, 0));
  const totalPnl = round2(totalUnrealizedPnl + totalRealizedPnl);
  const totalPnlPct = totalInvested > 0 ? round2((totalUnrealizedPnl / totalInvested) * 100) : 0;

  return {
    holdings: summaries,
    totalInvested,
    totalCurrentValue,
    totalUnrealizedPnl,
    totalRealizedPnl,
    totalPnl,
    totalPnlPct,
  };
}
