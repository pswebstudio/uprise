/**
 * Centralized feature flags for Uprise upgrades.
 * Server and client safe (reads NEXT_PUBLIC_FF_* with safe defaults).
 */
export const FEATURES = {
  demoMode: process.env.NEXT_PUBLIC_FF_DEMO_MODE !== "false",
  onboarding: process.env.NEXT_PUBLIC_FF_ONBOARDING !== "false",
  sebiCoachGuard: process.env.NEXT_PUBLIC_FF_SEBI_COACH_GUARD !== "false",
  habitSpendInsight: process.env.NEXT_PUBLIC_FF_HABIT_SPEND_INSIGHT !== "false",
  planGating: process.env.NEXT_PUBLIC_FF_PLAN_GATING !== "false",
  amfiNavSync: process.env.NEXT_PUBLIC_FF_AMFI_NAV_SYNC !== "false",
  recurringSip: process.env.NEXT_PUBLIC_FF_RECURRING_SIP !== "false",
  razorpayBilling: process.env.NEXT_PUBLIC_FF_RAZORPAY_BILLING !== "false",
} as const;

export type FeatureKey = keyof typeof FEATURES;

export function isFeatureEnabled(key: FeatureKey): boolean {
  return FEATURES[key];
}
