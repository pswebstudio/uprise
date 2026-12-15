import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
// @ts-expect-error Node 24 native TS test runner
import { verifyRazorpaySignature } from "./razorpay.ts";

test("verifyRazorpaySignature validates HMAC-SHA256 signatures", () => {
  const secret = "test_webhook_secret";
  const body = JSON.stringify({ event: "subscription.activated" });
  const validSig = crypto.createHmac("sha256", secret).update(body).digest("hex");

  assert.equal(verifyRazorpaySignature(body, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(body, "invalid_sig", secret), false);
  assert.equal(verifyRazorpaySignature(body, null, secret), false);
});
