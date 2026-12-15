import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner
import { calculateXirr } from "./xirr.ts";

test("calculateXirr computes known 10% annual return", () => {
  const rate = calculateXirr([
    { date: "2025-01-01", amount: -10000 },
    { date: "2026-01-01", amount: 11000 },
  ]);
  assert.ok(rate !== null);
  assert.ok(Math.abs(rate - 0.1) < 0.002, `Expected ~0.10, got ${rate}`);
});

test("calculateXirr returns null for invalid cash flows", () => {
  assert.equal(calculateXirr([{ date: "2025-01-01", amount: -1000 }]), null);
  assert.equal(
    calculateXirr([
      { date: "2025-01-01", amount: -1000 },
      { date: "2026-01-01", amount: -1000 },
    ]),
    null,
  );
});
