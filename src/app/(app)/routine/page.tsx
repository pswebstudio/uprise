import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { RoutineManager, type RoutineData } from "@/components/routine-manager";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, fmtDate } from "@/lib/dates";
import { dayRoutine, itemScheduledOn, ix } from "@/lib/metrics";

export const metadata = { title: "Daily Routine" };

export default async function RoutinePage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const done = ix(snap).itemDone;

  const routines: RoutineData[] = snap.routines.map((r) => ({
    id: r.id,
    name: r.name,
    period: r.period,
    items: snap.items
      .filter((i) => i.routineId === r.id)
      .map((i) => ({
        id: i.id,
        routineId: i.routineId,
        title: i.title,
        startTime: i.startTime,
        durationMin: i.durationMin,
        priority: i.priority,
        reminder: i.reminder,
        recurDays: i.recurDays,
        recurrence: i.recurrence,
        scheduledToday: itemScheduledOn(i, today, snap.tz),
        doneToday: done.has(`${i.id}|${today}`),
      })),
  }));

  const adherence = Array.from({ length: 7 }, (_, k) => {
    const d = addDays(today, k - 6);
    const r = dayRoutine(snap, d);
    return { label: fmtDate(d, { weekday: "short" }), planned: r.planned, done: r.done };
  });
  const byPeriod = routines
    .map((r) => ({ name: r.name, planned: r.items.filter((i) => i.scheduledToday).length, done: r.items.filter((i) => i.doneToday).length }))
    .filter((p) => p.planned > 0);

  return (
    <div>
      <PageHeader
        title="Daily Routine"
        subtitle="Define your ideal day, then see how closely you actually followed it."
        actions={
          <Link href="/calendar" className="btn">
            <CalendarDays size={14} /> Calendar view
          </Link>
        }
      />
      <RoutineManager routines={routines} today={today} adherence={adherence} byPeriod={byPeriod} />
    </div>
  );
}
