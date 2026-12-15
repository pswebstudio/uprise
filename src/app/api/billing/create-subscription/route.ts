import { NextRequest } from "next/server";
import { getUser, isPinBlocked } from "@/lib/auth";
import { getRazorpayPlanId } from "@/lib/razorpay";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (isPinBlocked(user)) return Response.json({ error: "Unlock the app with your PIN to continue." }, { status: 403 });

  const planParam = req.nextUrl.searchParams.get("plan") === "annual" ? "annual" : "monthly";
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const planId = getRazorpayPlanId(planParam);

  if (!keyId || !keySecret || !planId) {
    return Response.json(
      { error: "Razorpay test-mode keys are not configured in environment variables." },
      { status: 503 },
    );
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      plan_id: planId,
      total_count: planParam === "annual" ? 10 : 120,
      customer_notify: 1,
      notes: { userId: user.id, plan: planParam },
    }),
  });

  if (!res.ok) {
    return Response.json({ error: "Failed to create Razorpay subscription" }, { status: 502 });
  }

  const sub = (await res.json()) as { id: string; short_url?: string };
  if (sub.short_url) {
    return Response.redirect(sub.short_url);
  }
  return Response.json({ ok: true, subscriptionId: sub.id, keyId });
}
