"use client";

import { useState } from "react";
import { Check, Flame, Minus, Plus } from "lucide-react";
import { setHabitCount } from "@/actions/habits";
import { logMood, saveAccomplished } from "@/actions/journal";
import { toggleItem } from "@/actions/routines";
import { toggleTask } from "@/actions/tasks";
import { Submit, useRun } from "@/components/client-ui";
import { MOODS } from "@/components/mood";
import { Priority } from "@/components/ui";
import { fmtTime } from "@/lib/dates";

export type HabitRowData = {
  id: string;
  name: string;
  category: string;
  frequency: string;
  targetCount: number;
  unit: string | null;
  count: number;
  done: boolean;
  streak: number;
  streakUnit: string;
  weekProgress?: number;
};

export function HabitCheck({ h, date }: { h: HabitRowData; date: string }) {
  const { run, pending } = useRun();
  const counter = h.frequency === "daily" && h.targetCount > 1;
  const set = (count: number, msg?: string) => run(() => setHabitCount({ habitId: h.id, date, count }), msg);
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition ${h.done ? "bg-accent-soft/50" : "bg-surface"} ${pending ? "opacity-70" : ""}`}>
      {counter ? (
        <div className="flex items-center gap-1">
          <button className="btn btn-icon btn-sm" disabled={pending || h.count <= 0} onClick={() => set(h.count - 1)} aria-label="Decrease">
            <Minus size={13} />
          </button>
          <button className="btn btn-icon btn-sm" disabled={pending} onClick={() => set(h.count + 1, h.count + 1 === h.targetCount ? `${h.name} complete` : undefined)} aria-label="Increase">
            <Plus size={13} />
          </button>
        </div>
      ) : (
        <button
          onClick={() => set(h.done ? 0 : 1, h.done ? undefined : `${h.name} done`)}
          disabled={pending}
          aria-label={h.done ? `Mark ${h.name} not done` : `Mark ${h.name} done`}
          aria-pressed={h.done}
          className={`grid size-7 shrink-0 place-items-center rounded-full border transition ${h.done ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}
        >
          {h.done && <Check size={14} strokeWidth={3} />}
        </button>
      )}
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[13.5px] font-medium ${h.done ? "text-muted line-through decoration-muted/50" : ""}`}>{h.name}</p>
        <p className="truncate text-[11.5px] text-muted">
          {counter ? `${h.count}/${h.targetCount} ${h.unit ?? "times"}` : h.frequency === "weekly" ? `${h.weekProgress ?? 0}/${h.targetCount} this week` : h.category}
        </p>
      </div>
      {h.streak > 0 && (
        <span className="chip chip-accent shrink-0" title={`${h.streak}-${h.streakUnit} streak`}>
          <Flame size={11} className="text-warn" />
          {h.streak}
          {h.streakUnit === "week" ? "w" : "d"}
        </span>
      )}
    </div>
  );
}

export type RoutineRowData = { id: string; title: string; startTime: string; durationMin: number; priority: string; done: boolean };

export function RoutineCheck({ r, date }: { r: RoutineRowData; date: string }) {
  const { run, pending } = useRun();
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 ${pending ? "opacity-70" : ""} ${r.done ? "bg-accent-soft/50" : "bg-surface"}`}>
      <button
        disabled={pending}
        aria-pressed={r.done}
        aria-label={`Toggle ${r.title}`}
        onClick={() => run(() => toggleItem({ itemId: r.id, date, done: !r.done }))}
        className={`grid size-6 shrink-0 place-items-center rounded-md border transition ${r.done ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}
      >
        {r.done && <Check size={13} strokeWidth={3} />}
      </button>
      <span className="w-[4.5rem] shrink-0 text-[12px] tabular-nums text-muted">{fmtTime(r.startTime)}</span>
      <span className={`min-w-0 flex-1 truncate text-[13.5px] ${r.done ? "text-muted line-through decoration-muted/50" : ""}`}>{r.title}</span>
      <span className="hidden text-[11.5px] text-muted sm:block">{r.durationMin}m</span>
      {r.priority === "high" && <Priority value="high" />}
    </div>
  );
}

export function TaskCheck({ t }: { t: { id: string; title: string; priority: string; done: boolean; due?: string | null; list?: string } }) {
  const { run, pending } = useRun();
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 ${pending ? "opacity-70" : ""}`}>
      <button
        disabled={pending}
        aria-pressed={t.done}
        aria-label={`Toggle ${t.title}`}
        onClick={() => run(() => toggleTask({ id: t.id, done: !t.done }))}
        className={`grid size-6 shrink-0 place-items-center rounded-md border transition ${t.done ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}
      >
        {t.done && <Check size={13} strokeWidth={3} />}
      </button>
      <span className={`min-w-0 flex-1 truncate text-[13.5px] ${t.done ? "text-muted line-through decoration-muted/50" : ""}`}>{t.title}</span>
      {t.priority === "high" && !t.done && <Priority value="high" />}
    </div>
  );
}

export function MoodPicker({ current }: { current?: number | null }) {
  const { run, pending } = useRun();
  return (
    <div className="flex gap-1.5">
      {MOODS.map((m) => (
        <button
          key={m.v}
          disabled={pending}
          onClick={() => run(() => logMood({ mood: m.v }), `Mood logged: ${m.label}`)}
          aria-label={m.label}
          title={m.label}
          className={`flex flex-1 flex-col items-center gap-1 rounded-xl border py-2 text-[11px] transition ${current === m.v ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent/50 hover:text-fg"}`}
        >
          <m.Icon size={18} />
          {m.label}
        </button>
      ))}
    </div>
  );
}

export function AccomplishedForm({ initial }: { initial: string }) {
  const { run, pending } = useRun();
  const [text, setText] = useState(initial);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveAccomplished({ text }), "Saved to today's journal");
      }}
    >
      <textarea className="input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="Finished the proposal, walked 6,000 steps, said no to a distraction…" maxLength={3000} aria-label="What did I accomplish today?" />
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] text-muted">Saved privately to your journal.</span>
        <Submit pending={pending}>Save summary</Submit>
      </div>
    </form>
  );
}
