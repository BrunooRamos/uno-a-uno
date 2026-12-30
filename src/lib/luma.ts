import "server-only";
import { esLuma, type Evento } from "./agenda";
import { NoSePuede } from "./reuniones";

/**
 * El link personal de calendario de Luma (Settings > Calendar Syncing) trae los eventos en los que la persona se anotó.
 * Se lee una vez para marcarlos en «Pienso ir» y no se guarda: quien lo tenga puede ver todos sus eventos.
 */
export function linkDeLuma(entrada: string): URL {
  let texto = entrada.trim();
  try {
    // Google y Outlook lo llevan adentro de otro link.
    if (/%3A%2F%2F/i.test(texto)) texto = decodeURIComponent(texto);
  } catch {
    // Mal codificado: se busca tal como vino.
  }
  // Solo se le pide a Luma, y solo un calendario: el servidor no abre cualquier dirección que le peguen.
  const m = /(?:webcal|https?):\/\/(api2?\.(?:luma\.com|lu\.ma))\/ics\/get\?(\S+)/i.exec(texto);
  if (!m) throw new NoSePuede("Ese no es el link. Es el de «Add iCal Subscription», en los ajustes de Luma.");
  const url = new URL(`https://${m[1].toLowerCase()}/ics/get?${m[2]}`);
  if (/^(calendar|discover)$/i.test(url.searchParams.get("entity") ?? "")) {
    throw new NoSePuede("Ese link es de un calendario público de Luma. El tuyo está en los ajustes de tu cuenta.");
  }
  return url;
}

/** «https://luma.com/abc?utm=x» → «abc» */
const codigo = (link: string) => /^https:\/\/[^/]+\/([\w.-]+)/.exec(link)?.[1];

export const codigosDeLuma = (texto: string) => [...texto.matchAll(/https:\/\/(?:www\.)?(?:luma\.com|lu\.ma)\/([\w.-]+)/g)].map((m) => m[1]);
export const porCodigo = (e: Evento, codigos: Set<string>) => esLuma(e.link) && codigos.has(codigo(e.link) ?? "");

/** Los eventos de la agenda que aparecen en un calendario de Luma. Se reconocen por el link de cada uno. */
export function anotada(ics: string, agenda: Evento[]): Evento[] {
  const vigentes = ics.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1).filter((b) => !/^STATUS:CANCELLED/m.test(b));
  const suyos = new Set(vigentes.flatMap(codigosDeLuma));
  return agenda.filter((e) => porCodigo(e, suyos));
}

export async function eventosDeLuma(entrada: string, agenda: Evento[]): Promise<Evento[]> {
  const url = linkDeLuma(entrada);
  const r = await fetch(url, { signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error" }).catch(() => null);
  if (r?.status === 400 || r?.status === 404) throw new NoSePuede("Luma no reconoce ese link. Copialo de nuevo.");
  const ics = r?.ok ? await r.text().catch(() => "") : "";
  if (!ics.startsWith("BEGIN:VCALENDAR")) throw new NoSePuede("Luma no respondió. Probá de nuevo en un rato.");
  return anotada(ics, agenda);
}
