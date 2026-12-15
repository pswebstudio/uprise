"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { habitLogs, habits } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { todayIn } from "@/lib/dates";
import { checkProAccess } from "@/lib/gating";
import { bool, dateStr, id, int, oneOf, optStr, optTime, str } from "@/lib/validators";

export async function saveHabit(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        name: str(80, "Name"),
        description: optStr(500),
        category: str(40, "Category"),
        frequency: oneOf(["daily", "weekly"] as const),
        targetCount: int(1, 1000, "Target"),
        unit: optStr(24),
        reminderTime: optTime,
        startDate: dateStr,
      })
      .parse(input);
    if (d.frequency === "weekly" && d.targetCount > 7) fail("A weekly habit can't be more than 7 days per week.");
    const { id: hid, ...vals } = d;
    if (hid) {
      await db.update(habits).set(vals).where(and(eq(habits.id, hid), eq(habits.userId, u.id)));
    } else {
      const access = await checkProAccess(u.id, "add_habit");
      if (!access.allowed) fail(access.reason ?? "Free plan supports up to 5 active habits.");
      await db.insert(habits).values({ ...vals, userId: u.id });
    }
  });
}

export async function deleteHabit(habitId: string) {
  return guard(async (u) => {
    await db.delete(habits).where(and(eq(habits.id, id.parse(habitId)), eq(habits.userId, u.id)));
  });
}

export async function archiveHabit(habitId: string, archived: boolean) {
  return guard(async (u) => {
    await db.update(habits).set({ archived: bool.parse(archived) }).where(and(eq(habits.id, id.parse(habitId)), eq(habits.userId, u.id)));
  });
}

export async function setHabitCount(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ habitId: id, date: dateStr, count: int(0, 1000, "Count"), note: optStr(300).optional() }).parse(input);
    if (d.date > todayIn(u.timezone)) fail("You can't log a habit for a future date.");
    const [h] = await db.select({ id: habits.id }).from(habits).where(and(eq(habits.id, d.habitId), eq(habits.userId, u.id))).limit(1);
    if (!h) fail("Habit not found.");
    if (d.count === 0) {
      await db.delete(habitLogs).where(and(eq(habitLogs.habitId, d.habitId), eq(habitLogs.logDate, d.date), eq(habitLogs.userId, u.id)));
    } else {
      await db
        .insert(habitLogs)
        .values({ userId: u.id, habitId: d.habitId, logDate: d.date, count: d.count, note: d.note ?? null })
        .onConflictDoUpdate({ target: [habitLogs.habitId, habitLogs.logDate], set: { count: d.count } });
    }
  });
}
