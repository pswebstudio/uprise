CREATE TABLE "broker_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"broker" text NOT NULL,
	"account_label" text NOT NULL,
	"client_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "broker_accounts_user_label_uq" UNIQUE("user_id","broker","account_label")
);
--> statement-breakpoint
CREATE TABLE "investment_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"goal_type" text DEFAULT 'portfolio_value' NOT NULL,
	"target_amount" double precision NOT NULL,
	"monthly_contribution" double precision DEFAULT 0 NOT NULL,
	"target_date" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inv_goals_target_chk" CHECK ("investment_goals"."target_amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "investment_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"broker_account_id" uuid,
	"broker" text NOT NULL,
	"file_name" text NOT NULL,
	"file_type" text NOT NULL,
	"statement_type" text NOT NULL,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"imported_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investment_watchlist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text NOT NULL,
	"exchange" text DEFAULT 'NSE' NOT NULL,
	"sector" text DEFAULT 'Equity' NOT NULL,
	"current_price" double precision,
	"previous_close" double precision,
	"target_price" double precision,
	"alert_price" double precision,
	"notes" text,
	"last_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inv_watchlist_user_symbol_uq" UNIQUE("user_id","symbol")
);
--> statement-breakpoint
ALTER TABLE "share_transactions" DROP CONSTRAINT "share_tx_type_chk";--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "previous_close" double precision;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "day_change" double precision;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "day_change_pct" double precision;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "sector" text;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "isin" text;--> statement-breakpoint
ALTER TABLE "market_quotes" ADD COLUMN "exchange" text;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "broker_account_id" uuid;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "exchange" text DEFAULT 'NSE' NOT NULL;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "isin" text;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "sector" text DEFAULT 'Equity' NOT NULL;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "previous_close" double precision;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "day_change" double precision;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "day_change_pct" double precision;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "broker_reported_pnl" double precision;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "broker_account_id" uuid;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "brokerage" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "taxes" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "split_ratio" double precision;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "ex_date" date;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "source_ref" text;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD COLUMN "dedupe_hash" text;--> statement-breakpoint
ALTER TABLE "broker_accounts" ADD CONSTRAINT "broker_accounts_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_goals" ADD CONSTRAINT "investment_goals_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_imports" ADD CONSTRAINT "investment_imports_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_imports" ADD CONSTRAINT "investment_imports_broker_account_id_broker_accounts_id_fk" FOREIGN KEY ("broker_account_id") REFERENCES "public"."broker_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "investment_watchlist" ADD CONSTRAINT "investment_watchlist_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "broker_accounts_user_idx" ON "broker_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "inv_goals_user_idx" ON "investment_goals" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "inv_imports_user_idx" ON "investment_imports" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "inv_watchlist_user_idx" ON "investment_watchlist" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "share_holdings" ADD CONSTRAINT "share_holdings_broker_account_id_broker_accounts_id_fk" FOREIGN KEY ("broker_account_id") REFERENCES "public"."broker_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD CONSTRAINT "share_transactions_broker_account_id_broker_accounts_id_fk" FOREIGN KEY ("broker_account_id") REFERENCES "public"."broker_accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "share_tx_dedupe_idx" ON "share_transactions" USING btree ("user_id","dedupe_hash");--> statement-breakpoint
ALTER TABLE "share_transactions" ADD CONSTRAINT "share_tx_type_chk" CHECK ("share_transactions"."type" in ('buy','sell','dividend','bonus','split','rights','merger','demerger','other'));