"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { marketQuotes, shareHoldings, shareTransactions } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { todayIn } from "@/lib/dates";
import { dateStr, id, oneOf, optStr, str } from "@/lib/validators";
import { parseHoldingsCsv } from "@/lib/investment-import";
import { fetchIndianStockQuote } from "@/lib/market-data";

const posNum = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .finite(`${label} must be a valid number`)
    .positive(`${label} must be greater than 0`)
    .max(1_000_000_000, `${label} is too large`);

const nonNegNum = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .finite(`${label} must be a valid number`)
    .min(0, `${label} cannot be negative`)
    .max(1_000_000_000, `${label} is too large`);

const optPrice = z
  .union([z.literal(""), z.null(), z.undefined(), nonNegNum("Current price")])
  .optional()
  .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

const optPosNum = (label: string) =>
  z
    .union([z.literal(""), z.null(), z.undefined(), posNum(label)])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

export async function saveHolding(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        symbol: str(30, "Ticker symbol").transform((s) => s.toUpperCase()),
        companyName: str(120, "Company name"),
        currentPrice: optPrice,
        notes: optStr(500),
        quantity: optPosNum("Quantity"),
        buyPrice: optPrice,
        tradeDate: z.union([z.literal(""), z.null(), z.undefined(), dateStr]).optional(),
      })
      .parse(input);

    if (d.id) {
      await db
        .update(shareHoldings)
        .set({
          symbol: d.symbol,
          companyName: d.companyName,
          currentPrice: d.currentPrice,
          notes: d.notes,
          updatedAt: new Date(),
        })
        .where(and(eq(shareHoldings.id, d.id), eq(shareHoldings.userId, u.id)));
      return;
    }

    const [existing] = await db
      .select({ id: shareHoldings.id })
      .from(shareHoldings)
      .where(and(eq(shareHoldings.userId, u.id), eq(shareHoldings.symbol, d.symbol)))
      .limit(1);

    if (existing) {
      fail(`You already have a holding for ${d.symbol}. Add a transaction to it instead.`);
    }

    const [created] = await db
      .insert(shareHoldings)
      .values({
        userId: u.id,
        symbol: d.symbol,
        companyName: d.companyName,
        currentPrice: d.currentPrice,
        notes: d.notes,
      })
      .returning();

    if (d.quantity !== null && d.buyPrice !== null) {
      await db.insert(shareTransactions).values({
        userId: u.id,
        holdingId: created.id,
        type: "buy",
        quantity: d.quantity,
        price: d.buyPrice,
        tradeDate: d.tradeDate || todayIn(u.timezone),
        notes: d.notes,
      });
    }
  });
}

export async function updateCurrentPrice(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        holdingId: id,
        currentPrice: optPrice,
      })
      .parse(input);
    await db
      .update(shareHoldings)
      .set({ currentPrice: d.currentPrice, updatedAt: new Date() })
      .where(and(eq(shareHoldings.id, d.holdingId), eq(shareHoldings.userId, u.id)));
  });
}

export async function deleteHolding(holdingId: string) {
  return guard(async (u) => {
    await db.delete(shareHoldings).where(and(eq(shareHoldings.id, id.parse(holdingId)), eq(shareHoldings.userId, u.id)));
  });
}

export async function addTransaction(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        holdingId: id,
        type: oneOf(["buy", "sell"] as const, "Transaction type"),
        quantity: posNum("Quantity"),
        price: nonNegNum("Price"),
        tradeDate: dateStr,
        notes: optStr(500),
      })
      .parse(input);

    const [h] = await db
      .select({ id: shareHoldings.id })
      .from(shareHoldings)
      .where(and(eq(shareHoldings.id, d.holdingId), eq(shareHoldings.userId, u.id)))
      .limit(1);
    if (!h) fail("Holding not found.");

    if (d.type === "sell") {
      const txs = await db
        .select({ type: shareTransactions.type, quantity: shareTransactions.quantity })
        .from(shareTransactions)
        .where(and(eq(shareTransactions.holdingId, d.holdingId), eq(shareTransactions.userId, u.id)));
      const held = txs.reduce((acc, t) => acc + (t.type === "buy" ? t.quantity : -t.quantity), 0);
      if (d.quantity > held + 1e-9) {
        fail(`Cannot sell ${d.quantity} shares — only ${Math.max(0, Math.round(held * 10000) / 10000)} held.`);
      }
    }

    await db.insert(shareTransactions).values({
      userId: u.id,
      holdingId: d.holdingId,
      type: d.type,
      quantity: d.quantity,
      price: d.price,
      tradeDate: d.tradeDate,
      notes: d.notes,
    });
  });
}

export async function deleteTransaction(txId: string) {
  return guard(async (u) => {
    await db.delete(shareTransactions).where(and(eq(shareTransactions.id, id.parse(txId)), eq(shareTransactions.userId, u.id)));
  });
}


export async function importHoldingsCsv(input: unknown) {
  return guard(async (u) => {
    const csv = z.string().min(1).max(1_000_000).parse(input);
    const rows = parseHoldingsCsv(csv);
    const importedSymbols = new Set<string>();
    let imported = 0;
    let skipped = 0;
    const tradeDate = todayIn(u.timezone);

    await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ symbol: shareHoldings.symbol })
        .from(shareHoldings)
        .where(eq(shareHoldings.userId, u.id));
      const existing = new Set(existingRows.map((row) => row.symbol.toUpperCase()));

      for (const row of rows) {
        if (existing.has(row.symbol) || importedSymbols.has(row.symbol)) {
          skipped += 1;
          continue;
        }
        const [holding] = await tx
          .insert(shareHoldings)
          .values({
            userId: u.id,
            symbol: row.symbol,
            companyName: row.companyName,
            currentPrice: row.currentPrice,
            notes: "Imported from CSV",
          })
          .returning({ id: shareHoldings.id });
        await tx.insert(shareTransactions).values({
          userId: u.id,
          holdingId: holding.id,
          type: "buy",
          quantity: row.quantity,
          price: row.averageBuyPrice,
          tradeDate: row.tradeDate ?? tradeDate,
          notes: "Opening position imported from CSV",
        });
        importedSymbols.add(row.symbol);
        imported += 1;
      }
    });

    return { imported, skipped };
  });
}

export async function refreshMarketPrices() {
  return guard(async (u) => {
    const holdings = await db
      .select({ id: shareHoldings.id, symbol: shareHoldings.symbol })
      .from(shareHoldings)
      .where(eq(shareHoldings.userId, u.id));
    if (holdings.length === 0) return { updated: 0, failed: 0, message: null as string | null };

    const symbols = [...new Set(holdings.map((holding) => holding.symbol))];
    const cached = await db
      .select()
      .from(marketQuotes)
      .where(inArray(marketQuotes.symbol, symbols));
    const cacheBySymbol = new Map(cached.map((quote) => [quote.symbol, quote]));
    const now = Date.now();
    const cacheMs = 5 * 60 * 1000;
    let updated = 0;
    let failed = 0;
    let firstError: string | null = null;

    for (const symbol of symbols) {
      try {
        let quote = cacheBySymbol.get(symbol);
        if (!quote || now - new Date(quote.fetchedAt).getTime() >= cacheMs) {
          const fresh = await fetchIndianStockQuote(symbol);
          const [saved] = await db
            .insert(marketQuotes)
            .values({
              symbol,
              currentPrice: fresh.price,
              provider: fresh.provider,
              fetchedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: marketQuotes.symbol,
              set: {
                currentPrice: fresh.price,
                provider: fresh.provider,
                fetchedAt: new Date(),
              },
            })
            .returning();
          quote = saved;
        }

        await db
          .update(shareHoldings)
          .set({
            currentPrice: quote.currentPrice,
            marketPriceUpdatedAt: quote.fetchedAt,
            marketPriceSource: quote.provider,
            updatedAt: new Date(),
          })
          .where(and(eq(shareHoldings.userId, u.id), eq(shareHoldings.symbol, symbol)));
        updated += 1;
      } catch (error) {
        failed += 1;
        if (!firstError) {
          firstError = error instanceof Error ? error.message : "Failed to fetch quote.";
        }
        console.error("[investments:quote]", symbol, error);
      }
    }

    return { updated, failed, message: firstError };
  });
}
