/**
 * Conecta la cuenta de Google que manda las invitaciones y los avisos por mail. Se corre una sola vez, en la computadora.
 * Uso: pnpm conectar-calendario [~/Downloads/client_secret_….json]
 * Guarda todo en .env.local sin mostrarlo. Pide dos permisos: crear calendarios propios y manejar esos, y mandar mails (no leerlos).
 */
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const ARCHIVO = ".env.local";
const PERMISOS = ["https://www.googleapis.com/auth/calendar.app.created", "https://www.googleapis.com/auth/gmail.send"];

function guardar(valores: Record<string, string>): void {
  let texto = existsSync(ARCHIVO) ? readFileSync(ARCHIVO, "utf8") : "";
  for (const [k, v] of Object.entries(valores)) {
    const linea = `${k}=${v}`;
    const previa = new RegExp(`^${k}=.*$`, "m");
    texto = previa.test(texto) ? texto.replace(previa, () => linea) : `${texto.replace(/\n*$/, "\n")}${linea}\n`;
  }
  writeFileSync(ARCHIVO, texto, { mode: 0o600 });
  chmodSync(ARCHIVO, 0o600);
}

function credencial(): { id: string; secreto: string } {
  const json = process.argv[2];
  if (json) {
    const d = JSON.parse(readFileSync(json, "utf8")) as { installed?: { client_id: string; client_secret: string } };
    if (!d.installed) throw new Error("Ese archivo no es de una credencial de tipo Desktop app.");
    return { id: d.installed.client_id, secreto: d.installed.client_secret };
  }
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secreto } = process.env;
  if (!id || !secreto) throw new Error("Pasá el archivo que se baja al crear la credencial en Google Cloud.");
  return { id, secreto };
}

/** Espera la vuelta de Google en un puerto local. */
function esperarCodigo(estado: string, alEscuchar: (vuelta: string) => void): Promise<string> {
  return new Promise((listo, mal) => {
    const server = createServer((req, res) => {
      const q = new URL(req.url ?? "/", "http://127.0.0.1").searchParams;
      if (q.get("state") !== estado) return void res.writeHead(404).end();
      const codigo = q.get("code");
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(codigo ? "Listo. Ya podés cerrar esta pestaña." : "No se dio el permiso.");
      clearTimeout(reloj);
      server.close();
      if (codigo) listo(codigo);
      else mal(new Error(`Google no dio el permiso: ${q.get("error")}`));
    });
    const reloj = setTimeout(() => {
      server.close();
      mal(new Error("Pasaron 15 minutos sin respuesta. Corrélo de nuevo."));
    }, 15 * 60_000);
    server.listen(0, "127.0.0.1", () => alEscuchar(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
  });
}

/** Crea el calendario «Uno a uno». Si falta activar la API en el proyecto, espera a que se active. */
async function crearCalendario(acceso: string, proyecto: string): Promise<string> {
  for (let intento = 0; intento < 60; intento++) {
    const r = await fetch("https://www.googleapis.com/calendar/v3/calendars", {
      method: "POST",
      headers: { Authorization: `Bearer ${acceso}`, "Content-Type": "application/json" },
      body: JSON.stringify({ summary: "Uno a uno", description: "Reuniones de Punta Tech confirmadas en Uno a uno.", timeZone: "America/Montevideo" }),
    });
    const d = (await r.json()) as { id?: string; error?: { message?: string; errors?: { reason?: string }[] } };
    if (d.id) return d.id;
    if (d.error?.errors?.[0]?.reason !== "accessNotConfigured") throw new Error(`No se pudo crear el calendario: ${d.error?.message ?? r.status}`);
    if (intento === 0) {
      console.log(`Falta activar Google Calendar. Tocá «Enable» acá y sigo solo:\nhttps://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=${proyecto}`);
    }
    await new Promise((listo) => setTimeout(listo, 10_000));
  }
  throw new Error("No se activó Google Calendar en el proyecto. Activalo y corré esto de nuevo.");
}

/** An empty message is never sent, and Google's answer tells whether the Gmail API is turned on. */
async function waitForGmail(access: string, project: string): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" }, body: "{}",
    });
    if (r.status === 400) return;
    const d = (await r.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] } };
    if (d.error?.errors?.[0]?.reason !== "accessNotConfigured") throw new Error(`Gmail no aceptó el permiso: ${d.error?.message ?? r.status}`);
    if (attempt === 0) console.log(`Falta activar Gmail. Tocá «Enable» acá y sigo solo:\nhttps://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${project}`);
    await new Promise((done) => setTimeout(done, 10_000));
  }
  throw new Error("No se activó Gmail en el proyecto. Activalo y corré esto de nuevo.");
}

async function main() {
  const { id, secreto } = credencial();
  const estado = randomBytes(16).toString("hex");
  const verificador = randomBytes(48).toString("base64url");
  let vuelta = "";
  const code = await esperarCodigo(estado, (v) => {
    vuelta = v;
    const q = new URLSearchParams({
      client_id: id, redirect_uri: v, response_type: "code", scope: ["openid", "email", ...PERMISOS].join(" "), state: estado, access_type: "offline", prompt: "consent",
      code_challenge: createHash("sha256").update(verificador).digest("base64url"), code_challenge_method: "S256",
    });
    console.log(`Abrí este link con la cuenta que va a mandar las invitaciones:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?${q}\n`);
  });

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: id, client_secret: secreto, code, code_verifier: verificador, grant_type: "authorization_code", redirect_uri: vuelta }),
  });
  const d = (await r.json()) as { access_token?: string; refresh_token?: string; scope?: string; id_token?: string; error?: string; refresh_token_expires_in?: number };
  if (!d.access_token || !d.refresh_token) throw new Error(`Google no entregó el permiso: ${d.error ?? r.status}`);
  const given = d.scope?.split(" ") ?? [];
  if (!PERMISOS.every((p) => given.includes(p))) throw new Error("Faltó marcar los dos permisos, el de calendario y el de mandar mails. Corrélo de nuevo.");
  const from = d.id_token && (JSON.parse(Buffer.from(d.id_token.split(".")[1], "base64url").toString()) as { email?: string }).email;
  if (!from) throw new Error("Google no dijo con qué cuenta se entró. Corrélo de nuevo.");
  if (d.refresh_token_expires_in) console.log("Ojo: este permiso vence. El proyecto no quedó en modo personal (ver README).");
  // Nothing is saved until the calendar already in use answers: with another account the invitations would stop.
  const calendar = process.env.GOOGLE_CALENDAR_ID;
  if (calendar) {
    const c = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendar)}`, { headers: { Authorization: `Bearer ${d.access_token}` } });
    if (!c.ok) throw new Error(`Esa cuenta no puede manejar el calendario que ya está en uso (${c.status}). Entrá con la misma cuenta y la misma credencial de antes. No se cambió nada.`);
  }
  guardar({ GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secreto, GOOGLE_REFRESH_TOKEN: d.refresh_token, GOOGLE_MAIL_FROM: from });

  // El número con el que empieza la credencial es el del proyecto.
  const project = id.split("-")[0];
  await waitForGmail(d.access_token, project);
  if (!process.env.GOOGLE_CALENDAR_ID) {
    guardar({ GOOGLE_CALENDAR_ID: await crearCalendario(d.access_token, project) });
  }
  console.log(`Listo: calendario «Uno a uno» y avisos por mail conectados. Las cinco variables GOOGLE_… quedaron en ${ARCHIVO}.`);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
