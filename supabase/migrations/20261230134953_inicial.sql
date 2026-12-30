CREATE TABLE "personas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"nombre" text NOT NULL,
	"hace" text NOT NULL,
	"busco" text[] NOT NULL,
	"ofrezco" text[] NOT NULL,
	"dias" text[] NOT NULL,
	"linkedin" text DEFAULT '' NOT NULL,
	"whatsapp" text NOT NULL,
	"contacto" text NOT NULL,
	"novedades" boolean DEFAULT false NOT NULL,
	"novedades_desde" timestamp with time zone,
	"creada" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personas_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "personas_whatsapp_unico" UNIQUE("whatsapp")
);
--> statement-breakpoint
ALTER TABLE "personas" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reuniones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"de_id" uuid NOT NULL,
	"para_id" uuid NOT NULL,
	"dia" text NOT NULL,
	"hora" text NOT NULL,
	"lugar" text NOT NULL,
	"nota" text DEFAULT '' NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"creada" timestamp with time zone DEFAULT now() NOT NULL,
	"respondida" timestamp with time zone,
	CONSTRAINT "reuniones_no_consigo" CHECK ("reuniones"."de_id" <> "reuniones"."para_id")
);
--> statement-breakpoint
ALTER TABLE "reuniones" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reuniones" ADD CONSTRAINT "reuniones_de_id_personas_id_fk" FOREIGN KEY ("de_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reuniones" ADD CONSTRAINT "reuniones_para_id_personas_id_fk" FOREIGN KEY ("para_id") REFERENCES "public"."personas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reuniones_de" ON "reuniones" USING btree ("de_id");--> statement-breakpoint
CREATE INDEX "reuniones_para" ON "reuniones" USING btree ("para_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reuniones_par_abierta" ON "reuniones" USING btree (least("de_id", "para_id"),greatest("de_id", "para_id")) WHERE "reuniones"."estado" in ('pendiente', 'aceptada');