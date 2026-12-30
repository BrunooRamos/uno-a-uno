ALTER TABLE "personas" ADD COLUMN "correo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "reuniones" ADD COLUMN "invitadas" uuid[] DEFAULT '{}' NOT NULL;