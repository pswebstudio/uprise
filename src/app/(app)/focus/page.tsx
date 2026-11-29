import { FocusWorkspace } from "@/components/focus-workspace";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, dateRange, fmtDate, startOfWeek } from "@/lib/dates";
import { ix, periodProductivity } from "@/lib/metrics";

export const metadata = { title: "Tasks & Focus" };

const rank = { high: 0, medium: 1, low: 2 } as Record<string, number>;

export default async function FocusPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const index = ix(snap);
  const ws = startOfWeek(snap.today, snap.weekStart);
  const prev = periodProductivity(snap, addDays(ws, -7), addDays(ws, -1));
  const cur = periodProductivity(snap, ws, addDays(ws, 6));

  const tasks = [...snap.tasks]
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "done" ? 1 : -1) || rank[a.priority] - rank[b.priority] || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"))
    .map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate, listName: t.listName, done: t.status === "done", at: t.completedAt?.getTime() ?? 0 }))
    .sort((a, b) => (a.done && b.done ? b.at - a.at : 0))
    .map(({ at, ...t }) => (void at, t));

  const sessions = [...snap.focus].reverse().slice(0, 12).map((f) => ({ id: f.id, label: f.label, mode: f.mode, actualMinutes: f.actualMinutes, plannedMinutes: f.plannedMinutes, distractions: f.distractions, completed: f.completed, day: f.day }));

  return (
    <div>
      <PageHeader title="Tasks & Focus" subtitle="Decide what matters, then protect your attention to do it." />
      <FocusWorkspace
        tasks={tasks}
        sessions={sessions}
        today={snap.today}
        week={{
          chart: dateRange(ws, addDays(ws, 6)).map((d) => ({ label: fmtDate(d, { weekday: "short" }), hours: Math.round(((index.focusByDay.get(d)?.minutes ?? 0) / 60) * 10) / 10, tasks: index.tasksDoneByDay.get(d) ?? 0 })),
          focusMin: cur.focusMin,
          sessions: cur.sessions,
          distractions: cur.distractions,
          tasksDone: cur.tasksDone,
          prevFocusMin: prev.focusMin,
        }}
      />
    </div>
  );
}
