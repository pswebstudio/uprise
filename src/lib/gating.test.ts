import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner
import { evaluateProAccess } from "./gating-pure.ts";

test("free user is blocked at 5 habits and 5 holdings and on pro features", () => {
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "add_habit", currentCount: 4 }).allowed, true);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "add_habit", currentCount: 5 }).allowed, false);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "add_holding", currentCount: 5 }).allowed, false);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "csv_import" }).allowed, false);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "xirr" }).allowed, false);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "ai_weekly_review" }).allowed, false);
  assert.equal(evaluateProAccess({ planTier: "free", proExpiresAt: null, feature: "sip_auto_logger" }).allowed, false);
});

test("pro user is allowed unless expired", () => {
  const future = new Date(Date.now() + 86400000);
  const past = new Date(Date.now() - 86400000);
  assert.equal(evaluateProAccess({ planTier: "pro", proExpiresAt: future, feature: "xirr" }).allowed, true);
  assert.equal(evaluateProAccess({ planTier: "pro", proExpiresAt: past, feature: "xirr" }).allowed, false);
});
