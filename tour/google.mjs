// Reemplaza a Google en el servidor del tour: ningún pedido sale a internet, así que no hay cuentas ni invitaciones reales.
import { readFileSync } from "node:fs";

const real = globalThis.fetch;
const eventos = new Map();
const agenda = JSON.parse(readFileSync("src/lib/agenda.json", "utf8"));
const PERMISOS = {
  calendario: "https://www.googleapis.com/auth/calendar.events.owned.readonly",
  agenda: "https://www.googleapis.com/auth/calendar.freebusy",
};

const cuenta = () => Buffer.from(JSON.stringify({
  iss: "https://accounts.google.com", aud: process.env.GOOGLE_ENTRADA_ID, exp: Date.now() / 1000 + 600,
  sub: "sub-ana", email: "ana@prueba.test", email_verified: true, name: "Ana Prestada",
})).toString("base64url");

/** Lo que Ana ya tiene en su calendario: dos eventos de la agenda y algo personal, que no tiene que aparecer en la app. */
function suCalendario() {
  const de = (id) => agenda.find((e) => e.id === id);
  const [salon, almuerzo] = [de("ai-salon-punta-del-este"), de("el-almuerzo")];
  return [
    { iCalUID: "evt-1@events.lu.ma", status: "confirmed", summary: salon.nombre, description: salon.link, start: { dateTime: `${salon.dia}T${salon.hora}:00-03:00` } },
    { iCalUID: "2@google.com", status: "confirmed", summary: almuerzo.nombre, start: { dateTime: `${almuerzo.dia}T${almuerzo.hora}:00-03:00` } },
    { iCalUID: "3@google.com", status: "confirmed", summary: "Dentista", start: { dateTime: "2027-01-08T12:00:00-03:00" } },
  ];
}

globalThis.fetch = async (pedido, o = {}) => {
  const url = new URL(String(pedido?.url ?? pedido));
  if (!/(^|\.)(googleapis|google)\.com$/.test(url.host)) return real(pedido, o);
  if (url.host === "oauth2.googleapis.com") {
    const code = String(o.body?.get?.("code") ?? "");
    return Response.json({ access_token: "tour", refresh_token: "tour", expires_in: 3600, id_token: `x.${cuenta()}.x`, scope: PERMISOS[code] ?? "openid email profile" });
  }
  // Los ratos ocupados de quien haya abierto su agenda con Google.
  if (url.pathname.endsWith("/freeBusy")) {
    const rato = (dia, a, b) => ({ start: `2027-01-${dia}T${a}:00-03:00`, end: `2027-01-${dia}T${b}:00-03:00` });
    return Response.json({ calendars: { primary: { busy: [rato("08", "12:00", "13:00"), rato("08", "17:00", "20:00"), rato("09", "10:00", "11:30"), rato("10", "13:00", "16:00")] } } });
  }
  if (url.pathname.endsWith("/calendars/primary/events")) return Response.json({ items: suCalendario() });
  if (url.host === "gmail.googleapis.com") return Response.json({ id: "tour" });
  const id = url.pathname.split("/events/")[1];
  if (o.method === "POST") {
    const e = JSON.parse(o.body);
    if (eventos.has(e.id)) return new Response("{}", { status: 409 });
    eventos.set(e.id, e);
    return Response.json(e);
  }
  const e = eventos.get(id);
  if (!e) return new Response("{}", { status: 404 });
  if (o.method === "PUT") eventos.set(id, { id, ...JSON.parse(o.body) });
  if (o.method !== "DELETE") return Response.json(eventos.get(id));
  eventos.delete(id);
  return new Response(null, { status: 204 });
};
