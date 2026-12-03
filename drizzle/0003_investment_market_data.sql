ALTER TABLE "share_holdings"
  ADD COLUMN "market_price_updated_at" timestamp with time zone,
  ADD COLUMN "market_price_source" text;

CREATE TABLE "market_quotes" (
  "symbol" text PRIMARY KEY NOT NULL,
  "current_price" double precision NOT NULL,
  "provider" text NOT NULL,
  "fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "market_quotes_price_chk" CHECK ("current_price" > 0)
);
