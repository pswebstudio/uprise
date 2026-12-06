"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lifeEvents } from "@/db/schema";
import { guard } from "@/lib/action";
import { dateStr, id, oneOf, optStr, str } from "@/lib/validators";

const CATEGORIES = ["Goal", "Achievement", "Habit", "Journal", "Financial", "Personal"] as const;

export async function saveLifeEvent(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        title: str(140, "Title"),
        category: oneOf(CATEGORIES, "Category"),
        eventDate: dateStr,
        details: optStr(1000),
      })
      .parse(input);

    await db.insert(lifeEvents).values({
      userId: u.id,
      title: d.title,
      category: d.category,
      eventDate: d.eventDate,
      details: d.details,
    });
  });
}

export async function deleteLifeEvent(eventId: string) {
  return guard(async (u) => {
    await db.delete(lifeEvents).where(and(eq(lifeEvents.id, id.parse(eventId)), eq(lifeEvents.userId, u.id)));
  });
}
