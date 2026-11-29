"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { badHabitIncidents, badHabits } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { todayIn } from "@/lib/dates";
import { id, oneOf, optInt, optStr, str } from "@/lib/validators";

export async function saveBadHabit(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        name: str(80, "Name"),
        description: optStr(500),
        triggers: optStr(600),
        replacement: optStr(300),
        why: optStr(300),
      })
      .parse(input);
    const triggers = (d.triggers ?? "")
      .split(/[,\n]/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 12);
    const vals = { name: d.name, description: d.description, replacement: d.replacement, why: d.why, triggers };
    if (d.id) await db.update(badHabits).set(vals).where(and(eq(badHabits.id, d.id), eq(badHabits.userId, u.id)));
    else await db.insert(badHabits).values({ ...vals, userId: u.id, trackingSince: todayIn(u.timezone) });
  });
}

export async function deleteBadHabit(habitId: string) {
  return guard(async (u) => {
    await db.delete(badHabits).where(and(eq(badHabits.id, id.parse(habitId)), eq(badHabits.userId, u.id)));
  });
}

export async function logIncident(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        badHabitId: id,
        kind: oneOf(["incident", "resisted"] as const),
        occurredAt: optStr(40),
        trigger: optStr(80),
        emotion: optStr(40),
        intensity: optInt(1, 5),
        durationMin: optInt(0, 1440),
        notes: optStr(1000),
        recoveryNote: optStr(1000),
      })
      .parse(input);
    const [h] = await db.select({ id: badHabits.id }).from(badHabits).where(and(eq(badHabits.id, d.badHabitId), eq(badHabits.userId, u.id))).limit(1);
    if (!h) fail("Habit not found.");
    let when = new Date();
    if (d.occurredAt) {
      const parsed = new Date(d.occurredAt);
      if (!isNaN(parsed.getTime()) && parsed.getTime() <= Date.now() + 60000) when = parsed;
    }
    await db.insert(badHabitIncidents).values({ ...d, occurredAt: when, userId: u.id });
    return { kind: d.kind };
  });
}

export async function deleteIncident(incidentId: string) {
  return guard(async (u) => {
    await db.delete(badHabitIncidents).where(and(eq(badHabitIncidents.id, id.parse(incidentId)), eq(badHabitIncidents.userId, u.id)));
  });
}
