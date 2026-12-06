"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { decisionJournal } from "@/db/schema";
import { guard } from "@/lib/action";
import { dateStr, id, int, oneOf, optDate, optStr, str } from "@/lib/validators";

const DECISION_CATEGORIES = [
  "Personal",
  "Financial",
  "Career",
  "Business",
  "Health and lifestyle",
  "Other",
] as const;

export async function saveDecision(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        title: str(160, "Decision title"),
        category: oneOf(DECISION_CATEGORIES, "Category"),
        description: str(2000, "Description"),
        reasoning: str(2000, "Why you made this decision"),
        expectedOutcome: str(1500, "Expected outcome"),
        possibleRisks: optStr(1500),
        confidence: int(0, 100, "Confidence"),
        decisionDate: dateStr,
        reviewDate: optDate,
        actualOutcome: optStr(2000),
        lessonsLearned: optStr(2000),
      })
      .parse(input);

    const status = d.actualOutcome || d.lessonsLearned ? "reviewed" : "open";
    const vals = {
      title: d.title,
      category: d.category,
      description: d.description,
      reasoning: d.reasoning,
      expectedOutcome: d.expectedOutcome,
      possibleRisks: d.possibleRisks,
      confidence: d.confidence,
      decisionDate: d.decisionDate,
      reviewDate: d.reviewDate,
      actualOutcome: d.actualOutcome,
      lessonsLearned: d.lessonsLearned,
      status,
      updatedAt: new Date(),
    };

    if (d.id) {
      await db
        .update(decisionJournal)
        .set(vals)
        .where(and(eq(decisionJournal.id, d.id), eq(decisionJournal.userId, u.id)));
    } else {
      await db.insert(decisionJournal).values({ ...vals, userId: u.id });
    }
  });
}

export async function deleteDecision(decisionId: string) {
  return guard(async (u) => {
    await db
      .delete(decisionJournal)
      .where(and(eq(decisionJournal.id, id.parse(decisionId)), eq(decisionJournal.userId, u.id)));
  });
}
