import { and, count, eq, sum } from "drizzle-orm";
import { batchQueries, db } from "@/db";
import {
  achievements,
  badHabitIncidents,
  focusSessions,
  goalMilestones,
  goals,
  habitLogs,
  journalEntries,
  notifications,
  routineLogs,
  tasks,
  userAchievements,
} from "@/db/schema";
import { addDays, startOfMonth, startOfWeek } from "@/lib/dates";
import type { Snap } from "@/lib/data";
import { avgPct, badStats, consistencySeries, overallStreak, periodProductivity } from "@/lib/metrics";

export async function lifetimeCounts(userId: string) {
  const n = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [checkins, routine, tasksDone, journal, resisted, milestones, goalsDone, focus, ach] = await batchQueries([
    () => n(db.select({ n: count() }).from(habitLogs).where(eq(habitLogs.userId, userId))),
    () => n(db.select({ n: count() }).from(routineLogs).where(eq(routineLogs.userId, userId))),
    () => n(db.select({ n: count() }).from(tasks).where(and(eq(tasks.userId, userId), eq(tasks.status, "done")))),
    () => n(db.select({ n: count() }).from(journalEntries).where(eq(journalEntries.userId, userId))),
    () => n(db.select({ n: count() }).from(badHabitIncidents).where(and(eq(badHabitIncidents.userId, userId), eq(badHabitIncidents.kind, "resisted")))),
    () => n(db.select({ n: count() }).from(goalMilestones).where(and(eq(goalMilestones.userId, userId), eq(goalMilestones.completed, true)))),
    () => n(db.select({ n: count() }).from(goals).where(and(eq(goals.userId, userId), eq(goals.status, "completed")))),
    () => db.select({ s: sum(focusSessions.actualMinutes) }).from(focusSessions).where(eq(focusSessions.userId, userId)),
    () =>
      db
        .select({ s: sum(achievements.xpReward) })
        .from(userAchievements)
        .innerJoin(achievements, eq(userAchievements.achievementId, achievements.id))
        .where(eq(userAchievements.userId, userId)),
  ] as const);
  return {
    checkins,
    routine,
    tasksDone,
    journal,
    resisted,
    milestones,
    goalsDone,
    focusMin: Number(focus[0]?.s ?? 0),
    achievementXp: Number(ach[0]?.s ?? 0),
  };
}

export type Lifetime = Awaited<ReturnType<typeof lifetimeCounts>>;

export function xpBreakdown(l: Lifetime) {
  const parts = [
    { label: "Habit check-ins", count: l.checkins, each: "10 XP", xp: l.checkins * 10 },
    { label: "Routine steps completed", count: l.routine, each: "3 XP", xp: l.routine * 3 },
    { label: "Tasks completed", count: l.tasksDone, each: "5 XP", xp: l.tasksDone * 5 },
    { label: "Focus minutes", count: l.focusMin, each: "0.5 XP", xp: Math.round(l.focusMin * 0.5) },
    { label: "Journal entries", count: l.journal, each: "15 XP", xp: l.journal * 15 },
    { label: "Urges resisted", count: l.resisted, each: "10 XP", xp: l.resisted * 10 },
    { label: "Milestones reached", count: l.milestones, each: "25 XP", xp: l.milestones * 25 },
    { label: "Goals completed", count: l.goalsDone, each: "100 XP", xp: l.goalsDone * 100 },
    { label: "Badges unlocked", count: 0, each: "varies", xp: l.achievementXp },
  ];
  const total = parts.reduce((a, p) => a + p.xp, 0);
  const level = Math.floor(Math.sqrt(total / 100)) + 1;
  const floor = 100 * (level - 1) ** 2;
  const next = 100 * level ** 2;
  return { parts, total, level, floor, next, pct: Math.round(((total - floor) / (next - floor)) * 100) };
}

/* ───────── badges ───────── */

type Metric = "checkins" | "streak" | "journal" | "focusMin" | "tasks" | "goals" | "clean" | "resisted" | "milestones" | "level";

export const BADGES: { code: string; name: string; description: string; icon: string; xp: number; metric: Metric; target: number }[] = [
  { code: "first_checkin", name: "First Step", description: "Complete your first habit check-in", icon: "footprints", xp: 20, metric: "checkins", target: 1 },
  { code: "checkins_50", name: "Showing Up", description: "Reach 50 habit check-ins", icon: "check", xp: 60, metric: "checkins", target: 50 },
  { code: "checkins_250", name: "Quiet Consistency", description: "Reach 250 habit check-ins", icon: "gem", xp: 150, metric: "checkins", target: 250 },
  { code: "streak_3", name: "Warming Up", description: "Stay active 3 days in a row", icon: "flame", xp: 30, metric: "streak", target: 3 },
  { code: "streak_7", name: "One Full Week", description: "Stay active 7 days in a row", icon: "flame", xp: 75, metric: "streak", target: 7 },
  { code: "streak_30", name: "Habit Formed", description: "Stay active 30 days in a row", icon: "flame", xp: 250, metric: "streak", target: 30 },
  { code: "first_journal", name: "Dear Diary", description: "Write your first journal entry", icon: "book", xp: 20, metric: "journal", target: 1 },
  { code: "journal_10", name: "Reflective", description: "Write 10 journal entries", icon: "book", xp: 80, metric: "journal", target: 10 },
  { code: "focus_1h", name: "In The Zone", description: "Log 1 hour of focused work", icon: "timer", xp: 30, metric: "focusMin", target: 60 },
  { code: "focus_10h", name: "Deep Worker", description: "Log 10 hours of focused work", icon: "brain", xp: 120, metric: "focusMin", target: 600 },
  { code: "tasks_25", name: "Getting Things Done", description: "Complete 25 tasks", icon: "list", xp: 70, metric: "tasks", target: 25 },
  { code: "milestones_5", name: "Milestone Maker", description: "Reach 5 goal milestones", icon: "flag", xp: 80, metric: "milestones", target: 5 },
  { code: "goal_1", name: "Goal Getter", description: "Complete a goal", icon: "target", xp: 150, metric: "goals", target: 1 },
  { code: "clean_7", name: "One Week Clear", description: "7 days without a tracked bad habit", icon: "shield", xp: 70, metric: "clean", target: 7 },
  { code: "clean_30", name: "A Month Of Control", description: "30 days without a tracked bad habit", icon: "shield", xp: 250, metric: "clean", target: 30 },
  { code: "resist_5", name: "Urge Surfer", description: "Resist 5 urges and log them", icon: "waves", xp: 80, metric: "resisted", target: 5 },
  { code: "level_5", name: "Level 5", description: "Reach level 5", icon: "trophy", xp: 100, metric: "level", target: 5 },
];

export function badgeStats(snap: Snap, l: Lifetime) {
  const clean = Math.max(0, ...snap.bad.filter((b) => !b.archived).map((b) => badStats(snap, b).daysClean));
  return {
    checkins: l.checkins,
    streak: overallStreak(snap).best,
    journal: l.journal,
    focusMin: l.focusMin,
    tasks: l.tasksDone,
    goals: l.goalsDone,
    clean,
    resisted: l.resisted,
    milestones: l.milestones,
    level: xpBreakdown(l).level,
  } satisfies Record<Metric, number>;
}

export async function syncBadges(userId: string, stats: Record<Metric, number>) {
  await db
    .insert(achievements)
    .values(BADGES.map((b) => ({ code: b.code, name: b.name, description: b.description, icon: b.icon, xpReward: b.xp })))
    .onConflictDoNothing();
  const [catalog, unlocked] = await Promise.all([
    db.select().from(achievements),
    db.select().from(userAchievements).where(eq(userAchievements.userId, userId)),
  ]);
  const have = new Set(unlocked.map((u) => u.achievementId));
  const fresh = catalog.filter((a) => {
    const b = BADGES.find((x) => x.code === a.code);
    return b && !have.has(a.id) && stats[b.metric] >= b.target;
  });
  if (fresh.length) {
    await db.insert(userAchievements).values(fresh.map((a) => ({ userId, achievementId: a.id }))).onConflictDoNothing();
    await db
      .insert(notifications)
      .values(
        fresh.map((a) => ({
          userId,
          type: "achievement",
          title: `Badge unlocked: ${a.name}`,
          body: `${a.description} (+${a.xpReward} XP)`,
          link: "/achievements",
          dedupeKey: `badge:${a.code}`,
        })),
      )
      .onConflictDoNothing();
  }
  const now = await db.select().from(userAchievements).where(eq(userAchievements.userId, userId));
  const at = new Map(now.map((u) => [u.achievementId, u.unlockedAt]));
  return BADGES.map((b) => {
    const row = catalog.find((c) => c.code === b.code);
    return { ...b, unlockedAt: row ? at.get(row.id) ?? null : null, progress: Math.min(stats[b.metric], b.target) };
  });
}

/* ───────── challenges ───────── */

export function challenges(snap: Snap) {
  const ws = startOfWeek(snap.today, snap.weekStart);
  const ms = startOfMonth(snap.today);
  const checkins = (from: string) => snap.habitLogs.filter((l) => l.logDate >= from).length;
  const w = periodProductivity(snap, ws, snap.today);
  const m = periodProductivity(snap, ms, snap.today);
  const activeDays = consistencySeries(snap, ms, snap.today).filter((d) => d.done > 0).length;
  const monthAvg = avgPct(consistencySeries(snap, ms, snap.today)) ?? 0;
  const monthMilestones = snap.milestones.filter((x) => x.completedAt && x.completedAt >= new Date(ms + "T00:00:00Z")).length;
  return {
    weekly: [
      { id: "w1", title: "Show up", description: "Complete 15 habit check-ins this week", progress: checkins(ws), target: 15, unit: "" },
      { id: "w2", title: "Deep focus", description: "Log 3 hours of focused work", progress: w.focusMin, target: 180, unit: "min" },
      { id: "w3", title: "Reflect", description: "Write 4 journal entries", progress: w.journalDays, target: 4, unit: "" },
      { id: "w4", title: "Clear the deck", description: "Complete 8 tasks", progress: w.tasksDone, target: 8, unit: "" },
    ],
    monthly: [
      { id: "m1", title: "Active days", description: "Complete at least one habit or routine step on 20 days", progress: activeDays, target: 20, unit: "" },
      { id: "m2", title: "Focus hours", description: "Log 12 hours of focused work", progress: m.focusMin, target: 720, unit: "min" },
      { id: "m3", title: "Steady month", description: "Hold an average daily completion of 70%", progress: monthAvg, target: 70, unit: "%" },
      { id: "m4", title: "Move goals forward", description: "Reach 3 goal milestones", progress: monthMilestones, target: 3, unit: "" },
    ],
    weekStart: ws,
    monthStart: ms,
    nextWeek: addDays(ws, 7),
  };
}
