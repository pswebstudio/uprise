"use client";

import { useState } from "react";
import { CalendarClock, ChevronDown, ChevronRight, Check, Pencil, Plus, Target } from "lucide-react";
import { addMilestone, deleteGoal, deleteMilestone, saveGoal, setGoalProgress, setGoalStatus, toggleMilestone } from "@/actions/goals";
import { DeleteButton, Field, Modal, Submit, formToObject, useRun } from "@/components/client-ui";
import { EmptyState, Priority, Progress } from "@/components/ui";
import { fmtDate } from "@/lib/dates";
import { GOAL_CATEGORIES } from "@/lib/validators";

export type GoalData = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  horizon: string;
  targetDate: string | null;
  priority: string;
  status: string;
  progress: number;
  actionPlan: string | null;
  daysLeft: number | null;
  milestones: { id: string; title: string; dueDate: string | null; completed: boolean }[];
};

const HORIZON = { short: "Short-term", medium: "Medium-term", long: "Long-term" } as Record<string, string>;

export function GoalsManager({ goals, today }: { goals: GoalData[]; today: string }) {
  const { run, pending } = useRun();
  const [horizon, setHorizon] = useState("all");
  const [status, setStatus] = useState("active");
  const [category, setCategory] = useState("all");
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<GoalData> | null>(null);
  const [slider, setSlider] = useState<Record<string, number>>({});

  const list = goals.filter((g) => (horizon === "all" || g.horizon === horizon) && (status === "all" || g.status === status) && (category === "all" || g.category === category));

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-[9px] border border-line bg-bg p-0.5">
          {[["all", "All"], ["short", "Short"], ["medium", "Medium"], ["long", "Long"]].map(([v, l]) => (
            <button key={v} onClick={() => setHorizon(v)} className={`rounded-[7px] px-2.5 py-1 text-[12px] font-medium ${horizon === v ? "bg-surface2 text-fg" : "text-muted hover:text-fg"}`}>
              {l}
            </button>
          ))}
        </div>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">Any status</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
          <option value="abandoned">Abandoned</option>
        </select>
        <select className="input !w-auto" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category filter">
          <option value="all">All categories</option>
          {GOAL_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button className="btn btn-primary ml-auto" onClick={() => setEdit({})}>
          <Plus size={15} /> New goal
        </button>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Target} title={goals.length ? "No goals match these filters" : "Set your first goal"} text={goals.length ? "Try a different filter." : "Pick something meaningful, add milestones, and let your daily habits carry you there."} action={goals.length ? undefined : <button className="btn btn-primary" onClick={() => setEdit({})}>Create a goal</button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((g) => {
            const expanded = open === g.id;
            const hasMs = g.milestones.length > 0;
            const progress = slider[g.id] ?? g.progress;
            const overdue = g.daysLeft !== null && g.daysLeft < 0 && g.status === "active";
            return (
              <div key={g.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className={`text-[14.5px] font-semibold ${g.status === "completed" ? "text-muted line-through" : ""}`}>{g.title}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="chip">{g.category}</span>
                      <span className="chip">{HORIZON[g.horizon]}</span>
                      <Priority value={g.priority} />
                      {g.status !== "active" && <span className="chip chip-accent">{g.status}</span>}
                    </div>
                  </div>
                  <button className="btn btn-ghost btn-icon !size-7" onClick={() => setEdit(g)} aria-label="Edit goal">
                    <Pencil size={13} />
                  </button>
                </div>
                {g.description && <p className="mt-2 text-[12.5px] text-muted">{g.description}</p>}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="text-muted">Progress</span>
                    <span className="font-medium tabular-nums">{progress}%</span>
                  </div>
                  <Progress value={progress} tone={overdue ? "warn" : undefined} />
                  {!hasMs && g.status === "active" && (
                    <input type="range" min={0} max={100} step={5} value={progress} aria-label="Progress" className="mt-2 w-full accent-[var(--accent)]" onChange={(e) => setSlider((s) => ({ ...s, [g.id]: Number(e.target.value) }))} onPointerUp={() => run(() => setGoalProgress({ id: g.id, progress: progress }))} onKeyUp={() => run(() => setGoalProgress({ id: g.id, progress }))} />
                  )}
                </div>
                {g.targetDate && (
                  <p className={`mt-3 flex items-center gap-1.5 text-[12px] ${overdue ? "text-warn" : "text-muted"}`}>
                    <CalendarClock size={13} />
                    {fmtDate(g.targetDate, { month: "short", day: "numeric", year: "numeric" })} ·{" "}
                    {g.daysLeft === 0 ? "due today" : g.daysLeft! > 0 ? `${g.daysLeft} days left` : `${-g.daysLeft!} days past — adjust the date or shrink the scope`}
                  </p>
                )}

                <button className="mt-3 flex w-full items-center gap-1 text-[12.5px] font-medium text-muted hover:text-fg" onClick={() => setOpen(expanded ? null : g.id)} aria-expanded={expanded}>
                  {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  Milestones ({g.milestones.filter((m) => m.completed).length}/{g.milestones.length}) & plan
                </button>

                {expanded && (
                  <div className="fade-in mt-3 space-y-3 border-t border-line pt-3">
                    <ul className="space-y-1.5">
                      {g.milestones.map((m) => (
                        <li key={m.id} className="group flex items-center gap-2.5 text-[13px]">
                          <button disabled={pending} aria-label={`Toggle ${m.title}`} aria-pressed={m.completed} onClick={() => run(() => toggleMilestone({ id: m.id, completed: !m.completed }), m.completed ? undefined : "Milestone reached")} className={`grid size-5 shrink-0 place-items-center rounded-md border ${m.completed ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}>
                            {m.completed && <Check size={12} strokeWidth={3} />}
                          </button>
                          <span className={`flex-1 ${m.completed ? "text-muted line-through" : ""}`}>{m.title}</span>
                          {m.dueDate && <span className="text-[11.5px] text-muted">{fmtDate(m.dueDate)}</span>}
                          <DeleteButton action={() => deleteMilestone(m.id)} confirmText="Remove milestone?" className="btn btn-ghost btn-icon !size-6 btn-danger opacity-0 group-hover:opacity-100 focus:opacity-100" label="Remove milestone" />
                        </li>
                      ))}
                    </ul>
                    <form
                      className="flex gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const d = formToObject(form);
                        run(() => addMilestone({ ...d, goalId: g.id }), "Milestone added", () => form.reset());
                      }}
                    >
                      <input name="title" required maxLength={120} className="input" placeholder="Add a milestone…" />
                      <input name="dueDate" type="date" className="input !w-36" aria-label="Milestone due date" />
                      <button className="btn btn-icon" aria-label="Add milestone" disabled={pending}>
                        <Plus size={15} />
                      </button>
                    </form>
                    {g.actionPlan && (
                      <div className="rounded-lg bg-surface2 p-3">
                        <p className="mb-1 text-[11.5px] font-medium uppercase tracking-wide text-muted">Action plan</p>
                        <p className="whitespace-pre-line text-[12.5px]">{g.actionPlan}</p>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {g.status !== "completed" && (
                        <button className="btn btn-sm btn-primary" onClick={() => run(() => setGoalStatus({ id: g.id, status: "completed" }), "Goal completed. Well done!")}>
                          <Check size={13} /> Mark complete
                        </button>
                      )}
                      {g.status === "active" && (
                        <button className="btn btn-sm" onClick={() => run(() => setGoalStatus({ id: g.id, status: "paused" }), "Goal paused")}>
                          Pause
                        </button>
                      )}
                      {g.status !== "active" && (
                        <button className="btn btn-sm" onClick={() => run(() => setGoalStatus({ id: g.id, status: "active" }), "Goal reopened")}>
                          Reactivate
                        </button>
                      )}
                      {g.status === "active" && (
                        <button className="btn btn-sm btn-ghost" onClick={() => run(() => setGoalStatus({ id: g.id, status: "abandoned" }), "Goal set aside")}>
                          Set aside
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit goal" : "New goal"}>
        {edit && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveGoal(formToObject(e.currentTarget)), edit.id ? "Goal updated" : "Goal created", () => setEdit(null));
            }}
          >
            <input type="hidden" name="id" value={edit.id ?? ""} />
            <Field label="Goal">
              <input name="title" required maxLength={120} className="input" defaultValue={edit.title} placeholder="e.g. Run a half marathon" />
            </Field>
            <Field label="Why does it matter? (optional)">
              <textarea name="description" className="input min-h-16" maxLength={1000} defaultValue={edit.description ?? ""} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category">
                <select name="category" className="input" defaultValue={edit.category ?? GOAL_CATEGORIES[5]}>
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Time horizon">
                <select name="horizon" className="input" defaultValue={edit.horizon ?? "medium"}>
                  <option value="short">Short-term (under 3 months)</option>
                  <option value="medium">Medium-term (3–12 months)</option>
                  <option value="long">Long-term (1 year+)</option>
                </select>
              </Field>
              <Field label="Target date">
                <input name="targetDate" type="date" className="input" defaultValue={edit.targetDate ?? ""} min={edit.id ? undefined : today} />
              </Field>
              <Field label="Priority">
                <select name="priority" className="input" defaultValue={edit.priority ?? "medium"}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </div>
            <Field label="Action plan" hint="Break it down: what will you do weekly or daily to get there?">
              <textarea name="actionPlan" className="input min-h-24" maxLength={3000} defaultValue={edit.actionPlan ?? ""} />
            </Field>
            <div className="flex justify-between pt-2">
              {edit.id ? <DeleteButton action={() => deleteGoal(edit.id!)} confirmText="Delete this goal and its milestones?" icon={false} className="btn btn-ghost btn-danger" /> : <span />}
              <Submit pending={pending}>{edit.id ? "Save changes" : "Create goal"}</Submit>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

