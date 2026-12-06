export type MarketQuote = {
  symbol: string;
  price: number;
  previousClose: number | null;
  dayChange: number | null;
  dayChangePct: number | null;
  sector: string | null;
  isin: string | null;
  exchange: "NSE" | "BSE";
  provider: "IndianAPI";
};

function numericPrice(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/,/g, "")) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Modular Indian equity quote provider (IndianAPI).
 * Replaceable without changing portfolio accounting.
 */
export async function fetchIndianStockQuote(symbol: string): Promise<MarketQuote> {
  const apiKey = process.env.INDIANAPI_API_KEY;
  if (!apiKey) throw new Error("Automatic prices are not configured. Add INDIANAPI_API_KEY to the server environment.");

  const url = new URL("https://stock.indianapi.in/stock");
  url.searchParams.set("name", symbol);
  const response = await fetch(url, {
    method: "GET",
    headers: { "X-Api-Key": apiKey, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("The market-data API key was rejected. Check INDIANAPI_API_KEY.");
    if (response.status === 429) throw new Error("The free market-data API quota or rate limit has been reached. Try again later.");
    throw new Error("The market-data provider returned HTTP " + response.status + ".");
  }

  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object") throw new Error("The market-data provider returned an invalid response.");

  const data = payload as Record<string, unknown>;
  const currentPrice = data.currentPrice;
  let price: number | null = null;
  let exchange: "NSE" | "BSE" = "NSE";
  if (currentPrice && typeof currentPrice === "object") {
    const prices = currentPrice as Record<string, unknown>;
    const nse = numericPrice(prices.NSE);
    const bse = numericPrice(prices.BSE);
    if (nse !== null) {
      price = nse;
      exchange = "NSE";
    } else if (bse !== null) {
      price = bse;
      exchange = "BSE";
    }
  } else {
    price = numericPrice(currentPrice);
  }

  if (price === null) throw new Error("No NSE/BSE price was returned for " + symbol + ". Check the ticker symbol.");

  const pctChange = typeof data.percentChange === "number" ? data.percentChange : typeof data.percentChange === "string" ? Number(data.percentChange) : null;
  const validPct = pctChange !== null && Number.isFinite(pctChange) ? pctChange : null;
  const previousClose = validPct !== null && validPct !== -100 ? Math.round((price / (1 + validPct / 100)) * 100) / 100 : null;
  const dayChange = previousClose !== null ? Math.round((price - previousClose) * 100) / 100 : null;
  const sector = typeof data.industry === "string" && data.industry.trim() ? data.industry.trim() : null;
  const isin = typeof data.isin === "string" && data.isin.trim() ? data.isin.trim() : null;

  return {
    symbol,
    price,
    previousClose,
    dayChange,
    dayChangePct: validPct,
    sector,
    isin,
    exchange,
    provider: "IndianAPI",
  };
}
