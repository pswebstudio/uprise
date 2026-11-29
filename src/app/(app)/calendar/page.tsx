import Link from "next/link";
import { BookOpen, Check, ChevronLeft, ChevronRight, Flag, Repeat, Target, Timer } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot, type Snap } from "@/lib/data";
import { addDays, addMonths, dateRange, dow, endOfMonth, fmtDate, fmtLong, fmtTime, startOfMonth, startOfWeek } from "@/lib/dates";
import { dayRoutine, ix } from "@/lib/metrics";

export const metadata = { title: "Calendar" };

type View = "day" | "week" | "month";

function dayData(snap: Snap, d: string) {
  const index = ix(snap);
  const r = dayRoutine(snap, d);
  const names = new Map(snap.habits.map((h) => [h.id, h.name]));
  return {
    routine: { ...r, items: [...r.items].sort((a, b) => a.startTime.localeCompare(b.startTime)), isDone: (id: string) => index.itemDone.has(`${id}|${d}`) },
    deadlines: [
      ...snap.goals.filter((g) => g.targetDate === d && g.status === "active").map((g) => ({ id: g.id, title: g.title, kind: "Goal deadline" })),
      ...snap.milestones.filter((m) => m.dueDate === d && !m.completed).map((m) => ({ id: m.id, title: m.title, kind: "Milestone" })),
    ],
    habitsDone: snap.habitLogs.filter((l) => l.logDate === d).map((l) => names.get(l.habitId) ?? "Habit"),
    tasksDone: snap.tasks.filter((t) => t.doneDay === d).map((t) => t.title),
    tasksDue: snap.tasks.filter((t) => t.dueDate === d && t.status === "todo").map((t) => t.title),
    focusMin: index.focusByDay.get(d)?.minutes ?? 0,
    journal: index.journalByDate.get(d) ?? null,
  };
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today, weekStart } = snap;
  const view: View = sp.view === "day" || sp.view === "week" ? sp.view : "month";
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const href = (v: View, d: string) => `/calendar?view=${v}&date=${d}`;

  const prev = view === "month" ? addMonths(date, -1) : addDays(date, view === "week" ? -7 : -1);
  const next = view === "month" ? addMonths(date, 1) : addDays(date, view === "week" ? 7 : 1);
  const title = view === "month" ? fmtDate(date, { month: "long", year: "numeric" }) : view === "week" ? `${fmtDate(startOfWeek(date, weekStart))} – ${fmtDate(addDays(startOfWeek(date, weekStart), 6), { month: "short", day: "numeric", year: "numeric" })}` : fmtLong(date);

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle={title}
        actions={
          <>
            <div className="inline-flex rounded-[9px] border border-line bg-bg p-0.5">
              {(["day", "week", "month"] as View[]).map((v) => (
                <Link key={v} href={href(v, date)} className={`rounded-[7px] px-3 py-1 text-[12px] font-medium capitalize ${view === v ? "bg-surface2 text-fg" : "text-muted hover:text-fg"}`}>
                  {v}
                </Link>
              ))}
            </div>
            <Link href={href(view, prev)} className="btn btn-icon" aria-label="Previous">
              <ChevronLeft size={15} />
            </Link>
            <Link href={href(view, today)} className="btn">
              Today
            </Link>
            <Link href={href(view, next)} className="btn btn-icon" aria-label="Next">
              <ChevronRight size={15} />
            </Link>
          </>
        }
      />

      {view === "month" && <Month snap={snap} date={date} />}
      {view === "week" && (
        <div className="grid gap-3 md:grid-cols-7">
          {dateRange(startOfWeek(date, weekStart), addDays(startOfWeek(date, weekStart), 6)).map((d) => {
            const x = dayData(snap, d);
            return (
              <Link key={d} href={href("day", d)} className={`card block p-3 transition hover:border-muted/50 ${d === today ? "!border-accent/60" : ""}`}>
                <p className={`text-[12px] font-medium ${d === today ? "text-accent" : "text-muted"}`}>{fmtDate(d, { weekday: "short", day: "numeric" })}</p>
                <div className="mt-2 space-y-1.5 text-[12px]">
                  {x.routine.planned > 0 && (
                    <p className="flex items-center gap-1.5">
                      <Check size={12} className="text-accent" /> {x.routine.done}/{x.routine.planned} routine
                    </p>
                  )}
                  {x.habitsDone.length > 0 && (
                    <p className="flex items-center gap-1.5">
                      <Repeat size={12} className="text-accent" /> {x.habitsDone.length} habit{x.habitsDone.length === 1 ? "" : "s"}
                    </p>
                  )}
                  {x.deadlines.map((g) => (
                    <p key={g.id} className="flex items-center gap-1.5 text-warn">
                      <Flag size={12} /> <span className="truncate">{g.title}</span>
                    </p>
                  ))}
                  {x.focusMin > 0 && (
                    <p className="flex items-center gap-1.5">
                      <Timer size={12} className="text-info" /> {x.focusMin}m focus
                    </p>
                  )}
                  {x.journal && (
                    <p className="flex items-center gap-1.5">
                      <BookOpen size={12} className="text-muted" /> Journal
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
      {view === "day" && <Day snap={snap} date={date} />}
    </div>
  );
}

function Month({ snap, date }: { snap: Snap; date: string }) {
  const first = startOfMonth(date);
  const gridStart = startOfWeek(first, snap.weekStart);
  const gridEnd = addDays(startOfWeek(endOfMonth(date), snap.weekStart), 6);
  const days = dateRange(gridStart, gridEnd);
  const labels = Array.from({ length: 7 }, (_, i) => fmtDate(addDays(gridStart, i), { weekday: "short" }));
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line text-center text-[11.5px] font-medium text-muted">
        {labels.map((l) => (
          <div key={l} className="py-2">
            {l}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const x = dayData(snap, d);
          const inMonth = d.slice(0, 7) === date.slice(0, 7);
          const ratio = x.routine.planned ? x.routine.done / x.routine.planned : 0;
          return (
            <Link key={d} href={`/calendar?view=day&date=${d}`} className={`min-h-[4.5rem] border-b border-r border-line p-1.5 transition hover:bg-surface2 sm:min-h-24 sm:p-2 ${inMonth ? "" : "opacity-40"}`}>
              <span className={`inline-grid size-6 place-items-center rounded-full text-[12px] ${d === snap.today ? "bg-accent font-semibold text-accent-fg" : ""}`}>{Number(d.slice(8))}</span>
              <div className="mt-1 hidden space-y-1 sm:block">
                {x.routine.planned > 0 && d <= snap.today && (
                  <div className="h-1 rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${ratio * 100}%` }} />
                  </div>
                )}
                {x.deadlines.slice(0, 2).map((g) => (
                  <p key={g.id} className="flex items-center gap-1 truncate text-[10.5px] text-warn">
                    <Flag size={9} /> <span className="truncate">{g.title}</span>
                  </p>
                ))}
              </div>
              <div className="mt-1 flex gap-1 sm:mt-1.5">
                {x.habitsDone.length > 0 && <span className="size-1.5 rounded-full bg-accent" title="Habits completed" />}
                {x.journal && <span className="size-1.5 rounded-full bg-info" title="Journal entry" />}
                {x.deadlines.length > 0 && <span className="size-1.5 rounded-full bg-warn sm:hidden" />}
                {x.focusMin > 0 && <span className="size-1.5 rounded-full bg-muted" title="Focus time" />}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function Day({ snap, date }: { snap: Snap; date: string }) {
  const x = dayData(snap, date);
  const empty = !x.routine.planned && !x.deadlines.length && !x.habitsDone.length && !x.tasksDone.length && !x.journal && !x.focusMin && !x.tasksDue.length;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card title={`Scheduled routine (${x.routine.done}/${x.routine.planned})`}>
        {x.routine.items.length === 0 ? (
          <p className="text-[13px] text-muted">Nothing scheduled.</p>
        ) : (
          <ul className="space-y-2">
            {x.routine.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 text-[13px]">
                <span className={`grid size-5 place-items-center rounded-md border ${x.routine.isDone(i.id) ? "border-transparent bg-accent text-accent-fg" : "border-line"}`}>{x.routine.isDone(i.id) && <Check size={12} strokeWidth={3} />}</span>
                <span className="w-16 text-[12px] text-muted">{fmtTime(i.startTime)}</span>
                <span className={x.routine.isDone(i.id) ? "text-muted line-through" : ""}>{i.title}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="space-y-6">
        <Card title="Goals & deadlines">
          {x.deadlines.length === 0 && x.tasksDue.length === 0 ? (
            <p className="text-[13px] text-muted">No deadlines this day.</p>
          ) : (
            <ul className="space-y-2 text-[13px]">
              {x.deadlines.map((g) => (
                <li key={g.id} className="flex items-center gap-2">
                  <Target size={13} className="text-warn" /> {g.title} <span className="chip">{g.kind}</span>
                </li>
              ))}
              {x.tasksDue.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Flag size={13} className="text-muted" /> {t} <span className="chip">Task due</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Completed activity">
          {!x.habitsDone.length && !x.tasksDone.length && !x.focusMin ? (
            <p className="text-[13px] text-muted">Nothing logged.</p>
          ) : (
            <ul className="space-y-1.5 text-[13px]">
              {x.habitsDone.map((h) => (
                <li key={h} className="flex items-center gap-2">
                  <Repeat size={13} className="text-accent" /> {h}
                </li>
              ))}
              {x.tasksDone.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check size={13} className="text-accent" /> {t}
                </li>
              ))}
              {x.focusMin > 0 && (
                <li className="flex items-center gap-2">
                  <Timer size={13} className="text-info" /> {x.focusMin} minutes of focus
                </li>
              )}
            </ul>
          )}
        </Card>
        <Card title="Journal" action={<Link href={`/journal?date=${date}`} className="text-[12px] text-muted hover:text-fg">{x.journal ? "Open" : "Write"}</Link>}>
          {x.journal ? <p className="line-clamp-4 text-[13px]">{x.journal.accomplished || x.journal.eveningReflection || x.journal.wins || x.journal.morningIntention || "Entry saved."}</p> : <p className="text-[13px] text-muted">No entry for this day.</p>}
        </Card>
        {empty && <p className="text-center text-[12px] text-muted">{dow(date) === 0 || dow(date) === 6 ? "A quiet day." : "Nothing recorded for this day."}</p>}
      </div>
    </div>
  );
}
