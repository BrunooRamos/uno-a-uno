import "server-only";
import copiaJson from "./agenda.json";
import { completar, juntar, leerAgenda, leerTomi, type Detalles, type Evento } from "./agenda";
import detallesJson from "./detalles.json";
import { cambiarEventos } from "./personas";

const copia = copiaJson as Evento[];
const detalles = detallesJson as Detalles;
const TOMI = "https://www.tomisalerti.com";
/** La agenda abierta de la semana, que gestionan Viatik, Zelto y Horizon, y la lista de Tomi Salerti, que suma fiestas y otros planes. */
const FUENTES: { url: string; leer: (ics: string) => Evento[] }[][] = [
  [{ url: "https://puntatech2027.zelto.ai/agenda.ics", leer: leerAgenda }],
  [
    { url: `${TOMI}/punta-tech-tech.ics`, leer: (t) => leerTomi(t) },
    { url: `${TOMI}/punta-tech-fiestas.ics`, leer: (t) => leerTomi(t, "fiesta") },
    { url: `${TOMI}/punta-tech-planes.ics`, leer: (t) => leerTomi(t, "plan") },
  ],
];
const HORA = 3600_000;

async function pedir({ url, leer }: (typeof FUENTES)[number][number]): Promise<Evento[]> {
  const r = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
  const eventos = r.ok ? leer(await r.text()) : [];
  if (eventos.length === 0) throw new Error(`${url} respondió ${r.status} sin eventos`);
  return eventos;
}

/** Lee las dos listas. La que falla viene como el error. */
export const pedirListas = () =>
  Promise.all(FUENTES.map((partes) => Promise.all(partes.map(pedir)).then((l) => l.flat(), (e: unknown) => (e instanceof Error ? e : new Error(String(e))))));

let guardada: { eventos: Evento[]; vence: number } = { eventos: completar(copia, detalles).eventos, vence: 0 };
let ultimas: (Evento[] | undefined)[] = [];
let pidiendo: Promise<void> | null = null;

async function traer() {
  const listas = await pedirListas();
  const fallas = listas.filter((l) => l instanceof Error);
  // Al precargar una página, Next corta los pedidos cuando termina. No es que no respondan: se piden en la próxima visita.
  if (fallas.some((e) => (e as { digest?: string }).digest === "HANGING_PROMISE_REJECTION")) return;
  // De la que no responde, sigue con lo último que se supo.
  for (const e of fallas) console.warn("No se pudo leer la agenda:", e.message);
  ultimas = listas.map((l, i) => (l instanceof Error ? ultimas[i] : l));
  const base = ultimas[0] ?? copia;
  const { eventos: listados, mismos } = juntar(base, ultimas[1] ?? copia.filter((e) => !base.some((b) => b.id === e.id)));
  const { eventos, mismos: sumados } = completar(listados, detalles);
  // Si un evento estaba en un solo lado y ahora está en dos, quien lo marcó lo sigue teniendo.
  await cambiarEventos([...mismos, ...sumados]).catch((e: Error) => console.error("No se pudieron pasar los eventos marcados:", e.message));
  guardada = { eventos, vence: Date.now() + (fallas.length ? HORA / 12 : HORA) };
}

/** Los eventos de la semana. Se vuelve a pedir una vez por hora, porque cambian de horario y de lugar. */
export async function agenda(): Promise<Evento[]> {
  if (Date.now() > guardada.vence) await (pidiendo ??= traer().finally(() => { pidiendo = null; }));
  return guardada.eventos;
}
