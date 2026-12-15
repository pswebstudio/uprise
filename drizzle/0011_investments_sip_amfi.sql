-- Additive migration: AMFI NAV sync, recurring SIPs, and transaction source tracking
-- Rollback:
--   DROP TABLE IF EXISTS "sip_executions";
--   DROP TABLE IF EXISTS "recurring_sips";
--   DROP TABLE IF EXISTS "amfi_nav_cache";
--   ALTER TABLE "mutual_fund_transactions" DROP COLUMN IF EXISTS "source", DROP COLUMN IF EXISTS "is_estimated";
--   ALTER TABLE "mutual_fund_holdings" DROP COLUMN IF EXISTS "scheme_code", DROP COLUMN IF EXISTS "isin", DROP COLUMN IF EXISTS "folio";

ALTER TABLE "mutual_fund_holdings" ADD COLUMN IF NOT EXISTS "scheme_code" text;
ALTER TABLE "mutual_fund_holdings" ADD COLUMN IF NOT EXISTS "isin" text;
ALTER TABLE "mutual_fund_holdings" ADD COLUMN IF NOT EXISTS "folio" text;

ALTER TABLE "mutual_fund_transactions" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'manual';
ALTER TABLE "mutual_fund_transactions" ADD COLUMN IF NOT EXISTS "is_estimated" boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "recurring_sips" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE,
  "holding_id" uuid NOT NULL REFERENCES "mutual_fund_holdings"("id") ON DELETE CASCADE,
  "sip_amount" double precision NOT NULL,
  "sip_day_of_month" integer NOT NULL,
  "start_date" date NOT NULL,
  "is_active" boolean NOT NULL DEFAULT true,
  "require_confirmation" boolean NOT NULL DEFAULT true,
  "last_processed_date" date,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "sip_executions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "sip_id" uuid NOT NULL REFERENCES "recurring_sips"("id") ON DELETE CASCADE,
  "month_key" text NOT NULL,
  "executed_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "uq_sip_month" UNIQUE ("sip_id", "month_key")
);

CREATE TABLE IF NOT EXISTS "amfi_nav_cache" (
  "scheme_code" text PRIMARY KEY,
  "isin_payout" text,
  "isin_reinvest" text,
  "scheme_name" text NOT NULL,
  "nav" double precision NOT NULL,
  "nav_date" text NOT NULL,
  "category" text NOT NULL DEFAULT 'Other',
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
