export type CashFlowPoint = {
  date: Date | string;
  amount: number; // negative for outflow (investment), positive for inflow (redemption / current value)
};

/**
 * Computes annualized XIRR using Newton-Raphson.
 * Returns decimal rate (e.g. 0.12 for 12% p.a.), or null if it cannot converge.
 */
export function calculateXirr(cashFlows: CashFlowPoint[], guess = 0.1): number | null {
  if (cashFlows.length < 2) return null;

  const parsed = cashFlows
    .map((cf) => ({
      t: typeof cf.date === "string" ? new Date(cf.date).getTime() : cf.date.getTime(),
      amount: cf.amount,
    }))
    .sort((a, b) => a.t - b.t);

  const hasNeg = parsed.some((p) => p.amount < 0);
  const hasPos = parsed.some((p) => p.amount > 0);
  if (!hasNeg || !hasPos) return null;

  const t0 = parsed[0].t;
  const MS_PER_YEAR = 365 * 24 * 60 * 60 * 1000;
  const years = parsed.map((p) => (p.t - t0) / MS_PER_YEAR);

  let rate = guess;
  for (let iter = 0; iter < 100; iter++) {
    let f = 0;
    let df = 0;
    for (let i = 0; i < parsed.length; i++) {
      const y = years[i];
      const base = 1 + rate;
      if (base <= 0) {
        rate = -0.99;
        break;
      }
      const factor = Math.pow(base, -y);
      f += parsed[i].amount * factor;
      df -= y * parsed[i].amount * factor / base;
    }

    if (Math.abs(f) < 1e-6) {
      return Number.isFinite(rate) ? rate : null;
    }
    if (Math.abs(df) < 1e-12) return null;

    const nextRate = rate - f / df;
    if (!Number.isFinite(nextRate)) return null;
    if (Math.abs(nextRate - rate) < 1e-7) return nextRate;
    rate = Math.max(-0.999, Math.min(100, nextRate));
  }

  return null;
}
