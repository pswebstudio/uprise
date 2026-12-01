CREATE TABLE "cash_flow_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"entry_date" date NOT NULL,
	"type" text NOT NULL,
	"category" text DEFAULT 'General' NOT NULL,
	"amount" double precision NOT NULL,
	"description" text NOT NULL,
	"payment_method" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_flow_type_chk" CHECK ("cash_flow_entries"."type" in ('income','expense')),
	CONSTRAINT "cash_flow_amount_chk" CHECK ("cash_flow_entries"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "cash_flow_entries" ADD CONSTRAINT "cash_flow_entries_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_flow_user_date_idx" ON "cash_flow_entries" USING btree ("user_id","entry_date");