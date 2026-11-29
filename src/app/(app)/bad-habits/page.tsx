import { BadHabitsManager } from "@/components/bad-habits-manager";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { badStats } from "@/lib/metrics";

export const metadata = { title: "Break Bad Habits" };

export default async function BadHabitsPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const habits = snap.bad
    .filter((b) => !b.archived)
    .map((b) => ({ id: b.id, name: b.name, description: b.description, triggers: b.triggers, replacement: b.replacement, why: b.why, stats: badStats(snap, b) }));
  const summary = {
    cleanMax: Math.max(0, ...habits.map((h) => h.stats.daysClean)),
    resisted30: habits.reduce((a, h) => a + h.stats.resisted30, 0),
    inc30: habits.reduce((a, h) => a + h.stats.inc30, 0),
    prev30: habits.reduce((a, h) => a + h.stats.prev30, 0),
  };
  return (
    <div>
      <PageHeader title="Break Bad Habits" subtitle="Understand the pattern, not just the behavior. Setbacks are data — every restart counts." />
      <BadHabitsManager habits={habits} summary={summary} />
    </div>
  );
}
