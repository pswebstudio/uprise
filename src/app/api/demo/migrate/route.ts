import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { cashFlowEntries, habits } from "@/db/schema";
import { getUser, isPinBlocked } from "@/lib/auth";
import { checkProAccess } from "@/lib/gating";

export const dynamic = "force-dynamic";

const migrateSchema = z.object({
  habits: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        target: z.number().int().min(1).max(10).default(1),
      }),
    )
    .max(10)
    .default([]),
  cashFlow: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        type: z.enum(["income", "expense"]),
        category: z.string().min(1).max(80),
        amount: z.number().positive(),
        note: z.string().max(200).optional(),
      }),
    )
    .max(100)
    .default([]),
});

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });

  // Demo migration creates real habits, so the free-tier habit limit applies.
  const habitAccess = await checkProAccess(user.id, "add_habit");
  let habitsRemaining =
    habitAccess.planTier === "pro" ? Number.POSITIVE_INFINITY : Math.max(0, (habitAccess.limit ?? 5) - (habitAccess.current ?? 0));

  const parsed = migrateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid demo migration payload" }, { status: 400 });
  }

  let habitsInserted = 0;
  let cashFlowInserted = 0;

  const today = new Date().toISOString().slice(0, 10);
  for (const h of parsed.data.habits) {
    if (habitsRemaining <= 0) break;
    const existing = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.userId, user.id), eq(habits.name, h.name)))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(habits).values({
        userId: user.id,
        name: h.name,
        startDate: today,
      });
      habitsInserted++;
      habitsRemaining--;
    }
  }

  for (const cf of parsed.data.cashFlow) {
    const existing = await db
      .select({ id: cashFlowEntries.id })
      .from(cashFlowEntries)
      .where(
        and(
          eq(cashFlowEntries.userId, user.id),
          eq(cashFlowEntries.entryDate, cf.date),
          eq(cashFlowEntries.category, cf.category),
          eq(cashFlowEntries.amount, cf.amount),
        ),
      )
      .limit(1);

    if (existing.length === 0) {
      await db.insert(cashFlowEntries).values({
        userId: user.id,
        entryDate: cf.date,
        type: cf.type,
        category: cf.category,
        amount: cf.amount,
        description: cf.note ?? "Migrated from demo",
      });
      cashFlowInserted++;
    }
  }

  return Response.json({
    ok: true,
    habitsInserted,
    cashFlowInserted,
  });
}
