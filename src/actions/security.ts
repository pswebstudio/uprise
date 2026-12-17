"use server";

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { profiles, sessions } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { getSessionInfo, hashPassword, verifyPassword } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { decryptSecret, encryptSecret, generateBackupCodes, generateTotpSecret, hashBackupCode, matchBackupCode, totpUri, verifyTotp } from "@/lib/security";

const pin = z.string().regex(/^\d{4,6}$/, "PIN must be 4–6 digits");

/** Set or change the app-open PIN (Groww-style quick unlock). */
export async function setPin(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ pin, currentPin: z.string().optional() }).parse(input);
    const [p] = await db.select({ pinHash: profiles.pinHash, pinEnabled: profiles.pinEnabled }).from(profiles).where(eq(profiles.id, u.id)).limit(1);
    if (p?.pinEnabled && p.pinHash) {
      if (!d.currentPin || !(await verifyPassword(d.currentPin, p.pinHash))) fail("Your current PIN is incorrect.");
    }
    await db.update(profiles).set({ pinHash: await hashPassword(d.pin), pinEnabled: true, updatedAt: new Date() }).where(eq(profiles.id, u.id));
    // The person who just set the PIN is obviously unlocked on this device.
    const info = await getSessionInfo();
    if (info) await db.update(sessions).set({ pinVerified: true }).where(eq(sessions.id, info.id));
  });
}

export async function removePin(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ pin }).parse(input);
    const [p] = await db.select({ pinHash: profiles.pinHash }).from(profiles).where(eq(profiles.id, u.id)).limit(1);
    if (!p?.pinHash || !(await verifyPassword(d.pin, p.pinHash))) fail("PIN is incorrect.");
    await db.update(profiles).set({ pinHash: null, pinEnabled: false, updatedAt: new Date() }).where(eq(profiles.id, u.id));
  });
}

/** Unlock the app on this device with the PIN (session cookie stays valid — no password needed). */
export async function verifyPin(input: unknown) {
  return guard(async (u) => {
    const rl = checkRateLimit(`pin:${u.id}`, 8, 5 * 60_000);
    if (!rl.allowed) fail(`Too many PIN attempts. Try again in ${rl.retryAfterSec}s.`);
    const d = z.object({ pin }).parse(input);
    const info = await getSessionInfo();
    if (!info || info.authLevel !== "full") fail("Your session has expired. Please sign in again.");
    const [p] = await db.select({ pinHash: profiles.pinHash, pinEnabled: profiles.pinEnabled }).from(profiles).where(eq(profiles.id, u.id)).limit(1);
    if (!p?.pinEnabled || !p.pinHash) return;
    if (!(await verifyPassword(d.pin, p.pinHash))) fail("Incorrect PIN. Try again.");
    await db.update(sessions).set({ pinVerified: true }).where(eq(sessions.id, info.id));
  }, { allowPinUnverified: true });
}

/** Start 2FA setup: stores a pending secret and returns it for the authenticator app. */
export async function beginTotpSetup() {
  return guard(async (u) => {
    const secret = generateTotpSecret();
    await db.update(profiles).set({ totpSecretEnc: encryptSecret(secret), totpEnabled: false, updatedAt: new Date() }).where(eq(profiles.id, u.id));
    return { secret, uri: totpUri(secret, u.email) };
  });
}

export async function confirmTotp(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ code: z.string().trim().min(6).max(8) }).parse(input);
    const [p] = await db.select().from(profiles).where(eq(profiles.id, u.id)).limit(1);
    const secret = p?.totpSecretEnc ? decryptSecret(p.totpSecretEnc) : null;
    if (!secret || !verifyTotp(secret, d.code)) fail("That code is not correct. Add the secret to your authenticator app, then try the newest code.");
    const backupCodes = generateBackupCodes(8);
    await db.update(profiles).set({
      totpEnabled: true,
      totpBackupHashes: backupCodes.map(hashBackupCode),
      updatedAt: new Date(),
    }).where(eq(profiles.id, u.id));
    return { backupCodes };
  });
}

export async function disableTotp(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ code: z.string().trim().min(6).max(20) }).parse(input);
    const [p] = await db.select().from(profiles).where(eq(profiles.id, u.id)).limit(1);
    const secret = p?.totpSecretEnc ? decryptSecret(p.totpSecretEnc) : null;
    const okTotp = secret !== null && verifyTotp(secret, d.code);
    const okBackup = !okTotp && p ? matchBackupCode(d.code, p.totpBackupHashes ?? []) >= 0 : false;
    if (!okTotp && !okBackup) fail("Enter a current authenticator code or a backup code to turn off 2FA.");
    await db.update(profiles).set({ totpSecretEnc: null, totpEnabled: false, totpBackupHashes: [], updatedAt: new Date() }).where(eq(profiles.id, u.id));
  });
}
