"use server";

import { and, eq, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { futureVision, goalMilestones, goals } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { bool, HORIZONS, id, int, oneOf, optDate, optStr, PRIORITIES, str } from "@/lib/validators";

async function ownGoal(userId: string, goalId: string) {
  const [g] = await db.select().from(goals).where(and(eq(goals.id, goalId), eq(goals.userId, userId))).limit(1);
  if (!g) fail("Goal not found.");
  return g;
}

async function recalc(userId: string, goalId: string) {
  const ms = await db.select().from(goalMilestones).where(and(eq(goalMilestones.goalId, goalId), eq(goalMilestones.userId, userId)));
  if (!ms.length) return;
  const progress = Math.round((ms.filter((m) => m.completed).length / ms.length) * 100);
  await db.update(goals).set({ progress }).where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
}

export async function saveGoal(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        title: str(120, "Title"),
        description: optStr(1000),
        category: str(40, "Category"),
        horizon: oneOf(HORIZONS, "Time horizon"),
        targetDate: optDate,
        priority: oneOf(PRIORITIES, "Priority"),
        actionPlan: optStr(3000),
      })
      .parse(input);
    const { id: gid, ...vals } = d;
    if (gid) await db.update(goals).set(vals).where(and(eq(goals.id, gid), eq(goals.userId, u.id)));
    else await db.insert(goals).values({ ...vals, userId: u.id });
  });
}

export async function deleteGoal(goalId: string) {
  return guard(async (u) => {
    await db.delete(goals).where(and(eq(goals.id, id.parse(goalId)), eq(goals.userId, u.id)));
  });
}

export async function setGoalStatus(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ id, status: oneOf(["active", "paused", "completed", "abandoned"] as const) }).parse(input);
    await ownGoal(u.id, d.id);
    await db
      .update(goals)
      .set({ status: d.status, completedAt: d.status === "completed" ? new Date() : null, ...(d.status === "completed" ? { progress: 100 } : {}) })
      .where(and(eq(goals.id, d.id), eq(goals.userId, u.id)));
  });
}

export async function setGoalProgress(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ id, progress: int(0, 100, "Progress") }).parse(input);
    await ownGoal(u.id, d.id);
    await db.update(goals).set({ progress: d.progress }).where(and(eq(goals.id, d.id), eq(goals.userId, u.id)));
  });
}

export async function addMilestone(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ goalId: id, title: str(120, "Milestone"), dueDate: optDate }).parse(input);
    await ownGoal(u.id, d.goalId);
    const [m] = await db.select({ m: max(goalMilestones.sortOrder) }).from(goalMilestones).where(eq(goalMilestones.goalId, d.goalId));
    await db.insert(goalMilestones).values({ ...d, userId: u.id, sortOrder: (m?.m ?? -1) + 1 });
    await recalc(u.id, d.goalId);
  });
}

export async function toggleMilestone(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ id, completed: bool }).parse(input);
    const [m] = await db.select().from(goalMilestones).where(and(eq(goalMilestones.id, d.id), eq(goalMilestones.userId, u.id))).limit(1);
    if (!m) fail("Milestone not found.");
    await db.update(goalMilestones).set({ completed: d.completed, completedAt: d.completed ? new Date() : null }).where(eq(goalMilestones.id, d.id));
    await recalc(u.id, m.goalId);
  });
}

export async function deleteMilestone(milestoneId: string) {
  return guard(async (u) => {
    const [m] = await db.select().from(goalMilestones).where(and(eq(goalMilestones.id, id.parse(milestoneId)), eq(goalMilestones.userId, u.id))).limit(1);
    if (!m) fail("Milestone not found.");
    await db.delete(goalMilestones).where(eq(goalMilestones.id, m.id));
    await recalc(u.id, m.goalId);
  });
}

export async function saveVision(input: unknown) {
  return guard(async (u) => {
    const t = z.string().trim().max(5000, "Answer is too long").default("");
    const d = z.object({ oneYear: t, threeYears: t, fiveYears: t, person: t, habitsDevelop: t, habitsEliminate: t }).parse(input);
    await db.insert(futureVision).values({ userId: u.id, ...d }).onConflictDoUpdate({ target: futureVision.userId, set: { ...d, updatedAt: new Date() } });
  });
}
