import { and, asc, eq, gte } from "drizzle-orm";
import { batchQueries, db } from "@/db";
import {
  badHabitIncidents,
  badHabits,
  focusSessions,
  goalMilestones,
  goals,
  habitLogs,
  habits,
  journalEntries,
  moodLogs,
  routineItems,
  routineLogs,
  routines,
  tasks,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { addDays, hourIn, todayIn } from "@/lib/dates";

export type Habit = typeof habits.$inferSelect;
export type RoutineItem = typeof routineItems.$inferSelect;
export type Routine = typeof routines.$inferSelect;
export type BadHabit = typeof badHabits.$inferSelect;
export type Goal = typeof goals.$inferSelect;
export type Milestone = typeof goalMilestones.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;

/** Loads everything the metric engine needs in one parallel round trip (all rows scoped to the user). */
export async function loadSnapshot(user: SessionUser, days = 400) {
  const tz = user.timezone;
  const uid = user.id;
  const today = todayIn(tz);
  const from = addDays(today, -days);
  const fromTs = new Date(Date.now() - (days + 1) * 86400000);

  const [
    habitRows,
    habitLogRows,
    routineRows,
    itemRows,
    itemLogRows,
    badRows,
    incRows,
    goalRows,
    msRows,
    taskRows,
    focusRows,
    journalRows,
    moodRows,
  ] = await batchQueries([
    () => db.select().from(habits).where(eq(habits.userId, uid)).orderBy(asc(habits.createdAt)),
    () => db.select().from(habitLogs).where(and(eq(habitLogs.userId, uid), gte(habitLogs.logDate, from))),
    () => db.select().from(routines).where(eq(routines.userId, uid)).orderBy(asc(routines.sortOrder), asc(routines.createdAt)),
    () => db.select().from(routineItems).where(eq(routineItems.userId, uid)).orderBy(asc(routineItems.sortOrder), asc(routineItems.startTime)),
    () => db.select().from(routineLogs).where(and(eq(routineLogs.userId, uid), gte(routineLogs.logDate, from))),
    () => db.select().from(badHabits).where(eq(badHabits.userId, uid)).orderBy(asc(badHabits.createdAt)),
    () => db.select().from(badHabitIncidents).where(eq(badHabitIncidents.userId, uid)).orderBy(asc(badHabitIncidents.occurredAt)),
    () => db.select().from(goals).where(eq(goals.userId, uid)).orderBy(asc(goals.createdAt)),
    () => db.select().from(goalMilestones).where(eq(goalMilestones.userId, uid)).orderBy(asc(goalMilestones.sortOrder), asc(goalMilestones.createdAt)),
    () => db.select().from(tasks).where(eq(tasks.userId, uid)).orderBy(asc(tasks.createdAt)),
    () => db.select().from(focusSessions).where(and(eq(focusSessions.userId, uid), gte(focusSessions.startedAt, fromTs))).orderBy(asc(focusSessions.startedAt)),
    () => db.select().from(journalEntries).where(and(eq(journalEntries.userId, uid), gte(journalEntries.entryDate, from))).orderBy(asc(journalEntries.entryDate)),
    () => db.select().from(moodLogs).where(and(eq(moodLogs.userId, uid), gte(moodLogs.logDate, from))).orderBy(asc(moodLogs.loggedAt)),
  ] as const);

  return {
    user,
    tz,
    today,
    weekStart: user.settings.weekStart,
    habits: habitRows,
    habitLogs: habitLogRows,
    routines: routineRows,
    items: itemRows,
    itemLogs: itemLogRows,
    bad: badRows,
    incidents: incRows.map((i) => ({ ...i, day: todayIn(tz, i.occurredAt), hour: hourIn(i.occurredAt, tz) })),
    goals: goalRows,
    milestones: msRows,
    tasks: taskRows.map((t) => ({ ...t, doneDay: t.completedAt ? todayIn(tz, t.completedAt) : null })),
    focus: focusRows.map((f) => ({ ...f, day: todayIn(tz, f.startedAt) })),
    journal: journalRows,
    moods: moodRows,
  };
}

export type Snap = Awaited<ReturnType<typeof loadSnapshot>>;
