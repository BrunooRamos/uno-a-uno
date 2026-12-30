import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import copia from "@/lib/agenda.json";
import detalles from "@/lib/detalles.json";
import { completar, esLuma, juntar, leerAgenda, leerTomi, type Detalles, type Evento } from "@/lib/agenda";
import { coincidenEn } from "@/lib/coincidencias";
import { EVENTO_PRINCIPAL } from "@/lib/evento";
import { esquemaPerfil } from "@/lib/validacion";

const ics = (...eventos: string[]) => ["BEGIN:VCALENDAR", "BEGIN:VTIMEZONE", "DTSTART:19700101T000000", "END:VTIMEZONE", ...eventos.map((e) => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT`), "END:VCALENDAR"].join("\r\n");
const evento = (cambios: Record<string, string> = {}) =>
  Object.entries({ UID: "ai-salon@x", "DTSTART;TZID=America/Montevideo": "20270108T170000", "DTEND;TZID=America/Montevideo": "20270108T200000", SUMMARY: "AI Salon", LOCATION: "San Rafael\\, Punta del Este", URL: "https://luma.com/abc", ...cambios })
    .map(([k, v]) => `${k}:${v}`).join("\r\n");

describe("leerAgenda", () => {
  it("lee nombre, horario, lugar y link", () => {
    expect(leerAgenda(ics(evento()))).toEqual([
      { id: "ai-salon", nombre: "AI Salon", dia: "2027-01-08", hora: "17:00", hasta: "20:00", lugar: "San Rafael, Punta del Este", link: "https://luma.com/abc" },
    ]);
  });
  it("une los renglones cortados", () => {
    expect(leerAgenda(ics(evento({ SUMMARY: "Networking con Pro\r\n pósito" })))[0].nombre).toBe("Networking con Propósito");
  });
  it("saca la coletilla de Punta, y deja los nombres que la llevan adentro", () => {
    const nombre = (SUMMARY: string) => leerAgenda(ics(evento({ SUMMARY })))[0].nombre;
    expect(["AI Salon | Punta del Este", "El Almuerzo ✦ Punta Tech", "La Peña - Punta Tech 2027", "Punta Tech Meetup '27 · Main Event"].map(nombre)).toEqual(["AI Salon", "El Almuerzo", "La Peña", "Punta Tech Meetup '27 · Main Event"]);
  });
  it("saltea lo cancelado, lo roto y lo que cae fuera de la semana", () => {
    expect(leerAgenda(ics(evento({ STATUS: "CANCELLED" }), evento({ SUMMARY: "" }), evento({ UID: "<script>@x" }), evento({ "DTSTART;TZID=America/Montevideo": "20270113T170000" })))).toEqual([]);
    expect(leerAgenda("<html>caído</html>")).toEqual([]);
  });
  it("no deja pasar links que no sean https", () => {
    expect(leerAgenda(ics(evento({ URL: "javascript:alert(1)" })))[0].link).toBe("");
  });
  it("ordena por día y hora", () => {
    expect(leerAgenda(ics(evento(), evento({ UID: "antes@x", "DTSTART;TZID=America/Montevideo": "20270107T190000" }))).map((e) => e.id)).toEqual(["antes", "ai-salon"]);
  });
  it("la copia guardada tiene eventos, sin repetir, y el principal", () => {
    expect(new Set(copia.map((e) => e.id)).size).toBe(copia.length);
    expect(copia.some((e) => e.id === EVENTO_PRINCIPAL)).toBe(true);
  });
});

describe("la segunda lista", () => {
  const tomi = (cambios: Record<string, string>, tipo?: Evento["tipo"]) =>
    leerTomi(ics(["UID:bresh-2027-01-06@x", "DTSTART:20270107T025900Z", "DTEND:20270107T085900Z", "SUMMARY:Bresh", "LOCATION:Open Park\\, La Barra\\, Punta del Este", "URL:https://entradas.test/bresh"].map((l) => {
      const k = l.split(/[:;]/)[0];
      return k in cambios ? cambios[k] : l;
    }).join("\r\n")), tipo)[0];
  it("pasa los horarios a los de Uruguay, aunque cambie el día, y saca lo que repite", () => {
    expect(tomi({}, "fiesta")).toEqual({ id: "bresh-2027-01-06", nombre: "Bresh", dia: "2027-01-06", hora: "23:59", hasta: "05:59", lugar: "Open Park, La Barra", link: "https://entradas.test/bresh", tipo: "fiesta" });
  });
  it("no inventa cuándo termina ni a qué hora es", () => {
    expect(tomi({ DTEND: "DTEND:20270107T045900Z" })).toMatchObject({ hora: "23:59", hasta: "" });
    expect(tomi({ DTSTART: "DTSTART;VALUE=DATE:20270108", DTEND: "DTEND;VALUE=DATE:20270109" })).toMatchObject({ dia: "2027-01-08", hora: "", hasta: "" });
  });
  it("acepta identificadores con tildes", () => {
    expect(tomi({ UID: "UID:100-años-de-taracá@x" }).id).toBe("100-anos-de-taraca");
  });
});

describe("juntar las dos listas", () => {
  const ev = (id: string, nombre: string, hora: string, mas: Partial<Evento> = {}): Evento => ({ id, nombre, dia: "2027-01-08", hora, hasta: "", lugar: "", link: "", ...mas });
  const ids = (a: Evento[], b: Evento[]) => juntar(a, b).eventos.map((e) => e.id);

  it("reconoce el mismo evento por su página, y completa lo que falta", () => {
    const { eventos, mismos } = juntar([ev("salon", "AI Salon", "17:00", { link: "https://luma.com/abc?utm=z" })], [ev("t", "Otro nombre", "17:00", { link: "https://www.lu.ma/ABC", lugar: "San Rafael", hasta: "20:00", tipo: "fiesta" })]);
    expect(eventos).toEqual([ev("salon", "AI Salon", "17:00", { link: "https://luma.com/abc?utm=z", lugar: "San Rafael", hasta: "20:00", tipo: "fiesta" })]);
    expect(mismos).toEqual([["t", "salon"]]);
  });
  it("si el horario no coincide, vale el de la segunda", () => {
    const [e] = juntar([ev("lazo", "Lazo", "19:30", { hasta: "22:30", link: "https://luma.com/lazo" })], [ev("t", "Lazo", "17:00", { hasta: "20:00", link: "https://luma.com/lazo" })]).eventos;
    expect([e.id, e.hora, e.hasta]).toEqual(["lazo", "17:00", "20:00"]);
    expect(juntar([ev("a", "Sunset Uno", "19:00")], [ev("t", "Sunset Uno", "")]).eventos[0].hora).toBe("19:00");
  });
  it("sin página propia, los reconoce por día, hora parecida y nombre", () => {
    expect(ids([ev("a", "Sunset ARCAP - URUCAP", "19:00")], [ev("t", "Investors Day: sunset de ARCAP y URUCAP", "18:30")])).toEqual(["a"]);
    expect(ids([ev("a", "Sunset en Maximstore", "19:00")], [ev("t", "Sunset Maximstore", "19:00")])).toEqual(["a"]);
    expect(ids([ev("a", "Radar Show", "10:00")], [ev("t", "Radar Show", "20:00")])).toHaveLength(2);
    expect(ids([ev("a", "Radar Show", "10:00")], [ev("t", "Radar Show", "10:00", { dia: "2027-01-09" })])).toHaveLength(2);
  });
  it("no junta los que solo se parecen", () => {
    expect(ids([ev("main", "Punta Tech Meetup '27 · Main Event", "18:00")], [ev("t", "W Meetup", "20:30")])).toHaveLength(2);
    expect(ids([ev("nv", "North Valley 2027 · Main Event", "19:00")], [ev("t", "North Valley Sunset", "18:00")])).toHaveLength(2);
    expect(ids([ev("a", "Sunset", "19:00")], [ev("t", "AI Sunset Party by Caramel", "18:30")])).toHaveLength(2);
  });
  it("una página que comparten varios no alcanza, y no reemplaza a la propia", () => {
    const sitio = "https://sitio.test/#eventos";
    const { eventos } = juntar([ev("a", "Apertura", "20:00", { link: sitio }), ev("b", "Bienvenida", "21:00", { link: sitio })], [ev("t", "Cierre", "20:00", { link: sitio }), ev("u", "Apertura", "20:00", { link: "https://sitio.test/apertura" })]);
    expect(eventos.map((e) => [e.id, e.link])).toEqual([["a", "https://sitio.test/apertura"], ["t", sitio], ["b", sitio]]);
  });
  it("lo que está en una sola queda, y sin hora va al final del día", () => {
    expect(ids([ev("a", "Uno", "21:00")], [ev("t", "Dos", ""), ev("u", "Tres", "09:00")])).toEqual(["u", "a", "t"]);
  });
});

it("reconoce los links de Luma y no los que se le parecen", () => {
  expect(["https://luma.com/a", "https://lu.ma/a", "https://luma.com.otro.com/a", "https://otro.com/luma.com/"].map(esLuma)).toEqual([true, true, false, false]);
});

it("dice en qué eventos coinciden", () => {
  expect([[], ["A"], ["A", "B"], ["A", "B", "C"]].map(coincidenEn)).toEqual(["", "Los dos piensan ir a A.", "Los dos piensan ir a A y a otro evento.", "Los dos piensan ir a A y a 2 eventos más."]);
});

describe("de qué sabe", () => {
  const leer = (sabe: string) => esquemaPerfil.shape.sabe.safeParse(sabe);
  it("separa por comas, limpia y no repite", () => {
    expect(leer(" Fintech,  datos   clínicos , fintech,").data).toEqual(["fintech", "datos clínicos"]);
    expect(leer("").data).toEqual([]);
  });
  it("avisa si son muchas o muy largas", () => {
    expect(leer("a, b, c, d").success).toBe(false);
    expect(leer("x".repeat(41)).success).toBe(false);
  });
});

describe("completar con la página de cada evento", () => {
  const e = (id: string, cambios: Partial<Evento> = {}): Evento => ({ id, nombre: `Evento ${id}`, dia: "2027-01-09", hora: "12:30", hasta: "15:00", lugar: "", link: `https://x.test/${id}`, ...cambios });
  it("suma imagen y link de Luma, y corrige la hora", () => {
    const porId = { a: { afiche: true as const, luma: "https://luma.com/a", horario: { decia: "12:30", hora: "13:00", hasta: "16:00" } } };
    expect(completar([e("a"), e("b")], { porId, sumados: [] }).eventos).toEqual([e("b"), { ...e("a"), afiche: true, link: "https://luma.com/a", hora: "13:00", hasta: "16:00" }]);
  });
  it("si la lista cambia la hora después, vale la lista", () => {
    const porId = { a: { horario: { decia: "12:30", hora: "13:00", hasta: "" } } };
    expect(completar([e("a", { hora: "18:00" })], { porId, sumados: [] }).eventos[0].hora).toBe("18:00");
  });
  it("un evento sumado a mano no se repite cuando aparece en la lista", () => {
    const sumado = e("luma-z", { link: "https://luma.com/z" });
    expect(completar([e("a")], { porId: {}, sumados: [sumado] }).eventos).toHaveLength(2);
    const r = completar([e("zeta", { link: "https://luma.com/z" })], { porId: {}, sumados: [sumado] });
    expect([r.eventos.length, r.mismos]).toEqual([1, [["luma-z", "zeta"]]]);
  });
  it("saca el que está dos veces, y quien lo marcó pasa al que queda", () => {
    const repetidos = [{ id: "a", de: "b", link: "https://x.test/a" }];
    const con = (cambios: Partial<Evento>) => completar([e("a", cambios), e("b")], { porId: {}, sumados: [], repetidos });
    expect([con({}).eventos.map((x) => x.id), con({}).mismos]).toEqual([["b"], [["a", "b"]]]);
    // Si después tiene su propia página o es otro día, eran dos.
    expect([con({ link: "https://luma.com/a" }), con({ dia: "2027-01-10" })].map((r) => [r.eventos.length, r.mismos])).toEqual([[2, []], [2, []]]);
    expect(completar([e("a")], { porId: {}, sumados: [], repetidos }).eventos).toHaveLength(1);
  });
  it("los tres arreglos del 30 de diciembre están en la agenda", () => {
    const { eventos } = completar(copia as Evento[], detalles as Detalles);
    const horario = (id: string) => eventos.filter((x) => x.id === id).map((x) => [x.hora, x.hasta]);
    expect([horario("embajada-israel"), horario("networking-cocktail-israel-edition"), horario("lazo-the-call"), horario("luma-5v0yj083")])
      .toEqual([[], [["18:00", "19:30"]], [["13:00", "15:00"]], [["17:00", "18:30"]]]);
  });
  it("cada imagen anotada existe", () => {
    const conImagen = Object.entries((detalles as Detalles).porId).filter(([, d]) => d.afiche).map(([id]) => id);
    expect(conImagen.length).toBeGreaterThan(50);
    expect(conImagen.filter((id) => !existsSync(`public/afiches/${id}.webp`))).toEqual([]);
  });
});
