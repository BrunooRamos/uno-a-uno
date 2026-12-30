/**
 * Renueva la copia de la agenda que se usa cuando los sitios de donde sale no responden, y visita la página de cada evento
 * para traer su imagen, su link de Luma y su horario. Hay que publicar de nuevo para que se vea.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { completar, esLuma, juntar, type Detalles, type Evento } from "../src/lib/agenda";
import { DIAS, momento } from "../src/lib/evento";
import { pedirListas } from "../src/lib/eventos";

type Imagen = {
  metadata(): Promise<{ width?: number; height?: number; hasAlpha?: boolean }>; stats(): Promise<{ isOpaque: boolean }>;
  resize(ancho: number, alto: number, o: object): Imagen; webp(o: object): Imagen; toFile(ruta: string): Promise<unknown>;
};
// Viene con Next, que lo usa para lo mismo. Sus tipos no se ven desde acá.
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp") as ((b: Buffer) => Imagen) & { strategy: { attention: number } };

/** Son de la semana y no están en ninguna de las dos listas. Los de Luma van con el link solo: el resto se lee de su página. */
const SUMADOS: (string | Evento)[] = [
  "https://luma.com/5v0yj083",
  { id: "cafe-misterio-2027-01-06", nombre: "Café Misterio", dia: "2027-01-06", hora: "21:00", hasta: "", lugar: "Narbona, La Barra", link: "https://app.entraste.com/events/cafe-misterio-2027", tipo: "fiesta" },
  // El hotel no publicó la hora, y las agendas dicen 19:00 o 19:30.
  { id: "bob-moses-2027-01-06", nombre: "Bob Moses en HUMA", dia: "2027-01-06", hora: "", hasta: "", lugar: "HUMA Rooftop, The Grand Hotel", link: "https://www.elobservador.com.uy/brand-studio/conoce-la-agenda-verano-the-grand-hotel-punta-del-este-fiestas-y-artistas-internacionales-n6067320", tipo: "fiesta" },
  { id: "somos-phonetec-2027-01-07", nombre: "SOMOS Phonetec + Limonada", dia: "2027-01-07", hora: "23:59", hasta: "", lugar: "Ruta 104, La Barra", link: "https://cobraticket.uy/e/somos-phonetec-915720", tipo: "fiesta" },
  { id: "collage-x-resolute-2027-01-08", nombre: "Collage x ReSolute: Closing Party", dia: "2027-01-08", hora: "20:00", hasta: "06:00", lugar: "Aguaverde Wine Lodge, La Barra", link: "https://ra.co/events/2601417", tipo: "fiesta" },
  { id: "exodus-2027-01-08", nombre: "Exodus", dia: "2027-01-08", hora: "23:00", hasta: "", lugar: "El Bosque", link: "https://app.entraste.com/events/exodus", tipo: "fiesta" },
  { id: "festival-08-01-2027-01-08", nombre: "Festival 08.01 (Fernet Branca)", dia: "2027-01-08", hora: "23:59", hasta: "", lugar: "Open Park, La Barra", link: "https://app.entraste.com/events/festival-0801", tipo: "fiesta" },
  { id: "limbico-estanislao-bachrach-2027-01-10", nombre: "Límbico, con Estanislao Bachrach", dia: "2027-01-10", hora: "21:00", hasta: "", lugar: "Cine Teatro Cantegril", link: "https://www.clubelpais.com.uy/evento/limbico-estanislao-bachrach/", tipo: "plan" },
];
const OFICIAL = "https://www.puntameetup.com/#side-events";
/** La web oficial, de donde sale «Embajada Israel», hoy lista un solo evento de Israel ese día. La Embajada lo coorganiza. */
const REPETIDOS: Detalles["repetidos"] = [{ id: "embajada-israel", de: "networking-cocktail-israel-edition", link: OFICIAL }];
/** Horarios que la web oficial corrigió y las listas todavía no. */
const HORARIOS: Record<string, NonNullable<Detalles["porId"][string]["horario"]>> = {
  "networking-cocktail-israel-edition": { decia: "18:00", hora: "18:00", hasta: "19:30" },
};
const TOMI = "https://www.tomisalerti.com/punta-tech";
const AFICHES = "public/afiches";
const LADO = 360;

const pedir = (url: string) =>
  fetch(url, { signal: AbortSignal.timeout(25_000), headers: { "user-agent": "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140 Safari/537.36" } });
const entidades = (s: string) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

type DeLuma = { url: string; nombre: string; dia: string; hora: string; hasta: string; lugar: string; imagen: string };
/** Los datos del evento vienen adentro de su página. */
function leerLuma(html: string): DeLuma | null {
  const datos = /<script id="__NEXT_DATA__"[^>]*>([^]*?)<\/script>/.exec(html)?.[1];
  const inicial = datos && JSON.parse(datos).props?.pageProps?.initialData;
  const e = (inicial?.data ?? inicial)?.event;
  if (!e?.start_at) return null;
  const [dia, hora] = momento(new Date(e.start_at)).split(" ");
  const g = e.geo_address_info;
  return { url: `https://luma.com/${e.url}`, nombre: e.name.trim(), dia, hora, hasta: e.end_at ? momento(new Date(e.end_at)).slice(11) : "", lugar: [g?.address, g?.city].filter(Boolean).join(", "), imagen: e.cover_url ?? "" };
}

async function visitar(e: Evento, compartida: boolean): Promise<{ imagenes: string[]; luma: DeLuma | null }> {
  if (!e.link) return { imagenes: [], luma: null };
  const html = await (await pedir(e.link)).text();
  if (esLuma(e.link)) {
    const luma = leerLuma(html);
    return { luma, imagenes: luma?.imagen ? [luma.imagen] : [] };
  }
  if (compartida) return { imagenes: [], luma: null };
  // Algunos tienen su propia página y además la inscripción en Luma.
  const suyo = /luma\.com\/(?:embed\/)?(event\/evt-\w+)/.exec(html)?.[1];
  const luma = suyo ? leerLuma(await (await pedir(`https://luma.com/${suyo}`)).text()) : null;
  const og = /<meta[^>]+property="og:image(?::url)?"[^>]*content="([^"]+)"/.exec(html)?.[1] ?? /<meta[^>]+content="([^"]+)"[^>]+property="og:image"/.exec(html)?.[1];
  return { luma: luma?.dia === e.dia ? luma : null, imagenes: [luma?.imagen, og && new URL(entidades(og), e.link).href].filter((x) => !!x) as string[] };
}

/** Guarda la primera que sea una foto o un afiche. Los logos sueltos no sirven recortados. */
async function guardar(id: string, imagenes: string[]): Promise<boolean> {
  for (const url of imagenes) {
    const r = await pedir(url).catch(() => null);
    if (!r?.ok) continue;
    const imagen = sharp(Buffer.from(await r.arrayBuffer()));
    const m = await imagen.metadata().catch(() => null);
    if (!m?.width || !m.height || Math.min(m.width, m.height) < 200 || m.hasAlpha && !(await imagen.stats()).isOpaque) continue;
    // Los apaisados pierden los costados: elige la parte que más dice, no el medio.
    await imagen.resize(LADO, LADO, { fit: "cover", position: sharp.strategy.attention }).webp({ quality: 72 }).toFile(`${AFICHES}/${id}.webp`);
    return true;
  }
  return false;
}

/** Qué imagen le puso Tomi Salerti a cada evento, para los que no publican una propia. */
async function imagenesDeTomi(): Promise<(e: Evento) => string[]> {
  const html = await (await pedir(TOMI)).text();
  const suyos = [...html.matchAll(/<script type="application\/ld\+json">([^]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]).itemListElement ?? []).map((x) => x.item) as { name: string; startDate: string; url?: string; image?: string }[];
  const lista = suyos.map((s, i): Evento => ({ id: `t${i}`, nombre: s.name, dia: s.startDate.slice(0, 10), hora: s.startDate.slice(11, 16), hasta: "", lugar: "", link: s.url ?? "" }));
  return (e) => {
    const [[id] = []] = juntar([e], lista).mismos;
    const imagen = id && suyos[Number(id.slice(1))].image;
    return imagen ? [imagen] : [];
  };
}

/** Los públicos de Luma cerca de Punta del Este que no están en la lista, para mirarlos a mano. */
async function faltantes(eventos: Evento[]): Promise<string[]> {
  const r = await pedir("https://api.luma.com/discover/get-paginated-events?latitude=-34.93&longitude=-54.93&pagination_limit=60");
  const { entries } = (await r.json()) as { entries: { event: { name: string; url: string; start_at: string } }[] };
  return entries.map((x) => x.event).filter((e) => DIAS.some((d) => d.id === momento(new Date(e.start_at)).slice(0, 10)) && !eventos.some((x) => x.link.includes(e.url)))
    .map((e) => `${momento(new Date(e.start_at))} ${e.name}: https://luma.com/${e.url}`);
}

async function main() {
  const listas = await pedirListas();
  const falla = listas.find((l) => l instanceof Error);
  if (falla) throw new Error(`${falla}. No se cambió nada.`);
  const [zelto, tomi] = listas as Evento[][];
  const { eventos, mismos } = juntar(zelto, tomi);
  writeFileSync("src/lib/agenda.json", `${JSON.stringify(eventos, null, 1)}\n`);
  console.log(`${eventos.length} eventos: ${mismos.length} en las dos listas, ${zelto.length - mismos.length} solo en la primera y ${tomi.length - mismos.length} solo en la segunda.`);
  for (const [t, z] of mismos) {
    const [a, b] = [zelto.find((e) => e.id === z)!, tomi.find((e) => e.id === t)!];
    if (b.hora && (a.dia !== b.dia || a.hora !== b.hora)) console.log(`Horario distinto, ${a.nombre}: ${a.dia} ${a.hora} y ${b.dia} ${b.hora}. Queda el segundo.`);
  }

  const sumados = await Promise.all(SUMADOS.map(async (link): Promise<Evento> => {
    if (typeof link !== "string") return link;
    const l = leerLuma(await (await pedir(link)).text());
    if (!l) throw new Error(`No se pudo leer ${link}`);
    return { id: `luma-${link.split("/").at(-1)}`, nombre: l.nombre, dia: l.dia, hora: l.hora, hasta: l.hasta, lugar: l.lugar, link };
  }));
  const detalles: Detalles = { porId: {}, sumados, repetidos: REPETIDOS };
  const todos = completar(eventos, detalles).eventos;
  const paginas = todos.map((e) => e.link.split("#")[0]);
  const deTomi = await imagenesDeTomi();
  mkdirSync(AFICHES, { recursive: true });
  const cola = [...todos];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let e = cola.pop(); e; e = cola.pop()) {
      const compartida = paginas.filter((p) => p === e!.link.split("#")[0]).length > 1;
      const { imagenes, luma } = await visitar(e, compartida).catch((f: Error) => (console.warn(`${e!.nombre}: ${f.message}`), { imagenes: [], luma: null }));
      const d: Detalles["porId"][string] = {};
      if (await guardar(e.id, [...imagenes, ...deTomi(e)])) d.afiche = true;
      else console.log(`Sin imagen: ${e.nombre}`);
      if (luma && !esLuma(e.link)) d.luma = luma.url;
      if (luma && luma.dia === e.dia && luma.hora !== e.hora) {
        d.horario = { decia: e.hora, hora: luma.hora, hasta: luma.hasta };
        console.log(`Su página dice otra hora, ${e.nombre}: ${e.hora} en la lista y ${luma.hora} en Luma. Queda la de Luma.`);
      } else if (luma && luma.dia !== e.dia) console.log(`REVISAR, ${e.nombre}: ${e.dia} en la lista y ${luma.dia} en Luma.`);
      if (!d.horario && HORARIOS[e.id]) d.horario = HORARIOS[e.id];
      if (Object.keys(d).length) detalles.porId[e.id] = d;
    }
  }));
  detalles.porId = Object.fromEntries(Object.entries(detalles.porId).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync("src/lib/detalles.json", `${JSON.stringify(detalles, null, 1)}\n`);
  for (const f of readdirSync(AFICHES)) if (!detalles.porId[f.replace(/\.webp$/, "")]?.afiche) rmSync(`${AFICHES}/${f}`);

  const finales = completar(eventos, detalles).eventos;
  console.log(`${finales.filter((e) => e.afiche).length} con imagen y ${finales.filter((e) => esLuma(e.link)).length} con página de Luma, de ${finales.length}.`);
  for (const f of await faltantes(finales).catch(() => [])) console.log(`Está en Luma y no en la lista: ${f}`);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
