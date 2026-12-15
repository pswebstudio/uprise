import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  badHabitIncidents,
  badHabits,
  brokerAccounts,
  cashFlowBudgets,
  cashFlowEntries,
  decisionJournal,
  dismissedInsights,
  financialProfiles,
  focusSessions,
  futureVision,
  goalMilestones,
  goals,
  habitLogs,
  habits,
  investmentGoals,
  investmentImports,
  investmentWatchlist,
  journalEntries,
  lifeEvents,
  moodLogs,
  mutualFundHoldings,
  netWorthSnapshots,
  notifications,
  portfolioSnapshots,
  routineItems,
  routineLogs,
  routines,
  shareHoldings,
  tasks,
  userAchievements,
  weeklyReviews,
} from "@/db/schema";
import { addDays, dow, hourIn, todayIn } from "@/lib/dates";

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const DAY = 86400000;

/** A UTC instant whose wall-clock time in `tz` is the given local date and hour. */
function atLocal(date: string, hour: number, minute: number, tz: string) {
  const guess = new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  let diff = hour - hourIn(guess, tz);
  if (diff > 12) diff -= 24;
  if (diff < -12) diff += 24;
  return new Date(guess.getTime() + diff * 3600000);
}

/** Wipes every tracked record for a user (keeps the account and settings).
 *  Deletes ALL user-owned tables — previously investments, cash flow, decisions
 *  etc. survived a "clear all data" even though the UI claimed otherwise. */
export async function clearUserData(userId: string) {
  await db.delete(shareHoldings).where(eq(shareHoldings.userId, userId));
  await db.delete(mutualFundHoldings).where(eq(mutualFundHoldings.userId, userId));
  await db.delete(brokerAccounts).where(eq(brokerAccounts.userId, userId));
  await db.delete(cashFlowEntries).where(eq(cashFlowEntries.userId, userId));
  await db.delete(cashFlowBudgets).where(eq(cashFlowBudgets.userId, userId));
  await db.delete(decisionJournal).where(eq(decisionJournal.userId, userId));
  await db.delete(weeklyReviews).where(eq(weeklyReviews.userId, userId));
  await db.delete(investmentWatchlist).where(eq(investmentWatchlist.userId, userId));
  await db.delete(investmentGoals).where(eq(investmentGoals.userId, userId));
  await db.delete(investmentImports).where(eq(investmentImports.userId, userId));
  await db.delete(portfolioSnapshots).where(eq(portfolioSnapshots.userId, userId));
  await db.delete(netWorthSnapshots).where(eq(netWorthSnapshots.userId, userId));
  await db.delete(financialProfiles).where(eq(financialProfiles.userId, userId));
  await db.delete(lifeEvents).where(eq(lifeEvents.userId, userId));
  await db.delete(dismissedInsights).where(eq(dismissedInsights.userId, userId));
  await db.delete(userAchievements).where(eq(userAchievements.userId, userId));
  await db.delete(routines).where(eq(routines.userId, userId));
  await db.delete(habits).where(eq(habits.userId, userId));
  await db.delete(badHabits).where(eq(badHabits.userId, userId));
  await db.delete(goals).where(eq(goals.userId, userId));
  await db.delete(tasks).where(eq(tasks.userId, userId));
  await db.delete(focusSessions).where(eq(focusSessions.userId, userId));
  await db.delete(journalEntries).where(eq(journalEntries.userId, userId));
  await db.delete(moodLogs).where(eq(moodLogs.userId, userId));
  await db.delete(notifications).where(eq(notifications.userId, userId));
  await db.delete(futureVision).where(eq(futureVision.userId, userId));
}

/** Seeds ~4 weeks of realistic sample data so every screen has something to show. */
export async function seedSampleData(userId: string, tz: string) {
  const r = rng(42);
  const now = Date.now();
  const today = todayIn(tz);
  const span = 27;
  const start = addDays(today, -span);
  const startTs = new Date(now - span * DAY);
  const past = Array.from({ length: span }, (_, i) => addDays(today, -(span - i))); // oldest → yesterday
  const trend = (i: number, base: number) => Math.min(0.95, base + (i / span) * 0.25);

  /* routines */
  const routineDefs = [
    { name: "Morning routine", period: "morning", items: [
      ["Wake up & make bed", "06:30", 10, "high", true],
      ["Drink a glass of water", "06:40", 5, "medium", false],
      ["Stretch or mobility", "06:45", 10, "medium", false],
      ["Plan the day", "07:00", 10, "high", true],
    ] },
    { name: "Afternoon routine", period: "afternoon", items: [
      ["Deep work block", "13:00", 90, "high", true],
      ["Walk after lunch", "14:45", 15, "low", false],
    ] },
    { name: "Evening routine", period: "evening", items: [
      ["Workout", "18:30", 45, "high", true],
      ["Read", "20:30", 30, "medium", false],
    ] },
    { name: "Night routine", period: "night", items: [
      ["Screens off", "22:00", 5, "high", true],
      ["Write a gratitude note", "22:15", 10, "low", false],
      ["Lights out", "22:45", 5, "high", false],
    ] },
  ] as const;
  for (const [ri, def] of routineDefs.entries()) {
    const [rt] = await db.insert(routines).values({ userId, name: def.name, period: def.period, sortOrder: ri, createdAt: startTs }).returning();
    const items = await db
      .insert(routineItems)
      .values(
        def.items.map((it, k) => ({
          routineId: rt.id,
          userId,
          title: it[0],
          startTime: it[1],
          durationMin: it[2],
          priority: it[3],
          reminder: it[4],
          recurrence: "daily",
          recurDays: [0, 1, 2, 3, 4, 5, 6],
          sortOrder: k,
          createdAt: startTs,
        })),
      )
      .returning();
    const logs: { userId: string; itemId: string; logDate: string }[] = [];
    past.forEach((d, i) => items.forEach((it) => r() < trend(i, 0.55) && logs.push({ userId, itemId: it.id, logDate: d })));
    if (ri < 2) items.slice(0, 2).forEach((it) => logs.push({ userId, itemId: it.id, logDate: today }));
    if (logs.length) await db.insert(routineLogs).values(logs);
  }

  /* habits */
  const habitDefs = [
    { name: "Wake up early", description: "Up by 6:30 without snoozing", category: "Sleep", frequency: "daily", target: 1, unit: null, reminder: "06:30", base: 0.5 },
    { name: "Exercise", description: "30+ minutes of movement", category: "Fitness", frequency: "weekly", target: 4, unit: "sessions", reminder: "18:00", base: 0.5 },
    { name: "Read 20 minutes", description: "Non-fiction before bed", category: "Learning", frequency: "daily", target: 1, unit: null, reminder: "20:30", base: 0.6 },
    { name: "Meditation", description: "10 minutes of quiet breathing", category: "Mind", frequency: "daily", target: 1, unit: null, reminder: "07:15", base: 0.55 },
    { name: "Drink water", description: "Stay hydrated through the day", category: "Health", frequency: "daily", target: 8, unit: "glasses", reminder: null, base: 0.6 },
    // NOTE: capped at the free-tier limit (5 active habits, see lib/gating.ts)
    // so seeded/sample accounts don't start over the limit.
  ];
  const insertedHabits = await db
    .insert(habits)
    .values(habitDefs.map((h) => ({ userId, name: h.name, description: h.description, category: h.category, frequency: h.frequency, targetCount: h.target, unit: h.unit, reminderTime: h.reminder, startDate: start, createdAt: startTs })))
    .returning();
  const hl: { userId: string; habitId: string; logDate: string; count: number }[] = [];
  insertedHabits.forEach((h, k) => {
    const def = habitDefs[k];
    past.forEach((d, i) => {
      if (def.frequency === "weekly") {
        const p = def.target / 7 + 0.08;
        if (r() < p) hl.push({ userId, habitId: h.id, logDate: d, count: 1 });
      } else if (r() < trend(i, def.base)) {
        hl.push({ userId, habitId: h.id, logDate: d, count: def.target > 1 ? Math.max(def.target - Math.floor(r() * 2), 1) + (r() < 0.3 ? 0 : 0) : 1 });
      } else if (def.target > 1 && r() < 0.5) {
        hl.push({ userId, habitId: h.id, logDate: d, count: Math.ceil(def.target / 2) });
      }
    });
  });
  const water = insertedHabits[4];
  const waterToday = hl.find((l) => l.habitId === water.id && l.logDate === today);
  if (!waterToday) hl.push({ userId, habitId: water.id, logDate: today, count: 3 });
  hl.push({ userId, habitId: insertedHabits[2].id, logDate: today, count: 1 });
  await db.insert(habitLogs).values(hl).onConflictDoNothing();

  /* bad habits */
  const badDefs = [
    { name: "Doomscrolling social media", description: "Mindless scrolling that eats time", triggers: ["Boredom", "Stress after work", "Waiting around", "Before bed"], replacement: "Read two pages or step outside for 5 minutes", why: "I want my evenings back.", rate: 0.55, emotions: ["Bored", "Stressed", "Tired"], hours: [13, 16, 21, 22, 23] },
    { name: "Procrastination", description: "Delaying important work", triggers: ["Unclear next step", "Feeling overwhelmed", "Phone nearby"], replacement: "Set a 10-minute timer and just begin", why: "Finish projects without last-minute stress.", rate: 0.35, emotions: ["Overwhelmed", "Anxious", "Bored"], hours: [9, 10, 14, 15] },
    { name: "Late-night snacking", description: "Eating after dinner out of habit", triggers: ["Watching TV", "Stress", "Boredom"], replacement: "Herbal tea and brush teeth early", why: "Better sleep and energy.", rate: 0.2, emotions: ["Tired", "Stressed", "Bored"], hours: [21, 22, 23] },
  ];
  for (const [bi, b] of badDefs.entries()) {
    const [row] = await db.insert(badHabits).values({ userId, name: b.name, description: b.description, triggers: b.triggers, replacement: b.replacement, why: b.why, trackingSince: start, createdAt: startTs }).returning();
    const incs: (typeof badHabitIncidents.$inferInsert)[] = [];
    past.forEach((d, i) => {
      const p = b.rate * (1 - (i / span) * 0.6);
      if (bi === 2 && i > span - 6) return; // clean streak on this one
      const at = atLocal(d, b.hours[Math.floor(r() * b.hours.length)], Math.floor(r() * 60), tz);
      if (r() < p) incs.push({ userId, badHabitId: row.id, kind: "incident", occurredAt: at, trigger: b.triggers[Math.floor(r() * b.triggers.length)], emotion: b.emotions[Math.floor(r() * b.emotions.length)], intensity: 2 + Math.floor(r() * 3), durationMin: 10 + Math.floor(r() * 80), notes: null, recoveryNote: r() < 0.3 ? "Noticed it earlier than usual. Reset with a short walk." : null });
      else if (r() < 0.25) incs.push({ userId, badHabitId: row.id, kind: "resisted", occurredAt: at, trigger: b.triggers[Math.floor(r() * b.triggers.length)], emotion: b.emotions[Math.floor(r() * b.emotions.length)], intensity: 3, notes: "Urge passed after a few minutes." });
    });
    if (incs.length) await db.insert(badHabitIncidents).values(incs);
  }

  /* goals */
  const goalDefs = [
    { title: "Run a half marathon", category: "Health and fitness", horizon: "medium", date: addDays(today, 120), priority: "high", progress: 0, plan: "Run 3x per week.\nAdd 1km to the long run weekly.\nBook a race and a physio check.", ms: [["Run 5K without stopping", true, addDays(today, -10)], ["Run 10K", false, addDays(today, 30)], ["Run 16K long run", false, addDays(today, 75)], ["Race day", false, addDays(today, 120)]] },
    { title: "Build an emergency fund", category: "Financial", horizon: "short", date: addDays(today, 45), priority: "high", progress: 0, plan: "Automate a monthly transfer.\nReview subscriptions.\nTrack unnecessary spending weekly.", ms: [["Open a dedicated account", true, addDays(today, -15)], ["Reach 1 month of expenses", true, addDays(today, -2)], ["Reach 3 months of expenses", false, addDays(today, 45)]] },
    { title: "Ship my side project", category: "Career", horizon: "long", date: addDays(today, 240), priority: "medium", progress: 25, plan: "Work on it 3 focused sessions per week.\nShare progress with a friend monthly.", ms: [] },
    { title: "Read 24 books this year", category: "Learning", horizon: "long", date: addDays(today, 200), priority: "low", progress: 40, plan: "20 minutes before bed.\nKeep a to-read list.", ms: [] },
  ];
  for (const g of goalDefs) {
    const [row] = await db.insert(goals).values({ userId, title: g.title, category: g.category, horizon: g.horizon, targetDate: g.date, priority: g.priority, progress: g.progress, actionPlan: g.plan, createdAt: startTs }).returning();
    if (g.ms.length) {
      await db.insert(goalMilestones).values(g.ms.map((m, k) => ({ goalId: row.id, userId, title: m[0] as string, completed: m[1] as boolean, completedAt: m[1] ? new Date(now - 5 * DAY) : null, dueDate: m[2] as string, sortOrder: k })));
      const done = g.ms.filter((m) => m[1]).length;
      await db.update(goals).set({ progress: Math.round((done / g.ms.length) * 100) }).where(eq(goals.id, row.id));
    }
  }

  /* tasks */
  const taskDefs = [
    ["Prepare weekly review", "high", today, "Work", false],
    ["Book dentist appointment", "medium", addDays(today, 2), "Personal", false],
    ["Outline side-project landing page", "high", addDays(today, 1), "Work", false],
    ["Pay electricity bill", "medium", addDays(today, 3), "Personal", false],
    ["Buy running shoes", "low", null, "Personal", false],
    ["Send invoice to client", "high", addDays(today, -1), "Work", true],
    ["Clean inbox to zero", "low", addDays(today, -2), "Work", true],
    ["Plan meal prep", "low", addDays(today, -3), "Personal", true],
  ] as const;
  await db.insert(tasks).values(
    taskDefs.map((t, k) => ({ userId, title: t[0], priority: t[1], dueDate: t[2], listName: t[3], status: t[4] ? "done" : "todo", completedAt: t[4] ? new Date(now - (k - 4) * DAY) : null })),
  );

  /* focus sessions */
  const focus: (typeof focusSessions.$inferInsert)[] = [];
  for (let i = 1; i <= 14; i++) {
    if (r() < 0.25) continue;
    const mins = r() < 0.5 ? 25 : 50;
    const startedAt = new Date(now - i * DAY - Math.floor(r() * 5) * 3600000);
    focus.push({ userId, mode: mins === 25 ? "pomodoro" : "deep_work", label: ["Side project", "Study SQL", "Writing", "Planning"][Math.floor(r() * 4)], plannedMinutes: mins, actualMinutes: mins, distractions: Math.floor(r() * 3), completed: true, startedAt, endedAt: new Date(startedAt.getTime() + mins * 60000) });
    if (r() < 0.6) focus.push({ ...focus[focus.length - 1], startedAt: new Date(startedAt.getTime() + 2 * 3600000), endedAt: new Date(startedAt.getTime() + 2 * 3600000 + 25 * 60000), mode: "pomodoro", plannedMinutes: 25, actualMinutes: 25 });
  }
  await db.insert(focusSessions).values(focus);

  /* mood & journal */
  await db.insert(moodLogs).values(
    past.slice(-14).map((d, i) => ({ userId, logDate: d, mood: Math.max(1, Math.min(5, 3 + (r() < 0.5 ? 1 : 0) - (r() < 0.25 ? 1 : 0) + (i > 8 ? 1 : 0))), energy: 2 + Math.floor(r() * 4) })),
  );
  const journal = [
    { off: 1, mood: 4, intent: "Finish the proposal and go for a run.", reflect: "Solid day. The morning routine set the tone.", acc: "Shipped the proposal, ran 5K, read for 20 minutes.", grat: "A calm morning, good coffee, a call with a friend.", wins: "Started work before checking my phone.", lessons: "Scrolling creeps in when I skip planning.", challenges: "Low energy after lunch.", tomorrow: "Deep work block first, then admin.", well: "Stuck to the morning routine.", improve: "Start the evening wind-down earlier.", wasted: "About 40 minutes scrolling after dinner.", routine: "partly", diff: "Leave the phone charging outside the bedroom." },
    { off: 2, mood: 3, intent: "Stay calm in meetings.", reflect: "Busy day, got through the essentials.", acc: "Finished two tasks and a workout.", grat: "Healthy food and a quiet evening.", wins: "Kept my water habit going.", lessons: "Snacking happens when I'm tired.", challenges: "Overwhelmed by emails.", tomorrow: "Plan the day before opening email.", well: "Took a walk at lunch.", improve: "Protect time for focus.", wasted: "Some. Mostly email.", routine: "partly", diff: "Batch emails twice a day." },
    { off: 4, mood: 5, intent: "Enjoy the long run.", reflect: "Great energy today.", acc: "Long run, meal prep, reading.", grat: "Sunshine and strong legs.", wins: "Best run so far.", lessons: "Sleep makes a real difference.", challenges: "None worth noting.", tomorrow: "Easy recovery day.", well: "Consistency.", improve: "Stretch more after runs.", wasted: "No.", routine: "yes", diff: "Keep the same sleep schedule." },
  ];
  await db.insert(journalEntries).values(
    journal.map((j) => ({ userId, entryDate: addDays(today, -j.off), mood: j.mood, morningIntention: j.intent, eveningReflection: j.reflect, accomplished: j.acc, gratitude: j.grat, wins: j.wins, lessons: j.lessons, challenges: j.challenges, tomorrowPriorities: j.tomorrow, didWell: j.well, improve: j.improve, wastedTime: j.wasted, followedRoutine: j.routine, doDifferently: j.diff })),
  );
  await db.insert(futureVision).values({ userId }).onConflictDoNothing();
  void dow;
}
