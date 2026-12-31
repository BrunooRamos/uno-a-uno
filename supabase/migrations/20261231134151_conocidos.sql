CREATE TABLE "conocidos" (
	"de_id" uuid NOT NULL,
	"a_id" uuid NOT NULL,
	CONSTRAINT "conocidos_de_id_a_id_pk" PRIMARY KEY("de_id","a_id"),
	CONSTRAINT "conocidos_no_consigo" CHECK ("conocidos"."de_id" <> "conocidos"."a_id")
);
--> statement-breakpoint
ALTER TABLE "conocidos" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "conocidos" ADD CONSTRAINT "conocidos_de_id_personas_id_fk" FOREIGN KEY ("de_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conocidos" ADD CONSTRAINT "conocidos_a_id_personas_id_fk" FOREIGN KEY ("a_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conocidos_a" ON "conocidos" USING btree ("a_id");--> statement-breakpoint
-- Igual que las otras tablas: sin permisos para la API pública de Supabase.
do $$
declare rol text;
begin
  foreach rol in array array['anon', 'authenticated'] loop
    if exists (select from pg_roles where rolname = rol) then
      execute format('revoke all on public.conocidos from %I', rol);
    end if;
  end loop;
end $$;
