"use server";

import { and, eq, gt, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { passwordResetTokens, profiles, sessions, userSettings } from "@/db/schema";
import type { Res } from "@/lib/action";
import { createSession, destroySession, getSessionInfo, hashPassword, randomToken, sha256, verifyPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { decryptSecret, matchBackupCode, verifyTotp } from "@/lib/security";
import { isValidTz } from "@/lib/dates";
import { seedSampleData } from "@/lib/seed";
import { bool, str } from "@/lib/validators";

const password = z.string({ error: "Password is required" }).min(8, "Password must be at least 8 characters").max(200);
const email = z.string().trim().toLowerCase().email("Enter a valid email address").max(200);

const msg = (e: unknown) => (e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid input" : "Something went wrong. Please try again.");

export async function signup(input: unknown): Promise<Res> {
  try {
    const d = z
      .object({ name: str(80, "Name"), email, password, timezone: z.string().optional(), sample: bool })
      .parse(input);
    const [exists] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, d.email)).limit(1);
    if (exists) return { ok: false, error: "An account with this email already exists. Try signing in." };
    const tz = d.timezone && isValidTz(d.timezone) ? d.timezone : "UTC";
    const [p] = await db.insert(profiles).values({ email: d.email, fullName: d.name, passwordHash: await hashPassword(d.password), timezone: tz }).returning();
    await db.insert(userSettings).values({ userId: p.id }).onConflictDoNothing();
    if (d.sample) await seedSampleData(p.id, tz);
    await createSession(p.id);
    return { ok: true };
  } catch (e) {
    console.error("[signup]", e);
    return { ok: false, error: msg(e) };
  }
}

export async function login(input: unknown): Promise<Res<{ totpRequired: boolean }>> {
  try {
    const d = z.object({ email, password: z.string().min(1, "Password is required") }).parse(input);
    const rl = checkRateLimit(`login:${d.email}`, 10, 15 * 60_000);
    if (!rl.allowed) return { ok: false, error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec}s.` };
    const [p] = await db.select().from(profiles).where(eq(profiles.email, d.email)).limit(1);
    const valid = await verifyPassword(d.password, p?.passwordHash ?? "scrypt$00$00");
    if (!p || !valid) return { ok: false, error: "Invalid email or password." };
    if (p.totpEnabled) {
      // Short-lived preauth session — NOT a full login until the code is verified.
      await createSession(p.id, { authLevel: "preauth", ttlMinutes: 5 });
      return { ok: true, data: { totpRequired: true } };
    }
    await createSession(p.id, { pinVerified: false });
    return { ok: true, data: { totpRequired: false } };
  } catch (e) {
    console.error("[login]", e);
    return { ok: false, error: msg(e) };
  }
}

/** Second step after password/Google: verify authenticator code or a backup code. */
export async function verifyLoginTotp(input: unknown): Promise<Res> {
  try {
    const d = z.object({ code: z.string().trim().min(1, "Enter the 6-digit code").max(20) }).parse(input);
    const info = await getSessionInfo();
    if (!info || info.authLevel !== "preauth") return { ok: false, error: "Your verification session has expired. Please sign in again." };
    const rl = checkRateLimit(`totp:${info.userId}`, 6, 5 * 60_000);
    if (!rl.allowed) return { ok: false, error: `Too many verification attempts. Try again in ${rl.retryAfterSec}s.` };
    const [p] = await db.select().from(profiles).where(eq(profiles.id, info.userId)).limit(1);
    if (!p?.totpSecretEnc) return { ok: false, error: "Two-factor authentication is not set up on this account." };
    const secret = decryptSecret(p.totpSecretEnc);
    let ok = secret !== null && verifyTotp(secret, d.code);
    if (!ok) {
      const idx = matchBackupCode(d.code, p.totpBackupHashes ?? []);
      if (idx >= 0) {
        const hashes = [...(p.totpBackupHashes ?? [])];
        hashes.splice(idx, 1);
        await db.update(profiles).set({ totpBackupHashes: hashes, updatedAt: new Date() }).where(eq(profiles.id, p.id));
        ok = true;
      }
    }
    if (!ok) return { ok: false, error: "That code is not correct. Check your authenticator app and try again." };
    await db.delete(sessions).where(eq(sessions.id, info.id));
    await createSession(p.id, { pinVerified: false });
    return { ok: true };
  } catch (e) {
    console.error("[verifyLoginTotp]", e);
    return { ok: false, error: msg(e) };
  }
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function forgotPassword(input: unknown): Promise<Res<{ link: string | null }>> {
  try {
    const d = z.object({ email }).parse(input);
    const rl = checkRateLimit(`forgot:${d.email}`, 5, 15 * 60_000);
    if (!rl.allowed) return { ok: false, error: `Too many reset requests. Try again in ${rl.retryAfterSec}s.` };
    const [p] = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.email, d.email)).limit(1);
    if (!p) return { ok: true, data: { link: null } };
    const token = randomToken();
    await db.insert(passwordResetTokens).values({ userId: p.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600000) });
    const link = `/reset-password?token=${token}`;
    // No email provider is configured in this deployment, so in development the
    // one-time link is returned to the UI. In production it must NEVER be
    // returned to the unauthenticated caller (that would let anyone reset any
    // account); it is only written to the server log for the operator.
    if (process.env.NODE_ENV === "production") {
      console.error(`[password-reset] link for ${d.email}: ${link} (valid 1 hour; wire an email provider to deliver it)`);
      return { ok: true, data: { link: null } };
    }
    return { ok: true, data: { link } };
  } catch (e) {
    console.error("[forgotPassword]", e);
    return { ok: false, error: msg(e) };
  }
}

export async function resetPassword(input: unknown): Promise<Res> {
  try {
    const d = z.object({ token: z.string().min(10, "Reset link is invalid"), password }).parse(input);
    const [t] = await db
      .select()
      .from(passwordResetTokens)
      .where(and(eq(passwordResetTokens.tokenHash, sha256(d.token)), isNull(passwordResetTokens.usedAt), gt(passwordResetTokens.expiresAt, new Date())))
      .limit(1);
    if (!t) return { ok: false, error: "This reset link is invalid or has expired. Request a new one." };
    await db.update(profiles).set({ passwordHash: await hashPassword(d.password), updatedAt: new Date() }).where(eq(profiles.id, t.userId));
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, t.id));
    await db.delete(sessions).where(eq(sessions.userId, t.userId));
    return { ok: true };
  } catch (e) {
    console.error("[resetPassword]", e);
    return { ok: false, error: msg(e) };
  }
}
