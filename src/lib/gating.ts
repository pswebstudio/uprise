import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { habits, mutualFundHoldings, profiles, shareHoldings } from "@/db/schema";

export type PlanTier = "free" | "pro";

export type GatedFeature =
  | "csv_import"
  | "xirr"
  | "ai_weekly_review"
  | "sip_auto_logger"
  | "add_holding"
  | "add_habit";

export const FREE_LIMITS = {
  maxActiveHabits: 5,
  maxCombinedHoldings: 5,
} as const;

export type ProAccessResult = {
  allowed: boolean;
  reason?: string;
  planTier: PlanTier;
  limit?: number;
  current?: number;
};

export function isProActive(planTier: string, proExpiresAt: Date | null, now = new Date()): boolean {
  if (planTier !== "pro") return false;
  if (!proExpiresAt) return true;
  return proExpiresAt.getTime() > now.getTime();
}

export function evaluateProAccess(params: {
  planTier: string;
  proExpiresAt: Date | null;
  feature: GatedFeature;
  currentCount?: number;
  now?: Date;
}): ProAccessResult {
  const activePro = isProActive(params.planTier, params.proExpiresAt, params.now);
  const effectiveTier: PlanTier = activePro ? "pro" : "free";

  if (activePro) {
    return { allowed: true, planTier: "pro" };
  }

  switch (params.feature) {
    case "add_habit": {
      const current = params.currentCount ?? 0;
      if (current >= FREE_LIMITS.maxActiveHabits) {
        return {
          allowed: false,
          planTier: effectiveTier,
          limit: FREE_LIMITS.maxActiveHabits,
          current,
          reason: `Free plan supports up to ${FREE_LIMITS.maxActiveHabits} active habits. Upgrade to Uprise Pro for unlimited habits.`,
        };
      }
      return { allowed: true, planTier: effectiveTier, limit: FREE_LIMITS.maxActiveHabits, current };
    }
    case "add_holding": {
      const current = params.currentCount ?? 0;
      if (current >= FREE_LIMITS.maxCombinedHoldings) {
        return {
          allowed: false,
          planTier: effectiveTier,
          limit: FREE_LIMITS.maxCombinedHoldings,
          current,
          reason: `Free plan supports up to ${FREE_LIMITS.maxCombinedHoldings} holdings (shares + mutual funds combined). Upgrade to Uprise Pro for unlimited holdings.`,
        };
      }
      return { allowed: true, planTier: effectiveTier, limit: FREE_LIMITS.maxCombinedHoldings, current };
    }
    case "csv_import":
      return { allowed: false, planTier: effectiveTier, reason: "CSV bulk import is a Pro feature." };
    case "xirr":
      return { allowed: false, planTier: effectiveTier, reason: "XIRR analytics is a Pro feature." };
    case "ai_weekly_review":
      return { allowed: false, planTier: effectiveTier, reason: "Full AI Weekly Discipline & Money Review is a Pro feature." };
    case "sip_auto_logger":
      return { allowed: false, planTier: effectiveTier, reason: "Recurring SIP auto-logger is a Pro feature." };
  }
}

export async function checkProAccess(userId: string, feature: GatedFeature): Promise<ProAccessResult> {
  const [profile] = await db
    .select({ planTier: profiles.planTier, proExpiresAt: profiles.proExpiresAt })
    .from(profiles)
    .where(eq(profiles.id, userId))
    .limit(1);

  if (!profile) {
    return { allowed: false, planTier: "free", reason: "User not found" };
  }

  let currentCount = 0;
  if (feature === "add_habit") {
    const [row] = await db
      .select({ value: count() })
      .from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.archived, false)));
    currentCount = Number(row?.value ?? 0);
  } else if (feature === "add_holding") {
    const [mf] = await db.select({ value: count() }).from(mutualFundHoldings).where(eq(mutualFundHoldings.userId, userId));
    const [sh] = await db.select({ value: count() }).from(shareHoldings).where(eq(shareHoldings.userId, userId));
    currentCount = Number(mf?.value ?? 0) + Number(sh?.value ?? 0);
  }

  return evaluateProAccess({
    planTier: profile.planTier,
    proExpiresAt: profile.proExpiresAt,
    feature,
    currentCount,
  });
}
