export type AmfiNavRow = {
  schemeCode: string;
  isinPayout: string | null;
  isinReinvest: string | null;
  schemeName: string;
  nav: number;
  navDate: string;
  category: "Equity" | "Debt" | "Hybrid" | "Other";
};

function classifyCategory(header: string): AmfiNavRow["category"] {
  const h = header.toLowerCase();
  if (h.includes("equity") || h.includes("elss") || h.includes("index") || h.includes("etf")) {
    return "Equity";
  }
  if (h.includes("debt") || h.includes("liquid") || h.includes("gilt") || h.includes("money market") || h.includes("overnight")) {
    return "Debt";
  }
  if (h.includes("hybrid") || h.includes("balanced") || h.includes("arbitrage")) {
    return "Hybrid";
  }
  return "Other";
}

export function parseAmfiNavText(raw: string): AmfiNavRow[] {
  const lines = raw.split(/\r?\n/);
  const rows: AmfiNavRow[] = [];
  let currentCategory: AmfiNavRow["category"] = "Other";

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!trimmed.includes(";")) {
      // Category or AMC header line
      if (trimmed.toLowerCase().includes("scheme")) {
        currentCategory = classifyCategory(trimmed);
      }
      continue;
    }

    const parts = trimmed.split(";");
    if (parts.length < 6) continue;

    const schemeCode = parts[0].trim();
    if (!/^\d+$/.test(schemeCode)) continue; // Skip column header row

    const isinPayout = parts[1].trim() && parts[1].trim() !== "-" ? parts[1].trim() : null;
    const isinReinvest = parts[2].trim() && parts[2].trim() !== "-" ? parts[2].trim() : null;
    const schemeName = parts[3].trim();
    const nav = Number(parts[4].trim());
    const navDate = parts[5].trim();

    if (!schemeName || !Number.isFinite(nav) || nav <= 0) continue;

    rows.push({
      schemeCode,
      isinPayout,
      isinReinvest,
      schemeName,
      nav,
      navDate,
      category: currentCategory,
    });
  }

  return rows;
}

export function matchAmfiHolding(
  rows: AmfiNavRow[],
  query: { schemeCode?: string | null; isin?: string | null },
): AmfiNavRow | null {
  if (query.schemeCode) {
    const byCode = rows.find((r) => r.schemeCode === query.schemeCode);
    if (byCode) return byCode;
  }
  if (query.isin) {
    const target = query.isin.trim().toUpperCase();
    const byIsin = rows.find(
      (r) =>
        r.isinPayout?.toUpperCase() === target ||
        r.isinReinvest?.toUpperCase() === target,
    );
    if (byIsin) return byIsin;
  }
  return null;
}
