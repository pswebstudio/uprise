"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, shareTransactions, weeklyReviews } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { checkProAccess } from "@/lib/gating";
import { loadSnapshot } from "@/lib/data";
import { addDays, startOfWeek } from "@/lib/dates";
import { buildWeeklyReport } from "@/lib/weekly-review";
import { dateStr, id, optStr } from "@/lib/validators";

export async function generateWeeklyReview(weekStartInput?: string) {
  return guard(async (u) => {
    const access = await checkProAccess(u.id, "ai_weekly_review");
    if (!access.allowed) fail(access.reason ?? "Full AI Weekly Review is a Pro feature.");
    const [snap, cashRows, txRows] = await batchQueries([
      () => loadSnapshot(u, 120),
      () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, u.id)),
      () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, u.id)),
    ] as const);

    const weekStart = weekStartInput
      ? dateStr.parse(weekStartInput)
      : startOfWeek(snap.today, snap.weekStart);
    const weekEnd = addDays(weekStart, 6);

    const { summary, priorities } = buildWeeklyReport({
      snap,
      cashRows,
      txRows,
      weekStart,
      weekEnd,
    });

    const [existing] = await db
      .select()
      .from(weeklyReviews)
      .where(and(eq(weeklyReviews.userId, u.id), eq(weeklyReviews.weekStart, weekStart)))
      .limit(1);

    if (existing) {
      await db
        .update(weeklyReviews)
        .set({
          summary,
          updatedAt: new Date(),
        })
        .where(and(eq(weeklyReviews.id, existing.id), eq(weeklyReviews.userId, u.id)));
      return { id: existing.id };
    }

    const [created] = await db
      .insert(weeklyReviews)
      .values({
        userId: u.id,
        weekStart,
        weekEnd,
        summary,
        priorities,
      })
      .returning({ id: weeklyReviews.id });

    return { id: created.id };
  });
}

export async function saveReviewInsights(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        reviewId: id,
        savedInsights: optStr(3000),
      })
      .parse(input);
    await db
      .update(weeklyReviews)
      .set({ savedInsights: d.savedInsights, updatedAt: new Date() })
      .where(and(eq(weeklyReviews.id, d.reviewId), eq(weeklyReviews.userId, u.id)));
  });
}

export async function toggleReviewPriority(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        reviewId: id,
        priorityId: z.string().min(1).max(120),
      })
      .parse(input);

    const [row] = await db
      .select()
      .from(weeklyReviews)
      .where(and(eq(weeklyReviews.id, d.reviewId), eq(weeklyReviews.userId, u.id)))
      .limit(1);
    if (!row) fail("Weekly review not found.");

    const updated = row.priorities.map((p) =>
      p.id === d.priorityId ? { ...p, completed: !p.completed } : p,
    );

    await db
      .update(weeklyReviews)
      .set({ priorities: updated, updatedAt: new Date() })
      .where(and(eq(weeklyReviews.id, row.id), eq(weeklyReviews.userId, u.id)));
  });
}
