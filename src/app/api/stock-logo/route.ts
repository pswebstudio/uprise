import { NextRequest } from "next/server";
import { getUser } from "@/lib/auth";

const SYMBOL_RE = /^[A-Z0-9.&_-]{1,30}$/;

function buildCandidates(symbol: string): string[] {
  const clean = symbol.replace(/^(NSE|BSE):/i, "");
  const urls: string[] = [];
  const hasSuffix = /\.(NS|BO)$/i.test(clean);
  const symbols = hasSuffix ? [clean] : [`${clean}.NS`, clean, `${clean}.BO`];

  for (const s of symbols) {
    urls.push(`https://assets.parqet.com/logos/symbol/${encodeURIComponent(s)}?format=png`);
  }
  for (const s of symbols) {
    urls.push(`https://financialmodelingprep.com/image-stock/${encodeURIComponent(s)}.png`);
  }
  return urls;
}

export async function GET(req: NextRequest) {
  // Authenticated-only: same-origin <img> requests carry the session cookie.
  const user = await getUser();
  if (!user) return new Response(null, { status: 401 });

  const raw = req.nextUrl.searchParams.get("symbol")?.trim().toUpperCase().replace(/^(NSE|BSE):/, "") ?? "";
  if (!SYMBOL_RE.test(raw)) {
    return new Response(null, { status: 400 });
  }

  for (const url of buildCandidates(raw)) {
    try {
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (res.ok && contentType.startsWith("image/")) {
        const buf = await res.arrayBuffer();
        if (buf.byteLength > 0) {
          return new Response(buf, {
            status: 200,
            headers: {
              "content-type": contentType,
              "cache-control": "public, max-age=604800, s-maxage=604800, stale-while-revalidate=86400",
            },
          });
        }
      }
    } catch {
      // Try next candidate
    }
  }

  return new Response(null, {
    status: 404,
    headers: { "cache-control": "public, max-age=3600" },
  });
}
