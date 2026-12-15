-- Consolidates the former hand-written 0008_mutual_funds.sql,
-- 0009_net_worth_snapshots.sql and 0010_auth_security.sql, which were never
-- registered in meta/_journal.json (so `drizzle-kit migrate` skipped them).
-- Statements are idempotent so this also applies cleanly on databases where
-- those files were previously run manually.
CREATE TABLE IF NOT EXISTS "mutual_fund_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"scheme_name" text NOT NULL,
	"fund_house" text,
	"category" text DEFAULT 'Equity' NOT NULL,
	"current_nav" double precision,
	"nav_updated_at" timestamp with time zone,
	"nav_source" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mf_holdings_user_scheme_uq" UNIQUE("user_id","scheme_name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mutual_fund_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"holding_id" uuid NOT NULL,
	"type" text NOT NULL,
	"units" double precision NOT NULL,
	"nav" double precision NOT NULL,
	"trade_date" date NOT NULL,
	"dedupe_hash" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mf_tx_type_chk" CHECK ("mutual_fund_transactions"."type" in ('buy','sell','dividend')),
	CONSTRAINT "mf_tx_units_chk" CHECK ("mutual_fund_transactions"."units" > 0),
	CONSTRAINT "mf_tx_nav_chk" CHECK ("mutual_fund_transactions"."nav" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "net_worth_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"snapshot_date" date NOT NULL,
	"shares_value" double precision,
	"mf_value" double precision,
	"cash_saved" double precision DEFAULT 0 NOT NULL,
	"total" double precision NOT NULL,
	"complete" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "net_worth_user_date_uq" UNIQUE("user_id","snapshot_date")
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "auth_provider" text DEFAULT 'password' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "google_sub" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "pin_hash" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "pin_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "totp_secret_enc" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "totp_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "totp_backup_hashes" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "auth_level" text DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN IF NOT EXISTS "pin_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "mutual_fund_holdings" ADD CONSTRAINT "mutual_fund_holdings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "mutual_fund_transactions" ADD CONSTRAINT "mutual_fund_transactions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "mutual_fund_transactions" ADD CONSTRAINT "mutual_fund_transactions_holding_id_mutual_fund_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."mutual_fund_holdings"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "net_worth_snapshots" ADD CONSTRAINT "net_worth_snapshots_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_holdings_user_idx" ON "mutual_fund_holdings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_user_idx" ON "mutual_fund_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_holding_idx" ON "mutual_fund_transactions" USING btree ("holding_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_dedupe_idx" ON "mutual_fund_transactions" USING btree ("user_id","dedupe_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "net_worth_user_date_idx" ON "net_worth_snapshots" USING btree ("user_id","snapshot_date");--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "profiles" ADD CONSTRAINT "profiles_google_sub_unique" UNIQUE("google_sub"); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
