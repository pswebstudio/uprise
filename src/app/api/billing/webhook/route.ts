import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { verifyRazorpaySignature } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

const processedEvents = new Set<string>();

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";

  if (!verifyRazorpaySignature(rawBody, signature, secret)) {
    return Response.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  const payload = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      subscription?: {
        entity?: {
          id?: string;
          current_end?: number;
          notes?: { userId?: string };
        };
      };
    };
  };

  const eventType = payload.event ?? "";
  const sub = payload.payload?.subscription?.entity;
  const subId = sub?.id ?? "";
  const eventKey = `${eventType}:${subId}:${sub?.current_end ?? 0}`;

  if (processedEvents.has(eventKey)) {
    return Response.json({ ok: true, duplicate: true });
  }
  processedEvents.add(eventKey);

  const userId = sub?.notes?.userId;
  if (!userId) {
    return Response.json({ ok: true, ignored: "No userId in notes" });
  }

  if (eventType === "subscription.activated" || eventType === "subscription.charged") {
    const expiresAt = sub?.current_end ? new Date(sub.current_end * 1000) : null;
    await db
      .update(profiles)
      .set({ planTier: "pro", proExpiresAt: expiresAt })
      .where(eq(profiles.id, userId));
  } else if (eventType === "subscription.halted" || eventType === "subscription.cancelled") {
    await db
      .update(profiles)
      .set({ planTier: "free" })
      .where(eq(profiles.id, userId));
  }

  return Response.json({ ok: true, eventType });
}
