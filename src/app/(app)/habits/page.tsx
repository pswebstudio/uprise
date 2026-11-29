import { HabitsManager, type HabitCard } from "@/components/habits-manager";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { addDays, fmtDate } from "@/lib/dates";
import { habitCount, habitDone, habitRate, habitStreak } from "@/lib/metrics";
import { habitRow } from "@/lib/view";

export const metadata = { title: "Habits" };

export default async function HabitsPage() {
  const user = await requireUser();
  const snap = await loadSnapshot(user);
  const { today } = snap;
  const cards: HabitCard[] = snap.habits.map((h) => ({
    row: habitRow(snap, h, today),
    description: h.description,
    reminderTime: h.reminderTime,
    startDate: h.startDate,
    archived: h.archived,
    last7: Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6);
      return { date: d, done: habitDone(snap, h, d), partial: !habitDone(snap, h, d) && habitCount(snap, h, d) > 0, label: fmtDate(d, { weekday: "narrow" }) };
    }),
    rate30: (() => {
      const r = habitRate(snap, h, addDays(today, -29), today);
      return r.pct === null ? null : Math.round(r.pct * 100);
    })(),
    best: habitStreak(snap, h).best,
  }));
  return (
    <div>
      <PageHeader title="Habits" subtitle="Build routines that compound. Check in daily, review trends any time." />
      <HabitsManager cards={cards} today={today} />
    </div>
  );
}
