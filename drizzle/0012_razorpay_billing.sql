-- Additive migration: Razorpay subscription tracking and idempotent webhook events
-- Rollback:
--   DROP TABLE IF EXISTS "razorpay_webhook_events";
--   ALTER TABLE "profiles" DROP COLUMN IF EXISTS "razorpay_customer_id", DROP COLUMN IF EXISTS "razorpay_subscription_id";

ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "razorpay_customer_id" text;
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "razorpay_subscription_id" text;

CREATE TABLE IF NOT EXISTS "razorpay_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "event_id" text NOT NULL UNIQUE,
  "event_type" text NOT NULL,
  "processed_at" timestamp with time zone NOT NULL DEFAULT now()
);
