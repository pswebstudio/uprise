import test from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error Node 24 native TS test runner
import { matchAmfiHolding, parseAmfiNavText } from "./amfi-parser.ts";

const SAMPLE_NAV_ALL = `
Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date

Open Ended Schemes(Equity Scheme - Large Cap Fund)
Axis Mutual Fund
120503;INF846K01DP8;-;Axis Bluechip Fund - Direct Plan - Growth;62.45;15-Dec-2026
120504;-;INF846K01DQ6;Axis Bluechip Fund - Direct Plan - IDCW;21.10;15-Dec-2026
bad;row;missing;nav;NaN;15-Dec-2026

Open Ended Schemes(Debt Scheme - Liquid Fund)
119551;INF209K01VA3;-;Aditya Birla Sun Life Liquid Fund - Growth;412.88;15-Dec-2026
`;

test("parseAmfiNavText skips headers/malformed rows and classifies Equity vs Debt", () => {
  const rows = parseAmfiNavText(SAMPLE_NAV_ALL);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].category, "Equity");
  assert.equal(rows[0].nav, 62.45);
  assert.equal(rows[2].category, "Debt");
});

test("matchAmfiHolding matches schemeCode first, then either ISIN", () => {
  const rows = parseAmfiNavText(SAMPLE_NAV_ALL);
  assert.equal(matchAmfiHolding(rows, { schemeCode: "120503" })?.nav, 62.45);
  assert.equal(matchAmfiHolding(rows, { isin: "INF846K01DQ6" })?.schemeCode, "120504");
  assert.equal(matchAmfiHolding(rows, { isin: "NONEXISTENT" }), null);
});
