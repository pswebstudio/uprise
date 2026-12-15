"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { profiles, userSettings } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { isValidTz } from "@/lib/dates";
import { clearUserData, seedSampleData } from "@/lib/seed";
import { bool, int, oneOf, optStr, timeStr, str } from "@/lib/validators";

const patch = (userId: string, values: Partial<typeof userSettings.$inferInsert>) =>
  db.update(userSettings).set({ ...values, updatedAt: new Date() }).where(eq(userSettings.userId, userId));

export async function setTheme(theme: "dark" | "light") {
  // Validate + set the cookie inside guard: outside it, a bad value threw a raw
  // ZodError to the caller and the cookie was set even for unauthenticated calls.
  return guard(async (u) => {
    const t = oneOf(["dark", "light"] as const).parse(theme);
    await patch(u.id, { theme: t });
    (await cookies()).set("hp_theme", t, { path: "/", maxAge: 31536000 });
  });
}

export async function savePreferences(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ weekStart: int(0, 6), theme: oneOf(["dark", "light"] as const), focusTargetMinutes: int(10, 480, "Focus target") }).parse(input);
    await patch(u.id, d);
    (await cookies()).set("hp_theme", d.theme, { path: "/", maxAge: 31536000 });
  });
}

export async function saveNotificationSettings(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({ notifyDaily: bool, notifyHabits: bool, notifyGoals: bool, notifyRoutine: bool, notifyWeekly: bool, notifyMissed: bool, browserNotifications: bool, dailyReminderTime: timeStr })
      .parse(input);
    await patch(u.id, d);
  });
}

export async function savePrivacy(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ aiUsesData: bool, aiIncludesJournal: bool }).parse(input);
    await patch(u.id, { aiUsesData: d.aiUsesData, aiIncludesJournal: d.aiUsesData && d.aiIncludesJournal });
  });
}

export async function saveScoreWeights(input: unknown) {
  return guard(async (u) => {
    const w = int(0, 100, "Weight");
    const d = z.object({ habits: w, routine: w, focus: w, reflection: w, badHabits: w }).parse(input);
    if (Object.values(d).every((v) => v === 0)) fail("At least one component needs a weight above 0.");
    await patch(u.id, { scoreWeights: d });
  });
}

export async function updateProfile(input: unknown) {
  return guard(async (u) => {
    const d = z
      .object({
        fullName: str(80, "Name"),
        timezone: z.string().refine(isValidTz, "Choose a valid timezone"),
        avatarUrl: optStr(450000),
      })
      .parse(input);
    if (d.avatarUrl && !/^data:image\/(png|jpe?g|webp);base64,/.test(d.avatarUrl)) fail("Profile image must be a PNG, JPEG or WebP image.");
    await db.update(profiles).set({ fullName: d.fullName, timezone: d.timezone, avatarUrl: d.avatarUrl, updatedAt: new Date() }).where(eq(profiles.id, u.id));
  });
}

export async function changePassword(input: unknown) {
  return guard(async (u) => {
    const d = z.object({ current: z.string().min(1, "Enter your current password"), next: z.string().min(8, "New password must be at least 8 characters").max(200) }).parse(input);
    const [p] = await db.select().from(profiles).where(eq(profiles.id, u.id)).limit(1);
    if (!p || !(await verifyPassword(d.current, p.passwordHash))) fail("Current password is incorrect.");
    await db.update(profiles).set({ passwordHash: await hashPassword(d.next), updatedAt: new Date() }).where(eq(profiles.id, u.id));
  });
}

export async function loadSampleData() {
  return guard(async (u) => {
    await clearUserData(u.id);
    await seedSampleData(u.id, u.timezone);
  });
}

export async function clearData(input: unknown) {
  return guard(async (u) => {
    z.object({ confirm: z.literal("CLEAR", { error: 'Type "CLEAR" to confirm' }) }).parse(input);
    await clearUserData(u.id);
  });
}

export async function deleteAccount(input: unknown) {
  return guard(async (u) => {
    const d = z.object({
      password: z.string().optional().default(""),
      confirm: z.string().optional().default(""),
    }).parse(input);
    const [p] = await db.select().from(profiles).where(eq(profiles.id, u.id)).limit(1);
    if (!p) fail("Account not found.");
    // Google-only accounts have no usable password — confirm by typing DELETE instead.
    const byPassword = d.password.length > 0 && (await verifyPassword(d.password, p.passwordHash));
    const byConfirm = d.confirm.trim().toUpperCase() === "DELETE";
    if (!byPassword && !(p.authProvider === "google" && byConfirm)) {
      fail(p.authProvider === "google" ? 'Type "DELETE" to confirm deletion.' : "Incorrect password.");
    }
    await db.delete(profiles).where(eq(profiles.id, u.id));
    await destroySession();
  });
}
