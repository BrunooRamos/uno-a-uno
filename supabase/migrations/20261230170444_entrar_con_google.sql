CREATE TABLE "sesiones" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"persona_id" uuid NOT NULL,
	"creada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sesiones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "personas" ADD COLUMN "google" text;--> statement-breakpoint
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sesiones_persona" ON "sesiones" USING btree ("persona_id");--> statement-breakpoint
ALTER TABLE "personas" ADD CONSTRAINT "personas_google_unico" UNIQUE("google");--> statement-breakpoint
-- Igual que las otras tablas: sin permisos para la API pública de Supabase.
do $$
declare rol text;
begin
  foreach rol in array array['anon', 'authenticated'] loop
    if exists (select from pg_roles where rolname = rol) then
      execute format('revoke all on public.sesiones from %I', rol);
    end if;
  end loop;
end $$;
