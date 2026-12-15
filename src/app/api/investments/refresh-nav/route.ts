import { getUser } from "@/lib/auth";
import { parseAmfiNavText } from "@/lib/amfi-parser";

export const dynamic = "force-dynamic";

const AMFI_URLS = [
  "https://portal.amfiindia.com/spages/NAVAll.txt",
  "https://www.amfiindia.com/spages/navall.txt",
];

let lastFetchAt = 0;
const RATE_LIMIT_MS = 60_000;

export async function POST() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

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
      if (rows.length > 0) {
        lastFetchAt = now;
        return Response.json({ ok: true, count: rows.length, fetchedAt: new Date().toISOString() });
      }
    } catch {
      // Try fallback URL
    }
  }

  return Response.json(
    { error: "Unable to reach AMFI NAV feed. Keeping last known NAVs." },
    { status: 502 },
  );
}
