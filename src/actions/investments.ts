"use server";

import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  brokerAccounts,
  investmentGoals,
  investmentImports,
  investmentWatchlist,
  marketQuotes,
  shareHoldings,
  shareTransactions,
} from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { checkProAccess } from "@/lib/gating";
import { todayIn } from "@/lib/dates";
import { parseHoldingsCsv, SUPPORTED_BROKERS } from "@/lib/investment-import";
import { fetchIndianStockQuote, getMarketDataStatus, getQuoteProvider } from "@/lib/market-data";
import { dateStr, id, oneOf, optDate, optStr, str } from "@/lib/validators";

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
  .union([z.literal(""), z.null(), z.undefined(), nonNegNum("Price")])
  .optional()
  .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

const optPosNum = (label: string) =>
  z
    .union([z.literal(""), z.null(), z.undefined(), posNum(label)])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

const optId = z
  .union([z.literal(""), z.null(), z.undefined(), id])
  .optional()
  .transform((v) => (v === "" || v === null || v === undefined ? null : v));

/* ───────── Broker Accounts ───────── */

export async function saveBrokerAccount(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        broker: oneOf(SUPPORTED_BROKERS, "Broker"),
        accountLabel: str(80, "Account label"),
        clientId: optStr(60),
      })
      .parse(input);

    await db
      .insert(brokerAccounts)
      .values({
        userId: u.id,
        broker: d.broker,
        accountLabel: d.accountLabel,
        clientId: d.clientId,
      })
      .onConflictDoNothing();
  });
}

export async function deleteBrokerAccount(accountId: string) {
  return guard(async (u) => {
    await db.delete(brokerAccounts).where(and(eq(brokerAccounts.id, id.parse(accountId)), eq(brokerAccounts.userId, u.id)));
  });
}

/* ───────── Holdings ───────── */

export async function saveHolding(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        id: id.optional().or(z.literal("")),
        brokerAccountId: optId,
        symbol: str(30, "Ticker symbol").transform((s) => s.toUpperCase()),
        companyName: str(120, "Company name"),
        exchange: oneOf(["NSE", "BSE"] as const, "Exchange").default("NSE"),
        isin: optStr(20),
        sector: str(60, "Sector").default("Equity"),
        currentPrice: optPrice,
        notes: optStr(500),
        quantity: optPosNum("Quantity"),
        buyPrice: optPrice,
        tradeDate: z.union([z.literal(""), z.null(), z.undefined(), dateStr]).optional(),
      })
      .parse(input);

    if (!d.id) {
      const access = await checkProAccess(u.id, "add_holding");
      if (!access.allowed) fail(access.reason ?? "Free plan supports up to 5 holdings.");
    }
    if (d.id) {
      const [existingRow] = await db
        .select({ currentPrice: shareHoldings.currentPrice })
        .from(shareHoldings)
        .where(and(eq(shareHoldings.id, d.id), eq(shareHoldings.userId, u.id)));
      const priceChanged = !existingRow || existingRow.currentPrice !== d.currentPrice;
      await db
        .update(shareHoldings)
        .set({
          brokerAccountId: d.brokerAccountId,
          symbol: d.symbol,
          companyName: d.companyName,
          exchange: d.exchange,
          isin: d.isin,
          sector: d.sector,
          currentPrice: d.currentPrice,
          // Only re-stamp provenance when the price itself changed.
          ...(priceChanged
            ? {
                previousClose: null, dayChange: null, dayChangePct: null,
                marketPriceUpdatedAt: d.currentPrice !== null ? new Date() : null,
                marketPriceSource: d.currentPrice !== null ? "Manual" : null,
              }
            : {}),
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
        brokerAccountId: d.brokerAccountId,
        symbol: d.symbol,
        companyName: d.companyName,
        exchange: d.exchange,
        isin: d.isin,
        sector: d.sector,
        currentPrice: d.currentPrice,
        marketPriceUpdatedAt: d.currentPrice !== null ? new Date() : null,
        marketPriceSource: d.currentPrice !== null ? "Manual" : null,
        notes: d.notes,
      })
      .returning();

    if (d.quantity !== null && d.buyPrice !== null) {
      const td = d.tradeDate || todayIn(u.timezone);
      await db.insert(shareTransactions).values({
        userId: u.id,
        holdingId: created.id,
        brokerAccountId: d.brokerAccountId,
        type: "buy",
        quantity: d.quantity,
        price: d.buyPrice,
        tradeDate: td,
        sourceRef: "manual",
        dedupeHash: `manual|${d.symbol}|buy|${d.quantity}|${d.buyPrice}|${td}`,
        notes: d.notes,
      });
    }
  });
}

export async function updateCurrentPrice(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ holdingId: id, currentPrice: optPrice }).parse(input);
    if (d.currentPrice === null) {
      // Clearing the price: P&L for this holding becomes unavailable again (never faked as zero).
      await db
        .update(shareHoldings)
        .set({
          currentPrice: null, previousClose: null, dayChange: null, dayChangePct: null,
          marketPriceUpdatedAt: null, marketPriceSource: null, updatedAt: new Date(),
        })
        .where(and(eq(shareHoldings.id, d.holdingId), eq(shareHoldings.userId, u.id)));
      return;
    }
    await db
      .update(shareHoldings)
      .set({
        currentPrice: d.currentPrice,
        previousClose: null, dayChange: null, dayChangePct: null,
        marketPriceUpdatedAt: new Date(), marketPriceSource: "Manual",
        updatedAt: new Date(),
      })
      .where(and(eq(shareHoldings.id, d.holdingId), eq(shareHoldings.userId, u.id)));
  });
}

export async function deleteHolding(holdingId: string) {
  return guard(async (u) => {
    await db.delete(shareHoldings).where(and(eq(shareHoldings.id, id.parse(holdingId)), eq(shareHoldings.userId, u.id)));
  });
}

/* ───────── Transactions & Corporate Actions ───────── */

const TX_TYPES = ["buy", "sell", "dividend", "bonus", "split", "rights", "merger", "demerger", "other"] as const;

export async function addTransaction(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        holdingId: id,
        brokerAccountId: optId,
        type: oneOf(TX_TYPES, "Transaction type"),
        quantity: posNum("Quantity"),
        price: nonNegNum("Price"),
        brokerage: nonNegNum("Brokerage").default(0),
        taxes: nonNegNum("Taxes & charges").default(0),
        splitRatio: optPosNum("Split ratio"),
        exDate: optDate,
        tradeDate: dateStr,
        notes: optStr(500),
      })
      .parse(input);

    const [h] = await db
      .select({ id: shareHoldings.id, symbol: shareHoldings.symbol, brokerAccountId: shareHoldings.brokerAccountId })
      .from(shareHoldings)
      .where(and(eq(shareHoldings.id, d.holdingId), eq(shareHoldings.userId, u.id)))
      .limit(1);
    if (!h) fail("Holding not found.");

    if (d.type === "sell") {
      const txs = await db
        .select({ type: shareTransactions.type, quantity: shareTransactions.quantity, splitRatio: shareTransactions.splitRatio })
        .from(shareTransactions)
        .where(and(eq(shareTransactions.holdingId, d.holdingId), eq(shareTransactions.userId, u.id)));
      let held = 0;
      for (const t of txs) {
        if (t.type === "buy" || t.type === "rights" || t.type === "bonus") held += t.quantity;
        else if (t.type === "sell") held -= t.quantity;
        else if (t.type === "split" && t.splitRatio && t.splitRatio > 0) held *= t.splitRatio;
      }
      if (d.quantity > held + 1e-9) {
        fail(`Cannot sell ${d.quantity} shares — only ${Math.max(0, Math.round(held * 10000) / 10000)} held.`);
      }
    }

    await db.insert(shareTransactions).values({
      userId: u.id,
      holdingId: d.holdingId,
      brokerAccountId: d.brokerAccountId ?? h.brokerAccountId,
      type: d.type,
      quantity: d.quantity,
      price: d.price,
      brokerage: d.brokerage,
      taxes: d.taxes,
      splitRatio: d.splitRatio,
      exDate: d.exDate,
      tradeDate: d.tradeDate,
      sourceRef: "manual",
      dedupeHash: `manual|${h.symbol}|${d.type}|${d.quantity}|${d.price}|${d.tradeDate}|${Date.now()}`,
      notes: d.notes,
    });
  });
}

export async function deleteTransaction(txId: string) {
  return guard(async (u) => {
    await db.delete(shareTransactions).where(and(eq(shareTransactions.id, id.parse(txId)), eq(shareTransactions.userId, u.id)));
  });
}

/* ───────── Multi-Broker Import Engine ───────── */

export async function confirmStatementImport(input: unknown) {
  return guard(async (u) => {
    // Same Pro gate as the CSV import paths — without it free users could
    // bulk-import holdings through the statement importer.
    const access = await checkProAccess(u.id, "csv_import");
    if (!access.allowed) fail(access.reason ?? "Statement import is a Pro feature.");
    const d = z
      .object({
        fileName: str(200, "File name"),
        fileType: str(20, "File type"),
        detectedBroker: oneOf(SUPPORTED_BROKERS, "Broker"),
        statementType: oneOf(["holdings", "tradebook"] as const, "Statement type"),
        brokerAccountId: optId,
        rows: z.array(
          z.object({
            rowNumber: z.number(),
            symbol: str(30, "Symbol"),
            companyName: str(120, "Company"),
            exchange: z.string().default("NSE"),
            isin: z.string().nullable(),
            sector: z.string().default("Equity"),
            type: oneOf(["buy", "sell", "dividend"] as const),
            quantity: posNum("Quantity"),
            price: nonNegNum("Price"),
            brokerage: nonNegNum("Brokerage").default(0),
            taxes: nonNegNum("Taxes").default(0),
            currentPrice: optPrice,
            brokerReportedPnl: z.number().nullable(),
            tradeDate: z.string().nullable(),
            dedupeHash: str(200, "Hash"),
          }),
        ),
        errors: z.array(z.object({ row: z.number(), message: z.string() })).default([]),
      })
      .parse(input);

    const defaultDate = todayIn(u.timezone);

    // Free-tier holding limit also applies to holdings created by this import.
    {
      const holdingAccess = await checkProAccess(u.id, "add_holding");
      if (holdingAccess.planTier === "free") {
        const existing = await db
          .select({ symbol: shareHoldings.symbol })
          .from(shareHoldings)
          .where(eq(shareHoldings.userId, u.id));
        const existingSymbols = new Set(existing.map((h) => h.symbol.toUpperCase()));
        const newSymbols = new Set(d.rows.map((r) => r.symbol.toUpperCase()).filter((s) => !existingSymbols.has(s)));
        if ((holdingAccess.current ?? 0) + newSymbols.size > (holdingAccess.limit ?? 5)) {
          fail(holdingAccess.reason ?? "Free plan supports up to 5 holdings (shares + mutual funds combined). Upgrade to Uprise Pro for unlimited holdings.");
        }
      }
    }

    let importedCount = 0;
    let skippedCount = 0;

    await db.transaction(async (tx) => {
      const existingHoldings = await tx
        .select()
        .from(shareHoldings)
        .where(eq(shareHoldings.userId, u.id));
      const holdingBySymbol = new Map(existingHoldings.map((h) => [h.symbol.toUpperCase(), h]));

      const hashes = d.rows.map((r) => r.dedupeHash);
      const existingTx = hashes.length
        ? await tx
            .select({ dedupeHash: shareTransactions.dedupeHash })
            .from(shareTransactions)
            .where(and(eq(shareTransactions.userId, u.id), inArray(shareTransactions.dedupeHash, hashes)))
        : [];
      const seenHashes = new Set(existingTx.map((e) => e.dedupeHash).filter(Boolean) as string[]);

      for (const row of d.rows) {
        if (seenHashes.has(row.dedupeHash)) {
          skippedCount += 1;
          continue;
        }

        let holding = holdingBySymbol.get(row.symbol);
        if (!holding) {
          const [created] = await tx
            .insert(shareHoldings)
            .values({
              userId: u.id,
              brokerAccountId: d.brokerAccountId,
              symbol: row.symbol,
              companyName: row.companyName,
              exchange: row.exchange,
              isin: row.isin,
              sector: row.sector,
              currentPrice: row.currentPrice,
              marketPriceUpdatedAt: row.currentPrice !== null ? new Date() : null,
              marketPriceSource: row.currentPrice !== null ? "Broker statement" : null,
              brokerReportedPnl: row.brokerReportedPnl,
              notes: `Imported from ${d.detectedBroker}`,
            })
            .returning();
          holding = created;
          holdingBySymbol.set(row.symbol, created);
        } else if (row.currentPrice !== null || row.brokerReportedPnl !== null) {
          await tx
            .update(shareHoldings)
            .set({
              ...(row.currentPrice !== null ? { currentPrice: row.currentPrice, marketPriceUpdatedAt: new Date(), marketPriceSource: "Broker statement" } : {}),
              ...(row.brokerReportedPnl !== null ? { brokerReportedPnl: row.brokerReportedPnl } : {}),
              updatedAt: new Date(),
            })
            .where(eq(shareHoldings.id, holding.id));
        }

        await tx.insert(shareTransactions).values({
          userId: u.id,
          holdingId: holding.id,
          brokerAccountId: d.brokerAccountId,
          type: row.type,
          quantity: row.quantity,
          price: row.price,
          brokerage: row.brokerage,
          taxes: row.taxes,
          tradeDate: row.tradeDate ?? defaultDate,
          sourceRef: `${d.detectedBroker}:${d.fileName}`,
          dedupeHash: row.dedupeHash,
          notes: `Imported (${d.statementType})`,
        });

        seenHashes.add(row.dedupeHash);
        importedCount += 1;
      }

      await tx.insert(investmentImports).values({
        userId: u.id,
        brokerAccountId: d.brokerAccountId,
        broker: d.detectedBroker,
        fileName: d.fileName,
        fileType: d.fileType,
        statementType: d.statementType,
        totalRows: d.rows.length + d.errors.length,
        importedCount,
        skippedCount,
        failedCount: d.errors.length,
        errors: d.errors,
      });
    });

    return { importedCount, skippedCount, failedCount: d.errors.length };
  });
}

/** Backward-compatible CSV import action. */
export async function importHoldingsCsv(input: unknown) {
  return guard(async (u) => {
    const access = await checkProAccess(u.id, "csv_import");
    if (!access.allowed) fail(access.reason ?? "CSV bulk import is a Pro feature.");
    const csv = z.string().min(1).max(1_000_000).parse(input);
    const rows = parseHoldingsCsv(csv);
    const tradeDate = todayIn(u.timezone);
    let imported = 0;
    let skipped = 0;

    await db.transaction(async (tx) => {
      const existingRows = await tx
        .select({ symbol: shareHoldings.symbol })
        .from(shareHoldings)
        .where(eq(shareHoldings.userId, u.id));
      const existing = new Set(existingRows.map((r) => r.symbol.toUpperCase()));

      for (const row of rows) {
        if (existing.has(row.symbol)) {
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
            marketPriceUpdatedAt: row.currentPrice !== null ? new Date() : null,
            marketPriceSource: row.currentPrice !== null ? "Broker statement" : null,
            notes: "Imported from CSV",
          })
          .returning({ id: shareHoldings.id });
        await tx.insert(shareTransactions).values({
          userId: u.id,
          holdingId: holding.id,
          type: "buy",
          quantity: row.quantity,
          price: row.price,
          tradeDate: row.tradeDate ?? tradeDate,
          dedupeHash: row.dedupeHash,
          notes: "Opening position imported from CSV",
        });
        existing.add(row.symbol);
        imported += 1;
      }
    });

    return { imported, skipped };
  });
}

/* ───────── Market Prices ───────── */

export async function refreshMarketPrices() {
  return guard(async (u) => {
    const holdings = await db
      .select({ id: shareHoldings.id, symbol: shareHoldings.symbol })
      .from(shareHoldings)
      .where(eq(shareHoldings.userId, u.id));
    if (holdings.length === 0) return { updated: 0, failed: 0, message: null as string | null };
    if (!getQuoteProvider()) {
      return {
        updated: 0,
        failed: holdings.length,
        message: `${getMarketDataStatus().message} Enter prices manually on each holding instead.`,
      };
    }

    const symbols = [...new Set(holdings.map((holding) => holding.symbol))];
    const cached = await db.select().from(marketQuotes).where(inArray(marketQuotes.symbol, symbols));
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
              previousClose: fresh.previousClose,
              dayChange: fresh.dayChange,
              dayChangePct: fresh.dayChangePct,
              sector: fresh.sector,
              isin: fresh.isin,
              exchange: fresh.exchange,
              provider: fresh.provider,
              fetchedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: marketQuotes.symbol,
              set: {
                currentPrice: fresh.price,
                previousClose: fresh.previousClose,
                dayChange: fresh.dayChange,
                dayChangePct: fresh.dayChangePct,
                sector: fresh.sector,
                isin: fresh.isin,
                exchange: fresh.exchange,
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
            previousClose: quote.previousClose,
            dayChange: quote.dayChange,
            dayChangePct: quote.dayChangePct,
            ...(quote.sector ? { sector: quote.sector } : {}),
            ...(quote.isin ? { isin: quote.isin } : {}),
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

/* ───────── Watchlist ───────── */

export async function saveWatchlistItem(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        symbol: str(30, "Ticker symbol").transform((s) => s.toUpperCase()),
        companyName: str(120, "Company name"),
        exchange: oneOf(["NSE", "BSE"] as const, "Exchange").default("NSE"),
        sector: str(60, "Sector").default("Equity"),
        currentPrice: optPrice,
        targetPrice: optPrice,
        alertPrice: optPrice,
        notes: optStr(500),
      })
      .parse(input);

    await db
      .insert(investmentWatchlist)
      .values({
        userId: u.id,
        symbol: d.symbol,
        companyName: d.companyName,
        exchange: d.exchange,
        sector: d.sector,
        currentPrice: d.currentPrice,
        targetPrice: d.targetPrice,
        alertPrice: d.alertPrice,
        notes: d.notes,
        lastUpdatedAt: d.currentPrice !== null ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [investmentWatchlist.userId, investmentWatchlist.symbol],
        set: {
          companyName: d.companyName,
          exchange: d.exchange,
          sector: d.sector,
          currentPrice: d.currentPrice,
          targetPrice: d.targetPrice,
          alertPrice: d.alertPrice,
          notes: d.notes,
          lastUpdatedAt: d.currentPrice !== null ? new Date() : null,
        },
      });
  });
}

export async function deleteWatchlistItem(itemId: string) {
  return guard(async (u) => {
    await db.delete(investmentWatchlist).where(and(eq(investmentWatchlist.id, id.parse(itemId)), eq(investmentWatchlist.userId, u.id)));
  });
}

/* ───────── Investment Goals ───────── */

export async function saveInvestmentGoal(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        title: str(120, "Goal title"),
        goalType: oneOf(["portfolio_value", "profit_target", "invested_amount", "monthly_sip"] as const, "Goal type"),
        targetAmount: posNum("Target amount"),
        monthlyContribution: nonNegNum("Monthly contribution").default(0),
        targetDate: optDate,
        notes: optStr(500),
      })
      .parse(input);

    await db.insert(investmentGoals).values({
      userId: u.id,
      title: d.title,
      goalType: d.goalType,
      targetAmount: d.targetAmount,
      monthlyContribution: d.monthlyContribution,
      targetDate: d.targetDate,
      notes: d.notes,
    });
  });
}

export async function deleteInvestmentGoal(goalId: string) {
  return guard(async (u) => {
    await db.delete(investmentGoals).where(and(eq(investmentGoals.id, id.parse(goalId)), eq(investmentGoals.userId, u.id)));
  });
}

/* ───────── Reset / Rollback Imports ───────── */

export async function rollbackStatementImport(importId: string) {
  return guard(async (u) => {
    const parsedId = id.parse(importId);
    await db.transaction(async (tx) => {
      const [imp] = await tx
        .select()
        .from(investmentImports)
        .where(and(eq(investmentImports.id, parsedId), eq(investmentImports.userId, u.id)))
        .limit(1);
      if (!imp) fail("Import record not found.");

      const sourceRef = `${imp.broker}:${imp.fileName}`;
      await tx
        .delete(shareTransactions)
        .where(and(eq(shareTransactions.userId, u.id), eq(shareTransactions.sourceRef, sourceRef)));

      // Clean up holdings that no longer have any transactions
      const remainingTx = await tx
        .select({ holdingId: shareTransactions.holdingId })
        .from(shareTransactions)
        .where(eq(shareTransactions.userId, u.id));
      const activeIds = new Set(remainingTx.map((t) => t.holdingId));
      const allHoldings = await tx
        .select({ id: shareHoldings.id })
        .from(shareHoldings)
        .where(eq(shareHoldings.userId, u.id));
      const orphanIds = allHoldings.filter((h) => !activeIds.has(h.id)).map((h) => h.id);
      if (orphanIds.length > 0) {
        await tx
          .delete(shareHoldings)
          .where(and(eq(shareHoldings.userId, u.id), inArray(shareHoldings.id, orphanIds)));
      }

      await tx
        .delete(investmentImports)
        .where(and(eq(investmentImports.id, parsedId), eq(investmentImports.userId, u.id)));
    });
  });
}

export async function resetAllInvestments() {
  return guard(async (u) => {
    await db.transaction(async (tx) => {
      await tx.delete(shareTransactions).where(eq(shareTransactions.userId, u.id));
      await tx.delete(shareHoldings).where(eq(shareHoldings.userId, u.id));
      await tx.delete(investmentImports).where(eq(investmentImports.userId, u.id));
    });
  });
}
