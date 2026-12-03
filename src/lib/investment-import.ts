export type ImportedHoldingRow = {
  symbol: string;
  companyName: string;
  quantity: number;
  averageBuyPrice: number;
  tradeDate: string | null;
};

const MAX_CSV_BYTES = 1_000_000;
const MAX_ROWS = 500;

function parseCsv(text: string): string[][] {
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
    else if (char === ",") { row.push(cell.trim()); cell = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell.trim()); cell = "";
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
  return headers.findIndex((header) => aliases.includes(normalizeHeader(header)));
}
function parsePositiveNumber(value: string, label: string, rowNumber: number): number {
  const parsed = Number(value.replace(/,/g, "").replace(/^₹/, "").trim());
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error("Row " + rowNumber + ": " + label + " must be a number greater than zero.");
  }
  return parsed;
}
function parseDate(value: string, rowNumber: number): string | null {
  if (!value.trim()) return null;
  const date = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Row " + rowNumber + ": tradeDate must use YYYY-MM-DD format.");
  const parsed = new Date(date + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error("Row " + rowNumber + ": tradeDate is not a valid calendar date.");
  }
  return date;
}

export function parseHoldingsCsv(input: string): ImportedHoldingRow[] {
  if (typeof input !== "string" || input.length === 0) throw new Error("Choose a CSV file before importing.");
  if (Buffer.byteLength(input, "utf8") > MAX_CSV_BYTES) throw new Error("CSV files must be smaller than 1 MB.");
  const rows = parseCsv(input.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("The CSV must contain a header and at least one holding.");
  if (rows.length - 1 > MAX_ROWS) throw new Error("A maximum of 500 holdings can be imported at once.");
  const headers = rows[0];
  const symbolIndex = columnIndex(headers, ["symbol", "ticker", "nsecode", "stockcode"]);
  const companyIndex = columnIndex(headers, ["companyname", "company", "name", "stockname"]);
  const quantityIndex = columnIndex(headers, ["quantity", "qty", "shares"]);
  const averageIndex = columnIndex(headers, ["averagebuyprice", "avgbuyprice", "averageprice", "avgprice", "buyprice"]);
  const dateIndex = columnIndex(headers, ["tradedate", "purchasedate", "buydate", "date"]);
  if (symbolIndex < 0 || quantityIndex < 0 || averageIndex < 0) {
    throw new Error("Missing required columns. Use symbol, quantity and averageBuyPrice. Download the UPRISE CSV template for the correct format.");
  }
  return rows.slice(1).map((cells, index) => {
    const rowNumber = index + 2;
    const symbol = (cells[symbolIndex] ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9._-]{1,30}$/.test(symbol)) throw new Error("Row " + rowNumber + ": symbol is missing or contains invalid characters.");
    const companyName = companyIndex >= 0 ? (cells[companyIndex] ?? "").trim().slice(0, 120) : "";
    return {
      symbol,
      companyName: companyName || symbol,
      quantity: parsePositiveNumber(cells[quantityIndex] ?? "", "quantity", rowNumber),
      averageBuyPrice: parsePositiveNumber(cells[averageIndex] ?? "", "averageBuyPrice", rowNumber),
      tradeDate: dateIndex >= 0 ? parseDate(cells[dateIndex] ?? "", rowNumber) : null,
    };
  });
}
