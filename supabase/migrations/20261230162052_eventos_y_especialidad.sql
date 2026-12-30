ALTER TABLE "personas" ADD COLUMN "sabe" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "personas" ADD COLUMN "eventos" text[] DEFAULT '{}' NOT NULL;