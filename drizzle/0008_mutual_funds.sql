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
ALTER TABLE "mutual_fund_holdings" ADD CONSTRAINT "mutual_fund_holdings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_holdings_user_idx" ON "mutual_fund_holdings" USING btree ("user_id");--> statement-breakpoint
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
	CONSTRAINT "mf_tx_type_chk" CHECK ("type" in ('buy','sell','dividend')),
	CONSTRAINT "mf_tx_units_chk" CHECK ("units" > 0),
	CONSTRAINT "mf_tx_nav_chk" CHECK ("nav" >= 0)
);
--> statement-breakpoint
ALTER TABLE "mutual_fund_transactions" ADD CONSTRAINT "mutual_fund_transactions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mutual_fund_transactions" ADD CONSTRAINT "mutual_fund_transactions_holding_id_mutual_fund_holdings_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."mutual_fund_holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_user_idx" ON "mutual_fund_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_holding_idx" ON "mutual_fund_transactions" USING btree ("holding_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "mf_tx_dedupe_idx" ON "mutual_fund_transactions" USING btree ("user_id","dedupe_hash");
