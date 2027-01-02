import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { personas, reuniones, type Persona, type Reunion } from "@/db/schema";
import { DURACION_MIN, inicio } from "./evento";
import { confirmadas, type Cita } from "./reuniones";

/**
 * Las reuniones confirmadas le llegan por Google Calendar a quien dejó su mail.
 * Salen del calendario «Uno a uno» de la cuenta que se conectó con `pnpm conectar-calendario`.
 * Si faltan las variables no se manda nada. Si Google falla, la reunión queda igual y se puede agregar a mano.
 */
type Cuenta = { cliente: string; secreto: string; permiso: string; calendario: string };

export function cuenta(): Cuenta | null {
  const { GOOGLE_CLIENT_ID: cliente, GOOGLE_CLIENT_SECRET: secreto, GOOGLE_REFRESH_TOKEN: permiso, GOOGLE_CALENDAR_ID: calendario } = process.env;
  return cliente && secreto && permiso && calendario ? { cliente, secreto, permiso, calendario } : null;
}
export const invitacionesActivas = () => cuenta() !== null;

/** Cuánto puede hacer esperar Google a quien tocó el botón, sumando todos los pedidos. */
export const PACIENCIA_MS = 7_000;

let acceso: { token: string; vence: number } | undefined;

export async function token(c: Cuenta, signal: AbortSignal): Promise<string> {
  if (acceso && acceso.vence > Date.now()) return acceso.token;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: c.cliente, client_secret: c.secreto, refresh_token: c.permiso, grant_type: "refresh_token" }),
    signal,
  });
  if (!r.ok) throw new Error(`no renovó el permiso (${r.status}). Hay que correr de nuevo pnpm conectar-calendario`);
  const d = (await r.json()) as { access_token: string; expires_in: number };
  acceso = { token: d.access_token, vence: Date.now() + (d.expires_in - 60) * 1000 };
  return d.access_token;
}

type Avisa = "all" | "none";
type Invitada = { email: string; responseStatus?: string };

async function pedir(c: Cuenta, signal: AbortSignal, method: "GET" | "POST" | "PUT" | "DELETE", ruta: string, cuerpo?: object, avisa: Avisa = "all") {
  const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.calendario)}/events${ruta}`;
  return fetch(method === "GET" ? url : `${url}?sendUpdates=${avisa}`, {
    method,
    headers: { Authorization: `Bearer ${await token(c, signal)}`, ...(cuerpo && { "Content-Type": "application/json" }) },
    body: cuerpo && JSON.stringify(cuerpo),
    signal,
  });
}

/** El id del evento sale del de la reunión: repetir el pedido no la duplica, y para borrarla no hay que guardar nada. */
const idEvento = (reunionId: string) => reunionId.replaceAll("-", "");

/** Google muestra la descripción como HTML, y la nota la escribe cualquiera. */
export const plano = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function evento(r: Reunion, de: Persona, para: Persona, invitadas: Invitada[], sitio: string) {
  const desde = inicio(r.dia, r.hora);
  const zona = { timeZone: "America/Montevideo" };
  return {
    summary: `Uno a uno: ${de.nombre} y ${para.nombre}`,
    location: r.lugar,
    description: `${r.nota ? `${plano(de.nombre)} escribió: «${plano(r.nota)}»<br><br>` : ""}Para cancelarla o escribirle: ${sitio}/reuniones`,
    start: { dateTime: desde.toISOString(), ...zona },
    end: { dateTime: new Date(desde.getTime() + DURACION_MIN * 60_000).toISOString(), ...zona },
    attendees: invitadas,
    status: "confirmed",
    // Cada persona decide si muestra su contacto: la invitación no puede mostrar el mail de la otra.
    guestsCanSeeOtherGuests: false,
    guestsCanInviteOthers: false,
  };
}

/** Lo de Google nunca frena lo que la persona vino a hacer. */
async function sinFrenar(que: string, fn: (c: Cuenta, signal: AbortSignal) => Promise<void>): Promise<void> {
  const c = cuenta();
  if (!c) return;
  try {
    await fn(c, AbortSignal.timeout(PACIENCIA_MS));
  } catch (e) {
    console.error(`Google Calendar, ${que}: ${(e as Error).message}`);
  }
}

async function borrarEvento(c: Cuenta, signal: AbortSignal, id: string, avisa: Avisa = "all"): Promise<void> {
  const r = await pedir(c, signal, "DELETE", `/${idEvento(id)}`, undefined, avisa);
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`no la borró (${r.status})`);
}

/** Deja la invitación como tiene que estar: la crea, la corrige si cambió un mail, o la saca si nadie dejó el suyo. */
export async function invitar(id: string, sitio: string): Promise<void> {
  await sinFrenar(`reunión ${id}`, async (c, signal) => {
    const db = getDb();
    const [r] = await db.select().from(reuniones).where(and(eq(reuniones.id, id), eq(reuniones.estado, "aceptada")));
    if (!r) return;
    const gente = await db.select().from(personas).where(inArray(personas.id, [r.deId, r.paraId]));
    const [de, para] = [r.deId, r.paraId].map((p) => gente.find((g) => g.id === p));
    if (!de || !para) return;
    const conCorreo = gente.filter((p) => p.correo);
    if (conCorreo.length === 0 && r.invitadas.length === 0) return;

    if (conCorreo.length === 0) await borrarEvento(c, signal, id);
    else {
      const invitadas: Invitada[] = [...new Set(conCorreo.map((p) => p.correo))].map((email) => ({ email }));
      let resp = await pedir(c, signal, "POST", "", { id: idEvento(id), ...evento(r, de, para, invitadas, sitio) });
      if (resp.status === 409) {
        // Ya existía. Se conserva lo que cada persona haya contestado.
        const antes = (await (await pedir(c, signal, "GET", `/${idEvento(id)}`)).json()) as { attendees?: Invitada[] };
        const contesto = new Map(antes.attendees?.map((a) => [a.email.toLowerCase(), a.responseStatus]));
        const conRespuesta = invitadas.map((i) => ({ ...i, responseStatus: contesto.get(i.email) ?? "needsAction" }));
        resp = await pedir(c, signal, "PUT", `/${idEvento(id)}`, evento(r, de, para, conRespuesta, sitio));
      }
      if (!resp.ok) throw new Error(`no la guardó (${resp.status})`);
    }

    const sigue = await db
      .update(reuniones)
      .set({ invitadas: conCorreo.map((p) => p.id) })
      .where(and(eq(reuniones.id, id), eq(reuniones.estado, "aceptada")))
      .returning({ id: reuniones.id });
    // La cancelaron mientras se mandaba.
    if (sigue.length === 0) await borrarEvento(c, signal, id);
  });
}

/** Saca del calendario las reuniones que ya no van. Avisa, salvo de las que ya pasaron. */
export async function desinvitar(citas: Cita[], ahora = new Date()): Promise<void> {
  await Promise.all(
    citas.map((r) => sinFrenar(`reunión ${r.id}`, (c, signal) => borrarEvento(c, signal, r.id, inicio(r.dia, r.hora) > ahora ? "all" : "none"))),
  );
}

/**
 * Vacía y borra el calendario «Uno a uno», sin avisarle a nadie. Si algo falla lo dice, para que se reintente.
 * Los eventos se sacan antes, uno por uno, porque borrar el calendario entero no permite elegir que no avise.
 */
export async function borrarCalendario(citas: Cita[]): Promise<void> {
  const c = cuenta();
  if (!c) return;
  const signal = AbortSignal.timeout(120_000);
  for (let i = 0; i < citas.length; i += 5) await Promise.all(citas.slice(i, i + 5).map((r) => borrarEvento(c, signal, r.id, "none")));
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(c.calendario)}`, {
    method: "DELETE", headers: { Authorization: `Bearer ${await token(c, signal)}` }, signal,
  });
  if (!r.ok && r.status !== 404 && r.status !== 410) throw new Error(`Google Calendar no borró el calendario (${r.status})`);
}

/** Cuando alguien cambia su mail, corrige las invitaciones de lo que todavía no pasó. */
export async function reinvitar(personaId: string, sitio: string, ahora = new Date()): Promise<void> {
  if (!cuenta()) return;
  const suyas = await confirmadas(personaId);
  await Promise.all(suyas.filter((r) => inicio(r.dia, r.hora) > ahora).map((r) => invitar(r.id, sitio)));
}
