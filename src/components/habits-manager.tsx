"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, BarChart3, Pencil, Plus, Repeat, RotateCcw } from "lucide-react";
import { archiveHabit, deleteHabit, saveHabit } from "@/actions/habits";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun } from "@/components/client-ui";
import { HabitCheck, type HabitRowData } from "@/components/checkins";
import { EmptyState } from "@/components/ui";
import { HABIT_CATEGORIES } from "@/lib/validators";

export type HabitCard = {
  row: HabitRowData;
  description: string | null;
  reminderTime: string | null;
  startDate: string;
  archived: boolean;
  last7: { date: string; done: boolean; partial: boolean; label: string }[];
  rate30: number | null;
  best: number;
};

type Editing = Partial<{ id: string; name: string; description: string | null; category: string; frequency: string; targetCount: number; unit: string | null; reminderTime: string | null; startDate: string }>;

export function HabitsManager({ cards, today }: { cards: HabitCard[]; today: string }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [freq, setFreq] = useState("daily");
  const { run, pending } = useRun();
  const active = cards.filter((c) => !c.archived);
  const archived = cards.filter((c) => c.archived);

  const open = (e: Editing) => {
    setFreq(e.frequency ?? "daily");
    setEditing(e);
  };

  return (
    <>
      <div className="mb-5 flex justify-end">
        <button className="btn btn-primary" onClick={() => open({})}>
          <Plus size={15} /> New habit
        </button>
      </div>

      {active.length === 0 ? (
        <EmptyState icon={Repeat} title="No habits yet" text="Start with one or two small habits. Consistency beats intensity." action={<button className="btn btn-primary" onClick={() => open({})}>Create your first habit</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {active.map((c) => (
            <div key={c.row.id} className="card p-4">
              <HabitCheck h={c.row} date={today} />
              <div className="mt-3 flex items-center justify-between">
                <div className="flex gap-1.5" aria-label="Last 7 days">
                  {c.last7.map((d) => (
                    <div key={d.date} className="text-center" title={d.date}>
                      <div className={`size-5 rounded-md ${d.done ? "bg-accent" : d.partial ? "bg-accent/40" : "bg-surface2"}`} />
                      <span className="text-[9.5px] text-muted">{d.label}</span>
                    </div>
                  ))}
                </div>
                <div className="text-right text-[12px] text-muted">
                  <p>
                    <span className="font-semibold text-fg">{c.rate30 === null ? "N/A" : `${c.rate30}%`}</span> · 30 days
                  </p>
                  <p>Best streak {c.best}</p>
                </div>
              </div>
              {c.description && <p className="mt-3 text-[12.5px] text-muted">{c.description}</p>}
              <div className="mt-3 flex items-center gap-1 border-t border-line pt-3">
                <Link href={`/habits/${c.row.id}`} className="btn btn-ghost btn-sm">
                  <BarChart3 size={13} /> Analytics
                </Link>
                <button className="btn btn-ghost btn-sm" onClick={() => open({ id: c.row.id, name: c.row.name, description: c.description, category: c.row.category, frequency: c.row.frequency, targetCount: c.row.targetCount, unit: c.row.unit, reminderTime: c.reminderTime, startDate: c.startDate })}>
                  <Pencil size={13} /> Edit
                </button>
                <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => archiveHabit(c.row.id, true), "Habit archived")}>
                  <Archive size={13} /> Archive
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <div className="mt-8">
          <h2 className="section-title mb-3 text-muted">Archived</h2>
          <div className="space-y-2">
            {archived.map((c) => (
              <div key={c.row.id} className="card flex items-center justify-between px-4 py-3">
                <span className="text-[13px] text-muted">{c.row.name}</span>
                <div className="flex gap-1">
                  <button className="btn btn-ghost btn-sm" onClick={() => run(() => archiveHabit(c.row.id, false), "Habit restored")}>
                    <RotateCcw size={13} /> Restore
                  </button>
                  <DeleteButton action={() => deleteHabit(c.row.id)} confirmText="Permanently delete this habit and all its history?" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit habit" : "New habit"}>
        {editing && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveHabit(formToObject(e.currentTarget)), editing.id ? "Habit updated" : "Habit created", () => setEditing(null));
            }}
          >
            <input type="hidden" name="id" value={editing.id ?? ""} />
            <Field label="Name">
              <input name="name" required maxLength={80} className="input" defaultValue={editing.name} placeholder="e.g. Read 20 minutes" />
            </Field>
            <Field label="Description (optional)">
              <textarea name="description" maxLength={500} className="input min-h-16" defaultValue={editing.description ?? ""} placeholder="Why does this matter to you?" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select name="category" className="input" defaultValue={editing.category ?? "General"}>
                  {HABIT_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Frequency">
                <select name="frequency" className="input" value={freq} onChange={(e) => setFreq(e.target.value)}>
                  <option value="daily">Every day</option>
                  <option value="weekly">Days per week</option>
                </select>
              </Field>
              <Field label={freq === "weekly" ? "Target days / week" : "Daily target"} hint={freq === "daily" ? "e.g. 8 for 8 glasses" : "1–7"}>
                <input name="targetCount" type="number" min={1} max={freq === "weekly" ? 7 : 1000} required className="input" defaultValue={editing.targetCount ?? 1} />
              </Field>
              <Field label="Unit (optional)">
                <input name="unit" maxLength={24} className="input" defaultValue={editing.unit ?? ""} placeholder="glasses, pages…" />
              </Field>
              <Field label="Reminder (optional)">
                <input name="reminderTime" type="time" className="input" defaultValue={editing.reminderTime ?? ""} />
              </Field>
              <Field label="Start date">
                <input name="startDate" type="date" required className="input" defaultValue={editing.startDate ?? today} />
              </Field>
            </div>
            <div className="flex justify-between pt-2">
              {editing.id ? <DeleteButton action={() => deleteHabit(editing.id!)} confirmText="Delete this habit and all its history?" icon={false} label="Delete" className="btn btn-ghost btn-danger" /> : <span />}
              <Submit pending={pending}>{editing.id ? "Save changes" : "Create habit"}</Submit>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
