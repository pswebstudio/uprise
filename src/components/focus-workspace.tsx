"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Flag, Pause, Play, Plus, RotateCcw, Square, Target, Zap } from "lucide-react";
import { deleteFocusSession, deleteTask, saveFocusSession, saveTask, toggleTask } from "@/actions/tasks";
import { Bars } from "@/components/charts";
import { DeleteButton, Field, SegmentedLinks, Submit, formToObject, useRun, useToast } from "@/components/client-ui";
import { Card, EmptyState, Priority, Stat } from "@/components/ui";
import { fmtDate, fmtMinutes } from "@/lib/dates";

export type TaskData = { id: string; title: string; priority: string; dueDate: string | null; listName: string; done: boolean };
export type SessionData = { id: string; label: string | null; mode: string; actualMinutes: number; plannedMinutes: number; distractions: number; completed: boolean; day: string };

type Mode = "pomodoro" | "deep_work" | "custom";
const MODES: { value: Mode; label: string }[] = [
  { value: "pomodoro", label: "Pomodoro" },
  { value: "deep_work", label: "Deep work" },
  { value: "custom", label: "Custom" },
];

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function Timer({ tasks }: { tasks: TaskData[] }) {
  const { run } = useRun();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("pomodoro");
  const [custom, setCustom] = useState(45);
  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [status, setStatus] = useState<"idle" | "running" | "paused">("idle");
  const [cycle, setCycle] = useState(0);
  const [distractions, setDistractions] = useState(0);
  const [label, setLabel] = useState("");
  const [taskId, setTaskId] = useState("");
  const focusMs = (m: Mode = mode) => (m === "pomodoro" ? 25 : m === "deep_work" ? 90 : custom) * 60000;
  const [remaining, setRemaining] = useState(focusMs("pomodoro"));
  const endAt = useRef(0);
  const plannedMs = useRef(focusMs());

  const reset = useCallback((m: Mode = mode) => {
    setStatus("idle");
    setPhase("focus");
    setRemaining(focusMs(m));
    plannedMs.current = focusMs(m);
    setDistractions(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, custom]);

  const persist = useCallback(
    (actualMs: number, completed: boolean) => {
      const actual = Math.round(actualMs / 60000);
      if (actual < 1) return toast("error", "Sessions under a minute aren't saved.");
      run(() => saveFocusSession({ mode, label, plannedMinutes: Math.round(plannedMs.current / 60000), actualMinutes: actual, distractions, completed, taskId }), completed ? `Session saved · ${actual} min` : `Partial session saved · ${actual} min`);
    },
    [mode, label, distractions, taskId, run, toast],
  );

  const complete = useCallback(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(phase === "focus" ? "Focus session complete" : "Break is over", { body: phase === "focus" ? "Nice work. Take a breather." : "Ready for the next round?" });
    if (phase === "focus") {
      persist(plannedMs.current, true);
      setDistractions(0);
      if (mode === "pomodoro") {
        const next = cycle + 1;
        setCycle(next);
        const br = (next % 4 === 0 ? 15 : 5) * 60000;
        setPhase("break");
        plannedMs.current = br;
        setRemaining(br);
        endAt.current = Date.now() + br;
        setStatus("running");
        return;
      }
      reset();
    } else {
      setPhase("focus");
      plannedMs.current = focusMs();
      setRemaining(focusMs());
      setStatus("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, cycle, persist, reset]);

  useEffect(() => {
    if (status !== "running") return;
    const t = setInterval(() => {
      const left = endAt.current - Date.now();
      if (left <= 0) {
        setRemaining(0);
        complete();
      } else setRemaining(left);
    }, 250);
    return () => clearInterval(t);
  }, [status, complete]);

  useEffect(() => {
    if (status === "running") {
      const prev = document.title;
      document.title = `${mmss(remaining)} · ${phase === "focus" ? "Focus" : "Break"}`;
      return () => {
        document.title = prev;
      };
    }
  }, [status, remaining, phase]);

  const start = () => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
    endAt.current = Date.now() + remaining;
    setStatus("running");
  };
  const pause = () => {
    setRemaining(Math.max(0, endAt.current - Date.now()));
    setStatus("paused");
  };
  const finishEarly = () => {
    const done = plannedMs.current - Math.max(0, endAt.current - Date.now() || remaining);
    if (phase === "focus") persist(status === "running" ? done : plannedMs.current - remaining, false);
    reset();
  };

  const pct = 100 - (remaining / plannedMs.current) * 100;
  const c = 2 * Math.PI * 88;

  return (
    <Card title="Focus timer">
      <div className="mb-5 flex justify-center">
        <SegmentedLinks value={mode} onChange={(v) => { if (status === "idle") { setMode(v as Mode); reset(v as Mode); } }} options={MODES} />
      </div>
      <div className="relative mx-auto grid size-56 place-items-center">
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90">
          <circle cx="100" cy="100" r="88" fill="none" stroke="var(--surface2)" strokeWidth="6" />
          <circle cx="100" cy="100" r="88" fill="none" stroke={phase === "focus" ? "var(--accent)" : "var(--info)"} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (pct / 100) * c} />
        </svg>
        <div className="text-center">
          <p className="text-5xl font-semibold tabular-nums tracking-tight" aria-live="off">
            {mmss(remaining)}
          </p>
          <p className="mt-1 text-[12px] uppercase tracking-wider text-muted">{phase === "focus" ? (mode === "deep_work" ? "Deep work" : "Focus") : "Break"}</p>
        </div>
      </div>
      {mode === "custom" && status === "idle" && (
        <div className="mx-auto mt-4 flex max-w-[12rem] items-center gap-2">
          <input type="number" min={1} max={600} value={custom} onChange={(e) => { const v = Math.max(1, Math.min(600, Number(e.target.value) || 1)); setCustom(v); setRemaining(v * 60000); plannedMs.current = v * 60000; }} className="input text-center" aria-label="Custom minutes" />
          <span className="text-[12px] text-muted">min</span>
        </div>
      )}
      <div className="mt-5 flex justify-center gap-2">
        {status !== "running" ? (
          <button className="btn btn-primary" onClick={start}>
            <Play size={14} /> {status === "paused" ? "Resume" : "Start"}
          </button>
        ) : (
          <button className="btn" onClick={pause}>
            <Pause size={14} /> Pause
          </button>
        )}
        {status !== "idle" && phase === "focus" && (
          <button className="btn" onClick={finishEarly}>
            <Square size={13} /> Finish early
          </button>
        )}
        {status !== "idle" && (
          <button className="btn btn-ghost" onClick={() => reset()} title="Discard session">
            <RotateCcw size={14} />
          </button>
        )}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label="Working on">
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="e.g. Draft the proposal" />
        </Field>
        <Field label="Linked task">
          <select className="input" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
            <option value="">None</option>
            {tasks.filter((t) => !t.done).map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-lg bg-surface2 px-3.5 py-2.5">
        <div className="text-[12.5px]">
          <span className="font-medium">Distractions:</span> <span className="tabular-nums">{distractions}</span>
          <span className="ml-2 text-muted">Log each urge to switch tasks — awareness beats willpower.</span>
        </div>
        <button className="btn btn-sm" disabled={status !== "running" || phase !== "focus"} onClick={() => setDistractions((d) => d + 1)}>
          <Zap size={12} /> +1
        </button>
      </div>
      {mode === "pomodoro" && <p className="mt-3 text-center text-[11.5px] text-muted">Round {cycle + (phase === "focus" ? 1 : 0)} · long break every 4th round</p>}
    </Card>
  );
}

export function FocusWorkspace({
  tasks,
  sessions,
  week,
  today,
}: {
  tasks: TaskData[];
  sessions: SessionData[];
  week: { chart: { label: string; hours: number; tasks: number }[]; focusMin: number; sessions: number; distractions: number; tasksDone: number; prevFocusMin: number };
  today: string;
}) {
  const { run, pending } = useRun();
  const todo = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done).slice(0, 5);
  const high = todo.filter((t) => t.priority === "high");
  const rest = todo.filter((t) => t.priority !== "high");

  const row = (t: TaskData) => (
    <div key={t.id} className="group flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <button disabled={pending} aria-pressed={t.done} aria-label={`Toggle ${t.title}`} onClick={() => run(() => toggleTask({ id: t.id, done: !t.done }), t.done ? undefined : "Task completed")} className={`grid size-5 shrink-0 place-items-center rounded-md border ${t.done ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}>
        {t.done && <Check size={12} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[13px] ${t.done ? "text-muted line-through" : "font-medium"}`}>{t.title}</p>
        <p className="text-[11.5px] text-muted">
          {t.listName}
          {t.dueDate && <span className={t.dueDate < today && !t.done ? " text-warn" : ""}> · due {fmtDate(t.dueDate)}</span>}
        </p>
      </div>
      {!t.done && t.priority !== "high" && <Priority value={t.priority} />}
      <DeleteButton action={() => deleteTask(t.id)} confirmText="Delete this task?" className="btn btn-ghost btn-icon !size-7 btn-danger opacity-0 group-hover:opacity-100 focus:opacity-100" label="Delete task" />
    </div>
  );

  const diff = week.focusMin - week.prevFocusMin;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Timer tasks={tasks} />
        <Card title="Session history">
          {sessions.length === 0 ? (
            <EmptyState icon={Target} title="No sessions yet" text="Start a Pomodoro or a deep work block. Completed sessions land here." />
          ) : (
            <ul className="divide-y divide-line">
              {sessions.map((s) => (
                <li key={s.id} className="group flex items-center gap-3 py-2.5 text-[13px] first:pt-0 last:pb-0">
                  <span className={`size-2 rounded-full ${s.completed ? "bg-accent" : "bg-warn"}`} title={s.completed ? "Completed" : "Ended early"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{s.label || (s.mode === "deep_work" ? "Deep work" : s.mode === "pomodoro" ? "Pomodoro" : "Focus session")}</p>
                    <p className="text-[11.5px] text-muted">
                      {fmtDate(s.day)} · {s.distractions} distraction{s.distractions === 1 ? "" : "s"}
                    </p>
                  </div>
                  <span className="tabular-nums">{fmtMinutes(s.actualMinutes)}</span>
                  <DeleteButton action={() => deleteFocusSession(s.id)} confirmText="Delete this session?" className="btn btn-ghost btn-icon !size-7 btn-danger opacity-0 group-hover:opacity-100 focus:opacity-100" label="Delete session" />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Tasks">
          <form
            className="mb-4 grid grid-cols-[1fr_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              run(() => saveTask(formToObject(form)), "Task added", () => form.reset());
            }}
          >
            <input name="title" required maxLength={160} className="input" placeholder="Add a task…" aria-label="Task title" />
            <Submit pending={pending}>
              <Plus size={14} /> Add
            </Submit>
            <div className="col-span-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select name="priority" className="input" defaultValue="medium" aria-label="Priority">
                <option value="high">High priority</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <input name="dueDate" type="date" className="input" aria-label="Due date" />
              <input name="listName" maxLength={40} className="input" placeholder="List (Inbox)" aria-label="List" />
            </div>
          </form>
          {todo.length === 0 && done.length === 0 ? (
            <EmptyState icon={Flag} title="Inbox zero" text="Capture what's on your mind and pick your top priorities." />
          ) : (
            <div className="space-y-4">
              {high.length > 0 && (
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wide text-danger">
                    <Flag size={11} /> Priority
                  </p>
                  <div className="space-y-2">{high.map((t) => row(t))}</div>
                </div>
              )}
              {rest.length > 0 && (
                <div>
                  <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">To do</p>
                  <div className="space-y-2">{rest.map((t) => row(t))}</div>
                </div>
              )}
              {done.length > 0 && (
                <div>
                  <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">Recently done</p>
                  <div className="space-y-2">{done.map((t) => row(t))}</div>
                </div>
              )}
            </div>
          )}
        </Card>

        <Card title="Weekly productivity report">
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Stat label="Focus" value={fmtMinutes(week.focusMin)} sub={week.prevFocusMin || week.focusMin ? `${diff >= 0 ? "+" : "−"}${fmtMinutes(Math.abs(diff))} vs last week` : undefined} />
            <Stat label="Sessions" value={week.sessions} sub={week.sessions ? `${(week.distractions / week.sessions).toFixed(1)} distractions avg` : undefined} />
            <Stat label="Tasks done" value={week.tasksDone} />
          </div>
          <Bars data={week.chart} series={[{ key: "hours", name: "Focus hours" }]} unit="h" height={170} />
        </Card>
      </div>
    </div>
  );
}
