import "server-only";
import { eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { agendas, type Agenda, type Persona } from "@/db/schema";
import { DIAS, DURACION_MIN, HORAS, inicio, type Horario } from "./evento";
import { devolverPermiso, ocupadoEnGoogle, PermisoCortado, type Rato } from "./google";
import { horariosTomados, NoSePuede, proponer } from "./reuniones";
import type { DatosPropuesta } from "./validacion";
import { primerNombre } from "./whatsapp";

/** Las agendas abiertas: quien la abre deja que le reserven 15 minutos en sus horarios libres, sin preguntarle. */

export async function agendaDe(personaId: string): Promise<Agenda | null> {
  const [a] = await getDb().select().from(agendas).where(eq(agendas.personaId, personaId));
  return a ?? null;
}

/** Sin `permiso` no mira ningún calendario: valen solo las reuniones de acá. */
export async function abrirAgenda(personaId: string, horario: Horario, permiso: string | null): Promise<void> {
  const antes = await agendaDe(personaId);
  const datos = { ...horario, permiso, cortada: false };
  await getDb().insert(agendas).values({ personaId, ...datos }).onConflictDoUpdate({ target: agendas.personaId, set: datos });
  // Con un permiso nuevo el anterior no se devuelve: Google los corta todos juntos.
  if (antes?.permiso && !permiso) await devolverPermiso(antes.permiso);
}

export async function cambiarHorario(personaId: string, { desde, hasta }: Horario): Promise<void> {
  await getDb().update(agendas).set({ desde, hasta }).where(eq(agendas.personaId, personaId));
}

export async function cerrarAgenda(personaId: string): Promise<void> {
  const [a] = await getDb().delete(agendas).where(eq(agendas.personaId, personaId)).returning({ permiso: agendas.permiso });
  if (a?.permiso) await devolverPermiso(a.permiso);
}

/** Para cuando se borra todo (ver limpieza.ts). */
export async function devolverPermisos(): Promise<void> {
  const todos = await getDb().select({ permiso: agendas.permiso }).from(agendas).where(isNotNull(agendas.permiso));
  for (let i = 0; i < todos.length; i += 10) await Promise.all(todos.slice(i, i + 10).map((a) => devolverPermiso(a.permiso!)));
}

export type Dia = { id: string; nombre: string; numero: number; horas: string[] };

/** Los días que quedan con algún horario libre, y cuáles. */
export function horariosLibres(dias: string[], { desde, hasta }: Horario, tomados: string[], ocupados: Rato[], ahora = new Date()): Dia[] {
  const no = new Set(tomados);
  const libre = (dia: string, hora: string) => {
    const [a, b] = [inicio(dia, hora), new Date(inicio(dia, hora).getTime() + DURACION_MIN * 60_000)];
    return a > ahora && hora >= desde && hora < hasta && !no.has(`${dia} ${hora}`) && !ocupados.some((o) => o.desde < b && o.hasta > a);
  };
  return DIAS.filter((d) => dias.includes(d.id))
    .map((d) => ({ id: d.id, nombre: d.nombre, numero: d.numero, horas: HORAS.filter((h) => libre(d.id, h)) }))
    .filter((d) => d.horas.length > 0);
}

/** Cuándo está ocupada según Google. `null` si no se pudo saber. */
async function ocupada(a: Agenda, fresco: boolean): Promise<Rato[] | null> {
  if (!a.permiso) return [];
  try {
    return await ocupadoEnGoogle(a.permiso, fresco);
  } catch (e) {
    if (e instanceof PermisoCortado) await getDb().update(agendas).set({ cortada: true, permiso: null }).where(eq(agendas.personaId, a.personaId));
    console.error("No se pudo ver una agenda:", (e as Error).message);
    return null;
  }
}

/** Los horarios libres de una agenda abierta, para mostrárselos a su dueña. */
export async function misLibres(yo: Persona, agenda: Agenda, ahora = new Date()): Promise<Dia[] | null> {
  const [tomados, ratos] = await Promise.all([horariosTomados(yo.id, yo.id), ocupada(agenda, false)]);
  return ratos && horariosLibres(yo.dias, agenda, tomados, ratos, ahora);
}

type Quien = Pick<Persona, "id" | "dias">;

/**
 * Los horarios que les quedan libres a las dos personas. `directa` dice si se reserva o si hay que proponer y esperar.
 * Si Google no contesta por la agenda de la otra, se propone: así nadie le pisa nada.
 */
export async function libresEntre(yo: Quien, otra: Quien, ahora = new Date(), fresco = false): Promise<{ directa: boolean; dias: Dia[] }> {
  const [mia, suya, tomados] = await Promise.all([agendaDe(yo.id), agendaDe(otra.id), horariosTomados(yo.id, otra.id)]);
  const [misRatos, susRatos] = await Promise.all([mia && ocupada(mia, fresco), suya && !suya.cortada ? ocupada(suya, fresco) : null]);
  const directa = suya !== null && susRatos !== null;
  const dias = yo.dias.filter((d) => otra.dias.includes(d));
  return { directa, dias: horariosLibres(dias, directa ? suya : { desde: HORAS[0], hasta: "24:00" }, tomados, [...(misRatos ?? []), ...(susRatos ?? [])], ahora) };
}

/** Reserva en la agenda abierta de otra persona. Queda confirmada en el momento. */
export async function reservar(yo: Persona, otra: Pick<Persona, "id" | "dias" | "nombre">, d: DatosPropuesta, ahora = new Date()): Promise<string> {
  const nombre = primerNombre(otra.nombre);
  if (!d.nota) throw new NoSePuede(`Contale a ${nombre} para qué.`);
  const { directa, dias } = await libresEntre(yo, otra, ahora, true);
  if (!directa) throw new NoSePuede(`Ahora no podemos ver la agenda de ${nombre}. Proponele la reunión y la confirma.`);
  if (!dias.some((x) => x.id === d.dia && x.horas.includes(d.hora))) throw new NoSePuede("Ese horario ya no está libre. Elegí otro.");
  return proponer(yo.id, d, ahora, true);
}
