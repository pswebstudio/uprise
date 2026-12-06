"use client";

import { useMemo, useState } from "react";
import { Award, BookOpen, Calendar, Coins, Flag, Plus, Repeat, Sparkles } from "lucide-react";
import { deleteLifeEvent, saveLifeEvent } from "@/actions/timeline";
import { Bars } from "@/components/charts";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import type { TimelineCategory, TimelineEvent } from "@/lib/timeline";

const CATEGORIES: ("All" | TimelineCategory)[] = ["All", "Goal", "Achievement", "Habit", "Financial", "Journal", "Personal"];

const ICON_FOR: Record<TimelineCategory, typeof Flag> = {
  Goal: Flag,
  Achievement: Award,
  Habit: Repeat,
  Journal: BookOpen,
  Financial: Coins,
  Personal: Sparkles,
};

export function TimelineClient({ events, today }: { events: TimelineEvent[]; today: string }) {
  const { run, pending } = useRun();
  const [category, setCategory] = useState<"All" | TimelineCategory>("All");
  const [year, setYear] = useState<string>("all");
  const [month, setMonth] = useState<string>("all");
  const [modalOpen, setModalOpen] = useState(false);

  const years = useMemo(() => {
    const s = new Set(events.map((e) => e.date.slice(0, 4)));
    return Array.from(s).sort((a, b) => b.localeCompare(a));
  }, [events]);

  const months = useMemo(() => {
    const s = new Set(
      events
        .filter((e) => year === "all" || e.date.startsWith(year))
        .map((e) => e.date.slice(5, 7)),
    );
    return Array.from(s).sort();
  }, [events, year]);

  const filtered = useMemo(
    () =>
      events.filter((e) => {
        if (category !== "All" && e.category !== category) return false;
        if (year !== "all" && !e.date.startsWith(year)) return false;
        if (month !== "all" && e.date.slice(5, 7) !== month) return false;
        return true;
      }),
    [events, category, year, month],
  );

  const chartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of filtered) {
      const ym = e.date.slice(0, 7);
      counts.set(ym, (counts.get(ym) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([ym, count]) => ({ label: ym, milestones: count }));
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total milestones" value={events.length} sub="Across all categories" icon={Sparkles} tone="accent" />
        <Stat label="Goals & badges" value={events.filter((e) => e.category === "Goal" || e.category === "Achievement").length} sub="Completed & unlocked" icon={Award} />
        <Stat label="Habit & journal" value={events.filter((e) => e.category === "Habit" || e.category === "Journal").length} sub="Consistency highlights" icon={Repeat} />
        <Stat label="Financial" value={events.filter((e) => e.category === "Financial").length} sub="Trades & net-positive months" icon={Coins} />
      </div>

      {chartData.length > 0 && (
        <Card title="Milestones over time">
          <Bars data={chartData} series={[{ key: "milestones", name: "Milestones" }]} height={180} />
        </Card>
      )}

      <Card
        title="Chronological timeline"
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setModalOpen(true)}>
            <Plus size={14} /> Log milestone
          </button>
        }
      >
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`rounded-[8px] px-2.5 py-1 text-[12px] font-medium transition ${
                  category === c ? "bg-accent-soft text-accent" : "bg-surface2 text-muted hover:text-fg"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <select
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
                setMonth("all");
              }}
              aria-label="Filter by year"
              className="input h-8 w-28 py-1 text-[12px]"
            >
              <option value="all">All years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Filter by month"
              className="input h-8 w-28 py-1 text-[12px]"
            >
              <option value="all">All months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  Month {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No milestones match these filters"
            text="Complete goals, build habit streaks, log investments, or add a personal milestone to build your timeline."
            action={
              <button type="button" className="btn btn-primary" onClick={() => setModalOpen(true)}>
                <Plus size={14} /> Log milestone
              </button>
            }
          />
        ) : (
          <ol className="relative ml-3 space-y-4 border-l border-line pl-6">
            {filtered.map((ev) => {
              const Icon = ICON_FOR[ev.category];
              return (
                <li key={ev.id} className="relative rounded-xl border border-line/70 bg-bg/40 p-3.5">
                  <span className="absolute -left-[35px] top-4 grid size-6 place-items-center rounded-full border border-line bg-surface text-accent">
                    <Icon size={12} />
                  </span>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="chip text-accent">{ev.category}</span>
                        <span className="text-[12px] text-muted">{fmtDate(ev.date, { month: "short", day: "numeric", year: "numeric" })}</span>
                      </div>
                      <p className="mt-1 text-[13.5px] font-medium">{ev.title}</p>
                      {ev.details && <p className="mt-0.5 text-[12.5px] text-muted">{ev.details}</p>}
                    </div>
                    {ev.customId && (
                      <DeleteButton action={() => deleteLifeEvent(ev.customId!)} confirmText="Remove this custom milestone?" />
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log personal milestone">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const d = formToObject(e.currentTarget);
            run(
              () => saveLifeEvent(d),
              "Milestone added",
              () => setModalOpen(false),
            );
          }}
        >
          <Field label="Title">
            <input name="title" required maxLength={140} placeholder="Ran first 10K, Paid off student loan..." className="input" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category">
              <select name="category" defaultValue="Personal" className="input">
                <option value="Personal">Personal</option>
                <option value="Goal">Goal</option>
                <option value="Habit">Habit</option>
                <option value="Financial">Financial</option>
                <option value="Journal">Journal</option>
                <option value="Achievement">Achievement</option>
              </select>
            </Field>
            <Field label="Date">
              <input name="eventDate" type="date" required defaultValue={today} className="input" />
            </Field>
          </div>
          <Field label="Details">
            <textarea name="details" rows={3} maxLength={1000} placeholder="What made this milestone meaningful?" className="input" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <Submit pending={pending}>Save milestone</Submit>
          </div>
        </form>
      </Modal>
    </div>
  );
}
