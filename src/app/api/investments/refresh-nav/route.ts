import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mutualFundHoldings } from "@/db/schema";
import { getUser, isPinBlocked } from "@/lib/auth";
import { parseAmfiNavText, type AmfiNavRow } from "@/lib/amfi-parser";

export const dynamic = "force-dynamic";

const AMFI_URLS = [
  "https://portal.amfiindia.com/spages/NAVAll.txt",
  "https://www.amfiindia.com/spages/navall.txt",
];

let lastFetchAt = 0;
const RATE_LIMIT_MS = 60_000;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Match a holding to an AMFI row by scheme name (holdings store no scheme code/ISIN). */
function matchRow(holdingName: string, rows: AmfiNavRow[]): AmfiNavRow | null {
  const target = norm(holdingName);
  if (!target) return null;
  return (
    rows.find((r) => norm(r.schemeName) === target) ??
    rows.find((r) => {
      const n = norm(r.schemeName);
      return n.includes(target) || target.includes(n);
    }) ??
    null
  );
}

export async function POST() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });

  const now = Date.now();
  if (now - lastFetchAt < RATE_LIMIT_MS) {
    return Response.json(
      { error: "Rate limited. Please wait a minute before refreshing NAVs again." },
      { status: 429 },
    );
  }

  for (const url of AMFI_URLS) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) continue;
      const text = await res.text();
      const rows = parseAmfiNavText(text);
      if (rows.length === 0) continue;

      lastFetchAt = now;

      const holdings = await db
        .select({ id: mutualFundHoldings.id, schemeName: mutualFundHoldings.schemeName })
        .from(mutualFundHoldings)
        .where(eq(mutualFundHoldings.userId, user.id));

      let updated = 0;
      for (const h of holdings) {
        const row = matchRow(h.schemeName, rows);
        if (!row) continue;
        await db
          .update(mutualFundHoldings)
          .set({ currentNav: row.nav, navUpdatedAt: new Date(), navSource: "AMFI", updatedAt: new Date() })
          .where(eq(mutualFundHoldings.id, h.id));
        updated++;
      }

      return Response.json({ ok: true, count: rows.length, updated, fetchedAt: new Date().toISOString() });
    } catch {
      // Try fallback URL
    }
  }

  return Response.json(
    { error: "Unable to reach AMFI NAV feed. Keeping last known NAVs." },
    { status: 502 },
  );
}
