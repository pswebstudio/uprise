"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveJournal, deleteJournal } from "@/actions/journal";
import { DeleteButton, Field, Submit, formToObject, useRun } from "@/components/client-ui";
import { MOODS } from "@/components/mood";
import type { JournalEntry } from "@/lib/data";

export function DateJump({ date, max }: { date: string; max: string }) {
  const router = useRouter();
  return <input type="date" className="input !w-auto" value={date} max={max} onChange={(e) => e.target.value && router.push(`/journal?date=${e.target.value}`)} aria-label="Entry date" />;
}

function Text({ name, label, entry, rows = 3, placeholder }: { name: keyof JournalEntry; label: string; entry: JournalEntry | null; rows?: number; placeholder?: string }) {
  return (
    <Field label={label}>
      <textarea name={name} rows={rows} maxLength={5000} className="input" defaultValue={(entry?.[name] as string | null) ?? ""} placeholder={placeholder} />
    </Field>
  );
}

export function JournalForm({ date, entry }: { date: string; entry: JournalEntry | null }) {
  const { run, pending } = useRun();
  const [mood, setMood] = useState<number | null>(entry?.mood ?? null);
  const [routine, setRoutine] = useState(entry?.followedRoutine ?? "");

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveJournal({ ...formToObject(e.currentTarget), entryDate: date, mood: mood ?? "", followedRoutine: routine }), "Journal entry saved");
      }}
    >
      <section className="card space-y-4 p-5">
        <h3 className="section-title">How are you feeling?</h3>
        <div className="flex gap-2" role="radiogroup" aria-label="Mood">
          {MOODS.map((m) => (
            <button type="button" key={m.v} role="radio" aria-checked={mood === m.v} onClick={() => setMood(mood === m.v ? null : m.v)} className={`flex flex-1 flex-col items-center gap-1 rounded-xl border py-2.5 text-[11.5px] transition ${mood === m.v ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-fg"}`}>
              <m.Icon size={20} />
              {m.label}
            </button>
          ))}
        </div>
        <Text name="morningIntention" label="Morning intention" entry={entry} rows={2} placeholder="What do I want today to be about?" />
      </section>

      <section className="card space-y-4 p-5">
        <h3 className="section-title">Daily reflection</h3>
        <Text name="accomplished" label="What did I accomplish today?" entry={entry} />
        <Text name="didWell" label="What did I do well today?" entry={entry} rows={2} />
        <Text name="improve" label="What could I improve?" entry={entry} rows={2} />
        <Text name="wastedTime" label="Did I waste time? Where?" entry={entry} rows={2} />
        <Field label="Did I follow my routine?">
          <div className="flex gap-2">
            {[["yes", "Yes"], ["partly", "Partly"], ["no", "Not today"]].map(([v, l]) => (
              <button type="button" key={v} aria-pressed={routine === v} onClick={() => setRoutine(routine === v ? "" : v)} className={`rounded-lg border px-3.5 py-1.5 text-[12.5px] transition ${routine === v ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-fg"}`}>
                {l}
              </button>
            ))}
          </div>
        </Field>
        <Text name="doDifferently" label="What will I do differently tomorrow?" entry={entry} rows={2} />
      </section>

      <section className="card space-y-4 p-5">
        <h3 className="section-title">Wins, lessons & gratitude</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <Text name="wins" label="Wins of the day" entry={entry} rows={3} />
          <Text name="gratitude" label="Gratitude" entry={entry} rows={3} placeholder="Three things I'm grateful for…" />
          <Text name="lessons" label="Mistakes & lessons" entry={entry} rows={3} />
          <Text name="challenges" label="Challenges" entry={entry} rows={3} />
        </div>
        <Text name="eveningReflection" label="Evening reflection" entry={entry} rows={4} placeholder="Anything else on your mind…" />
        <Text name="tomorrowPriorities" label="Tomorrow's priorities" entry={entry} rows={2} placeholder="1. …" />
      </section>

      <div className="flex items-center justify-between">
        {entry ? <DeleteButton action={() => deleteJournal(entry.id)} confirmText="Delete this journal entry?" icon={false} className="btn btn-ghost btn-danger" /> : <span />}
        <Submit pending={pending}>Save entry</Submit>
      </div>
    </form>
  );
}
