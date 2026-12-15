-- Additive migration: add onboarding_completed_at to profiles
-- Existing users are backfilled to created_at so they never see the onboarding modal.
-- Rollback: ALTER TABLE "profiles" DROP COLUMN IF EXISTS "onboarding_completed_at";

ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "onboarding_completed_at" timestamp with time zone;
UPDATE "profiles" SET "onboarding_completed_at" = "created_at" WHERE "onboarding_completed_at" IS NULL;
