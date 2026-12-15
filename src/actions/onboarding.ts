"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { financialProfiles, habits, profiles } from "@/db/schema";
import { getUser } from "@/lib/auth";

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

  const today = new Date().toISOString().slice(0, 10);
  for (const name of parsed.data.habits) {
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
