CREATE TABLE "market_quotes" (
	"symbol" text PRIMARY KEY NOT NULL,
	"current_price" double precision NOT NULL,
	"provider" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_quotes_price_chk" CHECK ("market_quotes"."current_price" > 0)
);
--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "market_price_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "share_holdings" ADD COLUMN "market_price_source" text;