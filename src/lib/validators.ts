import { z } from "zod";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const str = (max = 200, label = "This field") =>
  z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} is too long`);

export const optStr = (max = 4000) =>
  z.string().trim().max(max, "Text is too long").nullish().transform((v) => v || null);

export const dateStr = z.string().regex(DATE_RE, "Enter a valid date");

export const optDate = z
  .union([z.literal(""), z.null(), z.undefined(), z.string().regex(DATE_RE, "Enter a valid date")])
  .optional()
  .transform((v) => v || null);

export const timeStr = z.string().regex(TIME_RE, "Enter a valid time");

export const optTime = z
  .union([z.literal(""), z.null(), z.undefined(), z.string().regex(TIME_RE, "Enter a valid time")])
  .optional()
  .transform((v) => v || null);

export const int = (min: number, max: number, label = "Number") =>
  z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);

export const optInt = (min: number, max: number) =>
  z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().int().min(min).max(max)])
    .optional()
    .transform((v) => (v === "" || v === null || v === undefined ? null : Number(v)));

export const id = z.string().uuid("Invalid id");

export const bool = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const oneOf = <T extends readonly [string, ...string[]]>(vals: T, label = "Value") =>
  z.enum(vals, { error: `${label} is not valid` });

export const PRIORITIES = ["low", "medium", "high"] as const;
export const PERIODS = ["morning", "afternoon", "evening", "night", "custom"] as const;
export const HORIZONS = ["short", "medium", "long"] as const;

export const HABIT_CATEGORIES = ["Health", "Fitness", "Mind", "Learning", "Productivity", "Sleep", "Social", "Finance", "General"];
export const GOAL_CATEGORIES = [
  "Career",
  "Business",
  "Financial",
  "Health and fitness",
  "Learning",
  "Personal development",
  "Relationships",
  "Lifestyle",
];
export const EMOTIONS = ["Stressed", "Bored", "Anxious", "Tired", "Lonely", "Frustrated", "Sad", "Overwhelmed", "Happy", "Neutral"];

/** Parse a "1,2,3" string or array of numbers into unique weekdays 0-6. */
export function parseDays(v: unknown): number[] {
  const arr = Array.isArray(v) ? v : String(v ?? "").split(",");
  const days = arr.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return Array.from(new Set(days)).sort();
}
