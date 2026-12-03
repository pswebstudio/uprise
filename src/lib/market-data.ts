export type MarketQuote = {
  symbol: string;
  price: number;
  provider: "IndianAPI";
};

function numericPrice(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[₹,\\s]/g, "")) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Fetches an Indian equity quote through IndianAPI.
 * Keep the API key server-side. The provider's free tier has a limited credit
 * allowance, so callers should cache quotes before making another request.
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

  const data = payload as { currentPrice?: unknown; error?: unknown };\n  if (data.error) throw new Error(String(data.error).slice(0, 140));
  const currentPrice = data.currentPrice;
  let price: number | null = null;
  if (currentPrice && typeof currentPrice === "object") {
    const prices = currentPrice as Record<string, unknown>;
    price = numericPrice(prices.NSE) ?? numericPrice(prices.BSE);
  } else {
    price = numericPrice(currentPrice);
  }

  if (price === null) throw new Error("No NSE/BSE price was returned for " + symbol + ". Check the ticker symbol.");
  return { symbol, price, provider: "IndianAPI" };
}
