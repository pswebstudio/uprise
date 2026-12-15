"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mutualFundHoldings, mutualFundTransactions } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { checkProAccess } from "@/lib/gating";
import { todayIn } from "@/lib/dates";
import { parseMutualFundCsv } from "@/lib/mutual-funds";
import { dateStr, id, oneOf, optStr, str } from "@/lib/validators";

const posNum = (label: string) => z.coerce.number({ error: `${label} must be a number` }).finite().positive(`${label} must be greater than 0`).max(1_000_000_000);
const nonNegNum = (label: string) => z.coerce.number({ error: `${label} must be a number` }).finite().min(0, `${label} cannot be negative`).max(1_000_000_000);
const optNav = z.union([z.literal(""), z.null(), z.undefined(), nonNegNum("NAV")]).optional().transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

const CATEGORIES = ["Equity", "Debt", "Hybrid", "Index", "ELSS", "Other"] as const;
const MF_TYPES = ["buy", "sell", "dividend"] as const;

export async function saveMutualFund(input: unknown) {
  return guard(async (u) => {
    const d = z.object({
      id: id.optional().or(z.literal("")),
      schemeName: str(160, "Scheme name"),
      fundHouse: optStr(120),
      category: oneOf(CATEGORIES, "Category").default("Equity"),
      currentNav: optNav,
      notes: optStr(500),
      units: z.union([z.literal(""), z.null(), z.undefined(), posNum("Units")]).optional().transform((v) => (v === "" || v === null || v === undefined ? null : Number(v))),
      nav: optNav,
      tradeDate: z.union([z.literal(""), z.null(), z.undefined(), dateStr]).optional(),
    }).parse(input);

    if (!d.id) {
      const access = await checkProAccess(u.id, "add_holding");
      if (!access.allowed) fail(access.reason ?? "Free plan supports up to 5 holdings.");
    }
    if (d.id) {
      const [existing] = await db.select({ currentNav: mutualFundHoldings.currentNav }).from(mutualFundHoldings)
        .where(and(eq(mutualFundHoldings.id, d.id), eq(mutualFundHoldings.userId, u.id)));
      if (!existing) fail("Fund not found.");
      const navChanged = existing.currentNav !== d.currentNav;
      await db.update(mutualFundHoldings).set({
        schemeName: d.schemeName, fundHouse: d.fundHouse, category: d.category, currentNav: d.currentNav,
        ...(navChanged ? {
          navUpdatedAt: d.currentNav !== null ? new Date() : null,
          navSource: d.currentNav !== null ? "Manual" : null,
        } : {}),
        notes: d.notes, updatedAt: new Date(),
      }).where(and(eq(mutualFundHoldings.id, d.id), eq(mutualFundHoldings.userId, u.id)));
      return;
    }

    const [existing] = await db.select({ id: mutualFundHoldings.id }).from(mutualFundHoldings)
      .where(and(eq(mutualFundHoldings.userId, u.id), eq(mutualFundHoldings.schemeName, d.schemeName))).limit(1);
    if (existing) fail(`You already track “${d.schemeName}”. Add a transaction to it instead.`);

    const [created] = await db.insert(mutualFundHoldings).values({
      userId: u.id, schemeName: d.schemeName, fundHouse: d.fundHouse, category: d.category,
      currentNav: d.currentNav,
      navUpdatedAt: d.currentNav !== null ? new Date() : null,
      navSource: d.currentNav !== null ? "Manual" : null,
      notes: d.notes,
    }).returning();

    if (d.units !== null && d.nav !== null) {
      const td = d.tradeDate || todayIn(u.timezone);
      await db.insert(mutualFundTransactions).values({
        userId: u.id, holdingId: created.id, type: "buy", units: d.units, nav: d.nav, tradeDate: td,
        dedupeHash: `mf|${d.schemeName}|buy|${d.units}|${d.nav}|${td}`, notes: d.notes,
      });
    }
  });
}

export async function deleteMutualFund(holdingId: string) {
  return guard(async (u) => {
    await db.delete(mutualFundHoldings).where(and(eq(mutualFundHoldings.id, id.parse(holdingId)), eq(mutualFundHoldings.userId, u.id)));
  });
}

export async function updateNav(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ holdingId: id, currentNav: optNav }).parse(input);
    await db.update(mutualFundHoldings).set(
      d.currentNav === null
        ? { currentNav: null, navUpdatedAt: null, navSource: null, updatedAt: new Date() }
        : { currentNav: d.currentNav, navUpdatedAt: new Date(), navSource: "Manual", updatedAt: new Date() },
    ).where(and(eq(mutualFundHoldings.id, d.holdingId), eq(mutualFundHoldings.userId, u.id)));
  });
}

export async function addMutualFundTransaction(input: unknown) {
  return guard(async (u) => {
    const d = z.object({
      holdingId: id,
      type: oneOf(MF_TYPES, "Type"),
      units: posNum("Units"),
      nav: nonNegNum("NAV"),
      tradeDate: dateStr,
      notes: optStr(500),
    }).parse(input);

    const [h] = await db.select({ id: mutualFundHoldings.id, schemeName: mutualFundHoldings.schemeName }).from(mutualFundHoldings)
      .where(and(eq(mutualFundHoldings.id, d.holdingId), eq(mutualFundHoldings.userId, u.id))).limit(1);
    if (!h) fail("Fund not found.");

    if (d.type === "sell") {
      const txs = await db.select({ type: mutualFundTransactions.type, units: mutualFundTransactions.units }).from(mutualFundTransactions)
        .where(and(eq(mutualFundTransactions.holdingId, d.holdingId), eq(mutualFundTransactions.userId, u.id)));
      let held = 0;
      for (const t of txs) { if (t.type === "buy") held += t.units; else if (t.type === "sell") held -= t.units; }
      if (d.units > held + 1e-9) fail(`Cannot sell ${d.units} units — only ${Math.round(Math.max(0, held) * 10000) / 10000} held.`);
    }

    await db.insert(mutualFundTransactions).values({
      userId: u.id, holdingId: h.id, type: d.type,
      // Dividend rows carry the ₹ amount in `nav` with units = 1 (see lib summary).
      units: d.type === "dividend" ? 1 : d.units,
      nav: d.type === "dividend" ? d.nav : d.nav,
      tradeDate: d.tradeDate,
      dedupeHash: `mf|${h.schemeName}|${d.type}|${d.type === "dividend" ? 1 : d.units}|${d.nav}|${d.tradeDate}|${Date.now()}`,
      notes: d.notes,
    });
  });
}

export async function deleteMutualFundTransaction(txId: string) {
  return guard(async (u) => {
    await db.delete(mutualFundTransactions).where(and(eq(mutualFundTransactions.id, id.parse(txId)), eq(mutualFundTransactions.userId, u.id)));
  });
}

/** Import a mutual-fund holdings CSV. Duplicates (same scheme+units+NAV+date) are skipped. */
export async function importMutualFundsCsv(input: unknown) {
  return guard(async (u) => {
    const access = await checkProAccess(u.id, "csv_import");
    if (!access.allowed) fail(access.reason ?? "CSV bulk import is a Pro feature.");
    const csv = z.string().min(1).max(1_000_000).parse(input);
    const { rows, errors } = parseMutualFundCsv(csv);
    const defaultDate = todayIn(u.timezone);
    let imported = 0, skipped = 0;

    await db.transaction(async (tx) => {
      const existingHoldings = await tx.select().from(mutualFundHoldings).where(eq(mutualFundHoldings.userId, u.id));
      const byScheme = new Map(existingHoldings.map((h) => [h.schemeName.toLowerCase(), h]));
      const hashes = rows.map((r) => `mf|${r.schemeName}|buy|${r.units}|${r.nav}|${r.tradeDate ?? defaultDate}`);
      const existingTx = hashes.length
        ? await tx.select({ dedupeHash: mutualFundTransactions.dedupeHash }).from(mutualFundTransactions)
            .where(and(eq(mutualFundTransactions.userId, u.id), inArray(mutualFundTransactions.dedupeHash, hashes)))
        : [];
      const seen = new Set(existingTx.map((e) => e.dedupeHash).filter(Boolean) as string[]);

      for (const row of rows) {
        const hash = `mf|${row.schemeName}|buy|${row.units}|${row.nav}|${row.tradeDate ?? defaultDate}`;
        if (seen.has(hash)) { skipped += 1; continue; }
        seen.add(hash);

        let holding = byScheme.get(row.schemeName.toLowerCase());
        if (!holding) {
          const [created] = await tx.insert(mutualFundHoldings).values({
            userId: u.id, schemeName: row.schemeName, fundHouse: row.fundHouse, category: row.category,
            currentNav: row.currentNav,
            navUpdatedAt: row.currentNav !== null ? new Date() : null,
            navSource: row.currentNav !== null ? "Broker statement" : null,
            notes: "Imported from CSV",
          }).returning();
          holding = created;
          byScheme.set(row.schemeName.toLowerCase(), created);
        } else if (row.currentNav !== null) {
          await tx.update(mutualFundHoldings).set({ currentNav: row.currentNav, navUpdatedAt: new Date(), navSource: "Broker statement", updatedAt: new Date() })
            .where(eq(mutualFundHoldings.id, holding.id));
        }

        await tx.insert(mutualFundTransactions).values({
          userId: u.id, holdingId: holding.id, type: "buy", units: row.units, nav: row.nav,
          tradeDate: row.tradeDate ?? defaultDate, dedupeHash: hash, notes: "Imported from CSV",
        });
        imported += 1;
      }
    });

    return { imported, skipped, failed: errors.length };
  });
}
