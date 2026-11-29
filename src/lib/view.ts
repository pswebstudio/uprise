import type { HabitRowData } from "@/components/checkins";
import type { Habit, Snap } from "@/lib/data";
import { habitCount, habitDone, habitStreak, weekProgress } from "@/lib/metrics";

export function habitRow(snap: Snap, h: Habit, date: string): HabitRowData {
  const st = habitStreak(snap, h);
  return {
    id: h.id,
    name: h.name,
    category: h.category,
    frequency: h.frequency,
    targetCount: h.targetCount,
    unit: h.unit,
    count: habitCount(snap, h, date),
    done: habitDone(snap, h, date),
    streak: st.current,
    streakUnit: st.unit,
    weekProgress: h.frequency === "weekly" ? weekProgress(snap, h, date) : undefined,
  };
}
