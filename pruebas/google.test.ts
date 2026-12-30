import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personas } from "@/db/schema";
import type { Evento } from "@/lib/agenda";
import { abrirSello, agendaAlEntrar, calendarioConGoogle, canjear, enLaAgenda, entradaConGoogle, eventosDeGoogle, pedirAGoogle, sellar, type EnCalendario } from "@/lib/google";
import { actualizarPersona, borrarPersona, borrarSesion, cambiarEventos, crearPersona, crearSesion, GoogleRepetido, personaPorGoogle, personaPorToken, vincularGoogle } from "@/lib/personas";
import type { DatosPerfil } from "@/lib/validacion";
import { conBase, persona } from "./base";

conBase();
const VUELTA = "https://sitio.test/entrar/google";
const CALENDARIO = "https://www.googleapis.com/auth/calendar.events.owned.readonly";

beforeEach(() => {
  vi.stubEnv("GOOGLE_ENTRADA_ID", "app-de-prueba");
  vi.stubEnv("GOOGLE_ENTRADA_SECRETO", "secreto-de-prueba");
  vi.stubEnv("GOOGLE_LEE_CALENDARIO", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("la ida a Google", () => {
  it("para entrar no pide el calendario", () => {
    const { url, pedido } = pedirAGoogle("entrar", VUELTA);
    const q = new URL(url).searchParams;
    expect(new URL(url).host).toBe("accounts.google.com");
    expect([q.get("scope"), q.get("redirect_uri"), q.get("state"), q.get("code_challenge_method")]).toEqual(["openid email profile", VUELTA, pedido.estado, "S256"]);
    expect(url).not.toContain(pedido.verificador);
    expect(url).not.toContain("secreto-de-prueba");
  });
  it("el calendario se pide aparte y sin permiso permanente", () => {
    const q = new URL(pedirAGoogle("calendario", VUELTA, "ana@prueba.test").url).searchParams;
    expect(q.get("scope")).toBe(`openid email ${CALENDARIO}`);
    expect(q.get("login_hint")).toBe("ana@prueba.test");
    expect(q.has("access_type")).toBe(false);
  });
  it("al registrarse pide el calendario, salvo que se apague", () => {
    expect(agendaAlEntrar()).toBe(true);
    vi.stubEnv("GOOGLE_AGENDA_AL_ENTRAR", "no");
    expect(agendaAlEntrar()).toBe(false);
    vi.stubEnv("GOOGLE_AGENDA_AL_ENTRAR", "");
    vi.stubEnv("GOOGLE_ENTRADA_ID", "");
    expect(agendaAlEntrar()).toBe(false);
  });
  it("sin las variables no se ofrece, y el calendario tiene su propia llave", () => {
    expect([entradaConGoogle(), calendarioConGoogle()]).toEqual([true, false]);
    vi.stubEnv("GOOGLE_LEE_CALENDARIO", "si");
    expect(calendarioConGoogle()).toBe(true);
    vi.stubEnv("GOOGLE_ENTRADA_SECRETO", "");
    expect([entradaConGoogle(), calendarioConGoogle()]).toEqual([false, false]);
  });
});

describe("la vuelta de Google", () => {
  const datos = { iss: "https://accounts.google.com", aud: "app-de-prueba", exp: Date.now() / 1000 + 600, sub: "123", email: "Ana@Prueba.test", email_verified: true, name: "Ana Prestada" };
  const responde = (cambios: object, scope = "openid email profile") =>
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ access_token: "acceso", scope, id_token: `x.${Buffer.from(JSON.stringify({ ...datos, ...cambios })).toString("base64url")}.x` })));

  it("trae quién es y si dejó ver el calendario", async () => {
    responde({});
    expect(await canjear("codigo", "verificador", VUELTA)).toEqual({ cuenta: { sub: "123", correo: "ana@prueba.test", nombre: "Ana Prestada" }, acceso: "acceso", leeCalendario: false, permiso: null });
    responde({}, `openid ${CALENDARIO}`);
    expect((await canjear("codigo", "verificador", VUELTA)).leeCalendario).toBe(true);
  });
  it("si se pidió solo la agenda, trae el permiso y no dice de quién es", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ access_token: "acceso", refresh_token: "secreto", scope: "https://www.googleapis.com/auth/calendar.freebusy" })));
    const r = await canjear("codigo", "verificador", VUELTA);
    expect(r.cuenta).toBeNull();
    expect(r.permiso).toBeTruthy();
    expect(r.permiso).not.toContain("secreto");
    const conPermiso = { sub: "123", correo: "ana@prueba.test", nombre: "Ana Prestada", permiso: r.permiso! };
    expect(abrirSello(sellar(conPermiso))).toEqual(conPermiso);
  });
  it("no usa un mail sin verificar", async () => {
    responde({ email_verified: false });
    expect((await canjear("codigo", "verificador", VUELTA)).cuenta!.correo).toBe("");
  });
  it("rechaza una respuesta de otra app, vencida o de otro emisor", async () => {
    for (const mal of [{ aud: "otra-app" }, { exp: 1000 }, { iss: "https://malo.test" }, { iss: "https://accounts.google.com.malo.test" }, { sub: "" }]) {
      responde(mal);
      await expect(canjear("codigo", "verificador", VUELTA), JSON.stringify(mal)).rejects.toThrow("no es para esta app");
    }
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 400 }));
    await expect(canjear("codigo", "verificador", VUELTA)).rejects.toThrow("no aceptó");
  });
});

describe("la cuenta mientras carga sus datos", () => {
  const ana = { sub: "123", correo: "ana@prueba.test", nombre: "Ana Ñandú" };
  it("vuelve igual, y no se puede cambiar", () => {
    const sello = sellar(ana);
    expect(abrirSello(sello)).toEqual(ana);
    const otra = Buffer.from(JSON.stringify({ ...ana, sub: "999" })).toString("base64url");
    for (const mal of [undefined, "", "x", `${otra}.${sello.split(".")[1]}`, `${sello.split(".")[0]}.`, `${sello}x`]) expect(abrirSello(mal), String(mal)).toBeNull();
    vi.stubEnv("GOOGLE_ENTRADA_SECRETO", "otro-secreto");
    expect(abrirSello(sello)).toBeNull();
  });
});

describe("los eventos de su calendario", () => {
  const ev = (id: string, nombre: string, hora: string, link = ""): Evento => ({ id, nombre, dia: "2027-01-08", hora, hasta: "", lugar: "", link });
  const AGENDA = [ev("salon", "AI Salon", "17:00", "https://luma.com/abc123"), ev("almuerzo", "El Almuerzo", "12:30"), ev("cena", "Cena de fundadores", "21:00")];
  const suyo = (c: EnCalendario): EnCalendario => ({ status: "confirmed", iCalUID: "x@google.com", summary: "Algo mío", start: { dateTime: "2027-01-08T10:00:00-03:00" }, ...c });
  const van = (...s: EnCalendario[]) => enLaAgenda(s, AGENDA).map((e) => e.id);

  it("los reconoce por el link de Luma, por el archivo de la agenda, o por horario y nombre", () => {
    expect(van(suyo({ description: "Get up-to-date information at: https://luma.com/abc123" }))).toEqual(["salon"]);
    expect(van(suyo({ location: "https://lu.ma/abc123" }))).toEqual(["salon"]);
    expect(van(suyo({ iCalUID: "almuerzo@agenda.test" }))).toEqual(["almuerzo"]);
    expect(van(suyo({ summary: "CENA DE FUNDADORES 🍷", start: { dateTime: "2027-01-09T00:00:00Z" } }))).toEqual(["cena"]);
  });
  it("no se confunde con lo que no es", () => {
    expect(van(suyo({}))).toEqual([]);
    expect(van(suyo({ summary: "Cena de fundadores" }))).toEqual([]);
    expect(van(suyo({ summary: "Cena", start: {} }))).toEqual([]);
    expect(van(suyo({ summary: "", start: { dateTime: "2027-01-08T21:00:00-03:00" } }))).toEqual([]);
  });
  it("saltea los cancelados y los que rechazó", () => {
    const description = "https://luma.com/abc123";
    expect(van(suyo({ description, status: "cancelled" }))).toEqual([]);
    expect(van(suyo({ description, attendees: [{ self: true, responseStatus: "declined" }] }))).toEqual([]);
    expect(van(suyo({ description, attendees: [{ responseStatus: "declined" }, { self: true, responseStatus: "accepted" }] }))).toEqual(["salon"]);
  });
  it("pide solo esos días y solo lo necesario", async () => {
    const fetch = vi.fn(async (url: string, o: RequestInit) => (void [url, o], Response.json({ items: [suyo({ location: "https://luma.com/abc123" })] })));
    vi.stubGlobal("fetch", fetch);
    expect((await eventosDeGoogle("acceso", AGENDA)).map((e) => e.id)).toEqual(["salon"]);
    const u = new URL(fetch.mock.calls[0][0]);
    expect([u.pathname, u.searchParams.get("timeMin"), u.searchParams.get("timeMax")]).toEqual(["/calendar/v3/calendars/primary/events", "2027-01-06T03:00:00.000Z", "2027-01-13T02:59:00.000Z"]);
    expect(u.searchParams.get("fields")).not.toContain("email");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 403 }));
    await expect(eventosDeGoogle("acceso", AGENDA)).rejects.toThrow("403");
  });
});

describe("cuando un evento cambia de id en la agenda", () => {
  it("quien lo había marcado lo conserva, sin repetirlo, y el resto no cambia", async () => {
    const [a, b, c] = [await persona(), await persona(), await persona()];
    const poner = (id: string, eventos: string[]) => getDb().update(personas).set({ eventos }).where(eq(personas.id, id));
    await Promise.all([poner(a.id, ["viejo", "otro"]), poner(b.id, ["viejo", "nuevo"]), poner(c.id, ["otro"])]);
    await cambiarEventos([["viejo", "nuevo"], ["nada", "x"]]);
    await cambiarEventos([]);
    const de = async (id: string) => (await getDb().select().from(personas).where(eq(personas.id, id)))[0].eventos.sort();
    expect(await Promise.all([a, b, c].map((p) => de(p.id)))).toEqual([["nuevo", "otro"], ["nuevo"], ["otro"]]);
  });
});

describe("volver a entrar", () => {
  it("con Google abre otra sesión sin tocar el link privado", async () => {
    const p = await persona();
    await vincularGoogle(p.id, "123");
    expect((await personaPorGoogle("123"))?.id).toBe(p.id);
    expect(await personaPorGoogle("999")).toBeNull();
    const token = await crearSesion(p.id);
    expect((await personaPorToken(token))?.id).toBe(p.id);
    await borrarSesion(token);
    expect(await personaPorToken(token)).toBeNull();
  });
  it("la sesión vence, y se va con la persona", async () => {
    const p = await persona();
    const [vieja, nueva] = [await crearSesion(p.id), await crearSesion(p.id)];
    await getDb().execute(sql`update sesiones set creada = now() - interval '61 days' where token_hash = encode(sha256(${vieja}::bytea), 'hex')`);
    expect(await personaPorToken(vieja)).toBeNull();
    expect((await personaPorToken(nueva))?.id).toBe(p.id);
    await borrarPersona(p.id);
    expect(await personaPorToken(nueva)).toBeNull();
  });
  it("una cuenta de Google es de una sola persona, y editar los datos no la suelta", async () => {
    const datos: Omit<DatosPerfil, "whatsapp"> = { nombre: "Ana", hace: "Vendo.", sabe: [], busco: ["clientes"], ofrezco: ["producto"], dias: ["2027-01-08"], linkedin: "", correo: "", contacto: "aceptar", novedades: false };
    const { id } = await crearPersona({ ...datos, whatsapp: "59890111111" }, "123");
    await expect(crearPersona({ ...datos, whatsapp: "59890222222" }, "123")).rejects.toThrow(GoogleRepetido);
    await actualizarPersona(id, { ...datos, whatsapp: "59890111111", nombre: "Ana Prestada" });
    expect((await personaPorGoogle("123"))?.nombre).toBe("Ana Prestada");
  });
});
