import "server-only";
import { z } from "zod";
import { inicio, TEMAS, type TemaId } from "./evento";
import { normalizarWhatsapp } from "./validacion";

/**
 * People who agreed to give 30 minutes during the week. Visitors apply with a question and each host picks two.
 * They live in an environment variable and not in the code: the repository is public and would keep their names after the final deletion.
 */

/** With fewer than this the section stays hidden. */
export const MIN_HOSTS = 3;
/** Each host gives two talks of 15 minutes. */
export const SEATS_PER_HOST = 2;
/** Applications close Tuesday the 5th at 22:00, so hosts can choose on the 6th. */
export const HOSTS_CLOSE = inicio("2027-01-05", "22:00");

const text = (max: number) => z.string().trim().min(1).max(max);
const schema = z.array(
  z.object({
    name: text(80),
    /** One sentence, as the host approved it. */
    does: text(160),
    /** Completes «Preguntale…». */
    askAbout: text(120),
    topic: z.enum(TEMAS.map((t) => t.id) as [TemaId, ...TemaId[]]),
  }),
);

export type Host = z.infer<typeof schema>[number] & { id: string };

/** «Ana Paz» becomes «ana-paz», for the link. */
const slug = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function readHosts(): Host[] {
  const raw = process.env.HOSTS?.trim();
  if (!raw) return [];
  try {
    const hosts = schema.parse(JSON.parse(raw)).map((h) => ({ ...h, id: slug(h.name) }));
    if (new Set(hosts.map((h) => h.id)).size < hosts.length) throw new Error("two hosts share the same name");
    return hosts;
  } catch (e) {
    console.error("HOSTS is not valid, so the section is hidden:", (e as Error).message);
    return [];
  }
}

/** The number that receives applications and requests for the code. Null hides both. */
export const teamWhatsapp = () => normalizarWhatsapp(process.env.TEAM_WHATSAPP ?? "");

/** The hosts taking applications right now. Empty before there are enough, without a number to write to, or after closing. */
export function openHosts(now = new Date()): Host[] {
  if (!teamWhatsapp() || now >= HOSTS_CLOSE) return [];
  const hosts = readHosts();
  return hosts.length >= MIN_HOSTS ? hosts : [];
}

export const findHost = (id: string, now = new Date()) => openHosts(now).find((h) => h.id === id);

/** «Cinco personas», for the title. */
export const howMany = (n: number) => `${["Tres", "Cuatro", "Cinco", "Seis", "Siete", "Ocho"][n - 3] ?? n} personas`;
