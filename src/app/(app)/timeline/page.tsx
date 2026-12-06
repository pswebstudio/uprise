import { desc, eq } from "drizzle-orm";
import { TimelineClient } from "@/components/timeline-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import {
  achievements,
  cashFlowEntries,
  goals,
  habitLogs,
  habits,
  journalEntries,
  lifeEvents,
  shareHoldings,
  shareTransactions,
  userAchievements,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/dates";
import { buildLifeTimeline } from "@/lib/timeline";

export const metadata = { title: "Life Progress Timeline" };

export default async function TimelinePage() {
  const user = await requireUser();
  const uid = user.id;

  const [goalRows, achRows, userAchRows, habitRows, habitLogRows, journalRows, holdingRows, txRows, cashRows, customRows] =
    await batchQueries([
      () => db.select().from(goals).where(eq(goals.userId, uid)),
      () => db.select().from(achievements),
      () => db.select().from(userAchievements).where(eq(userAchievements.userId, uid)),
      () => db.select().from(habits).where(eq(habits.userId, uid)),
      () => db.select().from(habitLogs).where(eq(habitLogs.userId, uid)),
      () => db.select().from(journalEntries).where(eq(journalEntries.userId, uid)),
      () => db.select().from(shareHoldings).where(eq(shareHoldings.userId, uid)),
      () => db.select().from(shareTransactions).where(eq(shareTransactions.userId, uid)),
      () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, uid)),
      () => db.select().from(lifeEvents).where(eq(lifeEvents.userId, uid)).orderBy(desc(lifeEvents.eventDate)),
    ] as const);

  const events = buildLifeTimeline({
    goalRows,
    achRows,
    userAchRows,
    habitRows,
    habitLogRows,
    journalRows,
    holdingRows,
    txRows,
    cashRows,
    customRows,
  });

  return (
    <div>
      <PageHeader
        title="Life Progress Timeline"
        subtitle="Your chronological record of completed goals, habit milestones, financial progress, and reflections."
      />
      <TimelineClient events={events} today={todayIn(user.timezone)} />
    </div>
  );
}
