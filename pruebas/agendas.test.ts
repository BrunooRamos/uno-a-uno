import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import type { Persona } from "@/db/schema";
import { abrirAgenda, agendaDe, cambiarHorario, cerrarAgenda, horariosLibres, libresEntre, misLibres, reservar } from "@/lib/agendas";
import { canjear, pedirAGoogle } from "@/lib/google";
import { borrarTodo } from "@/lib/limpieza";
import { corto, directorio, personaPorCorto, verPersona } from "@/lib/personas";
import { cancelar, MAX_RESERVAS, misReuniones, porResponder, proponer } from "@/lib/reuniones";
import { saludo } from "@/lib/saludo";
import { A_COORDINAR, esquemaHorario, esquemaPropuesta } from "@/lib/validacion";
import { ANTES, conBase, persona } from "./base";

conBase();
const OCUPADO = "https://www.googleapis.com/auth/calendar.freebusy";
const HORARIO = { desde: "10:00", hasta: "12:00" };
const cita = (para: string, hora = "10:00", cambios = {}) => ({ para, dia: "2027-01-08" as const, hora, lugar: A_COORDINAR, nota: "Quiero contarte algo", ...cambios });
const horas = (r: { dias: { id: string; horas: string[] }[] } | null, dia = "2027-01-08") => r?.dias.find((d) => d.id === dia)?.horas;

/** Google de mentira. `ocupado` son ratos del viernes 8; `falla` hace que no responda o que rechace el permiso. */
const google = { ocupado: [] as [string, string][], falla: "" as "" | "caido" | "cortado", pedidos: [] as string[] };
let vez = 0;

beforeEach(() => {
  Object.assign(google, { ocupado: [], falla: "", pedidos: [] });
  vi.stubEnv("GOOGLE_ENTRADA_ID", "app-de-prueba");
  vi.stubEnv("GOOGLE_ENTRADA_SECRETO", "secreto-de-prueba");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", async (url: string, o: { body: URLSearchParams | string }) => {
    const donde = new URL(url).pathname;
    const cuerpo = String(o.body);
    google.pedidos.push(`${donde} ${cuerpo}`);
    if (donde === "/revoke") return Response.json({});
    if (cuerpo.includes("grant_type=authorization_code")) {
      const yo = Buffer.from(JSON.stringify({ iss: "https://accounts.google.com", aud: "app-de-prueba", exp: Date.now() / 1000 + 60, sub: "1", email: "ana@prueba.test", email_verified: true })).toString("base64url");
      return Response.json({ id_token: `x.${yo}.x`, access_token: "a", refresh_token: `permiso-secreto-${++vez}`, scope: `openid email ${OCUPADO}` });
    }
    if (google.falla === "caido") return Response.json({}, { status: 503 });
    if (donde === "/token") return google.falla === "cortado" ? Response.json({ error: "invalid_grant" }, { status: 400 }) : Response.json({ access_token: "a" });
    return Response.json({ calendars: { primary: { busy: google.ocupado.map(([a, b]) => ({ start: `2027-01-08T${a}:00-03:00`, end: `2027-01-08T${b}:00-03:00` })) } } });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const permisoNuevo = async () => (await canjear("codigo", "v", "https://sitio.test")).permiso!;
async function conAgenda(p: Persona, conGoogle = false) {
  await abrirAgenda(p.id, HORARIO, conGoogle ? await permisoNuevo() : null);
  return p;
}

describe("horarios libres", () => {
  const de = (tomados: string[] = [], ocupados: [string, string][] = [], ahora = ANTES) =>
    horariosLibres(["2027-01-08"], HORARIO, tomados, ocupados.map(([a, b]) => ({ desde: new Date(`2027-01-08T${a}:00-03:00`), hasta: new Date(`2027-01-08T${b}:00-03:00`) })), ahora)[0]?.horas;
  it("van dentro del horario elegido, cada media hora", () => expect(de()).toEqual(["10:00", "10:30", "11:00", "11:30"]));
  it("sin las reuniones que ya hay ni lo que ya pasó", () => {
    expect(de(["2027-01-08 10:30"])).toEqual(["10:00", "11:00", "11:30"]);
    expect(de([], [], new Date("2027-01-08T10:40:00-03:00"))).toEqual(["11:00", "11:30"]);
  });
  it("lo ocupado saca solo lo que pisa los 15 minutos", () => {
    expect(de([], [["10:15", "11:00"]])).toEqual(["10:00", "11:00", "11:30"]);
    expect(de([], [["10:10", "10:20"]])).toEqual(["10:30", "11:00", "11:30"]);
    expect(de([], [["00:00", "23:00"]])).toBeUndefined();
  });
});

describe("reservar en una agenda abierta", () => {
  it("queda confirmada sin que la otra persona conteste, y las dos ven el WhatsApp", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona())];
    await reservar(yo, otra, cita(otra.id), ANTES);
    const [suya] = await misReuniones(otra.id);
    expect([suya.estado, suya.directa, suya.mia, suya.otra.whatsapp]).toEqual(["aceptada", true, false, yo.whatsapp]);
    expect((await misReuniones(yo.id))[0].otra.whatsapp).toBe(otra.whatsapp);
    expect(await porResponder(otra.id, ANTES)).toBe(0);
    expect(horas(await libresEntre(await persona(), otra, ANTES))).toEqual(["10:30", "11:00", "11:30"]);
  });
  it("con la agenda cerrada no se puede, y se ofrece proponer en cualquier horario", async () => {
    const [yo, otra] = [await persona(), await persona()];
    await expect(reservar(yo, otra, cita(otra.id), ANTES)).rejects.toThrow("Proponele la reunión");
    const r = await libresEntre(yo, otra, ANTES);
    expect(r.directa).toBe(false);
    expect([horas(r)![0], horas(r)!.at(-1)]).toEqual(["09:00", "20:30"]);
  });
  it("no deja reservar fuera del horario, un día que no está, ni sin decir para qué", async () => {
    const [yo, otra] = [await persona({ dias: ["2027-01-08", "2027-01-12"] }), await conAgenda(await persona())];
    await expect(reservar(yo, otra, cita(otra.id, "12:00"), ANTES)).rejects.toThrow("ya no está libre");
    await expect(reservar(yo, otra, cita(otra.id, "10:00", { dia: "2027-01-12" }), ANTES)).rejects.toThrow("ya no está libre");
    await expect(reservar(yo, otra, cita(otra.id, "10:00", { nota: "" }), ANTES)).rejects.toThrow("para qué");
  });
  it("si dos personas reservan lo mismo a la vez, gana una sola", async () => {
    const [a, b, otra] = [await persona(), await persona(), await conAgenda(await persona())];
    const r = await Promise.allSettled([a, b].map((x) => reservar(x, otra, cita(otra.id), ANTES)));
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
  });
  it("el tope es por persona distinta: cancelar no lo libera, y cambiar el horario con alguien no suma", async () => {
    const yo = await persona({ dias: ["2027-01-08", "2027-01-09", "2027-01-10"] });
    const lugares = ["2027-01-08", "2027-01-09", "2027-01-10"].flatMap((dia) => ["10:00", "10:30", "11:00", "11:30"].map((hora) => ({ dia, hora })));
    const ids = [];
    const conQuien: Persona[] = [];
    for (const [i, l] of lugares.entries()) {
      const otra = await conAgenda(await persona({ dias: ["2027-01-08", "2027-01-09", "2027-01-10"] }));
      const va = reservar(yo, otra, cita(otra.id, l.hora, { dia: l.dia }), ANTES);
      conQuien.push(otra);
      if (i < MAX_RESERVAS) ids.push(await va);
      else await expect(va).rejects.toThrow(`Ya reservaste con ${MAX_RESERVAS}`);
    }
    await cancelar(yo.id, ids[0]);
    const otra = await conAgenda(await persona());
    await expect(reservar(yo, otra, cita(otra.id), ANTES)).rejects.toThrow("contando las que cancelaste");
    await expect(reservar(yo, conQuien[0], cita(conQuien[0].id, "11:30", { dia: "2027-01-10" }), ANTES)).resolves.toBeTruthy();
  });
  it("si cancela la otra persona, el lugar vuelve", async () => {
    const yo = await persona({ dias: ["2027-01-08", "2027-01-09", "2027-01-10"] });
    const lugares = ["2027-01-08", "2027-01-09", "2027-01-10"].flatMap((dia) => ["10:00", "10:30", "11:00", "11:30"].map((hora) => ({ dia, hora }))).slice(0, MAX_RESERVAS);
    let ultima = { id: "", otra: yo };
    for (const l of lugares) {
      const otra = await conAgenda(await persona({ dias: [l.dia as "2027-01-08"] }));
      ultima = { id: await reservar(yo, otra, cita(otra.id, l.hora, { dia: l.dia }), ANTES), otra };
    }
    await cancelar(ultima.otra.id, ultima.id);
    const otra = await conAgenda(await persona({ dias: ["2027-01-10"] }));
    await expect(reservar(yo, otra, cita(otra.id, "11:30", { dia: "2027-01-10" }), ANTES)).resolves.toBeTruthy();
  });
  it("proponer sigue igual, aunque la agenda esté abierta", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona())];
    await proponer(yo.id, cita(otra.id), ANTES);
    expect((await misReuniones(otra.id))[0].estado).toBe("pendiente");
  });
  it("el horario se cambia y la agenda se cierra", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona())];
    await cambiarHorario(otra.id, { desde: "15:00", hasta: "16:00" });
    expect(horas(await libresEntre(yo, otra, ANTES))).toEqual(["15:00", "15:30"]);
    expect((await directorio(yo))[0].abierta).toBe(true);
    await cerrarAgenda(otra.id);
    expect((await directorio(yo))[0].abierta).toBe(false);
    expect((await verPersona(yo, otra.id))!.persona.abierta).toBe(false);
  });
});

describe("la agenda con Google", () => {
  it("pide solo ocupado o libre, con un permiso que se pueda guardar", () => {
    const q = new URL(pedirAGoogle("agenda", "https://sitio.test", "ana@prueba.test").url).searchParams;
    expect([q.get("scope"), q.get("access_type"), q.get("prompt"), q.get("login_hint")]).toEqual([OCUPADO, "offline", "consent", "ana@prueba.test"]);
    // Sin mail, además pregunta cuál es: ahí llegan las reservas.
    expect(new URL(pedirAGoogle("agenda", "https://sitio.test").url).searchParams.get("scope")).toBe(`openid email ${OCUPADO}`);
  });
  it("el permiso se guarda cifrado", async () => {
    const p = await conAgenda(await persona(), true);
    const { permiso } = (await agendaDe(p.id))!;
    expect(permiso!.length).toBeGreaterThan(40);
    expect(permiso).not.toContain("permiso-secreto");
    expect(Buffer.from(permiso!, "base64url").toString("latin1")).not.toContain("permiso-secreto");
  });
  it("no ofrece ni deja reservar lo que está ocupado, de ninguno de los dos lados", async () => {
    google.ocupado = [["10:00", "11:00"]];
    const [yo, otra] = [await persona(), await conAgenda(await persona(), true)];
    expect(await libresEntre(yo, otra, ANTES)).toMatchObject({ directa: true });
    expect(horas(await libresEntre(yo, otra, ANTES))).toEqual(["11:00", "11:30"]);
    await expect(reservar(yo, otra, cita(otra.id, "10:30"), ANTES)).rejects.toThrow("ya no está libre");
    const tercera = await conAgenda(await persona());
    expect(horas(await libresEntre(otra, tercera, ANTES))).toEqual(["11:00", "11:30"]);
    expect((await misLibres(otra, (await agendaDe(otra.id))!, ANTES))!.flatMap((d) => d.horas)).toHaveLength(6);
  });
  it("al reservar vuelve a mirar, por si se ocupó recién", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona(), true)];
    expect(horas(await libresEntre(yo, otra, ANTES))).toContain("10:00");
    google.ocupado = [["10:00", "10:30"]];
    await expect(reservar(yo, otra, cita(otra.id), ANTES)).rejects.toThrow("ya no está libre");
  });
  it("si Google no responde, se propone en vez de reservar", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona(), true)];
    google.falla = "caido";
    expect((await libresEntre(yo, otra, ANTES)).directa).toBe(false);
    expect((await agendaDe(otra.id))!.cortada).toBe(false);
    expect(await misLibres(otra, (await agendaDe(otra.id))!, ANTES)).toBeNull();
  });
  it("si sacó el permiso, la agenda se cierra y se le avisa", async () => {
    const [yo, otra] = [await persona(), await conAgenda(await persona(), true)];
    google.falla = "cortado";
    expect((await libresEntre(yo, otra, ANTES)).directa).toBe(false);
    expect(await agendaDe(otra.id)).toMatchObject({ cortada: true, permiso: null });
    expect((await directorio(yo))[0].abierta).toBe(false);
  });
  it("cerrarla, abrirla sin Google o borrar todo devuelve el permiso", async () => {
    const devueltos = () => google.pedidos.filter((p) => p.startsWith("/revoke")).length;
    const p = await conAgenda(await persona(), true);
    await cerrarAgenda(p.id);
    expect(devueltos()).toBe(1);
    expect(google.pedidos.at(-1)).toContain(`token=permiso-secreto-${vez}`);
    await conAgenda(p, true);
    await conAgenda(p, true);
    expect(devueltos()).toBe(1);
    await conAgenda(p);
    expect(devueltos()).toBe(2);
    await conAgenda(p, true);
    await borrarTodo(new Date("2027-02-11T06:00:00-03:00"));
    expect(devueltos()).toBe(3);
    const { rows } = await getDb().execute(sql`select count(*)::int n from agendas`);
    expect(rows[0].n).toBe(0);
  });
});

describe("el link para compartir", () => {
  it("encuentra a la persona, y nada más", async () => {
    const p = await persona();
    expect(await personaPorCorto(corto(p.id))).toBe(p.id);
    for (const x of ["", "%", "________", "zzzzzzzz", p.id, corto(p.id).slice(1), `${corto(p.id).slice(0, 7)}%`]) expect(await personaPorCorto(x)).toBeNull();
  });
});

describe("lo que se escribe", () => {
  it("el horario tiene que tener sentido", () => {
    expect(esquemaHorario.safeParse({ desde: "10:00", hasta: "21:00" }).success).toBe(true);
    for (const h of [{ desde: "10:00", hasta: "10:00" }, { desde: "18:00", hasta: "09:30" }, { desde: "03:00", hasta: "12:00" }, { desde: "10:00", hasta: "99" }]) expect(esquemaHorario.safeParse(h).success).toBe(false);
  });
  it("sin lugar, queda a coordinar", () => {
    const r = esquemaPropuesta.parse({ para: "7f8d2b52-0a64-4b7e-9b55-1f3b8f3d2c11", dia: "2027-01-08", hora: "10:00", lugar: " ", nota: "" });
    expect(r.lugar).toBe(A_COORDINAR);
  });
  it("el primer mensaje dice por qué conviene hablar", () => {
    const c = { teSirve: ["inversion"], leServis: ["producto"], red: true, puntos: 4.5 };
    expect(saludo("Ana Paz", "Lola Mar", c)).toBe("Hola Lola, soy Ana Paz y también voy a Punta Tech. Vi en Uno a uno que invertís, y yo busco inversión. También buscás quien construya, y yo construyo producto. ¿Nos juntamos 15 minutos en Punta?");
    expect(saludo("Ana Paz", "Lola Mar", { teSirve: [], leServis: [], red: false, puntos: 0 }, { evento: "AI Salon", link: "https://x.test/con/1" }))
      .toBe("Hola Lola, soy Ana Paz y también voy a Punta Tech. Te vi en Uno a uno. Los dos pensamos ir a AI Salon. ¿Nos vemos ahí? Si te sirve, elegí un horario en mi agenda: https://x.test/con/1");
    // La red es genérica: solo se dice si no hay otro motivo.
    expect(saludo("Ana Paz", "Lola Mar", { teSirve: [], leServis: [], red: true, puntos: 0.5 })).toContain("Vi en Uno a uno que los dos queremos ampliar la red.");
  });
});
