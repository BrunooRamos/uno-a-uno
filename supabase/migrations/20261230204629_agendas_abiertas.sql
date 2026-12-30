CREATE TABLE "agendas" (
	"persona_id" uuid PRIMARY KEY NOT NULL,
	"desde" text NOT NULL,
	"hasta" text NOT NULL,
	"permiso" text,
	"cortada" boolean DEFAULT false NOT NULL,
	"creada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agendas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reuniones" ADD COLUMN "directa" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agendas" ADD CONSTRAINT "agendas_persona_id_personas_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Igual que las otras tablas: sin permisos para la API pública de Supabase.
do $$
declare rol text;
begin
  foreach rol in array array['anon', 'authenticated'] loop
    if exists (select from pg_roles where rolname = rol) then
      execute format('revoke all on public.agendas from %I', rol);
    end if;
  end loop;
end $$;
