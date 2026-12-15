import { and, desc, eq, isNull } from "drizzle-orm";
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
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  const where = body.id ? and(eq(notifications.userId, user.id), eq(notifications.id, body.id)) : and(eq(notifications.userId, user.id), isNull(notifications.readAt));
  await db.update(notifications).set({ readAt: new Date() }).where(where);
  return Response.json({ ok: true });
}
