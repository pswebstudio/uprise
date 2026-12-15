"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { financialProfiles, habits, profiles } from "@/db/schema";
import { getUser, isPinBlocked } from "@/lib/auth";
import { checkProAccess } from "@/lib/gating";

const onboardingSchema = z.object({
  habits: z.array(z.string().min(1).max(120)).min(1).max(3),
  monthlySipTarget: z.number().nonnegative().nullable().optional(),
});

export async function completeOnboardingAction(input: {
  habits: string[];
  monthlySipTarget?: number | null;
}) {
  const user = await getUser();
  if (!user) return { ok: false as const, error: "Unauthorized" };

  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false as const, error: "Please select 1 to 3 habits." };
  }
  if (isPinBlocked(user)) {
    return { ok: false as const, error: "Unlock the app with your PIN to continue." };
  }

  // One-time only: onboarding must not be replayable to mint unlimited habits.
  const [profile] = await db
    .select({ onboardingCompletedAt: profiles.onboardingCompletedAt })
    .from(profiles)
    .where(eq(profiles.id, user.id))
    .limit(1);
  if (profile?.onboardingCompletedAt) {
    return { ok: false as const, error: "Onboarding is already complete. Add habits from the Habits page." };
  }

  const names = [...new Set(parsed.data.habits.map((n) => n.trim()).filter(Boolean))];
  const access = await checkProAccess(user.id, "add_habit");
  if (access.planTier === "free" && (access.current ?? 0) + names.length > (access.limit ?? 5)) {
    return { ok: false as const, error: access.reason ?? "Free plan supports up to 5 active habits." };
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const name of names) {
    await db.insert(habits).values({
      userId: user.id,
      name: name.trim(),
      startDate: today,
    });
  }

  if (parsed.data.monthlySipTarget && parsed.data.monthlySipTarget > 0) {
    await db
      .insert(financialProfiles)
      .values({
        userId: user.id,
        targetSavingsRate: parsed.data.monthlySipTarget,
      })
      .onConflictDoUpdate({
        target: financialProfiles.userId,
        set: { targetSavingsRate: parsed.data.monthlySipTarget },
      });
  }

  await db
    .update(profiles)
    .set({ onboardingCompletedAt: new Date() })
    .where(eq(profiles.id, user.id));

  revalidatePath("/today");
  revalidatePath("/dashboard");
  return { ok: true as const };
}
