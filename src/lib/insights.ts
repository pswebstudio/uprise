/**
 * Rule-based "Habit to Spend" cross-module insight (no AI needed).
 * Descriptive only — never causal (never uses "because"), never financial advice.
 */

export type InsightHabit = {
  id: string;
  name: string;
  targetPerDay: number;
};

export type InsightHabitLog = {
  habitId: string;
  logDate: string; // YYYY-MM-DD
  count: number;
};

export type InsightCashFlow = {
  entryDate: string; // YYYY-MM-DD
  type: "income" | "expense";
  category: string;
  amount: number;
};

export type HabitToSpendInsight = {
  habitId: string;
  habitName: string;
  avgDoneSpend: number;
  avgSkippedSpend: number;
  gapPct: number; // positive means lower spend on done days
  doneDays: number;
  skippedDays: number;
  confidence: "high" | "low";
  message: string;
};

const EXCLUDED_CATEGORIES = new Set(["rent", "bills", "emi", "investments"]);

export function toTimezoneDateKey(date: Date, timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "1970";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function isDiscretionaryExpense(entry: InsightCashFlow): boolean {
  if (entry.type !== "expense") return false;
  return !EXCLUDED_CATEGORIES.has(entry.category.trim().toLowerCase());
}

export function computeHabitToSpendInsight(params: {
  habits: InsightHabit[];
  habitLogs: InsightHabitLog[];
  cashFlowEntries: InsightCashFlow[];
  timezone?: string;
  now?: Date;
}): HabitToSpendInsight | null {
  const { habits, habitLogs, cashFlowEntries, timezone = "Asia/Kolkata", now = new Date() } = params;

  const todayKey = toTimezoneDateKey(now, timezone);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const windowDays = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const dt = new Date(Date.UTC(ty, tm - 1, td - i));
    windowDays.add(dt.toISOString().slice(0, 10));
  }

  // Group discretionary spend by logged day (ignore days with NO cash-flow entries)
  const loggedDays = new Set<string>();
  const discretionaryByDay = new Map<string, number>();

  for (const cf of cashFlowEntries) {
    if (!windowDays.has(cf.entryDate)) continue;
    loggedDays.add(cf.entryDate);
    if (isDiscretionaryExpense(cf)) {
      discretionaryByDay.set(cf.entryDate, (discretionaryByDay.get(cf.entryDate) ?? 0) + cf.amount);
    }
  }

  if (loggedDays.size < 14) {
    return null;
  }

  // Map habitId -> Set of done dates
  const doneByHabit = new Map<string, Set<string>>();
  for (const log of habitLogs) {
    if (!windowDays.has(log.logDate)) continue;
    const habit = habits.find((h) => h.id === log.habitId);
    if (!habit) continue;
    if (log.count >= habit.targetPerDay) {
      let set = doneByHabit.get(habit.id);
      if (!set) {
        set = new Set<string>();
        doneByHabit.set(habit.id, set);
      }
      set.add(log.logDate);
    }
  }

  let best: HabitToSpendInsight | null = null;

  for (const habit of habits) {
    const doneSet = doneByHabit.get(habit.id) ?? new Set<string>();
    let doneSum = 0;
    let doneCount = 0;
    let skippedSum = 0;
    let skippedCount = 0;

    for (const day of loggedDays) {
      const spend = discretionaryByDay.get(day) ?? 0;
      if (doneSet.has(day)) {
        doneSum += spend;
        doneCount++;
      } else {
        skippedSum += spend;
        skippedCount++;
      }
    }

    if (doneCount < 7 || skippedCount < 7) continue;

    const avgDone = doneSum / doneCount;
    const avgSkipped = skippedSum / skippedCount;
    if (avgSkipped === 0 && avgDone === 0) continue;

    const base = avgSkipped > 0 ? avgSkipped : avgDone;
    const rawGapPct = ((avgSkipped - avgDone) / base) * 100;
    const absGap = Math.abs(rawGapPct);

    if (absGap < 15) continue;

    if (!best || absGap > Math.abs(best.gapPct)) {
      const roundedDone = Math.round(avgDone);
      const roundedSkipped = Math.round(avgSkipped);
      const roundedPct = Math.round(absGap);
      const direction = rawGapPct >= 0 ? "less" : "more";
      const confidence = doneCount < 10 || skippedCount < 10 ? "low" : "high";

      best = {
        habitId: habit.id,
        habitName: habit.name,
        avgDoneSpend: roundedDone,
        avgSkippedSpend: roundedSkipped,
        gapPct: Math.round(rawGapPct),
        doneDays: doneCount,
        skippedDays: skippedCount,
        confidence,
        message: `On days you completed ${habit.name}, you spent about ₹${roundedDone.toLocaleString("en-IN")} on discretionary categories vs ₹${roundedSkipped.toLocaleString("en-IN")} on other days (${roundedPct}% ${direction}).`,
      };
    }
  }

  return best;
}
