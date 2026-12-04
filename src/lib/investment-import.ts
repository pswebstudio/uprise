export type ImportedHoldingRow = {
  symbol: string;
  companyName: string;
  quantity: number;
  averageBuyPrice: number;
  currentPrice: number | null;
  tradeDate: string | null;
};

const MAX_CSV_BYTES = 1_000_000;
const MAX_ROWS = 500;

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).join("\n");
  const counts = [
    { d: ",", n: (sample.match(/,/g) ?? []).length },
    { d: ";", n: (sample.match(/;/g) ?? []).length },
    { d: "\t", n: (sample.match(/\t/g) ?? []).length },
  ].sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
      continue;
    }
    if (char === '"' && cell.length === 0) quoted = true;
    else if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unfinished quoted field.");
  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function columnIndex(headers: string[], aliases: string[]): number {
  const norm = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const idx = norm.indexOf(alias);
    if (idx >= 0) return idx;
  }
  return -1;
}

function cleanNumber(value: string): number | null {
  const cleaned = value
    .replace(/[₹$€£,\s]/g, "")
    .replace(/^\((.+)\)$/, "-$1")
    .trim();
  if (!cleaned || cleaned === "-" || cleaned === "--" || cleaned.toLowerCase() === "na" || cleaned.toLowerCase() === "n/a") {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePositiveNumber(value: string, label: string, rowNumber: number): number {
  const parsed = cleanNumber(value);
  if (parsed === null || parsed <= 0) {
    throw new Error(`Row ${rowNumber}: ${label} must be a number greater than zero.`);
  }
  return parsed;
}

function parseDate(value: string): string | null {
  const raw = value.trim();
  if (!raw) return null;

  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const d = `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
    const parsed = new Date(`${d}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d) return d;
  }

  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const a = Number(dmyMatch[1]);
    const b = Number(dmyMatch[2]);
    const y = dmyMatch[3];
    // Prefer DD-MM-YYYY (standard on Indian brokers); swap if month > 12
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    const d = `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const parsed = new Date(`${d}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d) return d;
  }

  return null;
}

function normalizeSymbol(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^(NSE|BSE|NASDAQ|NYSE):/i, "")
    .replace(/-(EQ|BE|BL|BZ)$/i, "")
    .replace(/\s+/g, "");
}

const SYMBOL_ALIASES = [
  "symbol",
  "ticker",
  "tickersymbol",
  "stocksymbol",
  "tradingsymbol",
  "instrument",
  "scrip",
  "scripname",
  "scripcode",
  "nsecode",
  "nsesymbol",
  "bsecode",
  "stockcode",
  "securityid",
  "stockname",
  "stock",
];

const COMPANY_ALIASES = [
  "companyname",
  "company",
  "securityname",
  "instrumentname",
  "stockname",
  "scripname",
  "name",
  "description",
];

const QUANTITY_ALIASES = [
  "quantity",
  "qty",
  "netqty",
  "totalqty",
  "availableqty",
  "holdingqty",
  "shares",
  "noofshares",
  "units",
  "balanceqty",
];

const AVG_PRICE_ALIASES = [
  "averagebuyprice",
  "avgbuyprice",
  "averageprice",
  "avgprice",
  "buyprice",
  "buyavg",
  "buyaverage",
  "avgcost",
  "averagecost",
  "avgcostprice",
  "costprice",
  "purchaseprice",
  "price",
  "rate",
];

const INVESTED_ALIASES = [
  "investedamount",
  "investedvalue",
  "invested",
  "buyvalue",
  "totalcost",
  "costvalue",
  "purchasevalue",
];

const CURRENT_PRICE_ALIASES = [
  "currentprice",
  "ltp",
  "lastprice",
  "marketprice",
  "cmp",
  "closingprice",
  "closeprice",
  "lasttradedprice",
];

const DATE_ALIASES = ["tradedate", "purchasedate", "buydate", "date", "orderdate"];

export function parseHoldingsCsv(input: string): ImportedHoldingRow[] {
  if (typeof input !== "string" || input.length === 0) throw new Error("Choose a CSV file before importing.");
  if (Buffer.byteLength(input, "utf8") > MAX_CSV_BYTES) throw new Error("CSV files must be smaller than 1 MB.");

  const clean = input.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean);
  const rows = parseCsv(clean, delimiter);
  if (rows.length < 2) throw new Error("The CSV must contain a header and at least one holding.");

  // Scan the first 25 rows to locate the actual table header (skipping broker title/summary preambles).
  let headerRowIdx = -1;
  let symbolIndex = -1;
  let companyIndex = -1;
  let quantityIndex = -1;
  let averageIndex = -1;
  let investedIndex = -1;
  let currentPriceIndex = -1;
  let dateIndex = -1;

  for (let i = 0; i < Math.min(rows.length, 25); i += 1) {
    const h = rows[i];
    const sIdx = columnIndex(h, SYMBOL_ALIASES);
    const qIdx = columnIndex(h, QUANTITY_ALIASES);
    const aIdx = columnIndex(h, AVG_PRICE_ALIASES);
    const invIdx = columnIndex(h, INVESTED_ALIASES);
    if (sIdx >= 0 && qIdx >= 0 && (aIdx >= 0 || invIdx >= 0)) {
      headerRowIdx = i;
      symbolIndex = sIdx;
      companyIndex = columnIndex(h, COMPANY_ALIASES);
      quantityIndex = qIdx;
      averageIndex = aIdx;
      investedIndex = invIdx;
      currentPriceIndex = columnIndex(h, CURRENT_PRICE_ALIASES);
      dateIndex = columnIndex(h, DATE_ALIASES);
      break;
    }
  }

  if (headerRowIdx < 0) {
    throw new Error(
      "Could not detect required columns (symbol/instrument, quantity, and avg buy price or invested value). Download the UPRISE CSV template if needed.",
    );
  }

  const dataRows = rows.slice(headerRowIdx + 1);
  if (dataRows.length > MAX_ROWS) throw new Error("A maximum of 500 holdings can be imported at once.");

  const parsed: ImportedHoldingRow[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const cells = dataRows[i];
    const rowNumber = headerRowIdx + i + 2;
    const rawSymbol = cells[symbolIndex] ?? "";
    const symbol = normalizeSymbol(rawSymbol);

    // Skip footer/summary rows (e.g. "Total", blank rows) or zero-quantity exited rows.
    if (!symbol || symbol === "TOTAL" || symbol === "GRANDTOTAL" || symbol === "SUBTOTAL") continue;
    const qtyNum = cleanNumber(cells[quantityIndex] ?? "");
    if (qtyNum !== null && qtyNum <= 0) continue;

    if (!/^[A-Z0-9.&_-]{1,30}$/.test(symbol)) {
      throw new Error(`Row ${rowNumber}: symbol "${rawSymbol}" contains invalid characters.`);
    }

    const quantity = parsePositiveNumber(cells[quantityIndex] ?? "", "quantity", rowNumber);

    let averageBuyPrice: number;
    if (averageIndex >= 0 && cleanNumber(cells[averageIndex] ?? "") !== null) {
      averageBuyPrice = parsePositiveNumber(cells[averageIndex] ?? "", "averageBuyPrice", rowNumber);
    } else if (investedIndex >= 0) {
      const invested = parsePositiveNumber(cells[investedIndex] ?? "", "investedAmount", rowNumber);
      averageBuyPrice = Math.round((invested / quantity) * 100) / 100;
    } else {
      throw new Error(`Row ${rowNumber}: missing buy price.`);
    }

    const rawCurrent = currentPriceIndex >= 0 ? cleanNumber(cells[currentPriceIndex] ?? "") : null;
    const currentPrice = rawCurrent !== null && rawCurrent >= 0 ? Math.round(rawCurrent * 100) / 100 : null;
    const companyName = companyIndex >= 0 ? (cells[companyIndex] ?? "").trim().slice(0, 120) : "";

    parsed.push({
      symbol,
      companyName: companyName || symbol,
      quantity,
      averageBuyPrice,
      currentPrice,
      tradeDate: dateIndex >= 0 ? parseDate(cells[dateIndex] ?? "") : null,
    });
  }

  if (parsed.length === 0) {
    throw new Error("No valid holdings were found in the CSV.");
  }

  return parsed;
}
