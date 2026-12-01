import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Flame, Gauge, ListChecks, Repeat, Target, Trophy } from "lucide-react";
import { AccomplishedForm, RoutineCheck } from "@/components/checkins";
import { Bars, Ring, TrendArea } from "@/components/charts";
import { MoodIcon } from "@/components/mood";
import { Card, EmptyState, Progress, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, dateRange, fmtDate, fmtLong, fmtMinutes, greeting, nowHM, relativeDay, startOfWeek } from "@/lib/dates";
import { lifetimeCounts, xpBreakdown } from "@/lib/gamification";
import { consistencySeries, dayCompletion, disciplineScore, ix, overallStreak } from "@/lib/metrics";

export const metadata = { title: "Overview" };

export default async function DashboardPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const day = dayCompletion(snap, today);
  const score = disciplineScore(snap);
  const streak = overallStreak(snap);
  const xp = xpBreakdown(await lifetimeCounts(user.id));
  const index = ix(snap);

  const habitsDone = day.habits.filter((h) => h.done).length;
  const habitsOpen = day.habits.length - habitsDone;
  const pct = day.pct === null ? 0 : Math.round(day.pct * 100);
  const trend = consistencySeries(snap, addDays(today, -13), today).map((s) => ({ label: fmtDate(s.date), pct: s.pct }));

  const ws = startOfWeek(today, snap.weekStart);
  const weekDays = dateRange(ws, addDays(ws, 6)).map((d) => ({
    label: fmtDate(d, { weekday: "short" }),
    focus: Math.round(((index.focusByDay.get(d)?.minutes ?? 0) / 60) * 10) / 10,
  }));
  const weekFocus = dateRange(ws, today).reduce((a, d) => a + (index.focusByDay.get(d)?.minutes ?? 0), 0);
  const weekTasks = dateRange(ws, today).reduce((a, d) => a + (index.tasksDoneByDay.get(d) ?? 0), 0);

  const schedule = [...day.routine.items].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const goals = snap.goals.filter((g) => g.status === "active").sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999")).slice(0, 4);
  const entries = [...snap.journal].reverse().slice(0, 3);
  const todayEntry = index.journalByDate.get(today);
  const hour = Number(nowHM(snap.tz).slice(0, 2));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {greeting(hour)}, {user.fullName.split(" ")[0]}
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">{fmtLong(today)}</p>
        </div>
        <Link href="/today" className="btn btn-primary">
          Open My Day <ArrowRight size={14} />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card flex items-center gap-4 p-4">
          <Ring value={pct} size={72} stroke={7} label={`${pct}%`} />
          <div>
            <p className="text-[12px] font-medium text-muted">Daily completion</p>
            <p className="mt-1 text-[12px] text-muted">
              {day.done}/{day.due} items
            </p>
          </div>
        </div>
        <Stat label="Discipline score" value={score.hasData ? score.score : "—"} sub={score.hasData ? "Rolling 14 days" : "Builds as you log"} icon={Gauge} tone="accent" />
        <Stat label="Current streak" value={`${streak.current}d`} sub={`Best ${streak.best} days`} icon={Flame} tone="warn" />
        <Stat label="Active habits" value={snap.habits.filter((h) => !h.archived).length} sub={`${snap.bad.filter((b) => !b.archived).length} bad habits tracked`} icon={Repeat} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <Stat label="Completed today" value={habitsDone} sub="habits" icon={CheckCircle2} tone="accent" />
        <Stat label="Missed / open" value={habitsOpen} sub={habitsOpen ? "still time today" : "all clear"} icon={Circle} />
        <Stat label="This week" value={fmtMinutes(weekFocus)} sub={`${weekTasks} tasks done`} icon={ListChecks} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Consistency · last 14 days">
            <TrendArea data={trend} series={[{ key: "pct", name: "Completion" }]} domain={[0, 100]} unit="%" height={200} />
          </Card>

          <Card title="Today's schedule" action={<Link href="/routine" className="text-[12px] text-muted hover:text-fg">Edit routine</Link>}>
            {schedule.length === 0 ? (
              <EmptyState icon={Target} title="No routine for today" text="Build an ideal day by adding steps to your morning, afternoon, evening and night routines." action={<Link href="/routine" className="btn btn-primary">Create routine</Link>} />
            ) : (
              <div className="space-y-2">
                {schedule.map((i) => (
                  <RoutineCheck key={i.id} date={today} r={{ id: i.id, title: i.title, startTime: i.startTime, durationMin: i.durationMin, priority: i.priority, done: index.itemDone.has(`${i.id}|${today}`) }} />
                ))}
              </div>
            )}
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Upcoming goals" action={<Link href="/goals" className="text-[12px] text-muted hover:text-fg">All goals</Link>}>
              {goals.length === 0 ? (
                <p className="text-[13px] text-muted">No active goals yet. Set a direction in Goals.</p>
              ) : (
                <ul className="space-y-4">
                  {goals.map((g) => (
                    <li key={g.id}>
                      <div className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="truncate font-medium">{g.title}</span>
                        <span className="shrink-0 text-[12px] text-muted">{g.targetDate ? relativeDay(g.targetDate, today) : "No date"}</span>
                      </div>
                      <Progress value={g.progress} className="mt-2" />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Weekly productivity">
              <Bars data={weekDays} series={[{ key: "focus", name: "Focus hours" }]} unit="h" height={150} />
            </Card>
          </div>
        </div>

        <div className="space-y-6">
          <Card title="Progress overview">
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent">
                <Trophy size={20} />
              </div>
              <div>
                <p className="text-[15px] font-semibold">Level {xp.level}</p>
                <p className="text-[12px] text-muted">{xp.total.toLocaleString()} XP</p>
              </div>
            </div>
            <Progress value={xp.pct} className="mt-4" />
            <p className="mt-2 text-[12px] text-muted">{xp.next - xp.total} XP to level {xp.level + 1}</p>
            <Link href="/achievements" className="mt-3 inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
              View achievements <ArrowRight size={12} />
            </Link>
          </Card>

          <Card title="What did I accomplish today?">
            <AccomplishedForm initial={todayEntry?.accomplished ?? ""} />
          </Card>

          <Card title="Recent journal" action={<Link href="/journal" className="text-[12px] text-muted hover:text-fg">Open</Link>}>
            {entries.length === 0 ? (
              <p className="text-[13px] text-muted">Your reflections will appear here.</p>
            ) : (
              <ul className="space-y-3">
                {entries.map((e) => (
                  <li key={e.id}>
                    <Link href={`/journal?date=${e.entryDate}`} className="block rounded-lg p-2 -m-2 hover:bg-surface2">
                      <div className="flex items-center justify-between text-[12px] text-muted">
                        {fmtDate(e.entryDate, { weekday: "short", month: "short", day: "numeric" })}
                        <MoodIcon value={e.mood} size={14} />
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[13px]">{e.accomplished || e.eveningReflection || e.wins || e.morningIntention || "Entry"}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
