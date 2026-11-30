import { eq } from "drizzle-orm";
import { batchQueries, db } from "@/db";
import {
  achievements,
  badHabitIncidents,
  badHabits,
  focusSessions,
  futureVision,
  goalMilestones,
  goals,
  habitLogs,
  habits,
  journalEntries,
  moodLogs,
  notifications,
  routineItems,
  routineLogs,
  routines,
  tasks,
  userAchievements,
} from "@/db/schema";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const id = user.id;
  const [r, ri, rl, h, hl, bh, bhi, g, gm, fv, t, fs, je, ml, ua, n, ach] = await batchQueries([
    () => db.select().from(routines).where(eq(routines.userId, id)),
    () => db.select().from(routineItems).where(eq(routineItems.userId, id)),
    () => db.select().from(routineLogs).where(eq(routineLogs.userId, id)),
    () => db.select().from(habits).where(eq(habits.userId, id)),
    () => db.select().from(habitLogs).where(eq(habitLogs.userId, id)),
    () => db.select().from(badHabits).where(eq(badHabits.userId, id)),
    () => db.select().from(badHabitIncidents).where(eq(badHabitIncidents.userId, id)),
    () => db.select().from(goals).where(eq(goals.userId, id)),
    () => db.select().from(goalMilestones).where(eq(goalMilestones.userId, id)),
    () => db.select().from(futureVision).where(eq(futureVision.userId, id)),
    () => db.select().from(tasks).where(eq(tasks.userId, id)),
    () => db.select().from(focusSessions).where(eq(focusSessions.userId, id)),
    () => db.select().from(journalEntries).where(eq(journalEntries.userId, id)),
    () => db.select().from(moodLogs).where(eq(moodLogs.userId, id)),
    () => db.select().from(userAchievements).where(eq(userAchievements.userId, id)),
    () => db.select().from(notifications).where(eq(notifications.userId, id)),
    () => db.select().from(achievements),
  ] as const);
  const payload = {
    exportedAt: new Date().toISOString(),
    profile: { email: user.email, fullName: user.fullName, timezone: user.timezone },
    settings: user.settings,
    routines: r,
    routine_items: ri,
    routine_logs: rl,
    habits: h,
    habit_logs: hl,
    bad_habits: bh,
    bad_habit_incidents: bhi,
    goals: g,
    goal_milestones: gm,
    future_vision: fv[0] ?? null,
    tasks: t,
    focus_sessions: fs,
    journal_entries: je,
    mood_logs: ml,
    user_achievements: ua.map((u) => ({ ...u, achievement: ach.find((a) => a.id === u.achievementId)?.code })),
    notifications: n,
  };
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="habit-pulse-export-${new Date().toISOString().slice(0, 10)}.json"`,
    },
  });
}
