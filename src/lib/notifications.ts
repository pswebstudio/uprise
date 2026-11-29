import { db } from "@/db";
import { notifications } from "@/db/schema";
import { addDays, daysBetween, fmtDate, nowHM, startOfWeek } from "@/lib/dates";
import type { Snap } from "@/lib/data";
import { avgPct, consistencySeries, dayHabits, habitDone, itemScheduledOn, ix, periodProductivity } from "@/lib/metrics";

const mins = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));

/** Generates in-app notifications from the user's data. Idempotent via dedupe keys. */
export async function generateNotifications(snap: Snap) {
  const s = snap.user.settings;
  const userId = snap.user.id;
  const now = nowHM(snap.tz);
  const nowM = mins(now);
  const today = snap.today;
  const rows: { userId: string; type: string; title: string; body: string; link: string; dedupeKey: string }[] = [];
  const add = (type: string, key: string, title: string, body: string, link: string) =>
    rows.push({ userId, type, title, body, link, dedupeKey: key });

  if (s.notifyDaily && nowM >= mins(s.dailyReminderTime) && !ix(snap).journalByDate.has(today)) {
    add("daily", `daily:${today}`, "Time for your daily reflection", "Take two minutes to note what went well today.", "/journal");
  }

  if (s.notifyHabits) {
    for (const h of snap.habits) {
      if (h.archived || !h.reminderTime || h.startDate > today || nowM < mins(h.reminderTime)) continue;
      if (!habitDone(snap, h, today)) add("habit", `habit:${h.id}:${today}`, `Reminder: ${h.name}`, "A small step now keeps your momentum going.", "/today");
    }
  }

  if (s.notifyGoals) {
    for (const g of snap.goals) {
      if (g.status !== "active" || !g.targetDate) continue;
      const d = daysBetween(today, g.targetDate);
      if (d < 0) add("goal", `goal-overdue:${g.id}`, `Goal deadline passed: ${g.title}`, "Consider adjusting the date or breaking it into smaller steps.", "/goals");
      else if (d <= 7) {
        const bucket = d <= 0 ? 0 : d <= 1 ? 1 : d <= 3 ? 3 : 7;
        add("goal", `goal:${g.id}:${bucket}`, `Goal due ${d === 0 ? "today" : `in ${d} day${d === 1 ? "" : "s"}`}: ${g.title}`, `${g.progress}% complete.`, "/goals");
      }
    }
  }

  if (s.notifyRoutine) {
    const done = ix(snap).itemDone;
    for (const it of snap.items) {
      if (!it.reminder || !itemScheduledOn(it, today, snap.tz) || done.has(`${it.id}|${today}`)) continue;
      const diff = nowM - mins(it.startTime);
      if (diff >= -10 && diff <= 90) add("routine", `routine:${it.id}:${today}`, `Up next: ${it.title}`, `Scheduled for ${it.startTime}.`, "/routine");
    }
  }

  if (s.notifyMissed) {
    const y = addDays(today, -1);
    const missed = dayHabits(snap, y).filter((r) => !r.done).length;
    if (missed > 0) add("missed", `missed:${y}`, `${missed} habit${missed === 1 ? "" : "s"} slipped yesterday`, "That happens. Pick one to restart with today.", "/habits");
  }

  if (s.notifyWeekly) {
    const thisWeek = startOfWeek(today, snap.weekStart);
    const pw = addDays(thisWeek, -7);
    const pe = addDays(thisWeek, -1);
    const p = periodProductivity(snap, pw, pe);
    const avg = avgPct(consistencySeries(snap, pw, pe));
    if (avg !== null || p.focusMin || p.tasksDone) {
      add(
        "weekly",
        `weekly:${thisWeek}`,
        `Your weekly report (${fmtDate(pw)} – ${fmtDate(pe)})`,
        `${avg ?? 0}% average completion, ${(p.focusMin / 60).toFixed(1)}h focus, ${p.tasksDone} tasks done, ${p.journalDays} journal days.`,
        "/analytics",
      );
    }
  }

  if (rows.length) await db.insert(notifications).values(rows).onConflictDoNothing();
}
