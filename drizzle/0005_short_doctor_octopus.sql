CREATE TABLE "cash_flow_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category" text NOT NULL,
	"monthly_limit" double precision NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cash_flow_budgets_user_cat_uq" UNIQUE("user_id","category"),
	CONSTRAINT "cash_flow_budget_limit_chk" CHECK ("cash_flow_budgets"."monthly_limit" > 0)
);
--> statement-breakpoint
ALTER TABLE "cash_flow_budgets" ADD CONSTRAINT "cash_flow_budgets_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cash_flow_budgets_user_idx" ON "cash_flow_budgets" USING btree ("user_id");