/**
 * Conecta la cuenta de Google que manda las invitaciones. Se corre una sola vez, en la computadora.
 * Uso: pnpm conectar-calendario [~/Downloads/client_secret_….json]
 * Guarda todo en .env.local sin mostrarlo. Pide un solo permiso: crear calendarios propios y manejar esos.
 */
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const ARCHIVO = ".env.local";
const PERMISO = "https://www.googleapis.com/auth/calendar.app.created";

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

async function main() {
  const { id, secreto } = credencial();
  const estado = randomBytes(16).toString("hex");
  const verificador = randomBytes(48).toString("base64url");
  let vuelta = "";
  const code = await esperarCodigo(estado, (v) => {
    vuelta = v;
    const q = new URLSearchParams({
      client_id: id, redirect_uri: v, response_type: "code", scope: PERMISO, state: estado, access_type: "offline", prompt: "consent",
      code_challenge: createHash("sha256").update(verificador).digest("base64url"), code_challenge_method: "S256",
    });
    console.log(`Abrí este link con la cuenta que va a mandar las invitaciones:\n\nhttps://accounts.google.com/o/oauth2/v2/auth?${q}\n`);
  });

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id: id, client_secret: secreto, code, code_verifier: verificador, grant_type: "authorization_code", redirect_uri: vuelta }),
  });
  const d = (await r.json()) as { access_token?: string; refresh_token?: string; scope?: string; error?: string; refresh_token_expires_in?: number };
  if (!d.access_token || !d.refresh_token) throw new Error(`Google no entregó el permiso: ${d.error ?? r.status}`);
  if (!d.scope?.split(" ").includes(PERMISO)) throw new Error("Faltó marcar el permiso de calendario. Corrélo de nuevo.");
  if (d.refresh_token_expires_in) console.log("Ojo: este permiso vence. El proyecto no quedó en modo personal (ver README).");
  guardar({ GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secreto, GOOGLE_REFRESH_TOKEN: d.refresh_token });

  if (!process.env.GOOGLE_CALENDAR_ID) {
    // El número con el que empieza la credencial es el del proyecto.
    guardar({ GOOGLE_CALENDAR_ID: await crearCalendario(d.access_token, id.split("-")[0]) });
  }
  console.log(`Listo: calendario «Uno a uno» conectado. Las cuatro variables GOOGLE_… quedaron en ${ARCHIVO}.`);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
