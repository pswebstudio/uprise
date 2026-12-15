import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { profiles, sessions, userSettings } from "@/db/schema";

export const SESSION_COOKIE = "hp_session";
const SESSION_DAYS = 30;

export type Settings = typeof userSettings.$inferSelect;
export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  timezone: string;
  pinEnabled: boolean;
  pinVerified: boolean;
  totpEnabled: boolean;
  authProvider: string;
  settings: Settings;
};

export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(`scrypt$${salt}$${key.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return Promise.resolve(false);
  return new Promise((resolve) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return resolve(false);
      const expected = Buffer.from(hash, "hex");
      resolve(expected.length === key.length && crypto.timingSafeEqual(expected, key));
    });
  });
}

export const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");
export const randomToken = () => crypto.randomBytes(32).toString("base64url");

export async function createSession(
  userId: string,
  opts: { authLevel?: "full" | "preauth"; pinVerified?: boolean; ttlMinutes?: number } = {},
) {
  const token = randomToken();
  const expiresAt = opts.ttlMinutes
    ? new Date(Date.now() + opts.ttlMinutes * 60000)
    : new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.insert(sessions).values({
    userId, tokenHash: sha256(token), expiresAt,
    authLevel: opts.authLevel ?? "full",
    // A fresh interactive login is PIN-verified only if the user has no PIN
    // (checked by callers via pinVerified opt); default false = gate shown.
    pinVerified: opts.pinVerified ?? false,
  });
  const h = await headers();
  const proto = h.get("x-forwarded-proto");
  const host = h.get("host") ?? "";
  const isLocalHost = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const secure = proto ? proto === "https" : process.env.NODE_ENV === "production" && !isLocalHost;
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: profiles.id,
      email: profiles.email,
      fullName: profiles.fullName,
      avatarUrl: profiles.avatarUrl,
      timezone: profiles.timezone,
      pinEnabled: profiles.pinEnabled,
      pinVerified: sessions.pinVerified,
      totpEnabled: profiles.totpEnabled,
      authProvider: profiles.authProvider,
    })
    .from(sessions)
    .innerJoin(profiles, eq(sessions.userId, profiles.id))
    .where(and(eq(sessions.tokenHash, sha256(token)), eq(sessions.authLevel, "full"), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const p = rows[0];
  if (!p) return null;
  let [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, p.id)).limit(1);
  if (!settings) {
    [settings] = await db.insert(userSettings).values({ userId: p.id }).onConflictDoNothing().returning();
    if (!settings) [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, p.id)).limit(1);
  }
  return { ...p, settings };
});

/** Current session row (any level) for PIN/2FA gating. */
export async function getSessionInfo() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ id: sessions.id, userId: sessions.userId, authLevel: sessions.authLevel, pinVerified: sessions.pinVerified })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

/** True when the user has a PIN set but this session hasn't unlocked with it yet.
 *  Pages use this only to render the PinGate UI; server actions (guard) and API
 *  routes must also refuse to serve data while blocked. */
export const isPinBlocked = (u: SessionUser) => u.pinEnabled && !u.pinVerified;

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
