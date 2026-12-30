import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { personas, reuniones } from "@/db/schema";
import { devolverPermisos } from "./agendas";
import { BORRADO, inicio } from "./evento";
import { borrarCalendario } from "./invitaciones";

/**
 * Cumple lo que promete la página de privacidad: desde `BORRADO` no queda ningún dato. Antes de esa fecha no hace nada.
 * Corre todos los días (vercel.json). Así también se va lo que alguien cargue después, y si Google falla se reintenta.
 */
export async function borrarTodo(ahora = new Date()): Promise<"todavía no" | "borrado"> {
  if (ahora < inicio(BORRADO, "00:00")) return "todavía no";
  const db = getDb();
  const citas = await db.select().from(reuniones).where(eq(reuniones.estado, "aceptada"));
  const google = await borrarCalendario(citas.filter((r) => r.invitadas.length > 0)).then(() => null, (e: Error) => e);
  await devolverPermisos();
  // Las reuniones, las sesiones y las agendas se van con cada persona.
  await db.delete(personas);
  if (google) throw google;
  return "borrado";
}
