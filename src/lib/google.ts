import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Evento } from "./agenda";
import { DIAS, inicio, type Horario } from "./evento";
import { codigosDeLuma, porCodigo } from "./luma";

/**
 * Son tres permisos separados:
 * - entrar: nombre y mail;
 * - agenda: a qué horas está ocupada, nunca con qué. Se pide a continuación de entrar, la primera vez, o después en Reuniones.
 *   Es el único que se guarda, cifrado, mientras tenga la agenda abierta;
 * - calendario: leer una vez sus eventos, para marcar los de la agenda. Se pide con su botón, se usa en el momento y se descarta.
 *
 * El de la agenda va en un pedido aparte y no junto con entrar por dos cosas: juntos, Google agrega un casillero sin tildar que
 * es fácil de saltear; y separados, quien no lo da, o se encuentra con una advertencia de Google, ya entró.
 */
const CALENDARIO = "https://www.googleapis.com/auth/calendar.events.owned.readonly";
const OCUPADO = "https://www.googleapis.com/auth/calendar.freebusy";

function credencial(): { id: string; secreto: string } | null {
  const { GOOGLE_ENTRADA_ID: id, GOOGLE_ENTRADA_SECRETO: secreto } = process.env;
  return id && secreto ? { id, secreto } : null;
}
export const entradaConGoogle = () => credencial() !== null;
/** Aparte, porque hasta que Google apruebe el permiso muestra una advertencia y corta en 100 personas. */
export const calendarioConGoogle = () => entradaConGoogle() && process.env.GOOGLE_LEE_CALENDARIO === "si";

/** Pedir el calendario al registrarse. Se apaga si Google empieza a mostrar advertencias o llega a su tope de personas. */
export const agendaAlEntrar = () => entradaConGoogle() && process.env.GOOGLE_AGENDA_AL_ENTRAR !== "no";

export type Para = "entrar" | "calendario" | "agenda";
/** `horario` es el que eligió para su agenda, que espera a que vuelva de Google. */
export type Pedido = { estado: string; verificador: string; para: Para; horario?: Horario };
const PERMISOS: Record<Para, string> = { entrar: "openid email profile", calendario: `openid email ${CALENDARIO}`, agenda: `openid email ${OCUPADO}` };

export function pedirAGoogle(para: Para, vuelta: string, correo = ""): { url: string; pedido: Pedido } {
  const c = credencial();
  if (!c) throw new Error("Faltan GOOGLE_ENTRADA_ID y GOOGLE_ENTRADA_SECRETO.");
  const pedido = { estado: randomBytes(16).toString("base64url"), verificador: randomBytes(32).toString("base64url"), para };
  const q = new URLSearchParams({
    client_id: c.id, redirect_uri: vuelta, response_type: "code", state: pedido.estado,
    // Si ya se sabe el mail alcanza con el permiso solo, y Google muestra «Permitir» o «Cancelar», sin casilleros.
    scope: para === "agenda" && correo ? OCUPADO : PERMISOS[para],
    code_challenge: createHash("sha256").update(pedido.verificador).digest("base64url"), code_challenge_method: "S256",
    ...(para === "entrar" ? { prompt: "select_account" } : correo && { login_hint: correo }),
    // Sin `consent`, Google no vuelve a dar un permiso que se pueda guardar.
    ...(para === "agenda" && { access_type: "offline", prompt: "consent" }),
  });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}`, pedido };
}

/** `permiso` es el de la agenda, cifrado, si lo dio antes de terminar de cargar sus datos. */
export type Cuenta = { sub: string; correo: string; nombre: string; permiso?: string };

/** `cuenta` es null cuando se pidió solo el permiso de la agenda: ahí Google no dice de quién es. */
export async function canjear(code: string, verificador: string, vuelta: string): Promise<{ cuenta: Cuenta | null; acceso: string; leeCalendario: boolean; permiso: string | null }> {
  const c = credencial();
  if (!c) throw new Error("Faltan GOOGLE_ENTRADA_ID y GOOGLE_ENTRADA_SECRETO.");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secreto, code, code_verifier: verificador, grant_type: "authorization_code", redirect_uri: vuelta }),
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`Google no aceptó la entrada (${r.status})`);
  const d = (await r.json()) as { id_token?: string; access_token: string; refresh_token?: string; scope?: string };
  // La persona puede destildar un permiso en la pantalla de Google.
  const dio = (d.scope ?? "").split(" ");
  return {
    cuenta: d.id_token ? quienEs(d.id_token, c.id) : null,
    acceso: d.access_token,
    leeCalendario: dio.includes(CALENDARIO),
    permiso: dio.includes(OCUPADO) && d.refresh_token ? cifrar(d.refresh_token) : null,
  };
}

/** Llega directo de Google por https, así que no hace falta verificar la firma. Sí que sea para esta app y esté vigente. */
function quienEs(idToken: string, app: string): Cuenta {
  const yo = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString()) as {
    iss: string; aud: string; exp: number; sub: string; email?: string; email_verified?: boolean; name?: string;
  };
  if (!/^(https:\/\/)?accounts\.google\.com$/.test(yo.iss) || yo.aud !== app || yo.exp * 1000 < Date.now() || !yo.sub) {
    throw new Error("La respuesta de Google no es para esta app");
  }
  return { sub: yo.sub, correo: yo.email_verified ? (yo.email ?? "").toLowerCase() : "", nombre: (yo.name ?? "").slice(0, 80) };
}

export type EnCalendario = {
  iCalUID?: string; status?: string; summary?: string; description?: string; location?: string;
  start?: { dateTime?: string }; attendees?: { self?: boolean; responseStatus?: string }[];
};

const plano = (s = "") => s.normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** Cuáles de la agenda están en su calendario: por el link de Luma o, si no lo trae, por horario y nombre. Lo que rechazó no cuenta. */
export function enLaAgenda(suyos: EnCalendario[], agenda: Evento[]): Evento[] {
  const van = suyos.filter((s) => s.status !== "cancelled" && !s.attendees?.some((a) => a.self && a.responseStatus === "declined"));
  const codigos = new Set(van.flatMap((s) => codigosDeLuma(`${s.description ?? ""} ${s.location ?? ""}`)));
  const ids = new Set(van.map((s) => s.iCalUID?.split("@")[0]));
  const mismo = (e: Evento) => van.some((s) => {
    const [a, b] = [plano(e.nombre), plano(s.summary)];
    return s.start?.dateTime && +new Date(s.start.dateTime) === +inicio(e.dia, e.hora) && a.length > 3 && b.length > 3 && (a.includes(b) || b.includes(a));
  });
  return agenda.filter((e) => porCodigo(e, codigos) || ids.has(e.id) || mismo(e));
}

export async function eventosDeGoogle(acceso: string, agenda: Evento[]): Promise<Evento[]> {
  const q = new URLSearchParams({
    timeMin: inicio(DIAS[0].id, "00:00").toISOString(), timeMax: inicio(DIAS.at(-1)!.id, "23:59").toISOString(),
    singleEvents: "true", maxResults: "250", eventTypes: "default",
    // Solo lo que hace falta para reconocerlos.
    fields: "items(iCalUID,status,summary,description,location,start,attendees(self,responseStatus))",
  });
  const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${q}`, {
    headers: { Authorization: `Bearer ${acceso}` }, signal: AbortSignal.timeout(8000), cache: "no-store",
  });
  if (!r.ok) throw new Error(`Google Calendar no respondió (${r.status})`);
  return enLaAgenda(((await r.json()) as { items?: EnCalendario[] }).items ?? [], agenda);
}

/** El permiso que se guarda no sirve sin el secreto de la app, que no está en la base. */
const llave = () => createHash("sha256").update(`uno-permiso:${credencial()?.secreto ?? ""}`).digest();
function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", llave(), iv);
  const cuerpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cuerpo]).toString("base64url");
}
function descifrar(valor: string): string {
  const b = Buffer.from(valor, "base64url");
  const d = createDecipheriv("aes-256-gcm", llave(), b.subarray(0, 12)).setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

/** La persona sacó el permiso desde su cuenta de Google, o venció. */
export class PermisoCortado extends Error {}
export type Rato = { desde: Date; hasta: Date };

const vistos = new Map<string, { ratos: Rato[]; vence: number }>();
const UN_MINUTO = 60_000;

/** A qué horas está ocupada del 6 al 12. Se acuerda un minuto, salvo que se pida `fresco`. */
export async function ocupadoEnGoogle(permiso: string, fresco = false): Promise<Rato[]> {
  const visto = vistos.get(permiso);
  if (!fresco && visto && visto.vence > Date.now()) return visto.ratos;
  const c = credencial();
  if (!c) throw new Error("Faltan GOOGLE_ENTRADA_ID y GOOGLE_ENTRADA_SECRETO.");
  let guardado: string;
  try {
    guardado = descifrar(permiso);
  } catch {
    throw new PermisoCortado("El permiso se guardó con otro secreto");
  }
  const signal = AbortSignal.timeout(6000);
  const t = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({ client_id: c.id, client_secret: c.secreto, refresh_token: guardado, grant_type: "refresh_token" }), signal,
  });
  const d = (await t.json()) as { access_token?: string; error?: string };
  if (d.error === "invalid_grant") throw new PermisoCortado("Google ya no acepta el permiso");
  if (!t.ok) throw new Error(`Google no renovó el permiso (${t.status})`);
  const r = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST", headers: { Authorization: `Bearer ${d.access_token}`, "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ timeMin: inicio(DIAS[0].id, "00:00").toISOString(), timeMax: inicio(DIAS.at(-1)!.id, "23:59").toISOString(), items: [{ id: "primary" }] }),
  });
  const calendario = r.ok && Object.values(((await r.json()) as { calendars: Record<string, { errors?: unknown[]; busy: { start: string; end: string }[] }> }).calendars)[0];
  if (!calendario || calendario.errors?.length) throw new Error(`Google no dijo si está ocupada (${r.status})`);
  const ratos = calendario.busy.map((b) => ({ desde: new Date(b.start), hasta: new Date(b.end) }));
  vistos.set(permiso, { ratos, vence: Date.now() + UN_MINUTO });
  return ratos;
}

/** Le devuelve el permiso a Google. Si falla no frena nada: el nuestro ya se borró. */
export async function devolverPermiso(permiso: string): Promise<void> {
  try {
    await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token: descifrar(permiso) }), signal: AbortSignal.timeout(4000) });
  } catch (e) {
    console.error("No se pudo devolver el permiso a Google:", (e as Error).message);
  }
}

/** Mientras carga sus datos, la cuenta de Google viaja firmada en una cookie: así nadie puede ponerse la de otra persona. */
const firma = (texto: string) => createHmac("sha256", credencial()?.secreto ?? "").update(`uno-cuenta:${texto}`).digest("base64url");
export const sellar = (c: Cuenta) => {
  const texto = Buffer.from(JSON.stringify(c)).toString("base64url");
  return `${texto}.${firma(texto)}`;
};
export function abrirSello(valor: string | undefined): Cuenta | null {
  const [texto, f] = (valor ?? "").split(".");
  if (!credencial() || !texto || !f) return null;
  const [a, b] = [Buffer.from(f), Buffer.from(firma(texto))];
  return a.length === b.length && timingSafeEqual(a, b) ? (JSON.parse(Buffer.from(texto, "base64url").toString()) as Cuenta) : null;
}
