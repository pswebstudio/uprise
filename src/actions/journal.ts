"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { journalEntries, moodLogs } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { todayIn } from "@/lib/dates";
import { dateStr, id, int, optInt, optStr } from "@/lib/validators";

const long = optStr(5000);

export async function saveJournal(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        entryDate: dateStr,
        mood: optInt(1, 5),
        morningIntention: long,
        eveningReflection: long,
        accomplished: long,
        gratitude: long,
        wins: long,
        lessons: long,
        challenges: long,
        tomorrowPriorities: long,
        didWell: long,
        improve: long,
        wastedTime: long,
        followedRoutine: z.enum(["yes", "partly", "no"]).or(z.literal("")).nullish().transform((v) => v || null),
        doDifferently: long,
      })
      .parse(input);
    if (d.entryDate > todayIn(u.timezone)) fail("You can't journal for a future date.");
    const hasContent = Object.entries(d).some(([k, v]) => k !== "entryDate" && v !== null);
    if (!hasContent) fail("Write something first — even a single line counts.");
    await db
      .insert(journalEntries)
      .values({ ...d, userId: u.id })
      .onConflictDoUpdate({ target: [journalEntries.userId, journalEntries.entryDate], set: { ...d, updatedAt: new Date() } });
    if (d.mood) {
      await db.delete(moodLogs).where(and(eq(moodLogs.userId, u.id), eq(moodLogs.logDate, d.entryDate), eq(moodLogs.note, "journal")));
      await db.insert(moodLogs).values({ userId: u.id, logDate: d.entryDate, mood: d.mood, note: "journal" });
    }
  });
}

export async function saveAccomplished(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ text: optStr(3000) }).parse(input);
    if (!d.text) fail("Write a line about what you accomplished.");
    const entryDate = todayIn(u.timezone);
    await db
      .insert(journalEntries)
      .values({ userId: u.id, entryDate, accomplished: d.text })
      .onConflictDoUpdate({ target: [journalEntries.userId, journalEntries.entryDate], set: { accomplished: d.text, updatedAt: new Date() } });
  });
}

export async function deleteJournal(entryId: string) {
  return guard(async (u) => {
    await db.delete(journalEntries).where(and(eq(journalEntries.id, id.parse(entryId)), eq(journalEntries.userId, u.id)));
  });
}

export async function logMood(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ mood: int(1, 5, "Mood"), energy: optInt(1, 5), note: optStr(200) }).parse(input);
    await db.insert(moodLogs).values({ userId: u.id, logDate: todayIn(u.timezone), mood: d.mood, energy: d.energy, note: d.note });
  });
}
