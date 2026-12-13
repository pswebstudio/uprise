import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles, userSettings } from "@/db/schema";
import { createSession, hashPassword, randomToken } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type GoogleUser = { sub: string; email: string; email_verified: boolean; name?: string; given_name?: string; picture?: string };

export async function GET(request: Request) {
  const fail = (code: string) => Response.redirect(new URL(`/login?error=${code}`, request.url));
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!code || !clientId || !clientSecret) return fail("google_failed");

  const jar = await cookies();
  const expectedState = jar.get("hp_oauth_state")?.value;
  jar.delete("hp_oauth_state");
  if (!expectedState || !state || state !== expectedState) return fail("google_failed");

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: new URL("/api/auth/google/callback", request.url).toString(),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) return fail("google_failed");
    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) return fail("google_failed");

    const infoRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (!infoRes.ok) return fail("google_failed");
    const g = (await infoRes.json()) as GoogleUser;
    if (!g.email || !g.email_verified || !g.sub) return fail("google_failed");
    const email = g.email.trim().toLowerCase();

    let [p] = await db.select().from(profiles).where(eq(profiles.googleSub, g.sub)).limit(1);
    if (!p) [p] = await db.select().from(profiles).where(eq(profiles.email, email)).limit(1);
    if (!p) {
      // New Google user: random unusable password (Google is the credential),
      // plus their timezone guessed as Asia/Kolkata is NOT assumed — default UTC, editable in Settings.
      [p] = await db.insert(profiles).values({
        email,
        fullName: (g.name || g.given_name || email.split("@")[0]).slice(0, 80),
        passwordHash: await hashPassword(randomToken()),
        avatarUrl: g.picture ?? null,
        authProvider: "google",
        googleSub: g.sub,
      }).returning();
      await db.insert(userSettings).values({ userId: p.id }).onConflictDoNothing();
    } else if (!p.googleSub) {
      await db.update(profiles).set({ googleSub: g.sub, avatarUrl: p.avatarUrl ?? g.picture ?? null, updatedAt: new Date() }).where(eq(profiles.id, p.id));
    }

    if (p.totpEnabled) {
      await createSession(p.id, { authLevel: "preauth", ttlMinutes: 5 });
      return Response.redirect(new URL("/verify-2fa", request.url));
    }
    await createSession(p.id, { pinVerified: false });
    return Response.redirect(new URL("/dashboard", request.url));
  } catch (e) {
    console.error("[google callback]", e);
    return fail("google_failed");
  }
}
