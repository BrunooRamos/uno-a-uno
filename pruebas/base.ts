import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { readdirSync, readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach } from "vitest";
import { getDb } from "@/db";
import type { Persona } from "@/db/schema";
import { crearPersona, personaPorToken } from "@/lib/personas";
import type { DatosPerfil } from "@/lib/validacion";

/** Un Postgres en memoria con las migraciones de verdad, vacío antes de cada prueba. */
export function conBase(): void {
  let pg: PGlite;
  let server: PGLiteSocketServer;

  beforeAll(async () => {
    pg = await PGlite.create();
    const carpeta = "./supabase/migrations";
    for (const f of readdirSync(carpeta).filter((f) => f.endsWith(".sql")).sort()) await pg.exec(readFileSync(`${carpeta}/${f}`, "utf8"));
    const puerto = 20_000 + Math.floor(Math.random() * 20_000);
    server = new PGLiteSocketServer({ db: pg, port: puerto, host: "127.0.0.1", maxConnections: 10 });
    await server.start();
    process.env.DATABASE_URL = `postgres://postgres:postgres@127.0.0.1:${puerto}/postgres`;
  });
  afterAll(async () => {
    await getDb().$client.end();
    await server?.stop();
    await pg?.close();
  });
  beforeEach(async () => {
    await pg.exec("truncate personas cascade");
  });
}

/** Antes de la semana: todos los horarios están por venir. */
export const ANTES = new Date("2027-01-01T12:00:00-03:00");

let n = 0;
export async function persona(cambios: Partial<DatosPerfil> = {}): Promise<Persona> {
  const { token } = await crearPersona({
    nombre: `Persona ${++n}`, hace: "Hago cosas con software.", sabe: [], busco: ["clientes"], ofrezco: ["producto"],
    dias: ["2027-01-08", "2027-01-09"], linkedin: "", whatsapp: `5989${String(1_000_000 + n)}`, correo: "", contacto: "aceptar", novedades: false, ...cambios,
  });
  return (await personaPorToken(token))!;
}
