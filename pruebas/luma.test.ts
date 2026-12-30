import { afterEach, describe, expect, it, vi } from "vitest";
import type { Evento } from "@/lib/agenda";
import { anotada, eventosDeLuma, linkDeLuma } from "@/lib/luma";

const LINK = "webcal://api2.luma.com/ics/get?entity=user&id=usr-inventado";
const DIRECTO = "https://api2.luma.com/ics/get?entity=user&id=usr-inventado";
const ev = (id: string, link: string): Evento => ({ id, nombre: id, dia: "2027-01-07", hora: "08:30", hasta: "", lugar: "", link });
const AGENDA = [ev("surf", "https://luma.com/d2k301im"), ev("salon", "https://luma.com/abc?utm_source=agenda"), ev("otro", "https://luma.com/zzz"), ev("web", "https://otro.com/d2k301im")];

/** Copiado de cómo los arma Luma, con el link cortado entre dos renglones. */
const evento = (link: string, estado = "TENTATIVE") => `BEGIN:VEVENT\r\nDTSTART:20270107T113000Z\r\nUID:evt-x@events.lu.ma\r\nSUMMARY:Board Meeting\r\nDESCRIPTION:Get up-to-date information at: ${link.slice(0, 20)}\r\n ${link.slice(20)}\\n\\nAddress:\\nPunta del Este\r\nSTATUS:${estado}\r\nEND:VEVENT`;
const ics = (...e: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...e, "END:VCALENDAR"].join("\r\n");

afterEach(() => vi.unstubAllGlobals());

describe("el link de Luma", () => {
  it("sirve copiado de Apple, de Google o de Outlook", () => {
    const c = encodeURIComponent(LINK);
    for (const l of [LINK, DIRECTO, ` ${LINK} `, `https://calendar.google.com/calendar/u/0/r?cid=${c}`, `https://calendar.google.com/calendar/r?cid=${LINK}`, `https://outlook.live.com/calendar/0/addfromweb?url=${c}&name=Luma`]) {
      const u = linkDeLuma(l);
      expect([u.origin, u.pathname, u.searchParams.get("entity"), u.searchParams.get("id")], l).toEqual(["https://api2.luma.com", "/ics/get", "user", "usr-inventado"]);
    }
  });
  it("no le pide nada a otra dirección", () => {
    for (const l of ["", "hola", "https://luma.com/settings", "http://127.0.0.1/ics/get?a=b", "https://api2.luma.com.malo.test/ics/get?a=b", "https://malo.test/api2.luma.com/ics/get?a=b", "https://api2.luma.com@malo.test/ics/get?a=b", "https://api2.luma.com/otra?a=b", "%3A%2F%2F%"]) {
      expect(() => linkDeLuma(l), l).toThrow("Ese no es el link");
    }
  });
  it("avisa si es el de un calendario público, que marcaría todo", () => {
    expect(() => linkDeLuma("https://api.lu.ma/ics/get?entity=calendar&id=cal-x")).toThrow("calendario público");
  });
});

describe("los eventos en los que ya se anotó", () => {
  it("los reconoce por su link, aunque venga cortado o con agregados", () => {
    expect(anotada(ics(evento("https://luma.com/d2k301im"), evento("https://lu.ma/abc?pk=g-1")), AGENDA).map((e) => e.id)).toEqual(["surf", "salon"]);
  });
  it("saltea los cancelados y los que no están en la agenda", () => {
    expect(anotada(ics(evento("https://luma.com/d2k301im", "CANCELLED"), evento("https://luma.com/de-otra-ciudad")), AGENDA)).toEqual([]);
  });
  it("dice qué pasó si Luma no reconoce el link o no anda", async () => {
    const responde = (r: () => Promise<Response>) => vi.stubGlobal("fetch", r);
    responde(async () => new Response("{}", { status: 404 }));
    await expect(eventosDeLuma(LINK, AGENDA)).rejects.toThrow("no reconoce");
    responde(async () => { throw new Error("sin red"); });
    await expect(eventosDeLuma(LINK, AGENDA)).rejects.toThrow("no respondió");
    responde(async () => new Response("<html>"));
    await expect(eventosDeLuma(LINK, AGENDA)).rejects.toThrow("no respondió");
    responde(async () => new Response(ics(evento("https://luma.com/zzz"))));
    expect((await eventosDeLuma(LINK, AGENDA)).map((e) => e.id)).toEqual(["otro"]);
  });
});
