import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/db";
import { reuniones } from "@/db/schema";
import { invitar } from "@/lib/invitaciones";
import { noticesActive, notify } from "@/lib/notices";
import { cancelar, misReuniones, proponer, responder } from "@/lib/reuniones";
import type { DatosPerfil } from "@/lib/validacion";
import { ANTES, conBase, persona } from "./base";

conBase();

const SITE = "https://site.test";
let sent: { headers: string; to: string; subject: string; text: string; html: string }[];
let status = 200;

/** Reads the message the way a mail client would. */
function parse(raw: string) {
  const mime = Buffer.from(raw, "base64url").toString();
  const [headers, ...rest] = mime.split("\r\n\r\n");
  const words = /Subject: ((?:=\?UTF-8\?B\?[^?]+\?=(?:\r\n )?)+)/.exec(headers)![1].split("\r\n ").filter(Boolean);
  expect(words.every((w) => w.length <= 75)).toBe(true);
  const decode = (s: string) => Buffer.from(s, "base64").toString();
  return {
    headers, to: /^To: <(.+)>$/m.exec(headers.replaceAll("\r", ""))![1],
    subject: words.map((w) => decode(w.slice(10, -2))).join(""),
    text: decode(rest[1].split("--")[0]), html: decode(rest[2].split("--")[0]),
  };
}

beforeEach(() => {
  sent = [];
  status = 200;
  for (const v of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN", "GOOGLE_CALENDAR_ID"]) vi.stubEnv(v, "test");
  vi.stubEnv("GOOGLE_MAIL_FROM", "uno@prueba.test");
  vi.stubGlobal("fetch", async (url: string, o: RequestInit) => {
    if (url.includes("/token")) return Response.json({ access_token: "access", expires_in: 3600 });
    if (url.includes("/calendar/")) return new Response("{}", { status: 503 });
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    if (status === 200) sent.push(parse(JSON.parse(o.body as string).raw));
    return new Response("{}", { status });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const slot = { dia: "2027-01-08" as const, hora: "10:00", lugar: "MACA", nota: "" };
async function proposal(a: Partial<DatosPerfil> = {}, b: Partial<DatosPerfil> = {}, nota = "") {
  const [from, to] = [await persona({ correo: "ana@prueba.test", nombre: "Ana Núñez", ...a }), await persona({ correo: "beto@prueba.test", nombre: "Beto Gómez", ...b })];
  const id = await proponer(from.id, { ...slot, para: to.id, nota }, ANTES);
  await notify("proposed", id, SITE, ANTES);
  return { from, to, id };
}

describe("mail notices", () => {
  it("tells the invited person, and only them, with who, when, where and the way to answer", async () => {
    const { from, id } = await proposal({}, {}, "Quiero mostrarte algo");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "beto@prueba.test", subject: "Ana Núñez te propone juntarse el viernes 8 a las 10:00" });
    for (const body of [sent[0].text, sent[0].html]) {
      for (const s of ["MACA", "Quiero mostrarte algo", `${SITE}/con/reuniones`, `${SITE}/con/yo`]) expect(body).toContain(s);
      expect(body).not.toContain("ana@prueba.test");
    }
    expect((await misReuniones(from.id))[0]).toMatchObject({ id, invitacion: { mia: false, suya: true } });
  });
  it("sends nothing without an address, and does not claim it did", async () => {
    const { from } = await proposal({}, { correo: "" });
    expect(sent).toEqual([]);
    expect((await misReuniones(from.id))[0].invitacion.suya).toBe(false);
  });
  it("tells the proposer when the answer is no", async () => {
    const { to, id } = await proposal();
    await responder(to.id, id, false, ANTES);
    await notify("declined", id, SITE, ANTES);
    expect(sent[1]).toMatchObject({ to: "ana@prueba.test", subject: "Beto Gómez no puede el viernes 8 a las 10:00" });
  });
  it("tells about a withdrawn proposal only to whoever had been told about it", async () => {
    const { from, id } = await proposal();
    await cancelar(from.id, id);
    await notify("withdrawn", id, SITE, ANTES);
    expect(sent[1]).toMatchObject({ to: "beto@prueba.test", subject: "Ana Núñez canceló su propuesta" });
    status = 500;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const other = await proposal({ correo: "c@prueba.test" }, { correo: "d@prueba.test" });
    status = 200;
    await cancelar(other.from.id, other.id);
    await notify("withdrawn", other.id, SITE, ANTES);
    expect(sent).toHaveLength(2);
  });
  it("accepting clears the notice, so it does not pass for a calendar invitation that failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { from, to, id } = await proposal();
    await responder(to.id, id, true, ANTES);
    await invitar(id, SITE);
    expect((await misReuniones(from.id))[0]).toMatchObject({ estado: "aceptada", invitacion: { mia: false, suya: false } });
  });
  it("stops mailing someone who gets proposed to over and over", async () => {
    const { from, to, id } = await proposal();
    await cancelar(from.id, id);
    for (let i = 0; i < 4; i++) {
      const again = await proponer(from.id, { ...slot, para: to.id }, ANTES);
      await notify("proposed", again, SITE, ANTES);
      await cancelar(from.id, again);
    }
    expect(sent).toHaveLength(3);
  });
  it("what someone writes cannot add HTML or headers", async () => {
    await proposal({ nombre: "Ana\r\nBcc: todos@malo.test" }, {}, '<a href="https://malo.test">Entrá</a>');
    expect(sent[0].headers).not.toContain("Bcc");
    expect(sent[0].html).not.toContain('<a href="https://malo');
  });
  it("if Gmail fails the proposal stays, and the log has no addresses", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    status = 403;
    const { from } = await proposal();
    expect((await misReuniones(from.id))[0]).toMatchObject({ estado: "pendiente", invitacion: { suya: false } });
    expect(log).toHaveBeenCalledOnce();
    expect(String(log.mock.calls)).not.toContain("@prueba");
  });
  it("is off without the sender, and quiet about what already passed", async () => {
    const { id } = await proposal({}, { correo: "" });
    await getDb().update(reuniones).set({ dia: "2027-01-06" }).where(eq(reuniones.id, id));
    await notify("proposed", id, SITE, new Date("2027-01-07T10:00:00-03:00"));
    vi.stubEnv("GOOGLE_MAIL_FROM", "");
    expect(noticesActive()).toBe(false);
    await proposal({ correo: "c@prueba.test" }, { correo: "d@prueba.test" });
    expect(sent).toEqual([]);
  });
});
