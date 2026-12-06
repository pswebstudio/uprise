import type { cashFlowEntries, shareTransactions } from "@/db/schema";
import type { Snap } from "@/lib/data";
import { addDays, dateRange } from "@/lib/dates";
import { avgPct, consistencySeries, dayCompletion, periodProductivity } from "@/lib/metrics";

export type WeeklySummaryData = {
  weekStart: string;
  weekEnd: string;
  habitsCompleted: number;
  habitsDue: number;
  habitPct: number | null;
  routineDone: number;
  routinePlanned: number;
  routinePct: number | null;
  activeGoals: number;
  avgGoalProgress: number;
  tasksCompleted: number;
  tasksPending: number;
  focusMinutes: number;
  focusSessions: number;
  weeklyIncome: number;
  weeklyExpenses: number;
  weeklySavings: number;
  investmentContributions: number;
  journalEntries: number;
  milestonesReached: number;
  highlights: string[];
  hasIncompleteData: boolean;
};

export type WeeklyPriority = {
  id: string;
  title: string;
  source: string;
  completed: boolean;
};

export function buildWeeklyReport({
  snap,
  cashRows,
  txRows,
  weekStart,
  weekEnd,
}: {
  snap: Snap;
  cashRows: (typeof cashFlowEntries.$inferSelect)[];
  txRows: (typeof shareTransactions.$inferSelect)[];
  weekStart: string;
  weekEnd: string;
}): { summary: WeeklySummaryData; priorities: WeeklyPriority[] } {
  const days = dateRange(weekStart, weekEnd);
  let habitsCompleted = 0;
  let habitsDue = 0;
  let routineDone = 0;
  let routinePlanned = 0;

  for (const d of days) {
    const dc = dayCompletion(snap, d);
    habitsDue += dc.habits.length;
    habitsCompleted += dc.habits.filter((h) => h.done).length;
    routineDone += dc.routine.done;
    routinePlanned += dc.routine.planned;
  }

  const habitPct = habitsDue > 0 ? Math.round((habitsCompleted / habitsDue) * 100) : null;
  const routinePct = routinePlanned > 0 ? Math.round((routineDone / routinePlanned) * 100) : null;
  const prod = periodProductivity(snap, weekStart, weekEnd);
  const tasksPending = snap.tasks.filter((t) => t.status === "todo").length;

  const activeGoals = snap.goals.filter((g) => g.status === "active");
  const avgGoalProgress = activeGoals.length
    ? Math.round(activeGoals.reduce((a, g) => a + g.progress, 0) / activeGoals.length)
    : 0;

  let weeklyIncome = 0;
  let weeklyExpenses = 0;
  for (const c of cashRows) {
    if (c.entryDate >= weekStart && c.entryDate <= weekEnd) {
      if (c.type === "income") weeklyIncome += c.amount;
      else weeklyExpenses += c.amount;
    }
  }
  const weeklySavings = Math.round((weeklyIncome - weeklyExpenses) * 100) / 100;

  let investmentContributions = 0;
  for (const t of txRows) {
    if (t.type === "buy" && t.tradeDate >= weekStart && t.tradeDate <= weekEnd) {
      investmentContributions += t.quantity * t.price;
    }
  }

  const startTs = new Date(`${weekStart}T00:00:00Z`).getTime();
  const endTs = new Date(`${addDays(weekEnd, 1)}T00:00:00Z`).getTime();
  const milestonesReached = snap.milestones.filter((m) => {
    if (!m.completedAt) return false;
    const ms = new Date(m.completedAt).getTime();
    return ms >= startTs && ms < endTs;
  }).length;

  const weekJournals = snap.journal.filter((j) => j.entryDate >= weekStart && j.entryDate <= weekEnd);
  const highlights = weekJournals
    .map((j) => j.wins || j.accomplished)
    .filter((x): x is string => Boolean(x && x.trim()))
    .slice(0, 3);

  const avgConsistency = avgPct(consistencySeries(snap, weekStart, weekEnd));
  if (highlights.length === 0 && avgConsistency !== null && avgConsistency >= 70) {
    highlights.push(`Maintained ${avgConsistency}% average daily consistency this week.`);
  }
  if (milestonesReached > 0) {
    highlights.push(`Completed ${milestonesReached} goal milestone${milestonesReached === 1 ? "" : "s"}.`);
  }

  const priorities: WeeklyPriority[] = [];
  for (const g of activeGoals.slice(0, 2)) {
    priorities.push({
      id: `goal:${g.id}`,
      title: `Advance "${g.title}" (${g.progress}% done)`,
      source: "Goal",
      completed: false,
    });
  }
  const activeHabits = snap.habits.filter((h) => !h.archived);
  if (priorities.length < 3 && activeHabits.length > 0) {
    priorities.push({
      id: `habit:${activeHabits[0].id}`,
      title: `Stay consistent with "${activeHabits[0].name}"`,
      source: "Habit",
      completed: false,
    });
  }
  const openTasks = snap.tasks.filter((t) => t.status === "todo");
  for (const t of openTasks) {
    if (priorities.length >= 3) break;
    priorities.push({
      id: `task:${t.id}`,
      title: `Complete task: ${t.title}`,
      source: "Task",
      completed: false,
    });
  }
  while (priorities.length < 3) {
    priorities.push({
      id: `default:${priorities.length + 1}`,
      title: priorities.length === 0 ? "Log daily habits and routine steps" : priorities.length === 1 ? "Record daily cash flow entries" : "Write a weekly reflection in Journal",
      source: "UPRISE",
      completed: false,
    });
  }

  const hasIncompleteData =
    habitsDue === 0 || (weeklyIncome === 0 && weeklyExpenses === 0) || weekJournals.length === 0;

  return {
    summary: {
      weekStart,
      weekEnd,
      habitsCompleted,
      habitsDue,
      habitPct,
      routineDone,
      routinePlanned,
      routinePct,
      activeGoals: activeGoals.length,
      avgGoalProgress,
      tasksCompleted: prod.tasksDone,
      tasksPending,
      focusMinutes: prod.focusMin,
      focusSessions: prod.sessions,
      weeklyIncome: Math.round(weeklyIncome * 100) / 100,
      weeklyExpenses: Math.round(weeklyExpenses * 100) / 100,
      weeklySavings,
      investmentContributions: Math.round(investmentContributions * 100) / 100,
      journalEntries: weekJournals.length,
      milestonesReached,
      highlights,
      hasIncompleteData,
    },
    priorities: priorities.slice(0, 3),
  };
}
