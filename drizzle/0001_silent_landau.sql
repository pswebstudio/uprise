CREATE TABLE "share_holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"company_name" text NOT NULL,
	"current_price" double precision,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_holdings_user_symbol_uq" UNIQUE("user_id","symbol")
);
--> statement-breakpoint
CREATE TABLE "share_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"holding_id" uuid NOT NULL,
	"type" text NOT NULL,
	"quantity" double precision NOT NULL,
	"price" double precision NOT NULL,
	"trade_date" date NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "share_tx_type_chk" CHECK ("share_transactions"."type" in ('buy','sell')),
	CONSTRAINT "share_tx_qty_chk" CHECK ("share_transactions"."quantity" > 0),
	CONSTRAINT "share_tx_price_chk" CHECK ("share_transactions"."price" >= 0)
);
--> statement-breakpoint
ALTER TABLE "share_holdings" ADD CONSTRAINT "share_holdings_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD CONSTRAINT "share_transactions_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "share_transactions" ADD CONSTRAINT "share_transactions_holding_id_share_holdings_id_fk" FOREIGN KEY ("holding_id") REFERENCES "public"."share_holdings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "share_holdings_user_idx" ON "share_holdings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "share_tx_user_idx" ON "share_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "share_tx_holding_idx" ON "share_transactions" USING btree ("holding_id");