import "server-only";
import { and, asc, count, countDistinct, eq, inArray, ne, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personas, reuniones, type Persona, type Reunion } from "@/db/schema";
import { inicio, momento } from "./evento";
import { violaUnico } from "./personas";
import type { DatosPropuesta } from "./validacion";

const MAX_PENDIENTES = 20;
/** Con cuántas personas distintas se puede tener una reserva. Las que cancela quien reservó también cuentan (ver `proponer`). */
export const MAX_RESERVAS = 10;

/** Un motivo que se le puede mostrar tal cual a la persona. */
export class NoSePuede extends Error {}

const abierta = inArray(reuniones.estado, ["pendiente", "aceptada"]);
const pasada = (ahora: Date) => sql`${reuniones.dia} || ' ' || ${reuniones.hora} <= ${momento(ahora)}`;
const porVenir = (ahora: Date) => sql`not (${pasada(ahora)})`;
const participa = (id: string) => or(eq(reuniones.deId, id), eq(reuniones.paraId, id));

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

/** Bloquea las dos personas, siempre en el mismo orden, para que dos aceptaciones a la vez no pisen el horario. */
async function bloquear(tx: Tx, a: string, b: string): Promise<Persona[]> {
  return tx.select().from(personas).where(inArray(personas.id, [a, b])).orderBy(asc(personas.id)).for("update");
}

async function ocupada(tx: Tx, personaId: string, dia: string, hora: string): Promise<boolean> {
  const filas = await tx
    .select({ id: reuniones.id })
    .from(reuniones)
    .where(
      and(eq(reuniones.estado, "aceptada"), eq(reuniones.dia, dia), eq(reuniones.hora, hora), participa(personaId)),
    )
    .limit(1);
  return filas.length > 0;
}

/**
 * Whether booking with this person would go over `MAX_RESERVAS`. Booking shows the other person's WhatsApp, so cancelling does not give the place back.
 * Changing the time with the same person does not add up. It is per profile: signing up again restarts it.
 */
export async function atBookingLimit(me: string, other: string, now = new Date(), tx: Pick<Tx, "select"> = getDb()): Promise<boolean> {
  const [{ n }] = await tx
    .select({ n: countDistinct(reuniones.paraId) })
    .from(reuniones)
    .where(and(
      eq(reuniones.deId, me), eq(reuniones.directa, true), ne(reuniones.paraId, other),
      or(and(eq(reuniones.estado, "aceptada"), porVenir(now)), eq(reuniones.canceladaPor, me)),
    ));
  return n >= MAX_RESERVAS;
}

/** Con `directa` queda confirmada: la otra persona tiene la agenda abierta (ver `reservar` en agendas.ts). */
export async function proponer(yoId: string, d: DatosPropuesta, ahora = new Date(), directa = false): Promise<string> {
  if (yoId === d.para) throw new NoSePuede("No podés proponerte una reunión a vos.");
  if (inicio(d.dia, d.hora) <= ahora) throw new NoSePuede("Ese horario ya pasó. Elegí otro.");
  try {
    return await getDb().transaction(async (tx) => {
      const gente = await bloquear(tx, yoId, d.para);
      const otra = gente.find((p) => p.id === d.para);
      if (!otra) throw new NoSePuede("Esa persona ya no está en el directorio.");
      if (!otra.dias.includes(d.dia)) throw new NoSePuede(`${otra.nombre} no está ese día. Elegí otro.`);
      if (await ocupada(tx, yoId, d.dia, d.hora)) throw new NoSePuede("Ya tenés una reunión a esa hora.");
      if (await ocupada(tx, d.para, d.dia, d.hora)) throw new NoSePuede(`${otra.nombre} ya tiene una reunión a esa hora.`);

      // Una propuesta que venció sin respuesta no puede trabar una nueva entre las mismas personas.
      await tx
        .update(reuniones)
        .set({ estado: "cancelada" })
        .where(and(eq(reuniones.estado, "pendiente"), participa(yoId), participa(d.para), pasada(ahora)));

      if (directa) {
        if (await atBookingLimit(yoId, d.para, ahora, tx)) throw new NoSePuede(`Ya reservaste con ${MAX_RESERVAS} personas, contando las que cancelaste. A esta proponésela.`);
      } else {
        const [{ n }] = await tx
          .select({ n: count() })
          .from(reuniones)
          .where(and(eq(reuniones.deId, yoId), porVenir(ahora), eq(reuniones.estado, "pendiente")));
        if (n >= MAX_PENDIENTES) throw new NoSePuede(`Tenés ${MAX_PENDIENTES} propuestas sin respuesta. Cancelá alguna para mandar otra.`);
      }

      const [r] = await tx
        .insert(reuniones)
        .values({ deId: yoId, paraId: d.para, dia: d.dia, hora: d.hora, lugar: d.lugar, nota: d.nota, ...(directa && { directa, estado: "aceptada", respondida: ahora }) })
        .returning({ id: reuniones.id });
      return r.id;
    });
  } catch (e) {
    if (violaUnico(e, "reuniones_par_abierta")) throw new NoSePuede("Ya hay una reunión abierta entre ustedes.");
    throw e;
  }
}

/** Solo responde quien recibió la propuesta, y solo mientras esté pendiente. */
export async function responder(yoId: string, id: string, acepta: boolean, ahora = new Date()): Promise<void> {
  await getDb().transaction(async (tx) => {
    const [previa] = await tx.select().from(reuniones).where(and(eq(reuniones.id, id), eq(reuniones.paraId, yoId)));
    if (!previa) throw new NoSePuede("No encontramos esa propuesta.");
    await bloquear(tx, previa.deId, previa.paraId);

    const [r] = await tx.select().from(reuniones).where(eq(reuniones.id, id)).for("update");
    if (r?.estado !== "pendiente") throw new NoSePuede("Esta propuesta ya no está pendiente.");
    if (acepta) {
      if (inicio(r.dia, r.hora) <= ahora) throw new NoSePuede("Ese horario ya pasó. Proponé uno nuevo.");
      if (await ocupada(tx, yoId, r.dia, r.hora)) throw new NoSePuede("Ya tenés una reunión a esa hora.");
      if (await ocupada(tx, r.deId, r.dia, r.hora)) throw new NoSePuede("La otra persona ya ocupó ese horario.");
    }
    await tx
      .update(reuniones)
      .set({ estado: acepta ? "aceptada" : "rechazada", respondida: ahora, invitadas: [] })
      .where(eq(reuniones.id, id));
  });
}

export type Cita = Pick<Reunion, "id" | "dia" | "hora">;

export async function confirmadas(personaId: string): Promise<Cita[]> {
  return getDb()
    .select({ id: reuniones.id, dia: reuniones.dia, hora: reuniones.hora })
    .from(reuniones)
    .where(and(eq(reuniones.estado, "aceptada"), participa(personaId)));
}

/** Quien propuso puede cancelar siempre; quien recibió, una vez que aceptó. Devuelve la cita si ya estaba confirmada. */
export async function cancelar(yoId: string, id: string): Promise<Cita | null> {
  const [r] = await getDb()
    .update(reuniones)
    .set({
      estado: "cancelada",
      respondida: new Date(),
      canceladaPor: sql`case when ${reuniones.estado} = 'aceptada' then ${yoId}::uuid end`,
    })
    .where(
      and(
        eq(reuniones.id, id),
        or(and(eq(reuniones.deId, yoId), abierta), and(eq(reuniones.paraId, yoId), eq(reuniones.estado, "aceptada"))),
      ),
    )
    .returning({ id: reuniones.id, dia: reuniones.dia, hora: reuniones.hora, canceladaPor: reuniones.canceladaPor });
  if (!r) throw new NoSePuede("Esta reunión ya no está abierta.");
  return r.canceladaPor ? { id: r.id, dia: r.dia, hora: r.hora } : null;
}

export type ReunionVista = Pick<Reunion, "id" | "dia" | "hora" | "lugar" | "nota" | "estado" | "directa"> & {
  mia: boolean;
  /** Estaba confirmada y la canceló la otra persona. */
  meCancelaron: boolean;
  /** A quién le llegó por mail la invitación de calendario o, si está pendiente, el aviso de la propuesta. */
  invitacion: { mia: boolean; suya: boolean };
  otra: { id: string; nombre: string; hace: string; ofrezco: string[]; whatsapp: string | null };
};

export async function misReuniones(yoId: string): Promise<ReunionVista[]> {
  const db = getDb();
  const filas = await db.select().from(reuniones).where(participa(yoId)).orderBy(asc(reuniones.dia), asc(reuniones.hora));
  const otras = [...new Set(filas.map((r) => (r.deId === yoId ? r.paraId : r.deId)))];
  if (otras.length === 0) return [];
  const gente = new Map(
    (await db.select().from(personas).where(inArray(personas.id, otras))).map((p) => [p.id, p] as const),
  );
  return filas.flatMap((r) => {
    const mia = r.deId === yoId;
    const p = gente.get(mia ? r.paraId : r.deId);
    if (!p) return [];
    const veNumero = r.estado === "aceptada" || p.contacto === "directo";
    return [
      {
        id: r.id,
        dia: r.dia,
        hora: r.hora,
        lugar: r.lugar,
        nota: r.nota,
        estado: r.estado,
        directa: r.directa,
        mia,
        meCancelaron: r.canceladaPor === p.id,
        invitacion: { mia: r.invitadas.includes(yoId), suya: r.invitadas.includes(p.id) },
        otra: {
          id: p.id,
          nombre: p.nombre,
          hace: p.hace,
          ofrezco: p.ofrezco,
          whatsapp: veNumero ? p.whatsapp : null,
        },
      },
    ];
  });
}

export async function porResponder(yoId: string, ahora = new Date()): Promise<number> {
  const [{ n }] = await getDb()
    .select({ n: count() })
    .from(reuniones)
    .where(and(eq(reuniones.paraId, yoId), eq(reuniones.estado, "pendiente"), porVenir(ahora)));
  return n;
}

/** Horarios que ya no sirven para una reunión entre estas dos personas. */
export async function horariosTomados(a: string, b: string): Promise<string[]> {
  const filas = await getDb()
    .select({ dia: reuniones.dia, hora: reuniones.hora })
    .from(reuniones)
    .where(and(eq(reuniones.estado, "aceptada"), or(participa(a), participa(b))));
  return [...new Set(filas.map((f) => `${f.dia} ${f.hora}`))];
}
