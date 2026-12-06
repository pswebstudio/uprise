"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cashFlowBudgets, cashFlowEntries } from "@/db/schema";
import { guard } from "@/lib/action";
import { dateStr, id, oneOf, optStr, str } from "@/lib/validators";

const posAmount = z.coerce
  .number({ error: "Amount must be a number" })
  .finite("Amount must be a valid number")
  .positive("Amount must be greater than 0")
  .max(1_000_000_000, "Amount is too large");

export async function saveCashFlowEntry(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        entryDate: dateStr,
        type: oneOf(["income", "expense"] as const, "Type"),
        category: str(60, "Category"),
        amount: posAmount,
        description: str(200, "Description"),
        paymentMethod: optStr(40),
      })
      .parse(input);

    const vals = {
      entryDate: d.entryDate,
      type: d.type,
      category: d.category,
      amount: Math.round(d.amount * 100) / 100,
      description: d.description,
      paymentMethod: d.paymentMethod,
    };

    if (d.id) {
      await db
        .update(cashFlowEntries)
        .set(vals)
        .where(and(eq(cashFlowEntries.id, d.id), eq(cashFlowEntries.userId, u.id)));
    } else {
      await db.insert(cashFlowEntries).values({ ...vals, userId: u.id });
    }
  });
}

export async function deleteCashFlowEntry(entryId: string) {
  return guard(async (u) => {
    await db.delete(cashFlowEntries).where(and(eq(cashFlowEntries.id, id.parse(entryId)), eq(cashFlowEntries.userId, u.id)));
  });
}

export async function saveCashFlowBudget(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        category: str(60, "Category"),
        monthlyLimit: posAmount,
      })
      .parse(input);

    const limit = Math.round(d.monthlyLimit * 100) / 100;
    await db
      .insert(cashFlowBudgets)
      .values({
        userId: u.id,
        category: d.category,
        monthlyLimit: limit,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [cashFlowBudgets.userId, cashFlowBudgets.category],
        set: { monthlyLimit: limit, updatedAt: new Date() },
      });
  });
}

export async function deleteCashFlowBudget(budgetId: string) {
  return guard(async (u) => {
    await db.delete(cashFlowBudgets).where(and(eq(cashFlowBudgets.id, id.parse(budgetId)), eq(cashFlowBudgets.userId, u.id)));
  });
}
