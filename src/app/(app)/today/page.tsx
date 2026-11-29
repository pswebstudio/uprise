import Link from "next/link";
import { CheckSquare, Repeat, Sun } from "lucide-react";
import { AccomplishedForm, HabitCheck, MoodPicker, RoutineCheck, TaskCheck } from "@/components/checkins";
import { Ring } from "@/components/charts";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { fmtLong } from "@/lib/dates";
import { dayCompletion, ix } from "@/lib/metrics";
import { habitRow } from "@/lib/view";

export const metadata = { title: "My Day" };

const PERIOD_ORDER = ["morning", "afternoon", "evening", "night", "custom"];

export default async function TodayPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const day = dayCompletion(snap, today);
  const index = ix(snap);
  const pct = day.pct === null ? 0 : Math.round(day.pct * 100);
  const lastMood = [...snap.moods].reverse().find((m) => m.logDate === today)?.mood;
  const dueTasks = snap.tasks.filter((t) => (t.status === "todo" && t.dueDate && t.dueDate <= today) || t.doneDay === today);
  const routines = [...snap.routines].sort((a, b) => PERIOD_ORDER.indexOf(a.period) - PERIOD_ORDER.indexOf(b.period));
  const scheduledIds = new Set(day.routine.items.map((i) => i.id));

  return (
    <div>
      <PageHeader title="My Day" subtitle={fmtLong(today)} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Habits" action={<Link href="/habits" className="text-[12px] text-muted hover:text-fg">Manage</Link>}>
            {day.habits.length === 0 ? (
              <EmptyState icon={Repeat} title="No habits due today" text="Create a habit to start tracking streaks and consistency." action={<Link href="/habits" className="btn btn-primary">Add a habit</Link>} />
            ) : (
              <div className="grid gap-2 md:grid-cols-2">
                {day.habits.map((r) => (
                  <HabitCheck key={r.habit.id} date={today} h={habitRow(snap, r.habit, today)} />
                ))}
              </div>
            )}
          </Card>

          <Card title="Routine" action={<Link href="/routine" className="text-[12px] text-muted hover:text-fg">Edit</Link>}>
            {scheduledIds.size === 0 ? (
              <EmptyState icon={Sun} title="Nothing scheduled" text="Add steps to your daily routine and they will show up here." />
            ) : (
              <div className="space-y-5">
                {routines.map((rt) => {
                  const items = snap.items.filter((i) => i.routineId === rt.id && scheduledIds.has(i.id)).sort((a, b) => a.startTime.localeCompare(b.startTime));
                  if (!items.length) return null;
                  return (
                    <div key={rt.id}>
                      <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">{rt.name}</p>
                      <div className="space-y-2">
                        {items.map((i) => (
                          <RoutineCheck key={i.id} date={today} r={{ id: i.id, title: i.title, startTime: i.startTime, durationMin: i.durationMin, priority: i.priority, done: index.itemDone.has(`${i.id}|${today}`) }} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Tasks due" action={<Link href="/focus" className="text-[12px] text-muted hover:text-fg">All tasks</Link>}>
            {dueTasks.length === 0 ? (
              <EmptyState icon={CheckSquare} title="No tasks due today" text="Tasks with a due date of today (or overdue) appear here." />
            ) : (
              <div className="space-y-2">
                {dueTasks.map((t) => (
                  <TaskCheck key={t.id} t={{ id: t.id, title: t.title, priority: t.priority, done: t.status === "done" }} />
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Today so far">
            <div className="flex items-center gap-4">
              <Ring value={pct} label={`${pct}%`} sub="complete" />
              <div className="text-[13px]">
                <p>
                  <span className="font-semibold">{day.habits.filter((h) => h.done).length}</span> <span className="text-muted">of {day.habits.length} habits</span>
                </p>
                <p>
                  <span className="font-semibold">{day.routine.done}</span> <span className="text-muted">of {day.routine.planned} routine steps</span>
                </p>
              </div>
            </div>
          </Card>
          <Card title="How are you feeling?">
            <MoodPicker current={lastMood} />
          </Card>
          <Card title="What did I accomplish today?">
            <AccomplishedForm initial={index.journalByDate.get(today)?.accomplished ?? ""} />
          </Card>
        </div>
      </div>
    </div>
  );
}
