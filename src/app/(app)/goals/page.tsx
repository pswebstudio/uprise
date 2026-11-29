import { GoalsManager, type GoalData } from "@/components/goals-manager";
import { PageHeader, Tabs } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { daysBetween } from "@/lib/dates";

export const metadata = { title: "Goals" };

export default async function GoalsPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const goals: GoalData[] = [...snap.goals]
    .sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"))
    .map((g) => ({
      id: g.id,
      title: g.title,
      description: g.description,
      category: g.category,
      horizon: g.horizon,
      targetDate: g.targetDate,
      priority: g.priority,
      status: g.status,
      progress: g.progress,
      actionPlan: g.actionPlan,
      daysLeft: g.targetDate ? daysBetween(snap.today, g.targetDate) : null,
      milestones: snap.milestones.filter((m) => m.goalId === g.id).map((m) => ({ id: m.id, title: m.title, dueDate: m.dueDate, completed: m.completed })),
    }));
  return (
    <div>
      <PageHeader title="Goals & Future Vision" subtitle="Turn direction into milestones, and milestones into daily action." />
      <Tabs current="goals" tabs={[{ key: "goals", label: "Goals", href: "/goals" }, { key: "vision", label: "Future Vision", href: "/vision" }]} />
      <GoalsManager goals={goals} today={snap.today} />
    </div>
  );
}
