import { describe, expect, it } from "vitest";
import { ics } from "@/lib/calendario";
import { coincidencia } from "@/lib/coincidencias";
import { DIAS, HORAS, inicio } from "@/lib/evento";
import { erroresPorCampo, esquemaPerfil, normalizarLinkedin, normalizarWhatsapp } from "@/lib/validacion";

describe("normalizarWhatsapp", () => {
  it.each([
    ["099 123 456", "59899123456"],
    ["+598 99 123 456", "59899123456"],
    ["+598 099 123 456", "59899123456"],
    ["598 99 123 456", "59899123456"],
    ["+54 9 11 2345-6789", "5491123456789"],
    ["+54 11 2345 6789", "5491123456789"],
    ["0054 9 11 2345 6789", "5491123456789"],
    ["+55 (11) 91234-5678", "5511912345678"],
    ["+1 415 555 0100", "14155550100"],
  ])("%s queda como %s", (entrada, sale) => expect(normalizarWhatsapp(entrada)).toBe(sale));

  it.each(["", "11 2345 6789", "hola", "+12", "+0 99 123 456", "099 123", "+598 99 123 456; drop"])(
    "rechaza «%s»",
    (entrada) => expect(normalizarWhatsapp(entrada)).toBeNull(),
  );
});

describe("normalizarLinkedin", () => {
  it.each([
    ["", ""],
    ["ana-perez", "https://www.linkedin.com/in/ana-perez"],
    ["linkedin.com/in/ana-perez/", "https://www.linkedin.com/in/ana-perez"],
    ["https://uy.linkedin.com/in/ana-perez?utm_source=x", "https://www.linkedin.com/in/ana-perez"],
    ["https://www.linkedin.com/company/acme/about", "https://www.linkedin.com/company/acme"],
  ])("%s queda como %s", (entrada, sale) => expect(normalizarLinkedin(entrada)).toBe(sale));

  it.each(["https://evil.com/in/ana", "https://linkedin.com.evil.com/in/ana", "javascript:alert(1)", "https://linkedin.com/feed"])(
    "rechaza %s",
    (entrada) => expect(normalizarLinkedin(entrada)).toBeNull(),
  );
});

describe("esquemaPerfil", () => {
  const base = {
    nombre: "Ana Pérez", hace: "Hago software para puertos.", sabe: "Logística",
    busco: ["clientes"], ofrezco: ["producto"], dias: ["2027-01-11", "2027-01-08", "2027-01-08"],
    linkedin: "", whatsapp: "099 123 456", correo: "", contacto: "aceptar", novedades: false,
  };
  it("limpia repetidos y ordena los días", () => {
    expect(esquemaPerfil.parse(base).dias).toEqual(["2027-01-08", "2027-01-11"]);
  });
  it("da un mensaje por campo", () => {
    const r = esquemaPerfil.safeParse({ ...base, nombre: "", busco: [], contacto: "", whatsapp: "123", linkedin: "x.com/a" });
    expect(Object.keys(erroresPorCampo(r.error!)).sort()).toEqual(["busco", "contacto", "linkedin", "nombre", "whatsapp"]);
  });
  it("el mail es opcional, pero si está tiene que servir", () => {
    expect(esquemaPerfil.parse(base).correo).toBe("");
    expect(esquemaPerfil.parse({ ...base, correo: "  Ana@Prueba.test " }).correo).toBe("ana@prueba.test");
    for (const correo of ["ana", "ana@prueba", "ana@prueba.test, beto@prueba.test", "Ana <ana@prueba.test>"]) {
      expect(esquemaPerfil.safeParse({ ...base, correo }).success, correo).toBe(false);
    }
  });
  it("no acepta temas inventados ni más de tres", () => {
    expect(esquemaPerfil.safeParse({ ...base, busco: ["otra"] }).success).toBe(false);
    // Lo genérico se busca, pero no se ofrece.
    for (const id of ["red", "no-se"]) {
      expect(esquemaPerfil.safeParse({ ...base, busco: [id] }).success).toBe(true);
      expect(esquemaPerfil.safeParse({ ...base, ofrezco: [id] }).success).toBe(false);
    }
    expect(esquemaPerfil.safeParse({ ...base, busco: ["consejo", "equipo", "socios", "clientes"] }).success).toBe(false);
  });
});

describe("coincidencia", () => {
  it("cruza lo que uno busca con lo que el otro ofrece", () => {
    const r = coincidencia({ busco: ["inversion"], ofrezco: ["ia"] }, { busco: ["ia", "legal"], ofrezco: ["inversion"] });
    expect(r).toEqual({ teSirve: ["inversion"], leServis: ["ia"], red: false, puntos: 4 });
  });
  it("buscar lo mismo no es coincidir", () => {
    expect(coincidencia({ busco: ["ia"], ofrezco: [] }, { busco: ["ia"], ofrezco: [] }).puntos).toBe(0);
  });
});

describe("evento", () => {
  it("los nombres de los días coinciden con el calendario", () => {
    for (const d of DIAS) {
      const real = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Montevideo" }).format(inicio(d.id, "12:00"));
      expect(real.replace(",", "")).toBe(`${d.nombre.toLowerCase()} ${d.numero} de enero`);
    }
  });
  it("va de 9:00 a 20:30", () => expect([HORAS[0], HORAS.at(-1)]).toEqual(["09:00", "20:30"]));
});

describe("calendario", () => {
  it("pasa la hora de Uruguay a UTC, escapa el texto y corta líneas largas", () => {
    const texto = ics({ id: "x", dia: "2027-01-11", hora: "20:30", lugar: "Parada 5; Mansa, sombra", nota: `línea\nBEGIN:VEVENT ${"ñ".repeat(80)}` }, "Ana");
    expect(texto).toContain("DTSTART:20270111T233000Z\r\nDTEND:20270111T234500Z");
    expect(texto).toContain("LOCATION:Parada 5\\; Mansa\\, sombra");
    expect(texto.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
    for (const l of texto.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
  });
});
