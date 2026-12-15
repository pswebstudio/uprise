import { desc, eq } from "drizzle-orm";
import { WeeklyReviewClient } from "@/components/weekly-review-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, shareTransactions, weeklyReviews } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { checkProAccess } from "@/lib/gating";
import { loadSnapshot } from "@/lib/data";
import { addDays, startOfWeek } from "@/lib/dates";
import { buildWeeklyReport, type WeeklySummaryData } from "@/lib/weekly-review";

export const metadata = { title: "Weekly Life Review" };

export default async function WeeklyReviewPage() {
  const user = await requireUser();
  const [snap, cashRows, txRows, existingRows] = await batchQueries([
    () => loadSnapshot(user, 120),
    () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, user.id)),
    () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, user.id)),
    () => db.select().from(weeklyReviews).where(eq(weeklyReviews.userId, user.id)).orderBy(desc(weeklyReviews.weekStart)),
  ] as const);

  const currentWeekStart = startOfWeek(snap.today, snap.weekStart);
  const lastWeekStart = addDays(currentWeekStart, -7);

  // Auto-generate current week's review if it doesn't exist yet (unique on userId + weekStart).
  // Generation is a Pro feature (see generateWeeklyReview action); existing reviews stay viewable.
  const weeklyAccess = await checkProAccess(user.id, "ai_weekly_review");
  let reviews = existingRows;
  if (weeklyAccess.allowed && !reviews.some((r) => r.weekStart === currentWeekStart)) {
    const weekEnd = addDays(currentWeekStart, 6);
    const { summary, priorities } = buildWeeklyReport({
      snap,
      cashRows,
      txRows,
      weekStart: currentWeekStart,
      weekEnd,
    });
    const [inserted] = await db
      .insert(weeklyReviews)
      .values({
        userId: user.id,
        weekStart: currentWeekStart,
        weekEnd,
        summary,
        priorities,
      })
      .onConflictDoNothing()
      .returning();
    if (inserted) {
      reviews = [inserted, ...reviews];
    } else {
      reviews = await db
        .select()
        .from(weeklyReviews)
        .where(eq(weeklyReviews.userId, user.id))
        .orderBy(desc(weeklyReviews.weekStart));
    }
  }

  return (
    <div>
      <PageHeader
        title="Weekly Life Review"
        subtitle="Automatic weekly summary of personal growth, productivity, finances, and next-week priorities."
      />
      <WeeklyReviewClient
        reviews={reviews.map((r) => ({
          id: r.id,
          weekStart: r.weekStart,
          weekEnd: r.weekEnd,
          summary: r.summary as WeeklySummaryData,
          savedInsights: r.savedInsights,
          priorities: r.priorities,
        }))}
        currentWeekStart={currentWeekStart}
        lastWeekStart={lastWeekStart}
      />
    </div>
  );
}
