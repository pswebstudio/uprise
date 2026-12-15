"use client";

import { useState } from "react";
import { Bell, Check, ChevronDown, ChevronUp, GripVertical, Moon, Pencil, Plus, Sun, Sunrise, Sunset, Trash2, Clock } from "lucide-react";
import { deleteItem, deleteRoutine, reorderItems, saveItem, saveRoutine, toggleItem } from "@/actions/routines";
import { Bars } from "@/components/charts";
import { DeleteButton, Field, Modal, SegmentedLinks, Submit, formToObject, useRun } from "@/components/client-ui";
import { Card, EmptyState, Priority, Progress } from "@/components/ui";
import { fmtTime } from "@/lib/dates";

export type ItemData = {
  id: string;
  routineId: string;
  title: string;
  startTime: string;
  durationMin: number;
  priority: string;
  reminder: boolean;
  recurDays: number[];
  recurrence: string;
  scheduledToday: boolean;
  doneToday: boolean;
};
export type RoutineData = { id: string; name: string; period: string; items: ItemData[] };

const ICONS: Record<string, typeof Sun> = { morning: Sunrise, afternoon: Sun, evening: Sunset, night: Moon, custom: Clock };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const recurLabel = (i: ItemData) => (i.recurrence === "custom" ? i.recurDays.map((d) => DAYS[d]).join(", ") : i.recurrence === "daily" ? "Every day" : i.recurrence === "weekdays" ? "Weekdays" : "Weekends");

export function RoutineManager({
  routines,
  today,
  adherence,
  byPeriod,
}: {
  routines: RoutineData[];
  today: string;
  adherence: { label: string; planned: number; done: number }[];
  byPeriod: { name: string; planned: number; done: number }[];
}) {
  const { run, pending } = useRun();
  const [view, setView] = useState("routine");
  const [orderState, setOrderState] = useState<{ sig: string; order: Record<string, string[]> }>({ sig: "", order: {} });
  const [dragId, setDragId] = useState<string | null>(null);
  const [routineModal, setRoutineModal] = useState<{ id?: string; name?: string; period?: string } | null>(null);
  const [itemModal, setItemModal] = useState<{ routineId: string; item?: ItemData } | null>(null);
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);

  const sig = routines.map((r) => r.items.map((i) => i.id).join(",")).join("|");
  // Local drag order is only valid for the exact item set it was created
  // against; derived during render instead of resetting state in an effect.
  const order = orderState.sig === sig ? orderState.order : {};

  const ordered = (r: RoutineData) => {
    const o = order[r.id];
    return o ? [...r.items].sort((a, b) => o.indexOf(a.id) - o.indexOf(b.id)) : r.items;
  };
  const move = (r: RoutineData, ids: string[]) => {
    setOrderState((prev) => ({ sig, order: { ...(prev.sig === sig ? prev.order : {}), [r.id]: ids } }));
    run(() => reorderItems({ routineId: r.id, ids }));
  };
  const drop = (r: RoutineData, targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = ordered(r).map((i) => i.id);
    if (!ids.includes(dragId)) return;
    ids.splice(ids.indexOf(dragId), 1);
    ids.splice(ids.indexOf(targetId), 0, dragId);
    setDragId(null);
    move(r, ids);
  };
  const shift = (r: RoutineData, id: string, dir: -1 | 1) => {
    const ids = ordered(r).map((i) => i.id);
    const k = ids.indexOf(id);
    const t = k + dir;
    if (t < 0 || t >= ids.length) return;
    [ids[k], ids[t]] = [ids[t], ids[k]];
    move(r, ids);
  };

  const openItem = (routineId: string, item?: ItemData) => {
    setDays(item?.recurDays ?? [0, 1, 2, 3, 4, 5, 6]);
    setItemModal({ routineId, item });
  };

  const renderRow = (r: RoutineData | undefined, i: ItemData, draggable: boolean) => (
    <div
      key={i.id}
      draggable={draggable}
      onDragStart={() => setDragId(i.id)}
      onDragOver={(e) => draggable && e.preventDefault()}
      onDrop={() => r && drop(r, i.id)}
      onDragEnd={() => setDragId(null)}
      className={`group flex items-center gap-2 rounded-xl border border-line bg-bg px-2.5 py-2 transition ${dragId === i.id ? "opacity-40" : ""}`}
    >
      {draggable && <GripVertical size={14} className="hidden shrink-0 cursor-grab text-muted sm:block" aria-hidden />}
      <button
        disabled={pending || !i.scheduledToday}
        title={i.scheduledToday ? "Mark done for today" : "Not scheduled today"}
        aria-label={`Toggle ${i.title}`}
        onClick={() => run(() => toggleItem({ itemId: i.id, date: today, done: !i.doneToday }))}
        className={`grid size-5 shrink-0 place-items-center rounded-md border transition disabled:opacity-30 ${i.doneToday ? "border-transparent bg-accent text-accent-fg" : "border-line hover:border-accent"}`}
      >
        {i.doneToday && <Check size={12} strokeWidth={3} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[13px] font-medium ${i.doneToday ? "text-muted line-through" : ""}`}>{i.title}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-muted">
          {fmtTime(i.startTime)} · {i.durationMin}m · {recurLabel(i)}
          {i.reminder && <Bell size={10} className="text-accent" aria-label="Reminder on" />}
        </p>
      </div>
      <Priority value={i.priority} />
      <div className="flex shrink-0 items-center opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
        {r && draggable && (
          <>
            <button className="btn btn-ghost btn-icon !size-7" onClick={() => shift(r, i.id, -1)} aria-label="Move up">
              <ChevronUp size={13} />
            </button>
            <button className="btn btn-ghost btn-icon !size-7" onClick={() => shift(r, i.id, 1)} aria-label="Move down">
              <ChevronDown size={13} />
            </button>
          </>
        )}
        <button className="btn btn-ghost btn-icon !size-7" onClick={() => openItem(i.routineId, i)} aria-label="Edit step">
          <Pencil size={13} />
        </button>
        <DeleteButton action={() => deleteItem(i.id)} confirmText="Remove this routine step?" className="btn btn-ghost btn-icon !size-7 btn-danger" label="Remove step" />
      </div>
    </div>
  );

  const totalPlanned = adherence.reduce((a, b) => a + b.planned, 0);
  const totalDone = adherence.reduce((a, b) => a + b.done, 0);
  const all = routines.flatMap((r) => r.items).sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <SegmentedLinks value={view} onChange={setView} options={[{ value: "routine", label: "By routine" }, { value: "timeline", label: "Timeline" }]} />
        <button className="btn btn-primary" onClick={() => setRoutineModal({})}>
          <Plus size={15} /> New routine block
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {routines.length === 0 && <EmptyState icon={Sun} title="Design your ideal day" text="Create a routine block, then add the steps you want to follow each day." action={<button className="btn btn-primary" onClick={() => setRoutineModal({})}>Create routine</button>} />}

          {view === "routine" &&
            routines.map((r) => {
              const Icon = ICONS[r.period] ?? Clock;
              const done = r.items.filter((i) => i.doneToday).length;
              const sched = r.items.filter((i) => i.scheduledToday).length;
              return (
                <section key={r.id} className="card">
                  <div className="flex items-center gap-3 px-4 pt-4">
                    <div className="grid size-8 place-items-center rounded-lg bg-accent-soft text-accent">
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[14px] font-semibold">{r.name}</h2>
                      <p className="text-[11.5px] text-muted">
                        {done}/{sched} done today
                      </p>
                    </div>
                    <button className="btn btn-ghost btn-sm" onClick={() => setRoutineModal({ id: r.id, name: r.name, period: r.period })}>
                      <Pencil size={13} />
                    </button>
                    <button className="btn btn-sm" onClick={() => openItem(r.id)}>
                      <Plus size={13} /> Step
                    </button>
                  </div>
                  <div className="space-y-2 p-4">
                    {r.items.length === 0 ? <p className="py-3 text-center text-[12.5px] text-muted">No steps yet. Add one to shape this part of your day.</p> : ordered(r).map((i) => renderRow(r, i, true))}
                  </div>
                </section>
              );
            })}

          {view === "timeline" && routines.length > 0 && (
            <Card title="All steps by time of day">
              <div className="space-y-2">{all.map((i) => renderRow(undefined, i, false))}</div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Ideal vs. actual · last 7 days">
            <p className="mb-3 text-[12px] text-muted">
              {totalPlanned ? `You completed ${totalDone} of ${totalPlanned} planned steps (${Math.round((totalDone / totalPlanned) * 100)}%).` : "Add routine steps to compare your plan with reality."}
            </p>
            <Bars data={adherence} series={[{ key: "planned", name: "Planned", color: "var(--line)" }, { key: "done", name: "Completed" }]} height={190} />
          </Card>
          <Card title="Today by block">
            <div className="space-y-4">
              {byPeriod.length === 0 && <p className="text-[13px] text-muted">Nothing scheduled.</p>}
              {byPeriod.map((p) => (
                <div key={p.name}>
                  <div className="mb-1.5 flex justify-between text-[12.5px]">
                    <span>{p.name}</span>
                    <span className="text-muted">
                      {p.done}/{p.planned}
                    </span>
                  </div>
                  <Progress value={p.planned ? (p.done / p.planned) * 100 : 0} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal open={!!routineModal} onClose={() => setRoutineModal(null)} title={routineModal?.id ? "Edit routine block" : "New routine block"}>
        {routineModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => saveRoutine(formToObject(e.currentTarget)), "Routine saved", () => setRoutineModal(null));
            }}
          >
            <input type="hidden" name="id" value={routineModal.id ?? ""} />
            <Field label="Name">
              <input name="name" required maxLength={60} className="input" defaultValue={routineModal.name} placeholder="e.g. Weekend reset" />
            </Field>
            <Field label="Time of day">
              <select name="period" className="input" defaultValue={routineModal.period ?? "custom"}>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="night">Night</option>
                <option value="custom">Custom time block</option>
              </select>
            </Field>
            <div className="flex justify-between pt-2">
              {routineModal.id ? <DeleteButton action={() => deleteRoutine(routineModal.id!)} confirmText="Delete this routine block and all its steps?" icon={false} className="btn btn-ghost btn-danger" /> : <span />}
              <Submit pending={pending}>Save</Submit>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!itemModal} onClose={() => setItemModal(null)} title={itemModal?.item ? "Edit step" : "New routine step"}>
        {itemModal && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const d = formToObject(e.currentTarget);
              const fd = new FormData(e.currentTarget);
              run(() => saveItem({ ...d, reminder: fd.get("reminder") === "on", days: days.join(",") }), "Step saved", () => setItemModal(null));
            }}
          >
            <input type="hidden" name="id" value={itemModal.item?.id ?? ""} />
            <input type="hidden" name="routineId" value={itemModal.routineId} />
            <Field label="Title">
              <input name="title" required maxLength={100} className="input" defaultValue={itemModal.item?.title} placeholder="e.g. Stretch for 10 minutes" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Start time">
                <input name="startTime" type="time" required className="input" defaultValue={itemModal.item?.startTime ?? "08:00"} />
              </Field>
              <Field label="Minutes">
                <input name="durationMin" type="number" min={1} max={1440} required className="input" defaultValue={itemModal.item?.durationMin ?? 15} />
              </Field>
              <Field label="Priority">
                <select name="priority" className="input" defaultValue={itemModal.item?.priority ?? "medium"}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </div>
            <Field label="Repeats">
              <div className="mb-2 flex gap-1.5">
                {[["Every day", [0, 1, 2, 3, 4, 5, 6]], ["Weekdays", [1, 2, 3, 4, 5]], ["Weekends", [0, 6]]].map(([l, v]) => (
                  <button key={l as string} type="button" className="btn btn-sm" onClick={() => setDays(v as number[])}>
                    {l as string}
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                {DAYS.map((d, k) => (
                  <button key={d} type="button" aria-pressed={days.includes(k)} onClick={() => setDays((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))} className={`flex-1 rounded-lg border py-1.5 text-[12px] transition ${days.includes(k) ? "border-accent bg-accent-soft text-accent" : "border-line text-muted"}`}>
                    {d[0]}
                  </button>
                ))}
              </div>
            </Field>
            <label className="flex items-center gap-2 text-[13px]">
              <input type="checkbox" name="reminder" defaultChecked={itemModal.item?.reminder} className="accent-[var(--accent)]" />
              Remind me when it&apos;s time
            </label>
            <div className="flex justify-end pt-2">
              <Submit pending={pending}>Save step</Submit>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
