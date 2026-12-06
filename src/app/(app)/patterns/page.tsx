import { eq } from "drizzle-orm";
import { PatternsClient } from "@/components/patterns-client";
import { PageHeader } from "@/components/ui";
import { batchQueries, db } from "@/db";
import { cashFlowEntries, dismissedInsights } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { detectPatterns } from "@/lib/patterns";

export const metadata = { title: "Personal Pattern Detector" };

export default async function PatternsPage() {
  const user = await requireUser();
  const [snap, cashRows, dismissed] = await batchQueries([
    () => loadSnapshot(user, 90),
    () => db.select().from(cashFlowEntries).where(eq(cashFlowEntries.userId, user.id)),
    () => db.select().from(dismissedInsights).where(eq(dismissedInsights.userId, user.id)),
  ] as const);

  const dismissedSet = new Set(dismissed.map((d) => d.insightKey));
  const allPatterns = detectPatterns(snap, cashRows);
  const visible = allPatterns.filter((p) => !dismissedSet.has(p.key));

  return (
    <div>
      <PageHeader
        title="Personal Pattern Detector"
        subtitle="Evidence-based observations from your habits, routines, tasks, goals, and spending."
      />
      <PatternsClient patterns={visible} dismissedCount={dismissed.length} />
    </div>
  );
}
