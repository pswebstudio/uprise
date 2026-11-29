import type { Snap } from "@/lib/data";
import { addDays, daysBetween, dateRange, dow, fmtDate, nowHM, startOfWeek } from "@/lib/dates";
import { avgPct, badStats, consistencySeries, dayCompletion, dayHabits, habitRate, itemScheduledOn, ix, periodProductivity } from "@/lib/metrics";

export type CoachMode = "patterns" | "plan" | "weekly" | "goal" | "triggers";
export type CoachResult = {
  title: string;
  observations: string[];
  suggestions: string[];
  assumptions: string[];
  plan?: { when: string; text: string }[];
  source: "data" | "general";
  narrative?: string;
};

const WD = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
const pct = (x: number) => `${Math.round(x * 100)}%`;
const hr = (h: number) => `${((h + 11) % 12) + 1}${h >= 12 ? "pm" : "am"}`;

const TRIGGER_TIPS: [RegExp, string][] = [
  [/bor/i, "Boredom: keep a short list of 2-minute alternatives (stretch, read a page, step outside) where the urge usually starts."],
  [/stress|overwhelm|anxi/i, "Stress: try a 60-second reset first (slow exhale breathing, a glass of water) before deciding what to do."],
  [/tired|late|sleep|bed/i, "Tiredness / late hours: set a fixed wind-down alarm and move the temptation (e.g. charge the phone) out of reach."],
  [/phone|screen|notif/i, "Phone nearby: add friction, such as moving the app off the home screen, turning off notifications, or charging it in another room."],
  [/lonely|social/i, "Loneliness: pre-plan one low-effort human contact (message a friend) as the replacement."],
  [/unclear|next step/i, "Unclear next step: end each work session by writing the very first action for the next one."],
  [/tv|watch/i, "Watching TV: pair the show with something else for your hands, or set an episode limit before you start."],
];

export function buildCoach(snap: Snap, mode: CoachMode, opts: { goalId?: string; badHabitId?: string } = {}): CoachResult {
  const s = snap.user.settings;
  if (!s.aiUsesData) {
    return {
      title: "General guidance",
      source: "general",
      observations: ["Data use is switched off in Settings → Privacy, so no personal analysis was run."],
      suggestions: ["Start with one small habit tied to an existing routine.", "Review your week once, kindly, and pick a single thing to adjust.", "Plan for your known triggers with an 'if X happens, I will do Y' step."],
      assumptions: ["These tips are generic and not based on your history."],
    };
  }
  const { today } = snap;
  const index = ix(snap);
  const habits = snap.habits.filter((h) => !h.archived);

  if (mode === "patterns") {
    const obs: string[] = [];
    const sug: string[] = [];
    const ass: string[] = [];
    const from = addDays(today, -13);
    const rates = habits.map((h) => ({ h, r: habitRate(snap, h, from, today) })).filter((x) => x.r.pct !== null && x.r.due >= 3);
    rates.sort((a, b) => (a.r.pct ?? 0) - (b.r.pct ?? 0));
    if (rates.length) {
      const lo = rates[0];
      const hi = rates[rates.length - 1];
      obs.push(`Your strongest habit in the last 14 days is "${hi.h.name}" at ${pct(hi.r.pct!)} (${hi.r.done}/${hi.r.due}).`);
      if (lo.h.id !== hi.h.id) {
        obs.push(`The hardest is "${lo.h.name}" at ${pct(lo.r.pct!)} (${lo.r.done}/${lo.r.due}).`);
        sug.push(`Try shrinking "${lo.h.name}" to a 2-minute version for a week, or attach it to something you already do reliably (e.g. after "${hi.h.name}").`);
      }
    } else obs.push("There isn't enough habit history yet (about 3+ scheduled days per habit) to compare habits.");

    const byDay = Array.from({ length: 7 }, () => ({ due: 0, done: 0 }));
    for (const d of dateRange(addDays(today, -27), addDays(today, -1))) {
      const c = dayHabits(snap, d);
      byDay[dow(d)].due += c.length;
      byDay[dow(d)].done += c.filter((x) => x.done).length;
    }
    const wk = byDay.map((x, i) => ({ i, p: x.due >= 6 ? x.done / x.due : null })).filter((x) => x.p !== null) as { i: number; p: number }[];
    if (wk.length >= 5) {
      const avg = wk.reduce((a, b) => a + b.p, 0) / wk.length;
      const worst = [...wk].sort((a, b) => a.p - b.p)[0];
      if (avg - worst.p >= 0.15) {
        obs.push(`${WD[worst.i]} are your lowest days: ${pct(worst.p)} completion vs. ${pct(avg)} on average (last 4 weeks).`);
        sug.push(`Lighten ${WD[worst.i]} on purpose: pick the 1–2 habits that matter most and treat the rest as optional.`);
      }
    }

    const skipped = snap.items
      .map((it) => {
        let planned = 0;
        let done = 0;
        for (const d of dateRange(addDays(today, -13), addDays(today, -1))) {
          if (!itemScheduledOn(it, d, snap.tz)) continue;
          planned++;
          if (index.itemDone.has(`${it.id}|${d}`)) done++;
        }
        return { it, planned, done };
      })
      .filter((x) => x.planned >= 5)
      .sort((a, b) => a.done / a.planned - b.done / b.planned)[0];
    if (skipped && skipped.done / skipped.planned < 0.6) {
      obs.push(`The routine step you skip most is "${skipped.it.title}" (done ${skipped.done} of ${skipped.planned} scheduled days).`);
      sug.push(`Consider moving "${skipped.it.title}" to a different time, or shortening it, and see whether it sticks.`);
      ass.push(`I can't tell from the data why "${skipped.it.title}" gets skipped — timing, energy and motivation are all possible, and you know best.`);
    }

    for (const b of snap.bad.filter((x) => !x.archived)) {
      const st = badStats(snap, b);
      if (st.totalIncidents >= 3) {
        const peak = [...st.byHour].sort((a, c) => c.count - a.count)[0];
        const t = st.triggers[0];
        obs.push(`"${b.name}": ${st.inc30} incident${st.inc30 === 1 ? "" : "s"} in the last 30 days vs ${st.prev30} in the 30 before.${t ? ` Most-logged trigger: ${t.name} (${t.count}×).` : ""}${peak.count >= 2 ? ` Slips cluster around ${hr(peak.hour)}.` : ""}`);
      }
    }
    if (sug.length === 0) sug.push("Keep logging for another week or two; clearer patterns will let me give more specific suggestions.");
    ass.push("Correlations in your logs are not proof of cause. Treat the suggestions as experiments to try, not conclusions.");
    return { title: "Patterns in your data", observations: obs, suggestions: sug, assumptions: ass, source: "data" };
  }

  if (mode === "weekly") {
    const ws = startOfWeek(today, snap.weekStart);
    const pw = addDays(ws, -7);
    const cur = periodProductivity(snap, ws, today);
    const prev = periodProductivity(snap, pw, addDays(ws, -1));
    const c = avgPct(consistencySeries(snap, ws, today));
    const p = avgPct(consistencySeries(snap, pw, addDays(ws, -1)));
    const checkins = (a: string, b: string) => snap.habitLogs.filter((l) => l.logDate >= a && l.logDate <= b).length;
    const inc = (a: string, b: string, kind: string) => snap.incidents.filter((i) => i.kind === kind && i.day >= a && i.day <= b).length;
    const obs = [
      `Average daily completion: ${c ?? "no data"}%${p !== null ? ` (last week ${p}%)` : ""}.`,
      `Habit check-ins: ${checkins(ws, today)} (last week ${checkins(pw, addDays(ws, -1))}).`,
      `Focus time: ${(cur.focusMin / 60).toFixed(1)}h across ${cur.sessions} sessions (last week ${(prev.focusMin / 60).toFixed(1)}h).`,
      `Tasks completed: ${cur.tasksDone} (last week ${prev.tasksDone}). Journal days: ${cur.journalDays}.`,
      `Bad-habit slips: ${inc(ws, today, "incident")} · urges resisted: ${inc(ws, today, "resisted")}.`,
    ];
    const sug: string[] = [];
    if (c !== null && p !== null && c >= p) sug.push("You're holding or improving on last week — keep the same setup rather than adding more.");
    else if (c !== null && p !== null) sug.push("Completion is a bit below last week. Pick one habit to protect first thing tomorrow instead of trying to fix everything.");
    if (cur.journalDays === 0) sug.push("A two-minute journal entry gives this summary more context next week.");
    if (!sug.length) sug.push("Log a few more days and I can compare weeks more meaningfully.");
    return { title: "Weekly summary", observations: obs, suggestions: sug, assumptions: ["Comparisons use the days elapsed so far this week versus the full previous week, so early-week numbers can look lower."], source: "data" };
  }

  if (mode === "plan") {
    const nowMin = Number(nowHM(snap.tz).slice(0, 2)) * 60 + Number(nowHM(snap.tz).slice(3));
    const day = dayCompletion(snap, today);
    const plan: { when: string; text: string }[] = [];
    for (const it of [...day.routine.items].sort((a, b) => a.startTime.localeCompare(b.startTime))) {
      if (index.itemDone.has(`${it.id}|${today}`)) continue;
      plan.push({ when: it.startTime, text: `${it.title} (${it.durationMin} min)${it.priority === "high" ? " · high priority" : ""}` });
    }
    const open = day.habits.filter((h) => !h.done);
    for (const r of open) if (r.habit.reminderTime) plan.push({ when: r.habit.reminderTime, text: `Habit: ${r.habit.name}` });
    const top = snap.tasks.filter((t) => t.status === "todo").sort((a, b) => (a.priority === "high" ? -1 : 1) - (b.priority === "high" ? -1 : 1) || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999")).slice(0, 3);
    const obs = [`You have ${day.routine.planned} routine steps and ${day.habits.length} habits scheduled today; ${day.done} of ${day.due} are done.`, `${snap.tasks.filter((t) => t.status === "todo").length} open tasks; top priorities listed below.`];
    top.forEach((t) => plan.push({ when: "", text: `Task: ${t.title}${t.dueDate ? ` (due ${fmtDate(t.dueDate)})` : ""}` }));
    const sug: string[] = [];
    const goal = snap.goals.filter((g) => g.status === "active" && g.targetDate).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!))[0];
    if (goal) sug.push(`Your nearest goal deadline is "${goal.title}" in ${daysBetween(today, goal.targetDate!)} days (${goal.progress}% done). Consider one 25-minute focus block on it today.`);
    for (const b of snap.bad.filter((x) => !x.archived)) {
      const st = badStats(snap, b);
      const peak = [...st.byHour].sort((a, c) => c.count - a.count)[0];
      if (st.totalIncidents >= 3 && peak.count >= 2) sug.push(`Slips for "${b.name}" tend to cluster around ${hr(peak.hour)}. Plan a replacement${b.replacement ? ` ("${b.replacement}")` : ""} just before then.`);
    }
    plan.sort((a, b) => (a.when || "99:99").localeCompare(b.when || "99:99"));
    void nowMin;
    if (!plan.length) sug.push("Nothing is scheduled yet. Add routine steps, habits or tasks and I can build a plan around them.");
    return { title: "Today's plan", observations: obs, suggestions: sug, assumptions: ["Times come from your own routine and habit reminders; tasks without a time are unordered. Adjust freely."], plan, source: "data" };
  }

  if (mode === "goal") {
    const g = snap.goals.find((x) => x.id === opts.goalId);
    if (!g) return { title: "Break down a goal", observations: ["Choose a goal first."], suggestions: [], assumptions: [], source: "data" };
    const ms = snap.milestones.filter((m) => m.goalId === g.id);
    const left = ms.filter((m) => !m.completed);
    const obs = [`"${g.title}" is ${g.progress}% complete (${g.horizon}-term, ${g.priority} priority).`];
    const sug: string[] = [];
    const plan: { when: string; text: string }[] = [];
    if (g.targetDate) {
      const d = daysBetween(today, g.targetDate);
      obs.push(d >= 0 ? `${d} days remain until ${fmtDate(g.targetDate)}.` : `The target date passed ${-d} days ago.`);
      if (d > 7 && g.progress < 100) sug.push(`Reaching 100% by then needs roughly ${Math.ceil((100 - g.progress) / Math.max(1, d / 7))}% progress per week.`);
      if (d < 0) sug.push("Consider setting a new realistic date, or shrinking the scope to what can be finished in 2–4 weeks.");
    }
    if (ms.length) {
      obs.push(`${ms.length - left.length} of ${ms.length} milestones are done.`);
      left.slice(0, 3).forEach((m, i) => plan.push({ when: `Step ${i + 1}`, text: `${m.title}${m.dueDate ? ` · due ${fmtDate(m.dueDate)}` : ""}` }));
      sug.push("Break the next milestone into actions that take 30 minutes or less, and schedule the first one this week.");
    } else {
      obs.push("This goal has no milestones yet.");
      plan.push({ when: "Step 1", text: "Write what 'done' looks like in one sentence." }, { when: "Step 2", text: "List 3–5 milestones from now until done, and add them to the goal." }, { when: "Step 3", text: "Schedule the first 25-minute focus session this week." }, { when: "Step 4", text: "Pick one habit that supports this goal and track it daily." });
    }
    return { title: `Breaking down: ${g.title}`, observations: obs, suggestions: sug, assumptions: ["The generic steps are a standard breakdown template, not specific advice for this domain. Adapt them to your situation."], plan, source: "data" };
  }

  const b = snap.bad.find((x) => x.id === opts.badHabitId);
  if (!b) return { title: "Avoiding triggers", observations: ["Choose a habit first."], suggestions: [], assumptions: [], source: "data" };
  const st = badStats(snap, b);
  const obs = [`${st.daysClean} days since the last logged incident (best run ${st.best}). ${st.totalResisted} urges resisted so far.`];
  const sug: string[] = [];
  const names = Array.from(new Set([...st.triggers.map((t) => t.name), ...st.emotions.map((e) => e.name), ...b.triggers]));
  if (st.triggers.length) obs.push(`Logged triggers: ${st.triggers.map((t) => `${t.name} (${t.count}×)`).join(", ")}.`);
  if (st.emotions.length) obs.push(`Feelings logged during slips: ${st.emotions.map((t) => `${t.name} (${t.count}×)`).join(", ")}.`);
  const peak = [...st.byHour].sort((a, c) => c.count - a.count)[0];
  if (st.totalIncidents >= 3 && peak.count >= 2) obs.push(`${peak.count} of ${st.totalIncidents} slips happened around ${hr(peak.hour)}.`);
  const used = new Set<string>();
  for (const n of names) for (const [re, tip] of TRIGGER_TIPS) if (re.test(n) && !used.has(tip)) { used.add(tip); sug.push(tip); }
  sug.push(`Write an if–then plan: "If ${st.triggers[0]?.name?.toLowerCase() ?? "the urge"} shows up, then I will ${b.replacement ?? "do a 2-minute replacement activity"}."`);
  if (!st.triggers.length) sug.unshift("Record a trigger each time you log an urge or slip. It's the fastest way to see what to design around.");
  return { title: `Strategies for: ${b.name}`, observations: obs, suggestions: sug.slice(0, 6), assumptions: ["Strategies are common behavior-change techniques matched to your logged triggers. They aren't a diagnosis. If this behavior feels out of control or harmful, consider talking to a qualified professional."], source: "data" };
}

export async function narrate(result: CoachResult): Promise<string | undefined> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return undefined;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.4,
        max_tokens: 350,
        messages: [
          { role: "system", content: "You are a supportive, non-judgmental habit coach. Write 3-5 short sentences using ONLY the facts provided. Never invent numbers, never diagnose medical or psychological conditions, never shame. Clearly phrase suggestions as suggestions and uncertain explanations as possibilities." },
          { role: "user", content: JSON.stringify({ title: result.title, observed: result.observations, suggestions: result.suggestions, caveats: result.assumptions }) },
        ],
      }),
    });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return json.choices?.[0]?.message?.content?.trim();
  } catch {
    return undefined;
  }
}
