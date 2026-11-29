"use server";

import { and, eq, inArray, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { routineItems, routineLogs, routines } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { todayIn } from "@/lib/dates";
import { bool, dateStr, id, int, oneOf, parseDays, PERIODS, PRIORITIES, str, timeStr } from "@/lib/validators";

export async function saveRoutine(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ id: id.optional().or(z.literal("")), name: str(60, "Name"), period: oneOf(PERIODS, "Period") }).parse(input);
    if (d.id) await db.update(routines).set({ name: d.name, period: d.period }).where(and(eq(routines.id, d.id), eq(routines.userId, u.id)));
    else {
      const [m] = await db.select({ m: max(routines.sortOrder) }).from(routines).where(eq(routines.userId, u.id));
      await db.insert(routines).values({ userId: u.id, name: d.name, period: d.period, sortOrder: (m?.m ?? 0) + 1 });
    }
  });
}

export async function deleteRoutine(routineId: string) {
  return guard(async (u) => {
    await db.delete(routines).where(and(eq(routines.id, id.parse(routineId)), eq(routines.userId, u.id)));
  });
}

export async function saveItem(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        routineId: id,
        title: str(100, "Title"),
        startTime: timeStr,
        durationMin: int(1, 1440, "Duration"),
        priority: oneOf(PRIORITIES, "Priority"),
        reminder: bool,
        days: z.string(),
      })
      .parse(input);
    const days = parseDays(d.days);
    if (!days.length) fail("Choose at least one day for this routine step.");
    const recurrence = days.length === 7 ? "daily" : days.join(",") === "1,2,3,4,5" ? "weekdays" : days.join(",") === "0,6" ? "weekends" : "custom";
    const [r] = await db.select({ id: routines.id }).from(routines).where(and(eq(routines.id, d.routineId), eq(routines.userId, u.id))).limit(1);
    if (!r) fail("Routine not found.");
    const vals = { title: d.title, startTime: d.startTime, durationMin: d.durationMin, priority: d.priority, reminder: d.reminder, recurrence, recurDays: days };
    if (d.id) await db.update(routineItems).set(vals).where(and(eq(routineItems.id, d.id), eq(routineItems.userId, u.id)));
    else {
      const [m] = await db.select({ m: max(routineItems.sortOrder) }).from(routineItems).where(eq(routineItems.routineId, d.routineId));
      await db.insert(routineItems).values({ ...vals, routineId: d.routineId, userId: u.id, sortOrder: (m?.m ?? -1) + 1 });
    }
  });
}

export async function deleteItem(itemId: string) {
  return guard(async (u) => {
    await db.delete(routineItems).where(and(eq(routineItems.id, id.parse(itemId)), eq(routineItems.userId, u.id)));
  });
}

export async function toggleItem(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ itemId: id, date: dateStr, done: bool }).parse(input);
    if (d.date > todayIn(u.timezone)) fail("You can't complete a step in the future.");
    const [it] = await db.select({ id: routineItems.id }).from(routineItems).where(and(eq(routineItems.id, d.itemId), eq(routineItems.userId, u.id))).limit(1);
    if (!it) fail("Routine step not found.");
    if (d.done) await db.insert(routineLogs).values({ userId: u.id, itemId: d.itemId, logDate: d.date }).onConflictDoNothing();
    else await db.delete(routineLogs).where(and(eq(routineLogs.itemId, d.itemId), eq(routineLogs.logDate, d.date), eq(routineLogs.userId, u.id)));
  });
}

export async function reorderItems(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ routineId: id, ids: z.array(id).max(100) }).parse(input);
    const owned = await db.select({ id: routineItems.id }).from(routineItems).where(and(eq(routineItems.userId, u.id), eq(routineItems.routineId, d.routineId), inArray(routineItems.id, d.ids)));
    const ok = new Set(owned.map((o) => o.id));
    await Promise.all(d.ids.map((iid, i) => (ok.has(iid) ? db.update(routineItems).set({ sortOrder: i }).where(eq(routineItems.id, iid)) : null)));
  });
}
