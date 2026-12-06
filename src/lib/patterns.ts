import type { cashFlowEntries } from "@/db/schema";
import type { Snap } from "@/lib/data";
import { addDays, dateRange, dow } from "@/lib/dates";
import { avgPct, consistencySeries, dayCompletion, itemScheduledOn, ix } from "@/lib/metrics";

export type PatternCategory = "Productivity" | "Habits" | "Routine" | "Spending" | "Goals";

export type DetectedPattern = {
  key: string;
  category: PatternCategory;
  title: string;
  summary: string;
  evidence: string;
  recommendation: string;
  tone: "accent" | "warn" | "info";
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function detectPatterns(
  snap: Snap,
  cashRows: (typeof cashFlowEntries.$inferSelect)[],
): DetectedPattern[] {
  const patterns: DetectedPattern[] = [];
  const { today } = snap;
  const index = ix(snap);

  // 1. Most productive weekday (last 60 days, requires >= 10 days with data)
  const from60 = addDays(today, -59);
  const series60 = consistencySeries(snap, from60, today);
  const byDow = Array.from({ length: 7 }, () => ({ sum: 0, count: 0, tasks: 0 }));
  for (const s of series60) {
    if (s.pct === null) continue;
    const d = dow(s.date);
    byDow[d].sum += s.pct;
    byDow[d].count += 1;
    byDow[d].tasks += index.tasksDoneByDay.get(s.date) ?? 0;
  }
  const activeDowDays = byDow.reduce((a, b) => a + b.count, 0);
  const validDows = byDow
    .map((v, d) => ({ d, avg: v.count >= 2 ? v.sum / v.count : null, count: v.count, tasks: v.tasks }))
    .filter((x): x is { d: number; avg: number; count: number; tasks: number } => x.avg !== null);

  if (activeDowDays >= 10 && validDows.length >= 3) {
    validDows.sort((a, b) => b.avg - a.avg);
    const best = validDows[0];
    const worst = validDows[validDows.length - 1];
    if (best.avg - worst.avg >= 12) {
      patterns.push({
        key: `weekday-peak:${best.d}`,
        category: "Productivity",
        title: `${WEEKDAYS[best.d]} is your strongest consistency day`,
        summary: `Over the last 60 days, your completion rate averaged ${Math.round(best.avg)}% on ${WEEKDAYS[best.d]}s compared with ${Math.round(worst.avg)}% on ${WEEKDAYS[worst.d]}s.`,
        evidence: `Based on ${best.count} ${WEEKDAYS[best.d]}s (${best.tasks} tasks completed) vs ${worst.count} ${WEEKDAYS[worst.d]}s.`,
        recommendation: `Schedule high-focus tasks on ${WEEKDAYS[best.d]}s and lighten your ${WEEKDAYS[worst.d]} commitments to protect momentum.`,
        tone: "accent",
      });
    }
  }

  // 2. Habit completion trend (last 14d vs prior 14d)
  const recent14 = avgPct(consistencySeries(snap, addDays(today, -13), today));
  const prev14 = avgPct(consistencySeries(snap, addDays(today, -27), addDays(today, -14)));
  if (recent14 !== null && prev14 !== null && Math.abs(recent14 - prev14) >= 10) {
    const up = recent14 > prev14;
    patterns.push({
      key: `habit-trend:${up ? "up" : "down"}`,
      category: "Habits",
      title: up ? "Your 14-day consistency is trending up" : "Your 14-day consistency has dipped",
      summary: `Average daily completion moved from ${prev14}% in the prior 2 weeks to ${recent14}% in the last 14 days.`,
      evidence: `14-day rolling average: ${recent14}% vs prior 14 days: ${prev14}% (${recent14 - prev14 > 0 ? "+" : ""}${recent14 - prev14} pts).`,
      recommendation: up
        ? "Keep your current routine cadence steady before adding any new habits."
        : "Focus on just 1–2 keystone habits this week to rebuild your baseline.",
      tone: up ? "accent" : "warn",
    });
  }

  // 3. Frequently missed routine items (last 30 days, scheduled >= 7 times, < 40% done)
  const days30 = dateRange(addDays(today, -29), today);
  for (const item of snap.items) {
    let scheduled = 0;
    let done = 0;
    for (const d of days30) {
      if (!itemScheduledOn(item, d, snap.tz)) continue;
      scheduled += 1;
      if (index.itemDone.has(`${item.id}|${d}`)) done += 1;
    }
    if (scheduled >= 7 && done / scheduled < 0.4) {
      const pct = Math.round((done / scheduled) * 100);
      patterns.push({
        key: `missed-routine:${item.id}`,
        category: "Routine",
        title: `Routine step "${item.title}" is frequently skipped`,
        summary: `Completed ${done} of ${scheduled} scheduled times (${pct}%) over the past 30 days.`,
        evidence: `${scheduled} scheduled occurrences at ${item.startTime} (${item.durationMin}m); ${scheduled - done} missed.`,
        recommendation: `Consider moving "${item.title}" to a different time slot or shortening it from ${item.durationMin}m to 5–10m.`,
        tone: "warn",
      });
      break; // surface top missed item to keep insights focused
    }
  }

  // 4. Association between morning routine completion & task output (observational, non-causal)
  const morningRoutines = new Set(snap.routines.filter((r) => r.period === "morning").map((r) => r.id));
  if (morningRoutines.size > 0) {
    let onDays = 0;
    let onTasks = 0;
    let offDays = 0;
    let offTasks = 0;
    for (const d of days30) {
      const day = dayCompletion(snap, d);
      const morningItems = day.routine.items.filter((i) => morningRoutines.has(i.routineId));
      if (morningItems.length === 0) continue;
      const allMorningDone = morningItems.every((i) => index.itemDone.has(`${i.id}|${d}`));
      const tDone = index.tasksDoneByDay.get(d) ?? 0;
      if (allMorningDone) {
        onDays += 1;
        onTasks += tDone;
      } else {
        offDays += 1;
        offTasks += tDone;
      }
    }
    if (onDays >= 3 && offDays >= 3) {
      const avgOn = Math.round((onTasks / onDays) * 10) / 10;
      const avgOff = Math.round((offTasks / offDays) * 10) / 10;
      if (avgOn > avgOff + 0.3) {
        patterns.push({
          key: "morning-routine-tasks",
          category: "Routine",
          title: "Higher task completion on days you finish your morning routine",
          summary: `You averaged ${avgOn} completed tasks on days your morning routine was finished, versus ${avgOff} on other days (observed association, not necessarily causal).`,
          evidence: `Last 30 days: ${onDays} morning-complete days (${onTasks} tasks) vs ${offDays} other days (${offTasks} tasks).`,
          recommendation: "Protect your morning routine start time as an anchor for productive days.",
          tone: "info",
        });
      }
    }
  }

  // 5. Spending pattern shift (last 30d vs prior 30d)
  const d30Start = addDays(today, -29);
  const d60Start = addDays(today, -59);
  const d31End = addDays(today, -30);
  let curExp = 0;
  let prevExp = 0;
  let curCount = 0;
  let prevCount = 0;
  const catSpend = new Map<string, number>();

  for (const c of cashRows) {
    if (c.type !== "expense") continue;
    if (c.entryDate >= d30Start && c.entryDate <= today) {
      curExp += c.amount;
      curCount += 1;
      catSpend.set(c.category, (catSpend.get(c.category) ?? 0) + c.amount);
    } else if (c.entryDate >= d60Start && c.entryDate <= d31End) {
      prevExp += c.amount;
      prevCount += 1;
    }
  }

  if (curCount >= 3 && prevCount >= 3 && prevExp > 0) {
    const deltaPct = Math.round(((curExp - prevExp) / prevExp) * 100);
    if (Math.abs(deltaPct) >= 12) {
      const topCat = Array.from(catSpend.entries()).sort((a, b) => b[1] - a[1])[0];
      patterns.push({
        key: `spending-shift:${deltaPct > 0 ? "up" : "down"}`,
        category: "Spending",
        title: deltaPct > 0 ? `Spending increased ${deltaPct}% vs prior 30 days` : `Spending decreased ${Math.abs(deltaPct)}% vs prior 30 days`,
        summary: `Expenses totaled ₹${Math.round(curExp).toLocaleString("en-IN")} over the last 30 days compared with ₹${Math.round(prevExp).toLocaleString("en-IN")} in the preceding 30 days.`,
        evidence: `${curCount} expense entries in the last 30d vs ${prevCount} in prior 30d.${topCat ? ` Top category: ${topCat[0]} (₹${Math.round(topCat[1]).toLocaleString("en-IN")}).` : ""}`,
        recommendation:
          deltaPct > 0
            ? `Review ${topCat?.[0] ?? "your top spending category"} in Daily Cash Flow to see if the increase was planned or discretionary.`
            : "Consider directing part of your reduced spending into savings or investments.",
        tone: deltaPct > 0 ? "warn" : "accent",
      });
    }
  }

  // 6. Goal completion consistency
  const activeGoals = snap.goals.filter((g) => g.status === "active");
  if (activeGoals.length > 0) {
    const avgProg = Math.round(activeGoals.reduce((a, g) => a + g.progress, 0) / activeGoals.length);
    const stalled = activeGoals.filter((g) => g.progress === 0);
    if (stalled.length > 0) {
      patterns.push({
        key: "goals-stalled",
        category: "Goals",
        title: `${stalled.length} active goal${stalled.length === 1 ? "" : "s"} still at 0% progress`,
        summary: `Across ${activeGoals.length} active goals (average progress ${avgProg}%), ${stalled.length} ${stalled.length === 1 ? "has" : "have"} no recorded progress yet.`,
        evidence: `Goals at 0%: ${stalled.slice(0, 3).map((g) => g.title).join(", ")}.`,
        recommendation: "Break each stalled goal into 2–3 small milestones or link a daily task to get started.",
        tone: "info",
      });
    }
  }

  return patterns;
}
