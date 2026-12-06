import type { cashFlowEntries, financialProfiles } from "@/db/schema";
import { addMonths, fmtDate, startOfMonth } from "@/lib/dates";
import type { PortfolioSummary } from "@/lib/investments";

export type CashRow = typeof cashFlowEntries.$inferSelect;
export type FinancialProfile = typeof financialProfiles.$inferSelect | null;

export type HealthCategory = {
  key: string;
  label: string;
  score: number | null;
  weight: number;
  hasData: boolean;
  summary: string;
  explanation: string;
};

export type MonthlyHealthPoint = {
  month: string;
  label: string;
  score: number | null;
  income: number;
  expenses: number;
  savingsRate: number | null;
};

export type FinancialHealthReport = {
  score: number | null;
  hasAnyData: boolean;
  isIncomplete: boolean;
  missingFactors: string[];
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlySavings: number;
  savingsRate: number | null;
  portfolioValue: number;
  emergencyFund: number;
  emergencyMonths: number | null;
  monthlyDebtPayment: number;
  totalDebt: number;
  dtiRatio: number | null;
  categories: HealthCategory[];
  positives: string[];
  negatives: string[];
  suggestions: string[];
  history: MonthlyHealthPoint[];
};

const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, Math.round(n)));

function computeMonthStats(rows: CashRow[], monthStart: string, monthEnd: string) {
  let income = 0;
  let expenses = 0;
  const dailyExpenses = new Map<string, number>();

  for (const r of rows) {
    if (r.entryDate < monthStart || r.entryDate > monthEnd) continue;
    if (r.type === "income") income += r.amount;
    else {
      expenses += r.amount;
      dailyExpenses.set(r.entryDate, (dailyExpenses.get(r.entryDate) ?? 0) + r.amount);
    }
  }
  return { income, expenses, dailyExpenses };
}

export function computeFinancialHealth({
  cashRows,
  portfolio,
  profile,
  today,
}: {
  cashRows: CashRow[];
  portfolio: PortfolioSummary;
  profile: FinancialProfile;
  today: string;
}): FinancialHealthReport {
  const monthStart = startOfMonth(today);
  const nextMonthStart = addMonths(monthStart, 1);
  const { income, expenses, dailyExpenses } = computeMonthStats(cashRows, monthStart, today);

  // If current month has no data yet, also check last 30 days / previous month for baseline context
  const hasCashData = income > 0 || expenses > 0;
  const monthlySavings = income - expenses;
  const savingsRate = income > 0 ? (monthlySavings / income) * 100 : null;

  const emergencyFund = profile?.emergencyFund ?? 0;
  const monthlyDebtPayment = profile?.monthlyDebtPayment ?? 0;
  const totalDebt = profile?.totalDebt ?? 0;
  const targetSavingsRate = profile?.targetSavingsRate ?? 20;

  const emergencyMonths = expenses > 0 && emergencyFund > 0 ? emergencyFund / expenses : null;
  const dtiRatio = income > 0 && monthlyDebtPayment > 0 ? (monthlyDebtPayment / income) * 100 : null;

  const missingFactors: string[] = [];
  if (income === 0) missingFactors.push("Monthly income (Daily Cash Flow)");
  if (expenses === 0) missingFactors.push("Monthly expenses (Daily Cash Flow)");
  if (!profile || profile.emergencyFund === 0) missingFactors.push("Emergency fund balance");
  if (portfolio.holdings.length === 0) missingFactors.push("Share investments");
  if (!profile) missingFactors.push("Debt obligations (if any)");

  // 1. Savings Rate (weight 30)
  let savingsScore: number | null = null;
  if (income > 0) {
    const rate = ((income - expenses) / income) * 100;
    if (rate >= targetSavingsRate) {
      savingsScore = clamp(80 + ((rate - targetSavingsRate) / Math.max(10, 50 - targetSavingsRate)) * 20);
    } else if (rate >= 0) {
      savingsScore = clamp(35 + (rate / Math.max(1, targetSavingsRate)) * 45);
    } else {
      savingsScore = clamp(35 + rate * 0.8);
    }
  }

  // 2. Spending Consistency (weight 20)
  let consistencyScore: number | null = null;
  if (dailyExpenses.size >= 3) {
    const vals = Array.from(dailyExpenses.values());
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    // Lower variance in daily spend = higher predictability (cv 0.3 -> ~90, cv 1.5 -> ~45)
    consistencyScore = clamp(100 - cv * 38);
  } else if (expenses > 0 && income > 0) {
    // Fallback when fewer than 3 expense days logged: ratio of expenses to income
    consistencyScore = clamp(100 - Math.max(0, (expenses / income - 0.5) * 80));
  }

  // 3. Emergency Fund (weight 20) - only scored if user recorded an emergency fund (>0)
  let emergencyScore: number | null = null;
  if (emergencyFund > 0 && expenses > 0) {
    const months = emergencyFund / expenses;
    // 6+ months = 100, 3 months = 70, 1 month = 40
    emergencyScore = clamp(months >= 6 ? 100 : 20 + (months / 6) * 80);
  } else if (emergencyFund > 0) {
    emergencyScore = 75;
  }

  // 4. Investment Allocation (weight 15) - only scored if user has holdings
  let investmentScore: number | null = null;
  if (portfolio.holdings.length > 0 && portfolio.totalCurrentValue > 0) {
    const totalAssets = portfolio.totalCurrentValue + Math.max(0, emergencyFund) + Math.max(0, monthlySavings);
    const allocPct = totalAssets > 0 ? (portfolio.totalCurrentValue / totalAssets) * 100 : 100;
    // Healthy allocation between 20% and 80%
    if (allocPct >= 20 && allocPct <= 85) {
      investmentScore = clamp(75 + (portfolio.totalUnrealizedPnl >= 0 ? 15 : 5));
    } else {
      investmentScore = clamp(65);
    }
  }

  // 5. Debt Obligations (weight 15) - only scored if user recorded debt or debt payment
  let debtScore: number | null = null;
  if (profile && (monthlyDebtPayment > 0 || totalDebt > 0)) {
    if (monthlyDebtPayment === 0 && totalDebt === 0) {
      debtScore = 100;
    } else if (income > 0) {
      const dti = (monthlyDebtPayment / income) * 100;
      // DTI <= 15% = 95, 30% = 70, 50%+ = 30
      debtScore = clamp(105 - dti * 1.4);
    } else {
      debtScore = 50;
    }
  }

  const categories: HealthCategory[] = [
    {
      key: "savings",
      label: "Savings Rate",
      score: savingsScore,
      weight: 30,
      hasData: savingsScore !== null,
      summary: savingsRate !== null ? `${savingsRate.toFixed(1)}% of income saved` : "No income logged this month",
      explanation: `Compares monthly net savings against your ${targetSavingsRate}% target savings rate.`,
    },
    {
      key: "consistency",
      label: "Spending Consistency",
      score: consistencyScore,
      weight: 20,
      hasData: consistencyScore !== null,
      summary:
        dailyExpenses.size >= 3
          ? `Measured across ${dailyExpenses.size} active spending days`
          : expenses > 0
            ? "Early month spending ratio"
            : "No expenses logged this month",
      explanation: "Evaluates day-to-day spending stability and expense-to-income control.",
    },
    {
      key: "emergency",
      label: "Emergency Fund",
      score: emergencyScore,
      weight: 20,
      hasData: emergencyScore !== null,
      summary:
        emergencyMonths !== null
          ? `${emergencyMonths.toFixed(1)} months of expenses covered`
          : emergencyFund > 0
            ? `₹${emergencyFund.toLocaleString("en-IN")} saved`
            : "Not recorded yet",
      explanation: "Measures how many months of current expenses your emergency fund covers (6 months = 100).",
    },
    {
      key: "investments",
      label: "Investment Allocation",
      score: investmentScore,
      weight: 15,
      hasData: investmentScore !== null,
      summary:
        portfolio.holdings.length > 0
          ? `₹${portfolio.totalCurrentValue.toLocaleString("en-IN")} across ${portfolio.holdings.length} holding(s)`
          : "No holdings recorded",
      explanation: "Tracks portfolio participation relative to liquid reserves and holdings health.",
    },
    {
      key: "debt",
      label: "Debt Obligations",
      score: debtScore,
      weight: 15,
      hasData: debtScore !== null,
      summary:
        dtiRatio !== null
          ? `${dtiRatio.toFixed(1)}% debt-to-income ratio`
          : monthlyDebtPayment > 0
            ? `₹${monthlyDebtPayment.toLocaleString("en-IN")}/mo debt payment`
            : "Not recorded yet",
      explanation: "Evaluates monthly debt payments relative to monthly income (lower DTI = higher score).",
    },
  ];

  // Weighted average across ONLY categories with data so missing data never penalizes the user.
  const active = categories.filter((c) => c.hasData && c.score !== null);
  const weightSum = active.reduce((a, c) => a + c.weight, 0);
  const score = weightSum > 0 ? Math.round(active.reduce((a, c) => a + c.score! * c.weight, 0) / weightSum) : null;

  const positives: string[] = [];
  const negatives: string[] = [];
  const suggestions: string[] = [];

  if (savingsRate !== null) {
    if (savingsRate >= targetSavingsRate) positives.push(`Savings rate (${savingsRate.toFixed(1)}%) meets or exceeds your ${targetSavingsRate}% target.`);
    else if (savingsRate >= 0) negatives.push(`Savings rate (${savingsRate.toFixed(1)}%) is below your ${targetSavingsRate}% target.`);
    else negatives.push(`Monthly expenses exceed income by ₹${Math.abs(monthlySavings).toLocaleString("en-IN")}.`);
  }
  if (emergencyMonths !== null) {
    if (emergencyMonths >= 3) positives.push(`Emergency fund covers ${emergencyMonths.toFixed(1)} months of expenses.`);
    else negatives.push(`Emergency fund covers ${emergencyMonths.toFixed(1)} months (aim for 3–6 months).`);
  }
  if (portfolio.holdings.length > 0) {
    positives.push(`Active investment portfolio of ₹${portfolio.totalCurrentValue.toLocaleString("en-IN")}.`);
  }
  if (dtiRatio !== null) {
    if (dtiRatio <= 20) positives.push(`Healthy debt-to-income ratio (${dtiRatio.toFixed(1)}%).`);
    else negatives.push(`Debt payments take ${dtiRatio.toFixed(1)}% of monthly income.`);
  }

  if (income === 0 || expenses === 0) suggestions.push("Log both income and expenses in Daily Cash Flow to calculate your live savings rate.");
  if (savingsRate !== null && savingsRate < targetSavingsRate) {
    suggestions.push(`Trim discretionary categories or raise income to bridge the ${(targetSavingsRate - savingsRate).toFixed(1)}% savings gap.`);
  }
  if (emergencyFund === 0) suggestions.push("Record your emergency fund balance so coverage months can be factored into your score.");
  else if (emergencyMonths !== null && emergencyMonths < 6) suggestions.push("Build your emergency reserve toward 6 months of core expenses.");
  if (portfolio.holdings.length === 0) suggestions.push("Add your share or ETF holdings in Share Investments to include allocation in your score.");
  if (dtiRatio !== null && dtiRatio > 25) suggestions.push("Prioritize paying down high-interest debt to lower your debt-to-income ratio below 20%.");

  // 6-month historical trend from real cash flow records
  const history: MonthlyHealthPoint[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const ms = addMonths(monthStart, -i);
    const me = i === 0 ? today : addMonths(ms, 1);
    const mStats = computeMonthStats(cashRows, ms, i === 0 ? today : me);
    // Avoid double-counting boundary date when i > 0 by filtering < nextMonthStart
    let mInc = 0;
    let mExp = 0;
    for (const r of cashRows) {
      const inWindow = i === 0 ? r.entryDate >= ms && r.entryDate <= today : r.entryDate >= ms && r.entryDate < nextMonthStart && r.entryDate < me;
      if (!inWindow) continue;
      if (r.type === "income") mInc += r.amount;
      else mExp += r.amount;
    }
    void mStats;
    const sr = mInc > 0 ? Math.round(((mInc - mExp) / mInc) * 1000) / 10 : null;
    const mScore =
      mInc > 0
        ? clamp(
            sr! >= targetSavingsRate
              ? 80 + ((sr! - targetSavingsRate) / Math.max(10, 50 - targetSavingsRate)) * 20
              : sr! >= 0
                ? 35 + (sr! / Math.max(1, targetSavingsRate)) * 45
                : 35 + sr! * 0.8,
          )
        : null;

    history.push({
      month: ms,
      label: fmtDate(ms, { month: "short", year: "2-digit" }),
      score: mScore,
      income: Math.round(mInc),
      expenses: Math.round(mExp),
      savingsRate: sr,
    });
  }

  return {
    score,
    hasAnyData: hasCashData || portfolio.holdings.length > 0 || emergencyFund > 0 || monthlyDebtPayment > 0,
    isIncomplete: missingFactors.length > 0,
    missingFactors,
    monthlyIncome: Math.round(income * 100) / 100,
    monthlyExpenses: Math.round(expenses * 100) / 100,
    monthlySavings: Math.round(monthlySavings * 100) / 100,
    savingsRate: savingsRate !== null ? Math.round(savingsRate * 10) / 10 : null,
    portfolioValue: portfolio.totalCurrentValue,
    emergencyFund,
    emergencyMonths: emergencyMonths !== null ? Math.round(emergencyMonths * 10) / 10 : null,
    monthlyDebtPayment,
    totalDebt,
    dtiRatio: dtiRatio !== null ? Math.round(dtiRatio * 10) / 10 : null,
    categories,
    positives,
    negatives,
    suggestions,
    history,
  };
}
