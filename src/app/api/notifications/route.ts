import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getUser, isPinBlocked } from "@/lib/auth";
import { loadSnapshot } from "@/lib/data";
import { badgeStats, lifetimeCounts, syncBadges } from "@/lib/gamification";
import { generateNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ items: [] });
  try {
    const snap = await loadSnapshot(user, 120);
    await generateNotifications(snap);
    await syncBadges(user.id, badgeStats(snap, await lifetimeCounts(user.id)));
  } catch (e) {
    console.error("[notifications]", e);
  }
  const items = await db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)).limit(25);
  return Response.json({ items });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });
  const rawBody = await req.json().catch(() => ({}));
  const parsed = z.object({ id: z.string().uuid().optional() }).safeParse(rawBody);
  if (!parsed.success) return Response.json({ error: "Invalid notification id" }, { status: 400 });
  const where = parsed.data.id ? and(eq(notifications.userId, user.id), eq(notifications.id, parsed.data.id)) : and(eq(notifications.userId, user.id), isNull(notifications.readAt));
  await db.update(notifications).set({ readAt: new Date() }).where(where);
  return Response.json({ ok: true });
}
