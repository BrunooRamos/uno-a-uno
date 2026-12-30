import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db";
import { personas, reuniones, sesiones } from "@/db/schema";
import { BORRADO, DIAS, fechaBorrado, inicio } from "@/lib/evento";
import { invitar } from "@/lib/invitaciones";
import { borrarTodo } from "@/lib/limpieza";
import { crearSesion } from "@/lib/personas";
import { proponer, responder } from "@/lib/reuniones";
import vercel from "../vercel.json";
import { ANTES, conBase, persona } from "./base";

conBase();
const DIA = new Date(`${BORRADO}T06:00:00-03:00`);
let pedidos: string[];
let estado: number;

beforeEach(() => {
  pedidos = [];
  estado = 204;
  for (const v of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GOOGLE_CALENDAR_ID"]) vi.stubEnv(v, "de-prueba");
  vi.stubGlobal("fetch", async (url: string, o: RequestInit = {}) => {
    const u = new URL(url);
    if (u.host === "oauth2.googleapis.com") return Response.json({ access_token: "acceso", expires_in: 3600 });
    pedidos.push(`${o.method} ${u.pathname.replace(/[0-9a-f]{32}/, "ID")}${u.search}`);
    return o.method === "DELETE" ? new Response(estado === 204 ? null : "{}", { status: estado }) : Response.json({});
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function cargar() {
  const [a, b] = [await persona({ correo: "ana@prueba.test" }), await persona()];
  const id = await proponer(a.id, { para: b.id, dia: "2027-01-08", hora: "10:00", lugar: "MACA", nota: "" }, ANTES);
  await responder(b.id, id, true, ANTES);
  await invitar(id, "https://sitio.test");
  await crearSesion(a.id);
  pedidos = [];
}
const cuantos = async () => (await Promise.all([personas, reuniones, sesiones].map((t) => getDb().$count(t)))).join();

describe("el borrado de todo", () => {
  it("es 30 días después del último día, y se anuncia con esa fecha", () => {
    expect(+inicio(BORRADO, "00:00") - +inicio(DIAS.at(-1)!.id, "00:00")).toBe(30 * 24 * 3600_000);
    expect([fechaBorrado(), fechaBorrado("en-US")]).toEqual(["11 de febrero de 2027", "February 11, 2027"]);
  });
  it("un minuto antes no toca nada", async () => {
    await cargar();
    expect(await borrarTodo(new Date(+inicio(BORRADO, "00:00") - 60_000))).toBe("todavía no");
    expect([await cuantos(), pedidos]).toEqual(["2,1,1", []]);
  });
  it("ese día borra personas, reuniones, sesiones y el calendario, sin mandar avisos", async () => {
    await cargar();
    expect(await borrarTodo(DIA)).toBe("borrado");
    expect(await cuantos()).toBe("0,0,0");
    expect(pedidos).toEqual(["DELETE /calendar/v3/calendars/de-prueba/events/ID?sendUpdates=none", "DELETE /calendar/v3/calendars/de-prueba"]);
  });
  it("si Google falla, igual borra la base, lo informa, y al otro día reintenta", async () => {
    await cargar();
    estado = 500;
    await expect(borrarTodo(DIA)).rejects.toThrow("500");
    expect(await cuantos()).toBe("0,0,0");
    estado = 204;
    pedidos = [];
    expect(await borrarTodo(new Date(+DIA + 24 * 3600_000))).toBe("borrado");
    expect(pedidos).toEqual(["DELETE /calendar/v3/calendars/de-prueba"]);
    estado = 404;
    expect(await borrarTodo(new Date(+DIA + 48 * 3600_000))).toBe("borrado");
  });
  it("está programado todos los días, sin dirección pública", () => {
    expect(vercel.schedules.limpieza).toEqual({ schedule: "0 6 * * *", timezone: "America/Montevideo", function: "api/limpieza" });
    expect(vercel.functions["src/app/api/limpieza/route.ts"].experimentalTriggers).toEqual([{ type: "schedule/v1beta" }]);
  });
});
