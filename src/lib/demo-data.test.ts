import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner requires .ts extension
import { generateDemoDataset } from "./demo-data.ts";

test("generateDemoDataset is deterministic for a given date", () => {
  const a = generateDemoDataset("2026-12-15");
  const b = generateDemoDataset("2026-12-15");
  assert.deepEqual(a, b);
  assert.equal(a.generatedForDate, "2026-12-15");
  assert.equal(a.habits.length, 3);
  assert.equal(a.holdings.length, 5);
});

test("generateDemoDataset seeds ~18 workout days and ~30% lower discretionary spend on workout days", () => {
  const data = generateDemoDataset("2026-12-15");
  const workout = data.habits.find((h) => h.name === "Morning Workout");
  assert.ok(workout);
  assert.ok(workout.completedDates.length >= 16 && workout.completedDates.length <= 20);

  const workoutSet = new Set(workout.completedDates);
  const byDay = new Map<string, number>();
  for (const cf of data.cashFlow) {
    if (cf.type === "expense" && (cf.category === "Food" || cf.category === "Shopping")) {
      byDay.set(cf.date, (byDay.get(cf.date) ?? 0) + cf.amount);
    }
  }

  let workoutSum = 0;
  let workoutCount = 0;
  let otherSum = 0;
  let otherCount = 0;
  for (const [d, amt] of byDay.entries()) {
    if (workoutSet.has(d)) {
      workoutSum += amt;
      workoutCount++;
    } else {
      otherSum += amt;
      otherCount++;
    }
  }

  const avgWorkout = workoutSum / workoutCount;
  const avgOther = otherSum / otherCount;
  const pctLower = (avgOther - avgWorkout) / avgOther;
  assert.ok(pctLower >= 0.2 && pctLower <= 0.45, `Expected ~30% lower, got ${(pctLower * 100).toFixed(1)}%`);
});
