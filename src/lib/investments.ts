import type { brokerAccounts, shareHoldings, shareTransactions } from "@/db/schema";

export type BrokerAccount = typeof brokerAccounts.$inferSelect;
export type ShareHolding = typeof shareHoldings.$inferSelect;
export type ShareTransaction = typeof shareTransactions.$inferSelect;

export type HoldingSummary = {
  id: string;
  symbol: string;
  companyName: string;
  exchange: string;
  isin: string | null;
  sector: string;
  brokerAccountId: string | null;
  brokerName: string;
  notes: string | null;
  quantityHeld: number;
  avgBuyPrice: number;
  /** Null when no manual/API price has been entered — never estimated. */
  currentPrice: number | null;
  previousClose: number | null;
  dayChange: number | null;
  dayChangePct: number | null;
  todayPnl: number | null;
  hasMarketPrice: boolean;
  marketPriceUpdatedAt: string | null;
  marketPriceSource: string | null;
  investedAmount: number;
  /** Null when unpriced. */
  currentValue: number | null;
  /** Null when unpriced. */
  unrealizedPnl: number | null;
  unrealizedPnlPct: number | null;
  realizedPnl: number;
  dividendsReceived: number;
  /** Null when unpriced (realised/dividend parts alone are shown via their own fields). */
  totalPnl: number | null;
  allocationPct: number;
  brokerReportedPnl: number | null;
  txCount: number;
};

export type BrokerSummary = {
  brokerAccountId: string | null;
  brokerName: string;
  holdingsCount: number;
  investedAmount: number;
  currentValue: number;
  unrealizedPnl: number;
  realizedPnl: number;
  allocationPct: number;
};

export type AllocationSlice = {
  name: string;
  value: number;
  pct: number;
};

export type TradeOutcome = {
  symbol: string;
  pnl: number;
  tradeDate: string;
};

export type TransactionIntelligence = {
  buyCount: number;
  sellCount: number;
  totalSharesBought: number;
  totalSharesSold: number;
  realizedProfits: number;
  realizedLosses: number;
  totalCharges: number;
  bestTrade: TradeOutcome | null;
  worstTrade: TradeOutcome | null;
};

export type PortfolioSummary = {
  holdings: HoldingSummary[];
  brokers: BrokerSummary[];
  sectorAllocation: AllocationSlice[];
  lifetimeBuyAmount: number;
  lifetimeSellAmount: number;
  netCashInvested: number;
  totalInvested: number;
  /** Sum of current values for priced holdings only (0 when none are priced). */
  totalCurrentValue: number;
  /** Unrealised P&L over priced holdings only, vs pricedInvestedAmount. */
  totalUnrealizedPnl: number;
  /** Invested amount of priced holdings only — the basis for totalPnlPct. */
  pricedInvestedAmount: number;
  pricedCount: number;
  unpricedCount: number;
  /** True when every active holding has a manual/API price. */
  allPriced: boolean;
  totalRealizedPnl: number;
  totalDividends: number;
  totalPnl: number;
  totalPnlPct: number;
  overallPnlPct: number;
  todayPnl: number;
  xirrPct: number | null;
  cagrPct: number | null;
  profitableCount: number;
  lossMakingCount: number;
  topHoldingPct: number;
  concentrationRisk: "Low" | "Moderate" | "High";
  txIntel: TransactionIntelligence;
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;

type CashFlowPoint = { date: string; amount: number };

/**
 * Computes XIRR (% annualized) using Newton-Raphson with bisection fallback.
 * Returns null if cash flows cannot produce a valid rate.
 */
export function calculateXirr(flows: CashFlowPoint[]): number | null {
  if (flows.length < 2) return null;
  const sorted = [...flows].sort((a, b) => a.date.localeCompare(b.date));
  const t0 = Date.parse(`${sorted[0].date}T00:00:00Z`);
  const tLast = Date.parse(`${sorted[sorted.length - 1].date}T00:00:00Z`);
  if (!Number.isFinite(t0) || !Number.isFinite(tLast) || tLast <= t0) return null;

  const hasPos = sorted.some((f) => f.amount > 0);
  const hasNeg = sorted.some((f) => f.amount < 0);
  if (!hasPos || !hasNeg) return null;

  const points = sorted.map((f) => ({
    years: (Date.parse(`${f.date}T00:00:00Z`) - t0) / (365.25 * 86400000),
    amount: f.amount,
  }));

  const npv = (rate: number) =>
    points.reduce((acc, p) => acc + p.amount / Math.pow(1 + rate, p.years), 0);

  const dNpv = (rate: number) =>
    points.reduce((acc, p) => acc - (p.years * p.amount) / Math.pow(1 + rate, p.years + 1), 0);

  let rate = 0.12;
  for (let i = 0; i < 60; i += 1) {
    const val = npv(rate);
    if (Math.abs(val) < 1e-6) return round2(rate * 100);
    const deriv = dNpv(rate);
    if (!Number.isFinite(deriv) || Math.abs(deriv) < 1e-10) break;
    const next = rate - val / deriv;
    if (next <= -0.99 || next > 100 || !Number.isFinite(next)) break;
    rate = next;
  }

  // Bisection fallback in [-0.95, 10]
  let lo = -0.95;
  let hi = 10;
  let fLo = npv(lo);
  const fHi = npv(hi);
  if (fLo * fHi > 0) return null;

  for (let i = 0; i < 80; i += 1) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-5) return round2(mid * 100);
    if (fLo * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return round2(((lo + hi) / 2) * 100);
}

/**
 * Computes FIFO cost-basis accounting, realised/unrealised P&L, corporate actions,
 * dividends, broker/sector allocations, XIRR, and CAGR.
 */
export function summarizePortfolio(
  holdings: ShareHolding[],
  transactions: ShareTransaction[],
  brokers: BrokerAccount[] = [],
  todayStr?: string,
): PortfolioSummary {
  const brokerMap = new Map(brokers.map((b) => [b.id, `${b.broker}${b.accountLabel ? ` (${b.accountLabel})` : ""}`]));
  const byHolding = new Map<string, ShareTransaction[]>();
  for (const tx of transactions) {
    const list = byHolding.get(tx.holdingId) ?? [];
    list.push(tx);
    byHolding.set(tx.holdingId, list);
  }

  const allFlows: CashFlowPoint[] = [];
  let earliestBuyDate: string | null = null;
  let lifetimeBuyAmount = 0;
  let lifetimeSellAmount = 0;
  let buyCount = 0;
  let sellCount = 0;
  let totalSharesBought = 0;
  let totalSharesSold = 0;
  let realizedProfits = 0;
  let realizedLosses = 0;
  let totalCharges = 0;
  let bestTrade: TradeOutcome | null = null;
  let worstTrade: TradeOutcome | null = null;

  const rawSummaries = holdings.map((h) => {
    const txs = [...(byHolding.get(h.id) ?? [])].sort((a, b) =>
      a.tradeDate === b.tradeDate
        ? new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        : a.tradeDate.localeCompare(b.tradeDate),
    );

    const lots: { qty: number; unitCost: number }[] = [];
    let realizedPnl = 0;
    let dividendsReceived = 0;

    for (const tx of txs) {
      const charges = (tx.brokerage ?? 0) + (tx.taxes ?? 0);
      totalCharges += charges;
      if (tx.type === "buy" || tx.type === "rights") {
        if (!earliestBuyDate || tx.tradeDate < earliestBuyDate) earliestBuyDate = tx.tradeDate;
        const totalCost = tx.quantity * tx.price + charges;
        if (tx.type === "buy") {
          lifetimeBuyAmount += tx.quantity * tx.price;
          buyCount += 1;
          totalSharesBought += tx.quantity;
        }
        lots.push({ qty: tx.quantity, unitCost: tx.quantity > 0 ? totalCost / tx.quantity : 0 });
        allFlows.push({ date: tx.tradeDate, amount: -totalCost });
      } else if (tx.type === "sell") {
        let remainingToSell = tx.quantity;
        let costRemoved = 0;
        while (remainingToSell > 1e-9 && lots.length > 0) {
          const head = lots[0];
          const take = Math.min(head.qty, remainingToSell);
          costRemoved += take * head.unitCost;
          head.qty -= take;
          remainingToSell -= take;
          if (head.qty <= 1e-9) lots.shift();
        }
        const grossProceeds = tx.quantity * tx.price;
        const netProceeds = grossProceeds - charges;
        const tradePnl = round2(netProceeds - costRemoved);
        lifetimeSellAmount += grossProceeds;
        sellCount += 1;
        totalSharesSold += tx.quantity;
        realizedPnl += tradePnl;
        if (tradePnl >= 0) realizedProfits += tradePnl;
        else realizedLosses += tradePnl;
        if (!bestTrade || tradePnl > bestTrade.pnl) {
          bestTrade = { symbol: h.symbol, pnl: tradePnl, tradeDate: tx.tradeDate };
        }
        if (!worstTrade || tradePnl < worstTrade.pnl) {
          worstTrade = { symbol: h.symbol, pnl: tradePnl, tradeDate: tx.tradeDate };
        }
        allFlows.push({ date: tx.tradeDate, amount: netProceeds });
      } else if (tx.type === "dividend") {
        const div = tx.quantity * tx.price - charges;
        dividendsReceived += div;
        allFlows.push({ date: tx.tradeDate, amount: div });
      } else if (tx.type === "bonus") {
        lots.push({ qty: tx.quantity, unitCost: 0 });
      } else if (tx.type === "split") {
        const ratio = tx.splitRatio && tx.splitRatio > 0 ? tx.splitRatio : 1;
        for (const lot of lots) {
          lot.qty *= ratio;
          lot.unitCost /= ratio;
        }
      } else if (tx.type === "merger" || tx.type === "demerger" || tx.type === "other") {
        if (tx.quantity > 0 && tx.price >= 0) {
          lots.push({ qty: tx.quantity, unitCost: tx.price });
        }
      }
    }

    const quantityHeld = round4(lots.reduce((a, l) => a + l.qty, 0));
    const costBasis = lots.reduce((a, l) => a + l.qty * l.unitCost, 0);
    const avgBuyPrice = quantityHeld > 0 ? round2(costBasis / quantityHeld) : 0;
    const investedAmount = round2(costBasis);
    const hasMarketPrice = h.currentPrice !== null && h.currentPrice !== undefined && h.currentPrice > 0;
    // Missing price → null everywhere below. Never substitute avg buy price: that fabricates a ₹0 P&L.
    const currentPrice = hasMarketPrice ? round2(h.currentPrice!) : null;
    const currentValue = currentPrice !== null ? round2(quantityHeld * currentPrice) : null;
    const unrealizedPnl = currentValue !== null ? round2(currentValue - investedAmount) : null;
    const unrealizedPnlPct = unrealizedPnl !== null && investedAmount > 0 ? round2((unrealizedPnl / investedAmount) * 100) : null;

    const dayChange =
      currentPrice === null ? null : h.dayChange ?? (h.previousClose ? round2(currentPrice - h.previousClose) : null);
    const dayChangePct =
      dayChange === null ? null : h.dayChangePct ?? (h.previousClose && h.previousClose > 0 ? round2((dayChange / h.previousClose) * 100) : null);
    const todayPnl = dayChange !== null ? round2(quantityHeld * dayChange) : null;

    return {
      id: h.id,
      symbol: h.symbol,
      companyName: h.companyName,
      exchange: h.exchange ?? "NSE",
      isin: h.isin ?? null,
      sector: h.sector ?? "Equity",
      brokerAccountId: h.brokerAccountId ?? null,
      brokerName: h.brokerAccountId ? brokerMap.get(h.brokerAccountId) ?? "Manual" : "Manual",
      notes: h.notes,
      quantityHeld,
      avgBuyPrice,
      currentPrice,
      previousClose: h.previousClose ?? null,
      dayChange,
      dayChangePct,
      todayPnl,
      hasMarketPrice,
      marketPriceUpdatedAt: h.marketPriceUpdatedAt ? h.marketPriceUpdatedAt.toISOString() : null,
      marketPriceSource: h.marketPriceSource ?? null,
      investedAmount,
      currentValue,
      unrealizedPnl,
      unrealizedPnlPct,
      realizedPnl: round2(realizedPnl),
      dividendsReceived: round2(dividendsReceived),
      totalPnl: unrealizedPnl !== null ? round2(unrealizedPnl + realizedPnl + dividendsReceived) : null,
      allocationPct: 0,
      brokerReportedPnl: h.brokerReportedPnl ?? null,
      txCount: txs.length,
    };
  });

  const activeRaw = rawSummaries.filter((s) => s.quantityHeld > 0.0001);
  const pricedRaw = activeRaw.filter((s) => s.currentValue !== null);
  const totalInvested = round2(activeRaw.reduce((a, s) => a + s.investedAmount, 0));
  const pricedInvestedAmount = round2(pricedRaw.reduce((a, s) => a + s.investedAmount, 0));
  const totalCurrentValue = round2(pricedRaw.reduce((a, s) => a + (s.currentValue ?? 0), 0));
  const totalUnrealizedPnl = round2(totalCurrentValue - pricedInvestedAmount);
  const totalRealizedPnl = round2(rawSummaries.reduce((a, s) => a + s.realizedPnl, 0));
  const totalDividends = round2(rawSummaries.reduce((a, s) => a + s.dividendsReceived, 0));
  const totalPnl = round2(totalUnrealizedPnl + totalRealizedPnl + totalDividends);
  const totalPnlPct = pricedInvestedAmount > 0 ? round2((totalUnrealizedPnl / pricedInvestedAmount) * 100) : 0;
  const overallPnlPct = lifetimeBuyAmount > 0 ? round2((totalPnl / lifetimeBuyAmount) * 100) : 0;
  const todayPnl = round2(activeRaw.reduce((a, s) => a + (s.todayPnl ?? 0), 0));
  const pricedCount = pricedRaw.length;
  const unpricedCount = activeRaw.length - pricedRaw.length;
  const allPriced = activeRaw.length > 0 && unpricedCount === 0;

  const holdingsWithAlloc = rawSummaries.map((s) => ({
    ...s,
    allocationPct:
      s.currentValue !== null && totalCurrentValue > 0 ? round2((s.currentValue / totalCurrentValue) * 100) : 0,
  }));

  // Broker-wise summary
  const brokerAgg = new Map<string, BrokerSummary>();
  for (const s of holdingsWithAlloc) {
    const key = s.brokerAccountId ?? "manual";
    const cur = brokerAgg.get(key) ?? {
      brokerAccountId: s.brokerAccountId,
      brokerName: s.brokerName,
      holdingsCount: 0,
      investedAmount: 0,
      currentValue: 0,
      unrealizedPnl: 0,
      realizedPnl: 0,
      allocationPct: 0,
    };
    cur.holdingsCount += 1;
    cur.investedAmount = round2(cur.investedAmount + s.investedAmount);
    cur.currentValue = round2(cur.currentValue + (s.currentValue ?? 0));
    cur.unrealizedPnl = round2(cur.unrealizedPnl + (s.unrealizedPnl ?? 0));
    cur.realizedPnl = round2(cur.realizedPnl + s.realizedPnl);
    brokerAgg.set(key, cur);
  }
  const brokerSummaries = Array.from(brokerAgg.values()).map((b) => ({
    ...b,
    allocationPct: totalCurrentValue > 0 ? round2((b.currentValue / totalCurrentValue) * 100) : 0,
  }));

  // Sector allocation
  const sectorMap = new Map<string, number>();
  for (const s of holdingsWithAlloc) {
    if (s.currentValue !== null) sectorMap.set(s.sector, (sectorMap.get(s.sector) ?? 0) + s.currentValue);
  }
  const sectorAllocation: AllocationSlice[] = Array.from(sectorMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({
      name,
      value: round2(value),
      pct: totalCurrentValue > 0 ? round2((value / totalCurrentValue) * 100) : 0,
    }));

  const today = todayStr ?? new Date().toISOString().slice(0, 10);
  // XIRR/CAGR need a complete terminal value — suppress them while any active holding is unpriced.
  if (allPriced && totalCurrentValue > 0) {
    allFlows.push({ date: today, amount: totalCurrentValue });
  }
  const xirrPct = allPriced ? calculateXirr(allFlows) : null;

  let cagrPct: number | null = null;
  if (allPriced && earliestBuyDate && totalInvested > 0 && totalCurrentValue > 0) {
    const years = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${earliestBuyDate}T00:00:00Z`)) / (365.25 * 86400000);
    if (years >= 0.25) {
      cagrPct = round2((Math.pow(totalCurrentValue / totalInvested, 1 / years) - 1) * 100);
    }
  }

  const profitableCount = holdingsWithAlloc.filter((h) => h.unrealizedPnl !== null && h.unrealizedPnl > 0).length;
  const lossMakingCount = holdingsWithAlloc.filter((h) => h.unrealizedPnl !== null && h.unrealizedPnl < 0).length;
  const topHoldingPct = holdingsWithAlloc.reduce((m, h) => Math.max(m, h.allocationPct), 0);
  const concentrationRisk: "Low" | "Moderate" | "High" =
    topHoldingPct >= 35 ? "High" : topHoldingPct >= 20 ? "Moderate" : "Low";

  return {
    holdings: holdingsWithAlloc,
    brokers: brokerSummaries,
    sectorAllocation,
    lifetimeBuyAmount: round2(lifetimeBuyAmount),
    lifetimeSellAmount: round2(lifetimeSellAmount),
    netCashInvested: round2(lifetimeBuyAmount - lifetimeSellAmount),
    totalInvested,
    totalCurrentValue,
    totalUnrealizedPnl,
    pricedInvestedAmount,
    pricedCount,
    unpricedCount,
    allPriced,
    totalRealizedPnl,
    totalDividends,
    totalPnl,
    totalPnlPct,
    overallPnlPct,
    todayPnl,
    xirrPct,
    cagrPct,
    profitableCount,
    lossMakingCount,
    topHoldingPct,
    concentrationRisk,
    txIntel: {
      buyCount,
      sellCount,
      totalSharesBought: round4(totalSharesBought),
      totalSharesSold: round4(totalSharesSold),
      realizedProfits: round2(realizedProfits),
      realizedLosses: round2(realizedLosses),
      totalCharges: round2(totalCharges),
      bestTrade,
      worstTrade,
    },
  };
}
