import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { agendas, personas, reuniones, sesiones, type Persona } from "@/db/schema";
import { coincidencia, type Coincidencia } from "./coincidencias";
import { conexiones, type Conexiones, type Presentador } from "./conocidos";
import { EVENTO_PRINCIPAL, TEMAS } from "./evento";
import type { DatosPerfil } from "./validacion";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const nuevoToken = () => randomBytes(24).toString("base64url");

export async function personaPorToken(token: string): Promise<Persona | null> {
  const hash = hashToken(token);
  const [p] = await getDb().select().from(personas).where(eq(personas.tokenHash, hash));
  if (p) return p;
  const [s] = await getDb().select({ p: personas }).from(sesiones).innerJoin(personas, eq(personas.id, sesiones.personaId))
    .where(and(eq(sesiones.tokenHash, hash), sql`${sesiones.creada} > now() - make_interval(days => ${DIAS_SESION})`));
  return s?.p ?? null;
}

export const DIAS_SESION = 60;

export async function crearSesion(personaId: string): Promise<string> {
  const token = nuevoToken();
  await getDb().insert(sesiones).values({ tokenHash: hashToken(token), personaId });
  return token;
}
export async function borrarSesion(token: string): Promise<void> {
  await getDb().delete(sesiones).where(eq(sesiones.tokenHash, hashToken(token)));
}

export async function personaPorGoogle(sub: string): Promise<Persona | null> {
  const [p] = await getDb().select().from(personas).where(eq(personas.google, sub));
  return p ?? null;
}
/** Cómo empieza el id de cada persona. Va en su link para compartir, que así entra en un mensaje. */
export const corto = (id: string) => id.slice(0, 8);
export async function personaPorCorto(inicio: string): Promise<string | null> {
  if (!/^[0-9a-f]{8}$/.test(inicio)) return null;
  const [p] = await getDb().select({ id: personas.id }).from(personas).where(sql`${personas.id}::text like ${`${inicio}%`}`).limit(1);
  return p?.id ?? null;
}
export async function ponerCorreo(id: string, correo: string): Promise<void> {
  await getDb().update(personas).set({ correo }).where(eq(personas.id, id));
}
export async function vincularGoogle(id: string, sub: string): Promise<void> {
  await getDb().update(personas).set({ google: sub }).where(eq(personas.id, id));
}

/** Drizzle envuelve el error de Postgres en `cause`. */
export function violaUnico(e: unknown, restriccion: string): boolean {
  const pg = ((e as { cause?: unknown })?.cause ?? e) as { code?: string; constraint?: string };
  return pg?.code === "23505" && pg.constraint === restriccion;
}

export class WhatsappRepetido extends Error {}
export class GoogleRepetido extends Error {}

async function conWhatsappUnico<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (violaUnico(e, "personas_whatsapp_unico")) throw new WhatsappRepetido();
    if (violaUnico(e, "personas_google_unico")) throw new GoogleRepetido();
    throw e;
  }
}

/** Devuelve el token del link privado. Es la única vez que existe en claro del lado del servidor. */
export async function crearPersona(datos: DatosPerfil, google: string | null = null): Promise<{ id: string; token: string }> {
  const token = nuevoToken();
  return conWhatsappUnico(async () => {
    const [p] = await getDb()
      .insert(personas)
      .values({ ...datos, google, novedadesDesde: datos.novedades ? new Date() : null, tokenHash: hashToken(token) })
      .returning({ id: personas.id });
    return { id: p.id, token };
  });
}

export async function actualizarPersona(id: string, datos: DatosPerfil & { eventos?: string[] }): Promise<void> {
  await conWhatsappUnico(() =>
    getDb()
      .update(personas)
      .set({
        ...datos,
        // Guarda cuándo dio el permiso, y lo borra si lo saca.
        novedadesDesde: datos.novedades ? sql`coalesce(${personas.novedadesDesde}, now())` : null,
        actualizada: new Date(),
      })
      .where(eq(personas.id, id)),
  );
}

/** Marca o desmarca un evento. Quien piensa ir a algo ese día, ese día está: se suma a sus días. */
export async function marcarEvento(id: string, evento: { id: string; dia: string }, va: boolean): Promise<void> {
  const sin = sql`array_remove(${personas.eventos}, ${evento.id})`;
  await getDb()
    .update(personas)
    .set(
      va
        ? {
            eventos: sql`array_append(${sin}, ${evento.id})`,
            dias: sql`(select array_agg(d order by d) from unnest(array_append(array_remove(${personas.dias}, ${evento.dia}), ${evento.dia})) d)`,
          }
        : { eventos: sin },
    )
    .where(eq(personas.id, id));
}

/** Cuando un evento pasa a tener otro id en la agenda, lo cambia en quienes lo marcaron. */
export async function cambiarEventos(cambios: [viejo: string, nuevo: string][]): Promise<void> {
  if (cambios.length === 0) return;
  const nuevos = sql`${JSON.stringify(Object.fromEntries(cambios))}::jsonb`;
  await getDb().update(personas)
    .set({ eventos: sql`(select array_agg(distinct coalesce(${nuevos} ->> e, e)) from unnest(${personas.eventos}) e)` })
    .where(sql`${personas.eventos} && array(select jsonb_object_keys(${nuevos}))`);
}

export async function borrarPersona(id: string): Promise<void> {
  await getDb().delete(personas).where(eq(personas.id, id));
}

/** Lo que ve otro miembro. No incluye el WhatsApp: eso pasa por `contactoVisible`. */
export type PersonaPublica = Pick<
  Persona,
  "id" | "nombre" | "hace" | "sabe" | "busco" | "ofrezco" | "dias" | "eventos" | "linkedin"
> & {
  coincide: Coincidencia;
  /** Eventos a los que piensan ir las dos personas, sin contar el principal. */
  comunes: string[];
  /** Se le puede reservar sin esperar a que conteste. */
  abierta: boolean;
  /** Marqué que nos conocemos. */
  conozco: boolean;
  /** Nombres de quienes nos pueden presentar. Vacío si ya la conozco. */
  presentan: string[];
};

const suAgenda = { p: personas, abierta: sql<boolean>`coalesce(not ${agendas.cortada}, false)` };

const publica = (yo: Persona, p: Persona, abierta: boolean, red: Conexiones): PersonaPublica => ({
  id: p.id,
  nombre: p.nombre,
  hace: p.hace,
  sabe: p.sabe,
  busco: p.busco,
  ofrezco: p.ofrezco,
  dias: p.dias,
  eventos: p.eventos,
  linkedin: p.linkedin,
  coincide: coincidencia(yo, p),
  comunes: p.eventos.filter((e) => e !== EVENTO_PRINCIPAL && yo.eventos.includes(e)),
  abierta,
  conozco: red.conozco.has(p.id),
  presentan: (red.presentan.get(p.id) ?? []).map((z) => z.nombre),
});

/** Cuánta gente hay de cada lado de cada tema. Es lo único que se ve sin entrar. */
export async function conteo(): Promise<{ total: number; temas: Record<string, { ofrecen: number; buscan: number }> }> {
  const filas = await getDb().select({ busco: personas.busco, ofrezco: personas.ofrezco }).from(personas);
  const temas: Record<string, { ofrecen: number; buscan: number }> = {};
  for (const t of TEMAS) {
    temas[t.id] = {
      ofrecen: filas.filter((f) => f.ofrezco.includes(t.id)).length,
      buscan: filas.filter((f) => f.busco.includes(t.id)).length,
    };
  }
  return { total: filas.length, temas };
}

/** Primero lo que se sirven. Coincidir en un evento desempata, pero no alcanza solo. */
export async function directorio(yo: Persona): Promise<PersonaPublica[]> {
  const [filas, red] = await Promise.all([
    getDb().select(suAgenda).from(personas).leftJoin(agendas, eq(agendas.personaId, personas.id)).where(ne(personas.id, yo.id)).orderBy(desc(personas.creada)),
    conexiones(yo.id),
  ]);
  return filas.map(({ p, abierta }) => publica(yo, p, abierta, red)).sort((a, b) => b.coincide.puntos - a.coincide.puntos || b.comunes.length - a.comunes.length);
}

export async function verPersona(
  yo: Persona,
  id: string,
): Promise<{ persona: PersonaPublica; whatsapp: string | null; presentan: Presentador[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = getDb();
  const [[fila], red] = await Promise.all([
    db.select(suAgenda).from(personas).leftJoin(agendas, eq(agendas.personaId, personas.id)).where(eq(personas.id, id)),
    conexiones(yo.id, id),
  ]);
  if (!fila) return null;
  const { p, abierta } = fila;
  const vista = { persona: publica(yo, p, abierta, red), presentan: red.presentan.get(p.id) ?? [] };
  if (p.contacto === "directo" || p.id === yo.id) return { ...vista, whatsapp: p.whatsapp };

  const [confirmada] = await db
    .select({ id: reuniones.id })
    .from(reuniones)
    .where(
      and(
        eq(reuniones.estado, "aceptada"),
        or(
          and(eq(reuniones.deId, yo.id), eq(reuniones.paraId, p.id)),
          and(eq(reuniones.deId, p.id), eq(reuniones.paraId, yo.id)),
        ),
      ),
    )
    .limit(1);
  return { ...vista, whatsapp: confirmada ? p.whatsapp : null };
}
