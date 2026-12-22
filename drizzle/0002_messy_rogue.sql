ALTER TABLE "restaurants" ADD COLUMN "open_hours" text DEFAULT '00:00-24:00' NOT NULL;--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "price_band" integer DEFAULT 2 NOT NULL;