import { addDays, dateRange, daysBetween, dow, startOfWeek, todayIn } from "@/lib/dates";
import type { BadHabit, Habit, RoutineItem, Snap } from "@/lib/data";

/* ───────── indexes ───────── */

type Ix = {
  counts: Map<string, Map<string, number>>;
  itemDone: Set<string>;
  focusByDay: Map<string, { minutes: number; sessions: number; distractions: number }>;
  journalByDate: Map<string, Snap["journal"][number]>;
  tasksDoneByDay: Map<string, number>;
  incByDay: Map<string, number>;
  resistedByDay: Map<string, number>;
};
const cache = new WeakMap<Snap, Ix>();

export function ix(snap: Snap): Ix {
  const hit = cache.get(snap);
  if (hit) return hit;
  const counts = new Map<string, Map<string, number>>();
  for (const l of snap.habitLogs) {
    if (!counts.has(l.habitId)) counts.set(l.habitId, new Map());
    counts.get(l.habitId)!.set(l.logDate, l.count);
  }
  const itemDone = new Set(snap.itemLogs.map((l) => `${l.itemId}|${l.logDate}`));
  const focusByDay = new Map<string, { minutes: number; sessions: number; distractions: number }>();
  for (const f of snap.focus) {
    const cur = focusByDay.get(f.day) ?? { minutes: 0, sessions: 0, distractions: 0 };
    cur.minutes += f.actualMinutes;
    cur.sessions += 1;
    cur.distractions += f.distractions;
    focusByDay.set(f.day, cur);
  }
  const journalByDate = new Map(snap.journal.map((j) => [j.entryDate, j]));
  const tasksDoneByDay = new Map<string, number>();
  for (const t of snap.tasks) if (t.doneDay) tasksDoneByDay.set(t.doneDay, (tasksDoneByDay.get(t.doneDay) ?? 0) + 1);
  const incByDay = new Map<string, number>();
  const resistedByDay = new Map<string, number>();
  for (const i of snap.incidents) {
    const m = i.kind === "incident" ? incByDay : resistedByDay;
    m.set(i.day, (m.get(i.day) ?? 0) + 1);
  }
  const out = { counts, itemDone, focusByDay, journalByDate, tasksDoneByDay, incByDay, resistedByDay };
  cache.set(snap, out);
  return out;
}

/* ───────── habits ───────── */

export const activeHabits = (snap: Snap) => snap.habits.filter((h) => !h.archived);

export function habitCount(snap: Snap, h: Habit, date: string) {
  return ix(snap).counts.get(h.id)?.get(date) ?? 0;
}

export function habitDone(snap: Snap, h: Habit, date: string) {
  const c = habitCount(snap, h, date);
  return h.frequency === "daily" ? c >= h.targetCount : c >= 1;
}

export function weekProgress(snap: Snap, h: Habit, date: string) {
  const s = startOfWeek(date, snap.weekStart);
  let n = 0;
  for (let i = 0; i < 7; i++) if (habitCount(snap, h, addDays(s, i)) >= 1) n++;
  return n;
}

export function dayHabits(snap: Snap, date: string) {
  const rows: { habit: Habit; done: boolean; count: number }[] = [];
  for (const h of activeHabits(snap)) {
    if (h.startDate > date) continue;
    const done = habitDone(snap, h, date);
    if (h.frequency === "weekly" && !done && !(date === snap.today && weekProgress(snap, h, date) < h.targetCount)) continue;
    rows.push({ habit: h, done, count: habitCount(snap, h, date) });
  }
  return rows;
}

export function habitStreak(snap: Snap, h: Habit) {
  const { today } = snap;
  let run = 0;
  let best = 0;
  if (h.frequency === "daily") {
    for (const d of dateRange(h.startDate > today ? today : h.startDate, today)) {
      if (habitDone(snap, h, d)) run++;
      else if (d !== today) run = 0;
      best = Math.max(best, run);
    }
    return { current: run, best, unit: "day" as const };
  }
  const curWeek = startOfWeek(today, snap.weekStart);
  for (let w = startOfWeek(h.startDate > today ? today : h.startDate, snap.weekStart); w <= curWeek; w = addDays(w, 7)) {
    let n = 0;
    for (let i = 0; i < 7; i++) if (habitCount(snap, h, addDays(w, i)) >= 1) n++;
    if (n >= h.targetCount) run++;
    else if (w !== curWeek) run = 0;
    best = Math.max(best, run);
  }
  return { current: run, best, unit: "week" as const };
}

export function habitRate(snap: Snap, h: Habit, from: string, to: string) {
  let due = 0;
  let done = 0;
  if (h.frequency === "daily") {
    for (const d of dateRange(from < h.startDate ? h.startDate : from, to > snap.today ? snap.today : to)) {
      due++;
      if (habitDone(snap, h, d)) done++;
    }
  } else {
    for (let w = startOfWeek(from < h.startDate ? h.startDate : from, snap.weekStart); w <= to && w <= snap.today; w = addDays(w, 7)) {
      due++;
      let n = 0;
      for (let i = 0; i < 7; i++) if (habitCount(snap, h, addDays(w, i)) >= 1) n++;
      if (n >= h.targetCount) done++;
    }
  }
  return { due, done, pct: due ? done / due : null };
}

/* ───────── routines ───────── */

export function itemScheduledOn(item: RoutineItem, date: string, tz: string) {
  if (date < todayIn(tz, item.createdAt)) return false;
  return item.recurDays.includes(dow(date));
}

export function dayRoutine(snap: Snap, date: string) {
  const rows = snap.items.filter((i) => itemScheduledOn(i, date, snap.tz));
  const done = rows.filter((i) => ix(snap).itemDone.has(`${i.id}|${date}`)).length;
  return { planned: rows.length, done, items: rows };
}

/* ───────── combined day completion ───────── */

export function dayCompletion(snap: Snap, date: string) {
  const h = dayHabits(snap, date);
  const r = dayRoutine(snap, date);
  const due = h.length + r.planned;
  const done = h.filter((x) => x.done).length + r.done;
  return { due, done, pct: due ? done / due : null, habits: h, routine: r };
}

export function consistencySeries(snap: Snap, from: string, to: string) {
  return dateRange(from, to).map((d) => {
    const c = dayCompletion(snap, d);
    return { date: d, pct: c.pct === null ? null : Math.round(c.pct * 100), due: c.due, done: c.done };
  });
}

export function overallStreak(snap: Snap) {
  let run = 0;
  let best = 0;
  for (const d of dateRange(addDays(snap.today, -399), snap.today)) {
    const doneAny = dayHabits(snap, d).some((x) => x.done) || dayRoutine(snap, d).done > 0;
    if (doneAny) run++;
    else if (d !== snap.today) run = 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

export function avgPct(series: { pct: number | null }[]) {
  const v = series.filter((s) => s.pct !== null) as { pct: number }[];
  return v.length ? Math.round(v.reduce((a, b) => a + b.pct, 0) / v.length) : null;
}

/* ───────── productivity ───────── */

export function periodProductivity(snap: Snap, from: string, to: string) {
  const days = dateRange(from, to);
  const i = ix(snap);
  let focusMin = 0;
  let sessions = 0;
  let distractions = 0;
  let tasksDone = 0;
  let journalDays = 0;
  for (const d of days) {
    const f = i.focusByDay.get(d);
    if (f) {
      focusMin += f.minutes;
      sessions += f.sessions;
      distractions += f.distractions;
    }
    tasksDone += i.tasksDoneByDay.get(d) ?? 0;
    if (i.journalByDate.has(d)) journalDays++;
  }
  return { focusMin, sessions, distractions, tasksDone, journalDays };
}

/* ───────── discipline score ───────── */

export const SCORE_COMPONENTS = [
  { key: "habits", label: "Habit consistency", help: "Completed vs. scheduled habits over the last 14 days." },
  { key: "routine", label: "Routine adherence", help: "Completed vs. planned routine items over the last 14 days." },
  { key: "focus", label: "Focus time", help: "Focused minutes vs. your weekly target (5 days at your daily target)." },
  { key: "reflection", label: "Reflection", help: "Journal entries in the last 14 days (10 entries = full marks)." },
  { key: "badHabits", label: "Bad habit control", help: "Share of days free of tracked bad-habit incidents. Resisted urges never count against you." },
] as const;

export function disciplineScore(snap: Snap, window = 14) {
  const end = addDays(snap.today, -1);
  const start = addDays(snap.today, -window);
  const days = dateRange(start, end);
  const weights = snap.user.settings.scoreWeights;
  const i = ix(snap);

  let hDue = 0, hDone = 0, rPlan = 0, rDone = 0;
  for (const d of days) {
    const c = dayCompletion(snap, d);
    hDue += c.habits.length;
    hDone += c.habits.filter((x) => x.done).length;
    rPlan += c.routine.planned;
    rDone += c.routine.done;
  }
  const p = periodProductivity(snap, start, snap.today);
  const hasFocus = snap.focus.some((f) => f.day >= addDays(snap.today, -60));
  const hasJournal = snap.journal.some((j) => j.entryDate >= addDays(snap.today, -60));
  const activeBad = snap.bad.filter((b) => !b.archived && b.trackingSince <= end);
  let badValue: number | null = null;
  if (activeBad.length) {
    const vals = activeBad.map((b) => {
      const incDays = new Set(snap.incidents.filter((x) => x.badHabitId === b.id && x.kind === "incident" && x.day >= start && x.day <= end).map((x) => x.day));
      return 1 - incDays.size / window;
    });
    badValue = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  void i;
  const values: Record<string, number | null> = {
    habits: hDue ? hDone / hDue : null,
    routine: rPlan ? rDone / rPlan : null,
    focus: hasFocus ? Math.min(1, p.focusMin / 2 / (snap.user.settings.focusTargetMinutes * 5)) : null,
    reflection: hasJournal ? Math.min(1, p.journalDays / 10) : null,
    badHabits: badValue,
  };
  let num = 0, den = 0;
  const parts = SCORE_COMPONENTS.map((c) => {
    const w = weights[c.key] ?? 0;
    const v = values[c.key];
    if (v !== null && w > 0) {
      num += w * v;
      den += w;
    }
    return { ...c, weight: w, value: v === null ? null : Math.round(v * 100) };
  });
  return { score: den ? Math.round((num / den) * 100) : 0, hasData: den > 0, parts };
}

/* ───────── bad habits ───────── */

export function badStats(snap: Snap, bh: BadHabit) {
  const all = snap.incidents.filter((i) => i.badHabitId === bh.id);
  const incs = all.filter((i) => i.kind === "incident");
  const resisted = all.filter((i) => i.kind === "resisted");
  const incDays = Array.from(new Set(incs.map((i) => i.day))).sort();
  const lastDay = incDays.at(-1) ?? null;
  const daysClean = Math.max(0, daysBetween(lastDay ?? bh.trackingSince, snap.today));
  const marks = [bh.trackingSince, ...incDays, snap.today];
  let best = 0;
  for (let k = 1; k < marks.length; k++) best = Math.max(best, daysBetween(marks[k - 1], marks[k]));
  const t30 = addDays(snap.today, -29);
  const t60 = addDays(snap.today, -59);
  const inc30 = incs.filter((i) => i.day >= t30).length;
  const prev30 = incs.filter((i) => i.day >= t60 && i.day < t30).length;
  const resisted30 = resisted.filter((i) => i.day >= t30).length;
  const tally = (key: "trigger" | "emotion") => {
    const m = new Map<string, number>();
    for (const i of incs) if (i[key]) m.set(i[key]!, (m.get(i[key]!) ?? 0) + 1);
    return Array.from(m, ([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5);
  };
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: incs.filter((i) => i.hour === h).length }));
  const byWeekday = Array.from({ length: 7 }, (_, d) => ({ day: d, count: incs.filter((i) => dow(i.day) === d).length }));
  const weekly = Array.from({ length: 8 }, (_, k) => {
    const ws = startOfWeek(addDays(snap.today, -7 * (7 - k)), snap.weekStart);
    const we = addDays(ws, 6);
    return {
      week: ws,
      incidents: incs.filter((i) => i.day >= ws && i.day <= we).length,
      resisted: resisted.filter((i) => i.day >= ws && i.day <= we).length,
    };
  });
  return {
    daysClean,
    best,
    lastDay,
    inc30,
    prev30,
    resisted30,
    totalIncidents: incs.length,
    totalResisted: resisted.length,
    triggers: tally("trigger"),
    emotions: tally("emotion"),
    byHour,
    byWeekday,
    weekly,
    recent: [...all].reverse().slice(0, 8),
  };
}
