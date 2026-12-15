import crypto from "node:crypto";

export function verifyRazorpaySignature(
  rawBody: string,
  signature: string | null,
  webhookSecret: string,
): boolean {
  if (!signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function getRazorpayPlanId(plan: "monthly" | "annual"): string | null {
  if (plan === "annual") {
    return process.env.RAZORPAY_PLAN_ANNUAL_ID ?? null;
  }
  return process.env.RAZORPAY_PLAN_MONTHLY_ID ?? null;
}
