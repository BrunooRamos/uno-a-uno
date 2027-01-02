import "server-only";
import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { personas, reuniones, type Persona, type Reunion } from "@/db/schema";
import { dia, inicio } from "./evento";
import { cuenta, plano, PACIENCIA_MS, token } from "./invitaciones";
import { A_COORDINAR } from "./validacion";
import { primerNombre } from "./whatsapp";

/**
 * Mail for what Google Calendar does not cover: a proposal arrived, it was turned down, or it was withdrawn.
 * Confirmed meetings and their cancellations already reach people as calendar invitations (see invitaciones.ts).
 * Goes out through the Gmail API from the same Google account. Off until `GOOGLE_MAIL_FROM` is set.
 */
const sender = () => process.env.GOOGLE_MAIL_FROM?.trim() || null;
export const noticesActive = () => cuenta() !== null && sender() !== null;

/** Proposing and withdrawing in a loop must not flood anyone, nor use up the account's daily quota (500 in Gmail). */
const MAX_PER_PAIR = 3;
const MAX_PER_DAY = 30;

type Kind = "proposed" | "declined" | "withdrawn";
type Mail = { subject: string; lines: string[]; button: { text: string; href: string }; footer: string };

/** «el viernes 8 a las 10:00» */
const when = (r: Pick<Reunion, "dia" | "hora">) => `el ${dia(r.dia)?.nombre.toLowerCase()} ${dia(r.dia)?.numero} a las ${r.hora}`;

export function compose(kind: Kind, r: Pick<Reunion, "dia" | "hora" | "lugar" | "nota" | "paraId">, other: Pick<Persona, "nombre" | "hace">, site: string): Mail {
  const name = primerNombre(other.nombre);
  const footer = `No respondas este mail, que no le llega a ${name}. Te llega porque dejaste tu mail en Uno a uno. Si lo borrás no te mandamos más, y las reuniones confirmadas salen de tu calendario: ${site}/con/yo`;
  const meetings = `${site}/con/reuniones`;
  if (kind === "declined") {
    return { subject: `${other.nombre} no puede ${when(r)}`, lines: [`Le habías propuesto juntarse ${when(r)}. Podés proponerle otro horario.`], button: { text: "Ver mis reuniones", href: meetings }, footer };
  }
  if (kind === "withdrawn") {
    return { subject: `${other.nombre} canceló su propuesta`, lines: [`Te había propuesto juntarse ${when(r)}. No tenés que hacer nada.`], button: { text: "Ver mis reuniones", href: meetings }, footer };
  }
  return {
    subject: `${other.nombre} te propone juntarse ${when(r)}`,
    lines: [
      other.hace,
      r.lugar === A_COORDINAR ? "El lugar lo arreglan después." : `Lugar: ${r.lugar}`,
      ...(r.nota ? [`${name} escribió: «${r.nota}»`] : []),
    ],
    button: { text: "Responderle", href: meetings },
    footer,
  };
}

export function toHtml({ subject, lines, button, footer }: Mail): string {
  const p = (s: string, style: string) => `<p style="margin:0 0 16px;${style}">${plano(s).replace(/\n/g, "<br>")}</p>`;
  return `<!doctype html><html lang="es"><body style="margin:0;padding:32px 20px;background:#f0f0f0;color:#0b0b0f;font-family:Arial,Helvetica,sans-serif"><div style="max-width:480px;margin:0 auto">${
    p("Uno a uno", "font-size:15px;font-weight:bold")}<h1 style="margin:0 0 20px;font-size:28px;line-height:1.1">${plano(subject)}</h1>${
    lines.map((l) => p(l, "font-size:17px;line-height:1.4")).join("")}<p style="margin:24px 0 32px"><a href="${plano(button.href)}" style="display:inline-block;padding:14px 24px;background:#0b0b0f;color:#f0f0f0;font-size:17px;font-weight:bold;text-decoration:none">${plano(button.text)}</a></p>${
    p(footer, "font-size:13px;line-height:1.4;color:#4a4a52")}</div></body></html>`;
}

const toText = ({ subject, lines, button, footer }: Mail) => [subject, ...lines, `${button.text}: ${button.href}`, footer].join("\n\n");

/** RFC 2047. Names have accents, and each encoded word takes 75 characters at most. Encoding also keeps line breaks out of the headers. */
function header(text: string): string {
  const words: string[] = [""];
  for (const ch of text) {
    if (Buffer.byteLength(words.at(-1)! + ch) > 39) words.push("");
    words[words.length - 1] += ch;
  }
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString("base64")}?=`).join("\r\n ");
}

const base64Lines = (s: string) => Buffer.from(s).toString("base64").replace(/.{76}/g, "$&\r\n");

export function toMime(from: string, to: string, mail: Mail): string {
  const boundary = "uno-a-uno-parts";
  const part = (type: string, body: string) => [`--${boundary}`, `Content-Type: ${type}; charset=utf-8`, "Content-Transfer-Encoding: base64", "", base64Lines(body)];
  return [
    `From: ${header("Uno a uno")} <${from}>`, `To: <${to}>`, `Subject: ${header(mail.subject)}`,
    "Auto-Submitted: auto-generated", "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${boundary}"`, "",
    ...part("text/plain", toText(mail)), ...part("text/html", toHtml(mail)), `--${boundary}--`, "",
  ].join("\r\n");
}

/** The sender still gets through to the other person in the app: past the limit there is just no mail. */
async function tooMany(r: Reunion): Promise<boolean> {
  const [n] = await getDb()
    .select({ pair: count(sql`case when ${reuniones.paraId} = ${r.paraId}::uuid then 1 end`), day: count() })
    .from(reuniones)
    .where(and(eq(reuniones.deId, r.deId), gt(reuniones.creada, sql`now() - interval '1 day'`)));
  return n.pair > MAX_PER_PAIR || n.day > MAX_PER_DAY;
}

const STATE = { proposed: "pendiente", declined: "rechazada", withdrawn: "cancelada" } as const;

/** Never holds back what the person came to do: if it fails, the proposal stays and the error goes to the server log, without addresses. */
export async function notify(kind: Kind, id: string, site: string, now = new Date()): Promise<void> {
  const [account, from] = [cuenta(), sender()];
  if (!account || !from) return;
  try {
    const db = getDb();
    const [r] = await db.select().from(reuniones).where(and(eq(reuniones.id, id), eq(reuniones.estado, STATE[kind])));
    if (!r || inicio(r.dia, r.hora) <= now) return;
    // A withdrawn proposal only matters to whoever was told about it.
    if (kind === "withdrawn" && !r.invitadas.includes(r.paraId)) return;
    const people = await db.select().from(personas).where(inArray(personas.id, [r.deId, r.paraId]));
    const [proposer, invited] = [r.deId, r.paraId].map((p) => people.find((x) => x.id === p));
    if (!proposer || !invited) return;
    const [to, other] = kind === "declined" ? [proposer, invited] : [invited, proposer];
    if (!to.correo || (kind === "proposed" && (await tooMany(r)))) return;

    const signal = AbortSignal.timeout(PACIENCIA_MS);
    const raw = Buffer.from(toMime(from, to.correo, compose(kind, r, other, site))).toString("base64url");
    const resp = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${await token(account, signal)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ raw }),
      signal,
    });
    if (!resp.ok) throw new Error(`not sent (${resp.status})`);
    if (kind === "proposed") await db.update(reuniones).set({ invitadas: [to.id] }).where(and(eq(reuniones.id, id), eq(reuniones.estado, "pendiente")));
  } catch (e) {
    console.error(`Gmail, ${kind} ${id}: ${(e as Error).message}`);
  }
}
