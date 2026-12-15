import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { shareTransactions } from "@/db/schema";
import { getUser, isPinBlocked } from "@/lib/auth";
import { checkProAccess } from "@/lib/gating";
import { parseStatementBuffer, SUPPORTED_BROKERS } from "@/lib/investment-import";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_BYTES = 5_000_000;

export async function POST(request: Request) {
  try {
    return await handlePreview(request);
  } catch (error) {
    console.error("[share-import:preview]", error);
    return Response.json({ error: "Could not process this statement file. Please try again, or export it as CSV/XLSX from your broker." }, { status: 500 });
  }
}

async function handlePreview(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Your session has expired. Please sign in again." }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });

  const access = await checkProAccess(user.id, "csv_import");
  if (!access.allowed) return Response.json({ error: access.reason ?? "Statement import is a Pro feature." }, { status: 403 });

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 6_000_000) {
    return Response.json({ error: "Upload must be smaller than 5 MB." }, { status: 413 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Could not read the uploaded file. Please try again." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose a statement file (CSV, XLSX, XLS, XLSM, TXT, or JSON)." }, { status: 400 });
  }
  if (file.size > MAX_FILE_BYTES) {
    return Response.json({ error: "File must be smaller than 5 MB." }, { status: 413 });
  }
  if (file.name.length > 200) {
    return Response.json({ error: "File name must be 200 characters or fewer." }, { status: 400 });
  }

  const brokerRaw = formData.get("broker");
  const broker = SUPPORTED_BROKERS.find((supported) => supported === brokerRaw);
  let preview;
  try {
    preview = parseStatementBuffer(file.name, Buffer.from(await file.arrayBuffer()), broker);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not process this statement file." },
      { status: 400 },
    );
  }

  try {
    const hashes = preview.rows.map((row) => row.dedupeHash);
    let duplicateCount = 0;
    if (hashes.length > 0) {
      const existing = await db
        .select({ dedupeHash: shareTransactions.dedupeHash })
        .from(shareTransactions)
        .where(and(eq(shareTransactions.userId, user.id), inArray(shareTransactions.dedupeHash, hashes)));
      const existingSet = new Set(existing.map((row) => row.dedupeHash).filter(Boolean));
      const seenInFile = new Set<string>();
      duplicateCount = preview.rows.filter((row) => {
        const dup = existingSet.has(row.dedupeHash) || seenInFile.has(row.dedupeHash);
        seenInFile.add(row.dedupeHash);
        return dup;
      }).length;
    }

    return Response.json({ data: { ...preview, duplicateCount } });
  } catch (error) {
    console.error("[share-import:preview]", error);
    return Response.json({ error: "Could not prepare the statement preview. Please try again." }, { status: 500 });
  }
}
