import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner
import { computeSipUnits, getSipDueDateForMonth, shouldProcessSipForMonth } from "./sip-engine.ts";

test("SIP idempotency and month-boundary / leap-day handling", () => {
  assert.equal(getSipDueDateForMonth(2024, 2, 28), "2024-02-28");
  assert.equal(getSipDueDateForMonth(2025, 2, 31), "2025-02-28");
  assert.equal(computeSipUnits(5000, 125), 40);

  const first = shouldProcessSipForMonth({
    startDate: "2026-01-01",
    sipDayOfMonth: 10,
    todayIso: "2026-12-15",
    executedMonthKeys: new Set(),
  });
  assert.equal(first.shouldRun, true);
  assert.equal(first.monthKey, "2026-12");

  const second = shouldProcessSipForMonth({
    startDate: "2026-01-01",
    sipDayOfMonth: 10,
    todayIso: "2026-12-15",
    executedMonthKeys: new Set(["2026-12"]),
  });
  assert.equal(second.shouldRun, false);
});
