"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { focusSessions, goals, tasks } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { bool, id, int, oneOf, optDate, optStr, PRIORITIES, str } from "@/lib/validators";

export async function saveTask(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        title: str(160, "Task"),
        notes: optStr(1000),
        priority: oneOf(PRIORITIES, "Priority").default("medium"),
        dueDate: optDate,
        listName: z.string().trim().max(40).optional().transform((v) => v || "Inbox"),
        goalId: id.optional().or(z.literal("")).transform((v) => v || null),
      })
      .parse(input);
    if (d.goalId) {
      const [g] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, d.goalId), eq(goals.userId, u.id))).limit(1);
      if (!g) fail("Linked goal not found.");
    }
    const { id: tid, ...vals } = d;
    if (tid) await db.update(tasks).set(vals).where(and(eq(tasks.id, tid), eq(tasks.userId, u.id)));
    else await db.insert(tasks).values({ ...vals, userId: u.id });
  });
}

export async function toggleTask(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ id, done: bool }).parse(input);
    await db
      .update(tasks)
      .set({ status: d.done ? "done" : "todo", completedAt: d.done ? new Date() : null })
      .where(and(eq(tasks.id, d.id), eq(tasks.userId, u.id)));
  });
}

export async function deleteTask(taskId: string) {
  return guard(async (u) => {
    await db.delete(tasks).where(and(eq(tasks.id, id.parse(taskId)), eq(tasks.userId, u.id)));
  });
}

export async function saveFocusSession(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        mode: oneOf(["pomodoro", "deep_work", "custom"] as const),
        label: optStr(80),
        plannedMinutes: int(1, 600, "Planned minutes"),
        actualMinutes: int(0, 600, "Minutes"),
        distractions: int(0, 500, "Distractions"),
        completed: bool,
        taskId: id.optional().or(z.literal("")).transform((v) => v || null),
        notes: optStr(500),
      })
      .parse(input);
    if (d.actualMinutes < 1) fail("Sessions under one minute aren't saved.");
    if (d.taskId) {
      const [t] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, d.taskId), eq(tasks.userId, u.id))).limit(1);
      if (!t) fail("Task not found.");
    }
    const endedAt = new Date();
    await db.insert(focusSessions).values({ ...d, userId: u.id, endedAt, startedAt: new Date(endedAt.getTime() - d.actualMinutes * 60000) });
  });
}

export async function deleteFocusSession(sessionId: string) {
  return guard(async (u) => {
    await db.delete(focusSessions).where(and(eq(focusSessions.id, id.parse(sessionId)), eq(focusSessions.userId, u.id)));
  });
}
