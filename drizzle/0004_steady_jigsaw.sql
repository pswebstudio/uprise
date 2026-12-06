CREATE TABLE "decision_journal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'Personal' NOT NULL,
	"description" text NOT NULL,
	"reasoning" text NOT NULL,
	"expected_outcome" text NOT NULL,
	"possible_risks" text,
	"confidence" integer DEFAULT 70 NOT NULL,
	"decision_date" date NOT NULL,
	"review_date" date,
	"actual_outcome" text,
	"lessons_learned" text,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decision_confidence_chk" CHECK ("decision_journal"."confidence" between 0 and 100),
	CONSTRAINT "decision_status_chk" CHECK ("decision_journal"."status" in ('open','reviewed'))
);
--> statement-breakpoint
CREATE TABLE "dismissed_insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"insight_key" text NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dismissed_insights_user_key_uq" UNIQUE("user_id","insight_key")
);
--> statement-breakpoint
CREATE TABLE "financial_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"emergency_fund" double precision DEFAULT 0 NOT NULL,
	"monthly_debt_payment" double precision DEFAULT 0 NOT NULL,
	"total_debt" double precision DEFAULT 0 NOT NULL,
	"target_savings_rate" integer DEFAULT 20 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "life_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text DEFAULT 'Personal' NOT NULL,
	"event_date" date NOT NULL,
	"details" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"week_end" date NOT NULL,
	"summary" jsonb NOT NULL,
	"saved_insights" text,
	"priorities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_reviews_user_week_uq" UNIQUE("user_id","week_start")
);
--> statement-breakpoint
ALTER TABLE "decision_journal" ADD CONSTRAINT "decision_journal_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dismissed_insights" ADD CONSTRAINT "dismissed_insights_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_profiles" ADD CONSTRAINT "financial_profiles_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "life_events" ADD CONSTRAINT "life_events_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_reviews" ADD CONSTRAINT "weekly_reviews_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "decision_journal_user_date_idx" ON "decision_journal" USING btree ("user_id","decision_date");--> statement-breakpoint
CREATE INDEX "dismissed_insights_user_idx" ON "dismissed_insights" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "life_events_user_date_idx" ON "life_events" USING btree ("user_id","event_date");--> statement-breakpoint
CREATE INDEX "weekly_reviews_user_idx" ON "weekly_reviews" USING btree ("user_id","week_start");