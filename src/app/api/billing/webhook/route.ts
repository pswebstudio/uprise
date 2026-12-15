import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { verifyRazorpaySignature } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

// Best-effort in-memory dedupe (lost on restart; the DB updates below are
// idempotent, so a replayed event after a restart is harmless).
const processedEvents = new Set<string>();

type WebhookPayload = {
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

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";

  if (!verifyRazorpaySignature(rawBody, signature, secret)) {
    return Response.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(rawBody) as WebhookPayload;
  } catch {
    return Response.json({ error: "Malformed JSON payload" }, { status: 400 });
  }

  const eventType = payload.event ?? "";
  const sub = payload.payload?.subscription?.entity;
  const subId = sub?.id ?? "";
  const eventKey = `${eventType}:${subId}:${sub?.current_end ?? 0}`;

  if (processedEvents.has(eventKey)) {
    return Response.json({ ok: true, duplicate: true });
  }

  const userId = sub?.notes?.userId;
  if (!userId) {
    processedEvents.add(eventKey);
    return Response.json({ ok: true, ignored: "No userId in notes" });
  }

  try {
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
  } catch (error) {
    // Do NOT mark processed: Razorpay will retry, and the retry must re-run
    // the update instead of being swallowed as a "duplicate".
    console.error("[billing:webhook]", error);
    return Response.json({ error: "Webhook processing failed; please retry" }, { status: 500 });
  }

  processedEvents.add(eventKey);
  return Response.json({ ok: true, eventType });
}
