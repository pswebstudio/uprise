/**
 * Deterministic 30-day Indian sample dataset for Demo Mode.
 * Zero DB writes and zero OpenAI calls.
 */

export type DemoHabit = {
  id: string;
  name: string;
  target: number;
  streak: number;
  completedDates: string[]; // YYYY-MM-DD
};

export type DemoCashFlowEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  type: "income" | "expense";
  category: string;
  amount: number;
  mode: "UPI" | "Card" | "Cash" | "Bank";
  note: string;
};

export type DemoHolding = {
  id: string;
  kind: "mutual_fund" | "share";
  name: string;
  symbolOrCode: string;
  invested: number;
  currentValue: number;
  units: number;
  label: "Sample data";
};

export type DemoDataset = {
  version: number;
  generatedForDate: string;
  habits: DemoHabit[];
  cashFlow: DemoCashFlowEntry[];
  holdings: DemoHolding[];
  monthlySipTarget: number;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addDays(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export function generateDemoDataset(todayIso?: string): DemoDataset {
  const endDate = todayIso ?? new Date().toISOString().slice(0, 10);
  const rand = mulberry32(20261215);

  // 30-day window: day 0 .. day 29 (ending today)
  const days: string[] = [];
  for (let i = -29; i <= 0; i++) {
    days.push(addDays(endDate, i));
  }

  // Morning Workout: ~18 of 30 days, including today + last 4 days for active streak
  const workoutSet = new Set<string>();
  for (let i = 0; i < days.length; i++) {
    const isRecentStreak = i >= 26; // last 4 days
    if (isRecentStreak || (i % 5 !== 2 && rand() < 0.65)) {
      if (workoutSet.size < 18 || isRecentStreak) {
        workoutSet.add(days[i]);
      }
    }
  }
  // Ensure exactly 18 workout days if needed
  for (let i = 0; i < days.length && workoutSet.size < 18; i++) {
    workoutSet.add(days[i]);
  }

  const skillDates = days.filter((_, i) => i >= 25 || rand() < 0.7);
  const noImpulseDates = days.filter((_, i) => i >= 27 || rand() < 0.65);

  const habits: DemoHabit[] = [
    {
      id: "demo-habit-workout",
      name: "Morning Workout",
      target: 1,
      streak: 4,
      completedDates: days.filter((d) => workoutSet.has(d)),
    },
    {
      id: "demo-habit-skill",
      name: "30 Min Skill Building",
      target: 1,
      streak: 5,
      completedDates: skillDates,
    },
    {
      id: "demo-habit-impulse",
      name: "No Impulse Spending",
      target: 1,
      streak: 3,
      completedDates: noImpulseDates,
    },
  ];

  const cashFlow: DemoCashFlowEntry[] = [];
  // Salary on day 0 of window
  cashFlow.push({
    id: "demo-cf-salary",
    date: days[0],
    type: "income",
    category: "Salary",
    amount: 55000,
    mode: "Bank",
    note: "Monthly salary",
  });

  // Rent on day 1
  cashFlow.push({
    id: "demo-cf-rent",
    date: days[1],
    type: "expense",
    category: "Rent",
    amount: 14000,
    mode: "UPI",
    note: "Apartment rent",
  });

  // Subscriptions & Bills
  cashFlow.push(
    {
      id: "demo-cf-sub-1",
      date: days[4],
      type: "expense",
      category: "Subscriptions",
      amount: 649,
      mode: "Card",
      note: "Streaming & cloud",
    },
    {
      id: "demo-cf-bill-1",
      date: days[7],
      type: "expense",
      category: "Bills",
      amount: 1850,
      mode: "UPI",
      note: "Electricity & broadband",
    },
  );

  // Daily discretionary spend (Food + Shopping) ~30% lower on workout days
  days.forEach((d, idx) => {
    const didWorkout = workoutSet.has(d);
    const noise = 0.92 + rand() * 0.16; // 0.92 .. 1.08
    const baseFood = didWorkout ? 260 : 380;
    const foodAmt = Math.round(baseFood * noise);

    cashFlow.push({
      id: `demo-cf-food-${idx}`,
      date: d,
      type: "expense",
      category: "Food",
      amount: foodAmt,
      mode: idx % 3 === 0 ? "Cash" : "UPI",
      note: "Meals & coffee",
    });

    if (idx % 2 === 0) {
      const baseShop = didWorkout ? 180 : 260;
      cashFlow.push({
        id: `demo-cf-shop-${idx}`,
        date: d,
        type: "expense",
        category: "Shopping",
        amount: Math.round(baseShop * noise),
        mode: "Card",
        note: "Essentials",
      });
    }

    if (idx % 4 === 1) {
      cashFlow.push({
        id: `demo-cf-trans-${idx}`,
        date: d,
        type: "expense",
        category: "Transport",
        amount: 120 + Math.round(rand() * 80),
        mode: "UPI",
        note: "Metro & auto",
      });
    }
  });

  // Sample SIP + 2 mutual funds + 3 shares (~₹3.2 lakh)
  const holdings: DemoHolding[] = [
    {
      id: "demo-mf-1",
      kind: "mutual_fund",
      name: "Nifty 50 Index Direct Growth",
      symbolOrCode: "SAMPLE-NIFTY50",
      invested: 95000,
      currentValue: 112400,
      units: 510.9,
      label: "Sample data",
    },
    {
      id: "demo-mf-2",
      kind: "mutual_fund",
      name: "Flexi Cap Equity Direct Growth",
      symbolOrCode: "SAMPLE-FLEXI",
      invested: 72000,
      currentValue: 84600,
      units: 1240.5,
      label: "Sample data",
    },
    {
      id: "demo-sh-1",
      kind: "share",
      name: "Large Cap IT Services",
      symbolOrCode: "SAMPLE-IT",
      invested: 42000,
      currentValue: 48500,
      units: 12,
      label: "Sample data",
    },
    {
      id: "demo-sh-2",
      kind: "share",
      name: "Private Sector Bank",
      symbolOrCode: "SAMPLE-BANK",
      invested: 38000,
      currentValue: 43200,
      units: 25,
      label: "Sample data",
    },
    {
      id: "demo-sh-3",
      kind: "share",
      name: "Consumer Staples Ltd",
      symbolOrCode: "SAMPLE-FMCG",
      invested: 28000,
      currentValue: 31300,
      units: 14,
      label: "Sample data",
    },
  ];

  return {
    version: 1,
    generatedForDate: endDate,
    habits,
    cashFlow,
    holdings,
    monthlySipTarget: 10000,
  };
}
