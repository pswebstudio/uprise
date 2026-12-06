"use server";

import { z } from "zod";
import { db } from "@/db";
import { financialProfiles } from "@/db/schema";
import { guard } from "@/lib/action";
import { int } from "@/lib/validators";

const nonNeg = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`)
    .max(1_000_000_000, `${label} is too large`);

export async function saveFinancialProfile(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        emergencyFund: nonNeg("Emergency fund"),
        monthlyDebtPayment: nonNeg("Monthly debt payment"),
        totalDebt: nonNeg("Total debt"),
        targetSavingsRate: int(1, 90, "Target savings rate"),
      })
      .parse(input);

    await db
      .insert(financialProfiles)
      .values({
        userId: u.id,
        emergencyFund: Math.round(d.emergencyFund * 100) / 100,
        monthlyDebtPayment: Math.round(d.monthlyDebtPayment * 100) / 100,
        totalDebt: Math.round(d.totalDebt * 100) / 100,
        targetSavingsRate: d.targetSavingsRate,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: financialProfiles.userId,
        set: {
          emergencyFund: Math.round(d.emergencyFund * 100) / 100,
          monthlyDebtPayment: Math.round(d.monthlyDebtPayment * 100) / 100,
          totalDebt: Math.round(d.totalDebt * 100) / 100,
          targetSavingsRate: d.targetSavingsRate,
          updatedAt: new Date(),
        },
      });
  });
}
