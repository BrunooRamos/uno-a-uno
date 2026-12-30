import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db";
import { personas, reuniones } from "@/db/schema";
import { desinvitar, invitacionesActivas, invitar, reinvitar } from "@/lib/invitaciones";
import { borrarPersona } from "@/lib/personas";
import { cancelar, confirmadas, misReuniones, proponer, responder } from "@/lib/reuniones";
import type { DatosPerfil } from "@/lib/validacion";
import { ANTES, conBase, persona } from "./base";

conBase();

type Evento = { id: string; status: string; summary: string; description: string; guestsCanSeeOtherGuests: boolean; attendees: { email: string; responseStatus?: string }[] };
const SITIO = "https://sitio.test";
const VARIABLES = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GOOGLE_CALENDAR_ID"];

/** Un Google Calendar de mentira: no deja repetir ids ni borrar dos veces. */
let eventos: Map<string, Evento>;
let pedidos: string[];
let alGuardar: (() => Promise<void>) | undefined;
let caido = false;

beforeEach(() => {
  eventos = new Map();
  pedidos = [];
  alGuardar = undefined;
  caido = false;
  for (const v of VARIABLES) vi.stubEnv(v, "de-prueba");
  vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
    if (caido) return new Response("{}", { status: 503 });
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "acceso", expires_in: 3600 });
    const u = new URL(url);
    const id = u.pathname.split("/events/")[1];
    pedidos.push([o.method, u.searchParams.get("sendUpdates")].filter(Boolean).join(" "));
    expect((o.headers as Record<string, string>).Authorization).toBe("Bearer acceso");
    if (o.method === "POST") {
      const e = JSON.parse(o.body as string) as Evento;
      expect(e.id).toMatch(/^[a-v0-9]{5,1024}$/);
      if (eventos.has(e.id)) return new Response("{}", { status: 409 });
      eventos.set(e.id, e);
      await alGuardar?.();
      return Response.json(e);
    }
    const e = eventos.get(id);
    if (!e) return new Response("{}", { status: 404 });
    if (o.method === "GET") return Response.json(e);
    if (o.method === "PUT") return Response.json(eventos.set(id, { id, ...JSON.parse(o.body as string) }).get(id));
    if (e.status === "cancelled") return new Response("{}", { status: 410 });
    e.status = "cancelled";
    return new Response(null, { status: 204 });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function confirmada(a: Partial<DatosPerfil>, b: Partial<DatosPerfil>, nota = "") {
  const [de, para] = [await persona(a), await persona(b)];
  const id = await proponer(de.id, { para: para.id, dia: "2027-01-08", hora: "10:00", lugar: "MACA", nota }, ANTES);
  await responder(para.id, id, true, ANTES);
  await invitar(id, SITIO);
  return { de, para, id };
}
const vivos = () => [...eventos.values()].filter((e) => e.status === "confirmed");
const mails = () => vivos()[0]?.attendees.map((a) => a.email).sort();
const poner = (id: string, correo: string) => getDb().update(personas).set({ correo }).where(eq(personas.id, id));

describe("invitaciones de calendario", () => {
  it("invita a las dos personas sin que una vea el mail de la otra", async () => {
    const { de, id } = await confirmada({ correo: "ana@prueba.test" }, { correo: "beto@prueba.test" });
    expect(mails()).toEqual(["ana@prueba.test", "beto@prueba.test"]);
    expect(vivos()[0].guestsCanSeeOtherGuests).toBe(false);
    expect(pedidos).toEqual(["POST all"]);
    const [vista] = await misReuniones(de.id);
    expect(vista).toMatchObject({ id, invitacion: { mia: true, suya: true } });
    expect(JSON.stringify(vista)).not.toContain("@prueba");
  });
  it("si solo una dejó su mail, invita a esa", async () => {
    const { de, para } = await confirmada({ correo: "ana@prueba.test" }, {});
    expect(mails()).toEqual(["ana@prueba.test"]);
    expect((await misReuniones(de.id))[0].invitacion).toEqual({ mia: true, suya: false });
    expect((await misReuniones(para.id))[0].invitacion).toEqual({ mia: false, suya: true });
  });
  it("si ninguna lo dejó, no le pide nada a Google", async () => {
    await confirmada({}, {});
    expect(pedidos).toEqual([]);
  });
  it("la nota no puede meter HTML en el mail de la otra persona", async () => {
    await confirmada({ correo: "ana@prueba.test", nombre: "Ana <b>" }, {}, '<a href="https://malo.test">Entrá</a>');
    expect(vivos()[0].description).not.toMatch(/<(a|b)\b/);
    expect(vivos()[0].description).toContain("malo.test");
  });
  it("cancelar la saca y avisa; cancelar una propuesta sin respuesta no llama a Google", async () => {
    const { de, id } = await confirmada({ correo: "ana@prueba.test" }, {});
    const cita = await cancelar(de.id, id);
    await desinvitar([cita!], ANTES);
    expect(vivos()).toEqual([]);
    expect(pedidos.at(-1)).toBe("DELETE all");
    const otra = await persona();
    expect(await cancelar(de.id, await proponer(de.id, { para: otra.id, dia: "2027-01-08", hora: "12:00", lugar: "MACA", nota: "" }, ANTES))).toBeNull();
  });
  it("si la cancelan mientras se manda, no queda colgada", async () => {
    const [de, para] = [await persona({ correo: "ana@prueba.test" }), await persona()];
    const id = await proponer(de.id, { para: para.id, dia: "2027-01-08", hora: "10:00", lugar: "MACA", nota: "" }, ANTES);
    await responder(para.id, id, true, ANTES);
    alGuardar = async () => void (await cancelar(de.id, id));
    await invitar(id, SITIO);
    expect(vivos()).toEqual([]);
  });
  it("agregar, cambiar y sacar el mail corrige la invitación y conserva lo que contestó la otra persona", async () => {
    const { de, para, id } = await confirmada({ correo: "ana@prueba.test" }, {});
    vivos()[0].attendees[0].responseStatus = "accepted";
    await poner(para.id, "beto@prueba.test");
    await reinvitar(para.id, SITIO, ANTES);
    expect(vivos()[0].attendees).toEqual(expect.arrayContaining([{ email: "ana@prueba.test", responseStatus: "accepted" }, { email: "beto@prueba.test", responseStatus: "needsAction" }]));
    await poner(de.id, "");
    await reinvitar(de.id, SITIO, ANTES);
    expect(mails()).toEqual(["beto@prueba.test"]);
    await poner(para.id, "");
    await reinvitar(para.id, SITIO, ANTES);
    expect(vivos()).toEqual([]);
    expect((await getDb().select().from(reuniones).where(eq(reuniones.id, id)))[0].invitadas).toEqual([]);
    await poner(de.id, "ana@prueba.test");
    await reinvitar(de.id, SITIO, ANTES);
    expect(mails()).toEqual(["ana@prueba.test"]);
  });
  it("cambiar el mail no toca lo que ya pasó", async () => {
    const { de } = await confirmada({ correo: "ana@prueba.test" }, {});
    await poner(de.id, "nuevo@prueba.test");
    await reinvitar(de.id, SITIO, new Date("2027-01-08T10:00:00-03:00"));
    expect(mails()).toEqual(["ana@prueba.test"]);
  });
  it("borrar los datos saca las reuniones del calendario, y de las pasadas no avisa", async () => {
    const { de } = await confirmada({ correo: "ana@prueba.test" }, {});
    const citas = await confirmadas(de.id);
    await borrarPersona(de.id);
    await desinvitar(citas, new Date("2027-01-09T10:00:00-03:00"));
    expect(vivos()).toEqual([]);
    expect(pedidos.at(-1)).toBe("DELETE none");
  });
  it("si Google no anda, la reunión queda confirmada y no se dice que se mandó", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    caido = true;
    const { de } = await confirmada({ correo: "ana@prueba.test" }, {});
    expect((await misReuniones(de.id))[0]).toMatchObject({ estado: "aceptada", invitacion: { mia: false } });
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls)).not.toContain("@prueba");
  });
  it("sin las variables no manda nada", async () => {
    vi.stubEnv("GOOGLE_CALENDAR_ID", "");
    expect(invitacionesActivas()).toBe(false);
    await confirmada({ correo: "ana@prueba.test" }, {});
    expect(pedidos).toEqual([]);
  });
});
