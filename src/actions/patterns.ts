"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dismissedInsights } from "@/db/schema";
import { guard } from "@/lib/action";

export async function dismissInsight(insightKey: string) {
  return guard(async (u) => {
    const key = z.string().trim().min(1).max(160).parse(insightKey);
    await db
      .insert(dismissedInsights)
      .values({ userId: u.id, insightKey: key })
      .onConflictDoNothing();
  });
}

export async function restoreInsights() {
  return guard(async (u) => {
    await db.delete(dismissedInsights).where(and(eq(dismissedInsights.userId, u.id)));
  });
}
