import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { personas, type Persona } from "@/db/schema";
import { actualizarPersona, borrarPersona, conteo, directorio, marcarEvento, personaPorToken, verPersona, WhatsappRepetido } from "@/lib/personas";
import { cancelar, horariosTomados, misReuniones, porResponder, proponer, responder } from "@/lib/reuniones";
import type { DatosPerfil } from "@/lib/validacion";
import { ANTES, conBase, persona } from "./base";

conBase();

const cita = (para: string, hora = "10:00", dia: "2027-01-08" | "2027-01-11" = "2027-01-08") => ({ para, dia, hora, lugar: "MACA", nota: "" });

const DATOS: DatosPerfil = {
  nombre: "Persona", hace: "Hago cosas.", sabe: [], busco: ["clientes"], ofrezco: ["producto"], dias: ["2027-01-08"],
  linkedin: "", whatsapp: "59899999999", correo: "", contacto: "aceptar", novedades: false,
};
const misDatos = async (id: string) => (await getDb().select().from(personas).where(eq(personas.id, id)))[0];

describe("perfiles", () => {
  it("anota cuándo dio permiso para novedades, y lo borra si lo saca", async () => {
    const p = await persona({ novedades: true });
    expect(p.novedadesDesde).toBeInstanceOf(Date);
    await actualizarPersona(p.id, { ...DATOS, whatsapp: p.whatsapp, novedades: false });
    expect((await misDatos(p.id)).novedadesDesde).toBeNull();
  });
  it("cuenta cada lado de cada tema", async () => {
    await persona({ busco: ["inversion"], ofrezco: ["producto"] });
    await persona({ busco: ["inversion", "socios"], ofrezco: ["consejo"] });
    const c = await conteo();
    expect(c.total).toBe(2);
    expect(c.temas.inversion).toEqual({ ofrecen: 0, buscan: 2 });
    expect(c.temas.consejo).toEqual({ ofrecen: 1, buscan: 0 });
  });
  it("un token ajeno no abre nada", async () => {
    await persona();
    expect(await personaPorToken("cualquiera")).toBeNull();
  });
  it("no deja repetir el WhatsApp, ni al crear ni al editar", async () => {
    const a = await persona({ whatsapp: "59899000001" });
    const b = await persona();
    await expect(persona({ whatsapp: "59899000001" })).rejects.toBeInstanceOf(WhatsappRepetido);
    await expect(actualizarPersona(b.id, { ...DATOS, whatsapp: a.whatsapp })).rejects.toBeInstanceOf(WhatsappRepetido);
  });
  it("el directorio pone primero a quien coincide, no me incluye y nunca trae teléfonos ni mails", async () => {
    const yo = await persona({ busco: ["inversion"], ofrezco: ["producto"] });
    const match = await persona({ busco: ["producto"], ofrezco: ["inversion"], contacto: "directo", correo: "match@prueba.test" });
    await persona({ busco: ["consejo"], ofrezco: ["consejo"] });
    const lista = await directorio(yo);
    expect(lista.map((p) => p.id)[0]).toBe(match.id);
    expect(lista).toHaveLength(2);
    expect(JSON.stringify(lista)).not.toMatch(/5989\d{7}|tokenHash|whatsapp|correo|@prueba/);
  });
});

describe("quién ve el WhatsApp", () => {
  it("directo: cualquier miembro", async () => {
    const [yo, otra] = [await persona(), await persona({ contacto: "directo" })];
    expect((await verPersona(yo, otra.id))?.whatsapp).toBe(otra.whatsapp);
  });
  it("aceptar: solo mientras hay una reunión confirmada", async () => {
    const [yo, otra] = [await persona(), await persona()];
    const id = await proponer(yo.id, cita(otra.id), ANTES);
    expect((await verPersona(yo, otra.id))?.whatsapp).toBeNull();
    expect((await misReuniones(yo.id))[0].otra.whatsapp).toBeNull();
    expect((await misReuniones(otra.id))[0].otra.whatsapp).toBeNull();
    await responder(otra.id, id, true, ANTES);
    expect((await verPersona(yo, otra.id))?.whatsapp).toBe(otra.whatsapp);
    expect((await misReuniones(otra.id))[0].otra.whatsapp).toBe(yo.whatsapp);
    await cancelar(yo.id, id);
    expect((await verPersona(yo, otra.id))?.whatsapp).toBeNull();
  });
  it("un id mal formado no rompe", async () => {
    expect(await verPersona(await persona(), "x' or 1=1")).toBeNull();
  });
});

describe("reuniones", () => {
  it("rechaza proponerse a uno mismo, días sin la otra persona y horarios pasados", async () => {
    const [a, b] = [await persona(), await persona()];
    await expect(proponer(a.id, cita(a.id), ANTES)).rejects.toThrow("a vos");
    await expect(proponer(a.id, cita(b.id, "10:00", "2027-01-11"), ANTES)).rejects.toThrow("no está ese día");
    await expect(proponer(a.id, cita(b.id), new Date("2027-01-08T10:00:00-03:00"))).rejects.toThrow("ya pasó");
  });
  it("una sola abierta por par, en cualquier sentido, y se puede volver a proponer tras un no", async () => {
    const [a, b] = [await persona(), await persona()];
    const id = await proponer(a.id, cita(b.id), ANTES);
    await expect(proponer(b.id, cita(a.id, "12:00"), ANTES)).rejects.toThrow("Ya hay una reunión abierta");
    await responder(b.id, id, false, ANTES);
    await expect(proponer(b.id, cita(a.id, "12:00"), ANTES)).resolves.toBeTruthy();
  });
  it("solo responde quien la recibió, y una sola vez", async () => {
    const [a, b, c] = [await persona(), await persona(), await persona()];
    const id = await proponer(a.id, cita(b.id), ANTES);
    await expect(responder(a.id, id, true, ANTES)).rejects.toThrow("No encontramos");
    await expect(responder(c.id, id, true, ANTES)).rejects.toThrow("No encontramos");
    await expect(cancelar(c.id, id)).rejects.toThrow();
    await expect(cancelar(b.id, id)).rejects.toThrow();
    expect(await porResponder(b.id, ANTES)).toBe(1);
    await responder(b.id, id, true, ANTES);
    expect(await porResponder(b.id, ANTES)).toBe(0);
    await expect(responder(b.id, id, false, ANTES)).rejects.toThrow("ya no está pendiente");
  });
  it("si se cancela una confirmada, la otra persona se entera", async () => {
    const [a, b] = [await persona(), await persona()];
    const id = await proponer(a.id, cita(b.id), ANTES);
    await responder(b.id, id, true, ANTES);
    await cancelar(a.id, id);
    expect((await misReuniones(b.id))[0].meCancelaron).toBe(true);
    expect((await misReuniones(a.id))[0].meCancelaron).toBe(false);
  });
  it("retirar una propuesta sin respuesta no avisa cancelación", async () => {
    const [a, b] = [await persona(), await persona()];
    await cancelar(a.id, await proponer(a.id, cita(b.id), ANTES));
    expect((await misReuniones(b.id))[0].meCancelaron).toBe(false);
  });
  it("una propuesta vencida no cuenta ni traba una nueva", async () => {
    const [a, b] = [await persona(), await persona()];
    await proponer(a.id, cita(b.id), ANTES);
    const despues = new Date("2027-01-08T10:00:00-03:00");
    expect(await porResponder(b.id, new Date("2027-01-08T09:59:00-03:00"))).toBe(1);
    expect(await porResponder(b.id, despues)).toBe(0);
    await expect(proponer(b.id, cita(a.id, "12:00"), despues)).resolves.toBeTruthy();
  });
  it("no se puede aceptar dos a la misma hora, ni siquiera a la vez", async () => {
    const [a, b, c] = [await persona(), await persona(), await persona()];
    const [i, j] = [await proponer(a.id, cita(c.id), ANTES), await proponer(b.id, cita(c.id), ANTES)];
    const r = await Promise.allSettled([responder(c.id, i, true, ANTES), responder(c.id, j, true, ANTES)]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await misReuniones(c.id)).filter((x) => x.estado === "aceptada")).toHaveLength(1);
    expect(await horariosTomados(a.id, c.id)).toEqual(["2027-01-08 10:00"]);
  });
  it("frena a quien manda propuestas en masa", async () => {
    const a = await persona();
    for (let i = 0; i < 20; i++) await proponer(a.id, cita((await persona()).id), ANTES);
    await expect(proponer(a.id, cita((await persona()).id), ANTES)).rejects.toThrow("20 propuestas");
  });
  it("borrar el perfil borra sus reuniones", async () => {
    const [a, b] = [await persona(), await persona()];
    await proponer(a.id, cita(b.id), ANTES);
    await borrarPersona(a.id);
    expect(await misReuniones(b.id)).toEqual([]);
  });
});

describe("eventos", () => {
  const SALON = { id: "ai-salon", dia: "2027-01-10" };
  const releer = async (p: Persona) => (await getDb().select().from(personas).where(eq(personas.id, p.id)))[0];

  it("marcar dos veces no repite, y suma el día", async () => {
    const p = await persona();
    await marcarEvento(p.id, SALON, true);
    await marcarEvento(p.id, SALON, true);
    expect(await releer(p)).toMatchObject({ eventos: ["ai-salon"], dias: ["2027-01-08", "2027-01-09", "2027-01-10"] });
    await marcarEvento(p.id, SALON, false);
    expect(await releer(p)).toMatchObject({ eventos: [], dias: ["2027-01-08", "2027-01-09", "2027-01-10"] });
  });

  it("coincidir en un evento desempata, pero no le gana a lo que se sirven", async () => {
    const yo = await persona({ busco: ["inversion"], ofrezco: ["producto"] });
    const inversora = await persona({ busco: ["socios"], ofrezco: ["inversion"] });
    const delEvento = await persona({ busco: ["socios"], ofrezco: ["consejo"] });
    await persona({ busco: ["socios"], ofrezco: ["consejo"] });
    for (const p of [yo, delEvento]) await marcarEvento(p.id, SALON, true);
    const lista = await directorio(await releer(yo));
    expect(lista.slice(0, 2).map((p) => p.id)).toEqual([inversora.id, delEvento.id]);
    expect(lista[1].comunes).toEqual(["ai-salon"]);
  });

  it("el evento principal no cuenta como coincidencia", async () => {
    const [a, b] = [await persona(), await persona()];
    for (const p of [a, b]) await marcarEvento(p.id, { id: "main-event", dia: "2027-01-11" }, true);
    expect((await directorio(await releer(a)))[0]).toMatchObject({ eventos: ["main-event"], comunes: [] });
  });
});
