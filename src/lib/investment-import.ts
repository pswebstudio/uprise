import * as XLSX from "xlsx";

export const SUPPORTED_BROKERS = [
  "Zerodha",
  "Groww",
  "Upstox",
  "Angel One",
  "Dhan",
  "ICICI Direct",
  "HDFC Securities",
  "Kotak Securities",
  "5paisa",
  "FYERS",
  "Paytm Money",
  "Motilal Oswal",
  "Sharekhan",
  "SBI Securities",
  "Axis Direct",
  "Manual / Other",
] as const;

export type BrokerName = (typeof SUPPORTED_BROKERS)[number];
export type StatementType = "holdings" | "tradebook";

export type ImportedRow = {
  rowNumber: number;
  symbol: string;
  companyName: string;
  exchange: string;
  isin: string | null;
  sector: string;
  type: "buy" | "sell" | "dividend";
  quantity: number;
  price: number;
  brokerage: number;
  taxes: number;
  currentPrice: number | null;
  brokerReportedPnl: number | null;
  tradeDate: string | null;
  dedupeHash: string;
};

export type ImportPreview = {
  detectedBroker: BrokerName;
  statementType: StatementType;
  fileType: string;
  sheetName: string | null;
  totalRows: number;
  rows: ImportedRow[];
  errors: { row: number; message: string }[];
};

const MAX_BYTES = 5_000_000;
const MAX_ROWS = 2000;

const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function columnIndex(headers: string[], aliases: string[]): number {
  const norm = headers.map(normalizeHeader);
  for (const alias of aliases) {
    const idx = norm.indexOf(alias);
    if (idx >= 0) return idx;
  }
  return -1;
}

function cleanNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const cleaned = String(value ?? "")
    .replace(/[₹$€£,\s]/g, "")
    .replace(/^\((.+)\)$/, "-$1")
    .trim();
  if (!cleaned || cleaned === "-" || cleaned === "--" || cleaned.toLowerCase() === "na" || cleaned.toLowerCase() === "n/a") {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(value: unknown): string | null {
  if (typeof value === "number" && value > 20000 && value < 80000) {
    // Excel serial date
    const utc = new Date(Math.round((value - 25569) * 86400 * 1000));
    if (!Number.isNaN(utc.getTime())) return utc.toISOString().slice(0, 10);
  }
  const raw = String(value ?? "").trim();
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

function detectBrokerFromText(text: string, headers: string[]): BrokerName {
  const hay = `${text.slice(0, 1500)} ${headers.join(" ")}`.toLowerCase();
  if (hay.includes("zerodha") || hay.includes("kite") || (headers.includes("Instrument") && headers.includes("Avg. cost"))) return "Zerodha";
  if (hay.includes("groww")) return "Groww";
  if (hay.includes("upstox")) return "Upstox";
  if (hay.includes("angel")) return "Angel One";
  if (hay.includes("dhan")) return "Dhan";
  if (hay.includes("icici")) return "ICICI Direct";
  if (hay.includes("hdfc")) return "HDFC Securities";
  if (hay.includes("kotak")) return "Kotak Securities";
  if (hay.includes("5paisa")) return "5paisa";
  if (hay.includes("fyers")) return "FYERS";
  if (hay.includes("paytm")) return "Paytm Money";
  if (hay.includes("motilal")) return "Motilal Oswal";
  if (hay.includes("sharekhan")) return "Sharekhan";
  if (hay.includes("sbi")) return "SBI Securities";
  if (hay.includes("axis")) return "Axis Direct";
  return "Manual / Other";
}

const SYMBOL_ALIASES = [
  "symbol", "ticker", "tickersymbol", "stocksymbol", "tradingsymbol", "instrument",
  "scrip", "scripname", "scripcode", "nsecode", "nsesymbol", "bsecode", "stockcode",
  "securityid", "stockname", "stock",
];
const COMPANY_ALIASES = ["companyname", "company", "securityname", "instrumentname", "stockname", "scripname", "name", "description"];
const EXCHANGE_ALIASES = ["exchange", "exch", "segment", "market"];
const ISIN_ALIASES = ["isin", "isincode", "isinnumber"];
const SECTOR_ALIASES = ["sector", "industry"];
const TYPE_ALIASES = ["tradetype", "type", "transactiontype", "buysell", "side", "action"];
const QUANTITY_ALIASES = ["quantity", "qty", "netqty", "totalqty", "availableqty", "holdingqty", "shares", "noofshares", "units", "balanceqty"];
const AVG_PRICE_ALIASES = [
  "averagebuyprice", "avgbuyprice", "averageprice", "avgprice", "buyprice", "buyavg",
  "buyaverage", "avgcost", "averagecost", "avgcostprice", "costprice", "purchaseprice",
  "tradeprice", "executionprice", "price", "rate",
];
const INVESTED_ALIASES = ["investedamount", "investedvalue", "invested", "buyvalue", "totalcost", "costvalue", "purchasevalue"];
const CURRENT_PRICE_ALIASES = ["currentprice", "ltp", "lastprice", "marketprice", "cmp", "closingprice", "closeprice", "lasttradedprice"];
const PNL_ALIASES = ["pnl", "pl", "unrealizedpnl", "unrealisedpnl", "profitloss", "netpnl"];
const BROKERAGE_ALIASES = ["brokerage", "commission", "fee", "fees"];
const TAXES_ALIASES = ["taxes", "tax", "stt", "charges", "totalcharges", "gst"];
const DATE_ALIASES = ["tradedate", "orderexecutiontime", "purchasedate", "buydate", "date", "orderdate", "executiondate"];

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 10).join("\n");
  const counts = [
    { d: ",", n: (sample.match(/,/g) ?? []).length },
    { d: ";", n: (sample.match(/;/g) ?? []).length },
    { d: "\t", n: (sample.match(/\t/g) ?? []).length },
  ].sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"' && cell.length === 0) quoted = true;
    else if (ch === delimiter) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      cell = "";
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error("Unfinished quoted field in file.");
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

function extractRowsFromFile(fileName: string, buffer: Buffer): { matrix: unknown[][]; fileType: string; sheetName: string | null; rawText: string } {
  if (buffer.byteLength > MAX_BYTES) throw new Error("File must be smaller than 5 MB.");
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "csv";

  if (ext === "xlsx" || ext === "xls" || ext === "xlsm") {
    const wb = XLSX.read(buffer, { type: "buffer" });
    // Prefer "Trade Level" sheet when present (e.g. Groww P&L statements)
    const preferred = wb.SheetNames.find((n) => n.toLowerCase().includes("trade level"));
    const orderedNames = preferred ? [preferred, ...wb.SheetNames.filter((n) => n !== preferred)] : wb.SheetNames;
    for (const name of orderedNames) {
      const sheet = wb.Sheets[name];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
      const hasHeader = matrix.slice(0, 35).some((r) => {
        const strs = r.map((c) => String(c ?? ""));
        return columnIndex(strs, SYMBOL_ALIASES) >= 0 && columnIndex(strs, QUANTITY_ALIASES) >= 0;
      });
      if (hasHeader) {
        return { matrix, fileType: ext.toUpperCase(), sheetName: name, rawText: name };
      }
    }
    const first = wb.SheetNames[0];
    if (!first) throw new Error("Workbook contains no worksheets.");
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[first], { header: 1, defval: "" });
    return { matrix, fileType: ext.toUpperCase(), sheetName: first, rawText: first };
  }

  const rawText = buffer.toString("utf8").replace(/^\uFEFF/, "");
  if (ext === "json") {
    const parsed: unknown = JSON.parse(rawText);
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { data?: unknown[] }).data)
        ? (parsed as { data: unknown[] }).data
        : null;
    if (!arr || arr.length === 0) throw new Error("JSON must contain a non-empty array of holdings or trades.");
    const keys = Object.keys(arr[0] as Record<string, unknown>);
    const matrix: unknown[][] = [keys, ...arr.map((item) => keys.map((k) => (item as Record<string, unknown>)[k] ?? ""))];
    return { matrix, fileType: "JSON", sheetName: null, rawText };
  }

  const delimiter = detectDelimiter(rawText);
  const matrix = parseDelimited(rawText, delimiter);
  return { matrix, fileType: ext.toUpperCase(), sheetName: null, rawText };
}

export function parseStatementBuffer(fileName: string, buffer: Buffer, brokerOverride?: BrokerName): ImportPreview {
  const { matrix, fileType, sheetName, rawText } = extractRowsFromFile(fileName, buffer);
  if (matrix.length < 2) throw new Error("The statement must contain a header and at least one row.");

  let headerIdx = -1;
  let headers: string[] = [];
  let sIdx = -1;
  let qIdx = -1;
  let aIdx = -1;
  let invIdx = -1;

  for (let i = 0; i < Math.min(matrix.length, 35); i += 1) {
    const rowStrs = matrix[i].map((c) => String(c ?? "").trim());
    const si = columnIndex(rowStrs, SYMBOL_ALIASES);
    const qi = columnIndex(rowStrs, QUANTITY_ALIASES);
    const ai = columnIndex(rowStrs, AVG_PRICE_ALIASES);
    const ii = columnIndex(rowStrs, INVESTED_ALIASES);
    if (si >= 0 && qi >= 0 && (ai >= 0 || ii >= 0)) {
      headerIdx = i;
      headers = rowStrs;
      sIdx = si;
      qIdx = qi;
      aIdx = ai;
      invIdx = ii;
      break;
    }
  }

  if (headerIdx < 0) {
    throw new Error("Could not detect required columns (symbol/instrument, quantity, and price/invested amount).");
  }

  // Dedicated Groww P&L adapter (Trade Level / Scrip Level paired Buy+Sell rows + Unrealised section)
  const buyDateIdx = columnIndex(headers, ["buydate"]);
  const buyPriceIdx = columnIndex(headers, ["buyprice", "avgbuyprice"]);
  const sellDateIdx = columnIndex(headers, ["selldate"]);
  const sellPriceIdx = columnIndex(headers, ["sellprice", "avgsellprice"]);
  const closingPriceIdx = columnIndex(headers, ["closingprice"]);
  const isinColIdx = columnIndex(headers, ISIN_ALIASES);

  if (buyPriceIdx >= 0 && (sellPriceIdx >= 0 || closingPriceIdx >= 0)) {
    const rows: ImportedRow[] = [];
    const errors: { row: number; message: string }[] = [];
    let inUnrealised = false;
    let curClosingIdx = closingPriceIdx;

    for (let i = headerIdx + 1; i < matrix.length; i += 1) {
      const cells = matrix[i];
      const firstCell = String(cells[0] ?? "").trim();
      const lowerFirst = firstCell.toLowerCase();
      if (lowerFirst.startsWith("unrealised")) {
        inUnrealised = true;
        continue;
      }
      if (lowerFirst.startsWith("disclaimer") || lowerFirst === "total") {
        if (lowerFirst.startsWith("disclaimer")) break;
        continue;
      }
      if (lowerFirst === "stock name") {
        const subHeaders = cells.map((c) => String(c ?? "").trim());
        const cp = columnIndex(subHeaders, ["closingprice"]);
        if (cp >= 0) curClosingIdx = cp;
        continue;
      }

      const rawSymbol = String(cells[sIdx] ?? "").trim();
      const symbol = normalizeSymbol(rawSymbol);
      if (!symbol || symbol === "TOTAL") continue;
      const qty = cleanNumber(cells[qIdx]);
      if (qty === null || qty <= 0) continue;

      const buyPrice = cleanNumber(cells[buyPriceIdx]);
      if (buyPrice === null || buyPrice < 0) {
        errors.push({ row: i + 1, message: `${symbol}: invalid buy price` });
        continue;
      }

      const isin = isinColIdx >= 0 ? String(cells[isinColIdx] ?? "").trim().toUpperCase() || null : null;
      const bDate = buyDateIdx >= 0 ? parseDate(cells[buyDateIdx]) : null;
      const sDate = sellDateIdx >= 0 ? parseDate(cells[sellDateIdx]) : null;
      const sPrice = !inUnrealised && sellPriceIdx >= 0 ? cleanNumber(cells[sellPriceIdx]) : null;
      const cPrice = inUnrealised && curClosingIdx >= 0 ? cleanNumber(cells[curClosingIdx]) : null;

      rows.push({
        rowNumber: i + 1,
        symbol,
        companyName: rawSymbol,
        exchange: "NSE",
        isin,
        sector: "Equity",
        type: "buy",
        quantity: qty,
        price: buyPrice,
        brokerage: 0,
        taxes: 0,
        currentPrice: cPrice,
        brokerReportedPnl: null,
        tradeDate: bDate,
        dedupeHash: `Groww|${symbol}|buy|${qty}|${buyPrice}|${bDate ?? i}`,
      });

      if (!inUnrealised && sPrice !== null && sPrice >= 0) {
        rows.push({
          rowNumber: i + 1,
          symbol,
          companyName: rawSymbol,
          exchange: "NSE",
          isin,
          sector: "Equity",
          type: "sell",
          quantity: qty,
          price: sPrice,
          brokerage: 0,
          taxes: 0,
          currentPrice: null,
          brokerReportedPnl: null,
          tradeDate: sDate ?? bDate,
          dedupeHash: `Groww|${symbol}|sell|${qty}|${sPrice}|${sDate ?? i}`,
        });
      }
    }

    return {
      detectedBroker: "Groww",
      statementType: "tradebook",
      fileType,
      sheetName,
      totalRows: matrix.length - headerIdx - 1,
      rows,
      errors,
    };
  }

  const cIdx = columnIndex(headers, COMPANY_ALIASES);
  const exIdx = columnIndex(headers, EXCHANGE_ALIASES);
  const isinIdx = columnIndex(headers, ISIN_ALIASES);
  const secIdx = columnIndex(headers, SECTOR_ALIASES);
  const typeIdx = columnIndex(headers, TYPE_ALIASES);
  const curIdx = columnIndex(headers, CURRENT_PRICE_ALIASES);
  const pnlIdx = columnIndex(headers, PNL_ALIASES);
  const brokIdx = columnIndex(headers, BROKERAGE_ALIASES);
  const taxIdx = columnIndex(headers, TAXES_ALIASES);
  const dateIdx = columnIndex(headers, DATE_ALIASES);

  const detectedBroker = brokerOverride && brokerOverride !== "Manual / Other"
    ? brokerOverride
    : detectBrokerFromText(rawText, headers);
  const statementType: StatementType = typeIdx >= 0 ? "tradebook" : "holdings";

  const dataRows = matrix.slice(headerIdx + 1);
  if (dataRows.length > MAX_ROWS) throw new Error(`Maximum ${MAX_ROWS} rows per import.`);

  const rows: ImportedRow[] = [];
  const errors: { row: number; message: string }[] = [];

  for (let i = 0; i < dataRows.length; i += 1) {
    const cells = dataRows[i];
    const rowNumber = headerIdx + i + 2;
    const rawSymbol = String(cells[sIdx] ?? "").trim();
    const symbol = normalizeSymbol(rawSymbol);
    if (!symbol || symbol === "TOTAL" || symbol === "GRANDTOTAL" || symbol === "SUBTOTAL") continue;

    const qty = cleanNumber(cells[qIdx]);
    if (qty !== null && qty <= 0) continue;
    if (qty === null) {
      errors.push({ row: rowNumber, message: `${symbol}: invalid quantity` });
      continue;
    }

    if (!/^[A-Z0-9.&_-]{1,30}$/.test(symbol)) {
      errors.push({ row: rowNumber, message: `Invalid symbol "${rawSymbol}"` });
      continue;
    }

    let price = aIdx >= 0 ? cleanNumber(cells[aIdx]) : null;
    if ((price === null || price < 0) && invIdx >= 0) {
      const inv = cleanNumber(cells[invIdx]);
      if (inv !== null && inv > 0) price = Math.round((inv / qty) * 100) / 100;
    }
    if (price === null || price < 0) {
      errors.push({ row: rowNumber, message: `${symbol}: missing or invalid price` });
      continue;
    }

    const rawType = typeIdx >= 0 ? String(cells[typeIdx] ?? "").trim().toLowerCase() : "buy";
    const type: "buy" | "sell" | "dividend" =
      rawType.includes("sell") || rawType === "s"
        ? "sell"
        : rawType.includes("div")
          ? "dividend"
          : "buy";

    const tradeDate = dateIdx >= 0 ? parseDate(cells[dateIdx]) : null;
    const brokerage = brokIdx >= 0 ? Math.max(0, cleanNumber(cells[brokIdx]) ?? 0) : 0;
    const taxes = taxIdx >= 0 ? Math.max(0, cleanNumber(cells[taxIdx]) ?? 0) : 0;
    const currentPrice = curIdx >= 0 ? cleanNumber(cells[curIdx]) : null;
    const brokerReportedPnl = pnlIdx >= 0 ? cleanNumber(cells[pnlIdx]) : null;
    const exchangeRaw = exIdx >= 0 ? String(cells[exIdx] ?? "").trim().toUpperCase() : "NSE";
    const exchange = exchangeRaw.includes("BSE") ? "BSE" : "NSE";
    const isin = isinIdx >= 0 ? String(cells[isinIdx] ?? "").trim().toUpperCase() || null : null;
    const sector = secIdx >= 0 ? String(cells[secIdx] ?? "").trim() || "Equity" : "Equity";
    const companyName = (cIdx >= 0 ? String(cells[cIdx] ?? "").trim().slice(0, 120) : "") || symbol;

    const dedupeHash = `${detectedBroker}|${symbol}|${type}|${qty}|${price}|${tradeDate ?? "opening"}`;

    rows.push({
      rowNumber,
      symbol,
      companyName,
      exchange,
      isin,
      sector,
      type,
      quantity: qty,
      price,
      brokerage,
      taxes,
      currentPrice: currentPrice !== null && currentPrice >= 0 ? currentPrice : null,
      brokerReportedPnl,
      tradeDate,
      dedupeHash,
    });
  }

  return {
    detectedBroker,
    statementType,
    fileType,
    sheetName,
    totalRows: dataRows.length,
    rows,
    errors,
  };
}

/** Backward-compatible wrapper for text CSV imports. */
export function parseHoldingsCsv(input: string): ImportedRow[] {
  const preview = parseStatementBuffer("import.csv", Buffer.from(input, "utf8"));
  if (preview.rows.length === 0) {
    throw new Error(preview.errors[0]?.message ?? "No valid holdings found in CSV.");
  }
  return preview.rows;
}
