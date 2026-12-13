/**
 * Mutual-fund accounting (FIFO), mirroring the share portfolio rules:
 * average NAV and invested amount are computed from transactions (incl. sells),
 * and current value / unrealised P&L are only shown when a NAV has been
 * entered (manual or from a broker statement). No price is ever estimated.
 */

export type MfHoldingRow = {
  id: string;
  schemeName: string;
  fundHouse: string | null;
  category: string;
  currentNav: number | null;
  navUpdatedAt: Date | string | null;
  navSource: string | null;
  notes: string | null;
};

export type MfTransactionRow = {
  id: string;
  holdingId: string;
  type: string; // buy | sell | dividend
  units: number;
  nav: number;
  tradeDate: string;
  createdAt?: Date | string;
  notes?: string | null;
};

export type MfHoldingSummary = {
  id: string;
  schemeName: string;
  fundHouse: string | null;
  category: string;
  unitsHeld: number;
  avgNav: number;
  investedAmount: number;
  currentNav: number | null;
  navUpdatedAt: string | null;
  navSource: string | null;
  hasNav: boolean;
  currentValue: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPct: number | null;
  realizedPnl: number;
  dividendsReceived: number;
  totalPnl: number | null;
  txCount: number;
  notes: string | null;
};

export type MfPortfolioSummary = {
  holdings: MfHoldingSummary[];
  totalInvested: number;
  /** Priced holdings only. */
  totalCurrentValue: number;
  pricedInvestedAmount: number;
  totalUnrealizedPnl: number;
  totalPnlPct: number;
  totalRealizedPnl: number;
  totalDividends: number;
  totalPnl: number;
  pricedCount: number;
  unpricedCount: number;
  allPriced: boolean;
};

const round = (n: number, dp = 2) => {
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
};

export function summarizeMutualFunds(holdings: MfHoldingRow[], transactions: MfTransactionRow[]): MfPortfolioSummary {
  const byHolding = new Map<string, MfTransactionRow[]>();
  for (const tx of transactions) {
    const list = byHolding.get(tx.holdingId) ?? [];
    list.push(tx);
    byHolding.set(tx.holdingId, list);
  }

  const summaries: MfHoldingSummary[] = holdings.map((h) => {
    const txs = [...(byHolding.get(h.id) ?? [])].sort((a, b) =>
      a.tradeDate === b.tradeDate
        ? new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
        : a.tradeDate.localeCompare(b.tradeDate),
    );
    const lots: { units: number; unitCost: number }[] = [];
    let realizedPnl = 0;
    let dividendsReceived = 0;

    for (const tx of txs) {
      if (tx.type === "buy") {
        lots.push({ units: tx.units, unitCost: tx.nav });
      } else if (tx.type === "sell") {
        let remaining = tx.units;
        let costRemoved = 0;
        while (remaining > 1e-9 && lots.length > 0) {
          const head = lots[0];
          const take = Math.min(head.units, remaining);
          costRemoved += take * head.unitCost;
          head.units -= take;
          remaining -= take;
          if (head.units <= 1e-9) lots.shift();
        }
        realizedPnl += tx.units * tx.nav - costRemoved;
      } else if (tx.type === "dividend") {
        // Dividend rows store the ₹ amount in `nav` with units = 1 (see actions).
        dividendsReceived += tx.nav;
      }
    }

    const unitsHeld = round(lots.reduce((a, l) => a + l.units, 0), 4);
    const investedAmount = round(lots.reduce((a, l) => a + l.units * l.unitCost, 0));
    const avgNav = unitsHeld > 0 ? round(investedAmount / unitsHeld, 4) : 0;
    const hasNav = h.currentNav !== null && h.currentNav !== undefined && h.currentNav > 0;
    const currentNav = hasNav ? round(h.currentNav!, 4) : null;
    const currentValue = currentNav !== null ? round(unitsHeld * currentNav) : null;
    const unrealizedPnl = currentValue !== null ? round(currentValue - investedAmount) : null;

    return {
      id: h.id,
      schemeName: h.schemeName,
      fundHouse: h.fundHouse,
      category: h.category,
      unitsHeld,
      avgNav,
      investedAmount,
      currentNav,
      navUpdatedAt: h.navUpdatedAt ? new Date(h.navUpdatedAt).toISOString() : null,
      navSource: h.navSource,
      hasNav,
      currentValue,
      unrealizedPnl,
      unrealizedPnlPct: unrealizedPnl !== null && investedAmount > 0 ? round((unrealizedPnl / investedAmount) * 100) : null,
      realizedPnl: round(realizedPnl),
      dividendsReceived: round(dividendsReceived),
      totalPnl: unrealizedPnl !== null ? round(unrealizedPnl + realizedPnl + dividendsReceived) : null,
      txCount: txs.length,
      notes: h.notes,
    };
  });

  const active = summaries.filter((s) => s.unitsHeld > 0.0001);
  const priced = active.filter((s) => s.currentValue !== null);
  const pricedInvestedAmount = round(priced.reduce((a, s) => a + s.investedAmount, 0));
  const totalCurrentValue = round(priced.reduce((a, s) => a + (s.currentValue ?? 0), 0));
  const totalUnrealizedPnl = round(totalCurrentValue - pricedInvestedAmount);
  const totalRealizedPnl = round(summaries.reduce((a, s) => a + s.realizedPnl, 0));
  const totalDividends = round(summaries.reduce((a, s) => a + s.dividendsReceived, 0));

  return {
    holdings: summaries,
    totalInvested: round(active.reduce((a, s) => a + s.investedAmount, 0)),
    totalCurrentValue,
    pricedInvestedAmount,
    totalUnrealizedPnl,
    totalPnlPct: pricedInvestedAmount > 0 ? round((totalUnrealizedPnl / pricedInvestedAmount) * 100) : 0,
    totalRealizedPnl,
    totalDividends,
    totalPnl: round(totalUnrealizedPnl + totalRealizedPnl + totalDividends),
    pricedCount: priced.length,
    unpricedCount: active.length - priced.length,
    allPriced: active.length > 0 && active.length === priced.length,
  };
}

/* ───────── CSV import ───────── */

export type MfImportRow = {
  schemeName: string;
  fundHouse: string | null;
  category: string;
  units: number;
  nav: number;
  currentNav: number | null;
  tradeDate: string | null;
};

const normalizeHeader = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

function cleanNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let raw = String(value ?? "").trim().replace(/[₹,\s]/g, "");
  if (/^-?\d+,\d{1,2}$/.test(raw)) raw = raw.replace(",", ".");
  if (!raw || raw === "-" || raw.toLowerCase() === "na") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function parseDate(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const dmy = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) {
    const a = Number(dmy[1]), b = Number(dmy[2]);
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return `${dmy[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return null;
}

function parseDelimited(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === ",") { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim()); cell = "";
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

const MF_CATEGORIES = ["Equity", "Debt", "Hybrid", "Index", "ELSS", "Other"];

/**
 * Parses a mutual-fund CSV (e.g. exported holdings from Groww/Zerodha/CAMSDM-style sheets).
 * Accepted headers are fuzzy: Scheme/Scheme Name/Company, Units/Quantity/Qty,
 * Nav/Average NAV/Purchase NAV/Price, Current NAV/Latest NAV, Fund House/AMC, Category, Date.
 */
export function parseMutualFundCsv(input: string): { rows: MfImportRow[]; errors: { row: number; message: string }[] } {
  const text = input.replace(/^\uFEFF/, "");
  const matrix = parseDelimited(text);
  if (matrix.length < 2) throw new Error("The CSV must contain a header row and at least one fund row.");

  const find = (headers: string[], aliases: string[], fuzzy: string[]) => {
    const norm = headers.map(normalizeHeader);
    for (const a of aliases) { const i = norm.indexOf(a); if (i >= 0) return i; }
    for (const f of fuzzy) { const i = norm.findIndex((h) => h.includes(f)); if (i >= 0) return i; }
    return -1;
  };

  let headerIdx = -1;
  let cols = { scheme: -1, units: -1, nav: -1, currentNav: -1, fundHouse: -1, category: -1, date: -1 };
  for (let i = 0; i < Math.min(matrix.length, 35); i += 1) {
    const headers = matrix[i];
    const scheme = find(headers, ["schemename", "scheme", "fundname", "fund", "companyname", "company", "name"], ["scheme", "fundname"]);
    const units = find(headers, ["units", "quantity", "qty", "netqty", "unitsheld", "balanceunits"], ["units", "quantity", "qty"]);
    if (scheme < 0 || units < 0) continue;
    let nav = find(headers, ["nav", "averagenav", "avg.nav", "purchasenav", "averageprice", "avgprice", "price"], ["averagenav", "purchasenav", "avg", "nav", "price"]);
    const invested = find(headers, ["investedamount", "invested", "purchasevalue", "amountinvested"], ["invested"]);
    // Never use a Current/LTP price column as the purchase NAV when an invested amount exists.
    if (nav >= 0 && invested >= 0 && /current|latest|ltp|cmp|market/i.test(headers[nav] ?? "")) nav = -1;
    if (nav < 0 && invested < 0) continue;
    headerIdx = i;
    cols = {
      scheme, units, nav,
      currentNav: find(headers, ["currentnav", "latestnav", "ltp", "currentprice", "marketprice", "cmp"], ["currentnav", "latestnav", "currentprice"]),
      fundHouse: find(headers, ["fundhouse", "amc", "fundcompany"], ["fundhouse", "amc"]),
      category: find(headers, ["category", "schemetype", "type"], ["category"]),
      date: find(headers, ["date", "tradedate", "purchasedate", "transactiondate"], ["date"]),
    };
    (cols as { invested?: number }).invested = invested;
    break;
  }
  if (headerIdx < 0) {
    throw new Error("Could not detect mutual-fund columns (scheme name, units, and NAV/price or invested amount). Expected headers like: Scheme Name, Units, Avg NAV.");
  }

  const rows: MfImportRow[] = [];
  const errors: { row: number; message: string }[] = [];
  const investedIdx = (cols as { invested?: number }).invested ?? -1;

  for (let i = headerIdx + 1; i < matrix.length; i += 1) {
    const cells = matrix[i];
    const schemeName = String(cells[cols.scheme] ?? "").trim().slice(0, 160);
    if (!schemeName || /^total/i.test(schemeName)) continue;
    const units = cleanNumber(cells[cols.units]);
    if (units === null || units <= 0) { errors.push({ row: i + 1, message: `${schemeName}: invalid units` }); continue; }
    let nav = cols.nav >= 0 ? cleanNumber(cells[cols.nav]) : null;
    if ((nav === null || nav <= 0) && investedIdx >= 0) {
      const inv = cleanNumber(cells[investedIdx]);
      if (inv !== null && inv > 0) nav = Math.round((inv / units) * 10000) / 10000;
    }
    if (nav === null || nav <= 0) { errors.push({ row: i + 1, message: `${schemeName}: missing NAV/price` }); continue; }
    const currentNavRaw = cols.currentNav >= 0 ? cleanNumber(cells[cols.currentNav]) : null;
    const categoryRaw = cols.category >= 0 ? String(cells[cols.category] ?? "").trim() : "";
    const category = MF_CATEGORIES.find((c) => c.toLowerCase() === categoryRaw.toLowerCase())
      ?? (/index/i.test(categoryRaw) ? "Index" : /debt/i.test(categoryRaw) ? "Debt" : /hybrid/i.test(categoryRaw) ? "Hybrid" : /elss/i.test(categoryRaw) ? "ELSS" : "Equity");
    rows.push({
      schemeName,
      fundHouse: cols.fundHouse >= 0 ? String(cells[cols.fundHouse] ?? "").trim().slice(0, 120) || null : null,
      category,
      units,
      nav,
      currentNav: currentNavRaw !== null && currentNavRaw > 0 ? currentNavRaw : null,
      tradeDate: cols.date >= 0 ? parseDate(cells[cols.date]) : null,
    });
  }
  if (rows.length === 0) throw new Error(errors[0]?.message ?? "No valid mutual-fund rows found in the CSV.");
  return { rows, errors };
}
