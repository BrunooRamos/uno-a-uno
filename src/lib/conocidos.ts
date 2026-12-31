import "server-only";
import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { conocidos, personas } from "@/db/schema";

/** Alguien que conoce a las dos partes. `whatsapp` solo si lo muestra a todo el grupo. */
export type Presentador = { id: string; nombre: string; whatsapp: string | null };
export type Conexiones = { conozco: Set<string>; presentan: Map<string, Presentador[]> };

export async function conocer(yo: string, otra: string, si: boolean): Promise<void> {
  if (si) await getDb().execute(sql`insert into ${conocidos} (de_id, a_id) select ${yo}::uuid, id from ${personas} where id = ${otra}::uuid and id <> ${yo}::uuid on conflict do nothing`);
  else await getDb().delete(conocidos).where(and(eq(conocidos.deId, yo), eq(conocidos.aId, otra)));
}

/**
 * A quién conozco y quién me puede presentar al resto. Con quien presenta alcanza que uno de los dos haya marcado al otro,
 * pero a la persona presentada la tiene que haber marcado quien presenta: nadie queda ofrecido sin haberlo dicho.
 */
export async function conexiones(yo: string, para?: string): Promise<Conexiones> {
  const db = getDb();
  const mias = await db.select().from(conocidos).where(or(eq(conocidos.deId, yo), eq(conocidos.aId, yo)));
  const conozco = new Set(mias.filter((k) => k.deId === yo).map((k) => k.aId));
  const presentan: Conexiones["presentan"] = new Map();
  if (mias.length === 0) return { conozco, presentan };
  const filas = await db
    .select({ para: conocidos.aId, id: personas.id, nombre: personas.nombre, whatsapp: personas.whatsapp, contacto: personas.contacto })
    .from(conocidos).innerJoin(personas, eq(personas.id, conocidos.deId))
    .where(and(inArray(conocidos.deId, mias.map((k) => (k.deId === yo ? k.aId : k.deId))), ne(conocidos.aId, yo), para ? eq(conocidos.aId, para) : undefined))
    .orderBy(asc(personas.nombre));
  for (const { para: a, contacto, whatsapp, ...z } of filas) {
    if (!conozco.has(a)) presentan.set(a, [...(presentan.get(a) ?? []), { ...z, whatsapp: contacto === "directo" ? whatsapp : null }]);
  }
  return { conozco, presentan };
}
