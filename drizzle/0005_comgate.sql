ALTER TYPE "public"."payment_provider" ADD VALUE 'COMGATE';--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "renewal_period_end" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "renewal_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "last_renewal_attempt_at" timestamp with time zone;
