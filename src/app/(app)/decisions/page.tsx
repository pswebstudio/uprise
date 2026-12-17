import { desc, eq } from "drizzle-orm";
import { DecisionsClient } from "@/components/decisions-client";
import { PageHeader } from "@/components/ui";
import { db } from "@/db";
import { decisionJournal } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { todayIn } from "@/lib/dates";

export const metadata = { title: "Decision Journal" };

export default async function DecisionsPage() {
  const user = await requireUser();
  const decisions = await db
    .select()
    .from(decisionJournal)
    .where(eq(decisionJournal.userId, user.id))
    .orderBy(desc(decisionJournal.decisionDate), desc(decisionJournal.createdAt));

  return (
    <div>
      <PageHeader
        title="Decision Journal"
        subtitle="Record important decisions, expected outcomes, and confidence, then review what actually happened."
      />
      <DecisionsClient decisions={decisions} today={todayIn(user.timezone)} />
    </div>
  );
}
