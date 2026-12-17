"use client";

import { useState } from "react";
import { HeartHandshake, Pencil, Plus, ShieldCheck, ShieldPlus, TrendingDown } from "lucide-react";
import { deleteBadHabit, deleteIncident, logIncident, saveBadHabit } from "@/actions/bad-habits";
import { Bars } from "@/components/charts";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Stat } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { EMOTIONS } from "@/lib/validators";

type Stats = {
  daysClean: number;
  best: number;
  inc30: number;
  prev30: number;
  resisted30: number;
  totalIncidents: number;
  totalResisted: number;
  triggers: { name: string; count: number }[];
  emotions: { name: string; count: number }[];
  byHour: { hour: number; count: number }[];
  byWeekday: { day: number; count: number }[];
  weekly: { week: string; incidents: number; resisted: number }[];
  recent: { id: string; kind: string; occurredAt: Date; trigger: string | null; emotion: string | null; notes: string | null; recoveryNote: string | null; intensity: number | null }[];
};
export type BadHabitData = { id: string; name: string; description: string | null; triggers: string[]; replacement: string | null; why: string | null; stats: Stats };

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h >= 12 ? "pm" : "am"}`;

function localNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function BadHabitsManager({ habits, summary }: { habits: BadHabitData[]; summary: { cleanMax: number; resisted30: number; inc30: number; prev30: number } }) {
  const [sel, setSel] = useState(habits[0]?.id ?? "");
  const [edit, setEdit] = useState<Partial<BadHabitData> | null>(null);
  const [log, setLog] = useState<"incident" | "resisted" | null>(null);
  const [restart, setRestart] = useState<{ name: string; best: number; total: number; replacement: string | null; trigger: string | null } | null>(null);
  const { run, pending } = useRun();
  const h = habits.find((x) => x.id === sel) ?? habits[0];

  const improvement = summary.prev30 > 0 ? Math.round(((summary.prev30 - summary.inc30) / summary.prev30) * 100) : null;

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Longest current run" value={`${summary.cleanMax}d`} sub="days clear" icon={ShieldCheck} tone="accent" />
        <Stat label="Urges resisted" value={summary.resisted30} sub="last 30 days" icon={HeartHandshake} tone="accent" />
        <Stat label="Incidents" value={summary.inc30} sub="last 30 days" icon={TrendingDown} />
        <Stat label="vs. previous 30 days" value={improvement === null ? "N/A" : `${improvement > 0 ? "−" : "+"}${Math.abs(improvement)}%`} sub={improvement === null ? "Not enough history yet" : improvement >= 0 ? "Fewer incidents. Nice progress." : "A bumpy stretch, patterns below can help."} />
      </div>

      {habits.length === 0 ? (
        <EmptyState icon={ShieldPlus} title="Nothing tracked yet" text="Name a behavior you want to change. You'll log urges and slips without judgment and learn what triggers them." action={<button className="btn btn-primary" onClick={() => setEdit({})}>Add a habit to break</button>} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
          <div className="space-y-2">
            {habits.map((x) => (
              <button key={x.id} onClick={() => setSel(x.id)} className={`card w-full p-3.5 text-left transition ${h?.id === x.id ? "!border-accent/60 bg-accent-soft/40" : "hover:border-muted/40"}`}>
                <p className="truncate text-[13.5px] font-medium">{x.name}</p>
                <p className="mt-1 text-[12px] text-muted">
                  <span className="text-lg font-semibold tabular-nums text-fg">{x.stats.daysClean}</span> days clear
                </p>
              </button>
            ))}
            <button className="btn w-full" onClick={() => setEdit({})}>
              <Plus size={14} /> Add habit to break
            </button>
          </div>

          {h && (
            <div className="space-y-6">
              <div className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[17px] font-semibold">{h.name}</h2>
                    {h.description && <p className="mt-0.5 text-[13px] text-muted">{h.description}</p>}
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEdit(h)}>
                    <Pencil size={13} /> Edit
                  </button>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 sm:grid-cols-3">
                  <div>
                    <p className="text-3xl font-semibold tabular-nums text-accent">{h.stats.daysClean}</p>
                    <p className="text-[12px] text-muted">days clear</p>
                  </div>
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">{h.stats.best}</p>
                    <p className="text-[12px] text-muted">best run</p>
                  </div>
                  <div>
                    <p className="text-3xl font-semibold tabular-nums">{h.stats.totalResisted}</p>
                    <p className="text-[12px] text-muted">urges resisted</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button className="btn btn-primary" onClick={() => setLog("resisted")}>
                    <ShieldCheck size={14} /> I resisted an urge
                  </button>
                  <button className="btn" onClick={() => setLog("incident")}>
                    Log a slip
                  </button>
                </div>
                {(h.replacement || h.why) && (
                  <div className="mt-5 space-y-2 rounded-lg bg-surface2 p-3.5 text-[13px]">
                    {h.replacement && (
                      <p>
                        <span className="text-muted">Instead I will: </span>
                        {h.replacement}
                      </p>
                    )}
                    {h.why && (
                      <p>
                        <span className="text-muted">Why it matters: </span>
                        {h.why}
                      </p>
                    )}
                  </div>
                )}
                {h.triggers.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] text-muted">Known triggers:</span>
                    {h.triggers.map((t) => (
                      <span key={t} className="chip">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-6 md:grid-cols-2">
                <Card title="Weekly trend · last 8 weeks">
                  <Bars data={h.stats.weekly.map((w) => ({ label: fmtDate(w.week), incidents: w.incidents, resisted: w.resisted }))} series={[{ key: "incidents", name: "Slips", color: "var(--warn)" }, { key: "resisted", name: "Resisted", color: "var(--accent)" }]} height={190} />
                </Card>
                <Card title="What the data shows">
                  {h.stats.totalIncidents < 3 ? (
                    <p className="text-[13px] text-muted">Log a few more incidents with triggers and emotions and clear patterns will appear here. Nothing is inferred until there&apos;s enough data.</p>
                  ) : (
                    <PatternList s={h.stats} />
                  )}
                </Card>
              </div>

              <Card title="Recent log">
                {h.stats.recent.length === 0 ? (
                  <p className="text-[13px] text-muted">No entries yet.</p>
                ) : (
                  <ul className="divide-y divide-line">
                    {h.stats.recent.map((i) => (
                      <li key={i.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${i.kind === "resisted" ? "bg-accent" : "bg-warn"}`} />
                        <div className="min-w-0 flex-1 text-[13px]">
                          <p className="font-medium">
                            {i.kind === "resisted" ? "Resisted an urge" : "Slip"}
                            <span className="ml-2 font-normal text-muted">
                              {new Date(i.occurredAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                            </span>
                          </p>
                          <p className="text-[12px] text-muted">{[i.trigger && `Trigger: ${i.trigger}`, i.emotion && `Feeling: ${i.emotion}`].filter(Boolean).join(" · ")}</p>
                          {i.notes && <p className="mt-1">{i.notes}</p>}
                          {i.recoveryNote && <p className="mt-1 text-accent">Next time: {i.recoveryNote}</p>}
                        </div>
                        <DeleteButton action={() => deleteIncident(i.id)} confirmText="Remove this entry?" className="btn btn-ghost btn-icon !size-7 btn-danger" label="Remove entry" />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit tracked habit" : "Add a habit to break"}>
        {edit && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveBadHabit(formToObject(e.currentTarget)), "Saved", () => setEdit(null));
            }}
          >
            <input type="hidden" name="id" value={edit.id ?? ""} />
            <Field label="Behavior">
              <input name="name" required maxLength={80} className="input" defaultValue={edit.name} placeholder="e.g. Late-night scrolling" />
            </Field>
            <Field label="Description (optional)">
              <textarea name="description" className="input min-h-16" maxLength={500} defaultValue={edit.description ?? ""} />
            </Field>
            <Field label="My triggers" hint="Separate with commas, e.g. boredom, stress after work, phone in bed.">
              <textarea name="triggers" className="input min-h-16" defaultValue={edit.triggers?.join(", ")} />
            </Field>
            <Field label="Instead I will… (replacement action)">
              <input name="replacement" maxLength={300} className="input" defaultValue={edit.replacement ?? ""} placeholder="Walk outside for 5 minutes" />
            </Field>
            <Field label="Why this matters to me">
              <input name="why" maxLength={300} className="input" defaultValue={edit.why ?? ""} />
            </Field>
            <div className="flex justify-between pt-2">
              {edit.id ? <DeleteButton action={() => deleteBadHabit(edit.id!)} confirmText="Delete this habit and all its history?" icon={false} className="btn btn-ghost btn-danger" /> : <span />}
              <Submit pending={pending}>Save</Submit>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!log && !!h} onClose={() => setLog(null)} title={log === "incident" ? "Log a slip, no judgment" : "Nice. Log the urge you resisted"}>
        {log && h && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const d = formToObject(e.currentTarget);
              const kind = log;
              run(
                () => logIncident({ ...d, badHabitId: h.id, kind, occurredAt: d.occurredAt ? new Date(d.occurredAt).toISOString() : "" }),
                kind === "resisted" ? "Logged. That took real effort." : undefined,
                () => {
                  setLog(null);
                  if (kind === "incident") setRestart({ name: h.name, best: h.stats.best, total: h.stats.totalResisted, replacement: h.replacement, trigger: d.trigger || null });
                },
              );
            }}
          >
            {log === "incident" && <p className="rounded-lg bg-surface2 p-3 text-[12.5px] text-muted">Slips are information, not failure. Capturing what happened helps you spot patterns and restart quickly.</p>}
            <Field label="When">
              <input name="occurredAt" type="datetime-local" className="input" defaultValue={localNow()} max={localNow()} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Trigger">
                <input name="trigger" list="triggers" maxLength={80} className="input" placeholder="What set it off?" />
                <datalist id="triggers">
                  {h.triggers.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </Field>
              <Field label="How were you feeling?">
                <select name="emotion" className="input" defaultValue="">
                  <option value="">Select</option>
                  {EMOTIONS.map((e) => (
                    <option key={e}>{e}</option>
                  ))}
                </select>
              </Field>
              <Field label="Urge intensity">
                <select name="intensity" className="input" defaultValue="">
                  <option value="">Select</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "(mild)" : n === 5 ? "(very strong)" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              {log === "incident" && (
                <Field label="Duration (min)">
                  <input name="durationMin" type="number" min={0} max={1440} className="input" />
                </Field>
              )}
            </div>
            <Field label={log === "incident" ? "What happened?" : "What helped?"}>
              <textarea name="notes" maxLength={1000} className="input min-h-16" />
            </Field>
            {log === "incident" && (
              <Field label="Recovery note: what will I try next time?">
                <textarea name="recoveryNote" maxLength={1000} className="input min-h-16" defaultValue={h.replacement ?? ""} />
              </Field>
            )}
            <div className="flex justify-end pt-1">
              <Submit pending={pending}>{log === "incident" ? "Save and restart" : "Save"}</Submit>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!restart} onClose={() => setRestart(null)} title="Let's restart together">
        {restart && (
          <div className="space-y-4 text-[13.5px]">
            <p>
              Thanks for logging that honestly. A setback with <strong>{restart.name.toLowerCase()}</strong> doesn&apos;t erase your progress
              {restart.best > 0 ? `, your best run of ${restart.best} days still happened` : ""}
              {restart.total > 0 ? ` and you've resisted ${restart.total} urges` : ""}.
            </p>
            {restart.trigger && <p className="text-muted">You noted the trigger “{restart.trigger}”. Over time we&apos;ll show you how often it appears, so you can plan for it.</p>}
            <div className="rounded-lg bg-accent-soft p-3.5">
              <p className="mb-1 text-[12px] font-medium text-accent">Your next small step</p>
              <p>{restart.replacement || "Take a few slow breaths, then do one small thing from your routine right now."}</p>
            </div>
            <div className="flex justify-end">
              <button className="btn btn-primary" onClick={() => setRestart(null)}>
                Day 0 starts now
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function PatternList({ s }: { s: Stats }) {
  const peak = [...s.byHour].sort((a, b) => b.count - a.count)[0];
  const peakDay = [...s.byWeekday].sort((a, b) => b.count - a.count)[0];
  const max = (arr: { count: number }[]) => Math.max(1, ...arr.map((a) => a.count));
  return (
    <div className="space-y-4 text-[13px]">
      <ul className="space-y-1 text-muted">
        {peak.count >= 2 && (
          <li>
            Observed: {peak.count} of {s.totalIncidents} slips happened around <span className="text-fg">{hourLabel(peak.hour)}</span>.
          </li>
        )}
        {peakDay.count >= 2 && (
          <li>
            Observed: <span className="text-fg">{WD[peakDay.day]}</span> has the most slips ({peakDay.count}).
          </li>
        )}
      </ul>
      {[
        ["Top triggers", s.triggers],
        ["Emotions logged", s.emotions],
      ].map(([label, rows]) => (
        <div key={label as string}>
          <p className="mb-1.5 text-[12px] font-medium text-muted">{label as string}</p>
          {(rows as { name: string; count: number }[]).length === 0 ? (
            <p className="text-[12px] text-muted">None recorded yet.</p>
          ) : (
            (rows as { name: string; count: number }[]).slice(0, 4).map((r) => (
              <div key={r.name} className="mb-1.5 flex items-center gap-2">
                <span className="w-28 shrink-0 truncate">{r.name}</span>
                <div className="h-1.5 flex-1 rounded-full bg-surface2">
                  <div className="h-full rounded-full bg-warn" style={{ width: `${(r.count / max(rows as { count: number }[])) * 100}%` }} />
                </div>
                <span className="w-5 text-right text-muted tabular-nums">{r.count}</span>
              </div>
            ))
          )}
        </div>
      ))}
    </div>
  );
}

