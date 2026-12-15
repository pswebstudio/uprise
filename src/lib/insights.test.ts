import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner
import { computeHabitToSpendInsight } from "./insights.ts";

test("computeHabitToSpendInsight returns null when fewer than 14 logged days", () => {
  const res = computeHabitToSpendInsight({
    habits: [{ id: "h1", name: "Morning Workout", targetPerDay: 1 }],
    habitLogs: [],
    cashFlowEntries: [
      { entryDate: "2026-12-15", type: "expense", category: "Food", amount: 300 },
    ],
    now: new Date("2026-12-15T10:00:00Z"),
  });
  assert.equal(res, null);
});

test("computeHabitToSpendInsight filters non-discretionary categories, checks 15% gap, and avoids causal words", () => {
  const logs = [];
  const cf = [];
  for (let i = 0; i < 20; i++) {
    const day = `2026-12-${String(i + 1).padStart(2, "0")}`;
    const done = i < 10;
    if (done) logs.push({ habitId: "h1", logDate: day, count: 1 });
    cf.push({ entryDate: day, type: "expense" as const, category: "Rent", amount: 14000 });
    cf.push({ entryDate: day, type: "expense" as const, category: "Food", amount: done ? 250 : 500 });
  }

  const res = computeHabitToSpendInsight({
    habits: [{ id: "h1", name: "Morning Workout", targetPerDay: 1 }],
    habitLogs: logs,
    cashFlowEntries: cf,
    timezone: "Asia/Kolkata",
    now: new Date("2026-12-20T12:00:00Z"),
  });

  assert.ok(res);
  assert.equal(res.avgDoneSpend, 250);
  assert.equal(res.avgSkippedSpend, 500);
  assert.equal(res.gapPct, 50);
  assert.equal(res.confidence, "high");
  assert.equal(/\bbecause\b/i.test(res.message), false);
});
