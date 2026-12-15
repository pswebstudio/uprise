-- Additive migration: add plan_tier and pro_expires_at to profiles
-- Existing users default to 'free'.
-- Rollback: ALTER TABLE "profiles" DROP COLUMN IF EXISTS "plan_tier", DROP COLUMN IF EXISTS "pro_expires_at";

ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "plan_tier" text NOT NULL DEFAULT 'free';
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "pro_expires_at" timestamp with time zone;
