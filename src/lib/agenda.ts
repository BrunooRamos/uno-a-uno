import { DIAS, momento } from "./evento";

export type Evento = {
  id: string;
  nombre: string;
  dia: string;
  /** Vacía si todavía no se sabe. */
  hora: string;
  /** Hora en que termina, si se sabe. */
  hasta: string;
  lugar: string;
  /** Página del evento, donde cada persona se anota. */
  link: string;
  /** Los que no son de tecnología. */
  tipo?: "fiesta" | "plan";
  /** Tiene su imagen en public/afiches. */
  afiche?: true;
};

/** Lo que sale de la página de cada evento, que las listas no traen. Lo arma `pnpm agenda` en detalles.json. */
export type Detalles = {
  porId: Record<string, {
    afiche?: true;
    /** Su página de Luma, cuando la lista manda a otra. */
    luma?: string;
    /** Su página dice otra hora que la lista. Vale mientras la lista siga diciendo lo mismo que cuando se comparó. */
    horario?: { decia: string; hora: string; hasta: string };
  }>;
  /** Los que no están en ninguna de las dos listas. */
  sumados: Evento[];
  /** Una lista lo trae dos veces con nombres distintos: `id` sobra y queda `de`. Vale mientras sean del mismo día y `id` no tenga página propia. */
  repetidos?: { id: string; de: string; link: string }[];
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");
const limpiar = (s: string) => s.replace(/\\n/gi, " ").replace(/\\([\\;,])/g, "$1").replace(/\s+/g, " ").trim();

/** «AI Salon | Punta del Este» → «AI Salon». Acá ya se sabe dónde es. */
const sinColetilla = (s: string) => s.replace(/\s*[|✦·-]\s*Punta (del Este|Tech)( Week)?( '?\d{2,4})?$/i, "") || s;

/** Los que no tienen hora van al final de su día. */
const enOrden = (a: Evento, b: Evento) => `${a.dia} ${a.hora || "99"}`.localeCompare(`${b.dia} ${b.hora || "99"}`);

/** Lee un calendario .ics, en hora de Uruguay o universal. Lo que no entiende o cae fuera de la semana, lo saltea. */
export function leerAgenda(ics: string): Evento[] {
  const renglones = ics.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
  return renglones.split("BEGIN:VEVENT").slice(1).flatMap((bloque) => {
    const campo = (k: string) => new RegExp(`^${k}(?:;[^:\\n]*)?:(.*)$`, "m").exec(bloque)?.[1] ?? "";
    const cuando = (k: string) => {
      const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z?))?/.exec(campo(k));
      if (!m) return null;
      const [dia, hora] = [`${m[1]}-${m[2]}-${m[3]}`, m[4] ? `${m[4]}:${m[5]}` : ""];
      return m[6] ? momento(new Date(`${dia}T${hora}:00Z`)).split(" ") : [dia, hora];
    };
    const desde = cuando("DTSTART");
    const id = sinTildes(campo("UID").split("@")[0].trim());
    const nombre = sinColetilla(limpiar(campo("SUMMARY")));
    if (!desde || !nombre || !/^[\w-]{1,80}$/.test(id) || campo("STATUS") === "CANCELLED") return [];
    const [dia, hora] = desde;
    if (!DIAS.some((d) => d.id === dia)) return [];
    const link = campo("URL").trim();
    return [{ id, nombre, dia, hora, hasta: (hora && cuando("DTEND")?.[1]) || "", lugar: limpiar(campo("LOCATION")), link: /^https:\/\/\S+$/.test(link) ? link : "" }];
  }).sort(enOrden);
}

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

/** La lista de tomisalerti.com: repite «Punta del Este» en cada lugar, y pone que dura dos horas cuando no sabe cuándo termina. */
export const leerTomi = (ics: string, tipo?: Evento["tipo"]): Evento[] =>
  leerAgenda(ics).map((e) => ({
    ...e, ...(tipo && { tipo }), lugar: e.lugar.replace(/(, )?Punta del Este$/, ""),
    hasta: e.hasta && (minutos(e.hasta) - minutos(e.hora) + 1440) % 1440 === 120 ? "" : e.hasta,
  }));

/** «https://www.luma.com/abc?utm=x» → «luma.com/abc» */
const direccion = (link: string) => link.toLowerCase().replace(/^https:\/\/(www\.)?/, "").replace("lu.ma/", "luma.com/").replace(/\?[^#]*/, "").replace(/\/$/, "");
const COMUNES = new Set("de del la las el los y e en a the by con x punta tech este week uruguay 27 2027".split(" "));
const palabras = (s: string) => new Set(sinTildes(s).toLowerCase().match(/[a-z0-9]+/g)?.filter((p) => !COMUNES.has(p)));

/** Un nombre está entero adentro del otro: «Sunset ARCAP - URUCAP» e «Investors Day: sunset de ARCAP y URUCAP». */
function mismoNombre(a: string, b: string): boolean {
  const [corto, largo] = [palabras(a), palabras(b)].sort((x, y) => x.size - y.size);
  return corto.size >= Math.min(2, largo.size) && corto.size > 0 && [...corto].every((p) => largo.has(p));
}

/**
 * Une dos listas sin repetir. Reconoce que es el mismo evento por su página o, si no, por día, hora parecida y nombre.
 * Queda el de `base`, completado con lo que le falte. Si el horario no coincide, vale el de `otra`.
 * `mismos` dice qué id de `otra` pasó a ser cuál de `base`.
 */
export function juntar(base: Evento[], otra: Evento[]): { eventos: Evento[]; mismos: [string, string][] } {
  // Una página que está en varios eventos es la de un sitio, no la de uno de ellos.
  const repetida = new Set([base, otra].flatMap((l) => l.map((e) => direccion(e.link)).filter((d, i, todas) => todas.indexOf(d) !== i)));
  const propia = (e: Evento) => (e.link && !repetida.has(direccion(e.link)) ? direccion(e.link) : "");
  const cerca = (a: Evento, b: Evento) => a.dia === b.dia && (!a.hora || !b.hora || Math.abs(minutos(a.hora) - minutos(b.hora)) <= 180);

  const eventos = [...base];
  const usados = new Set<number>();
  const mismos: [string, string][] = [];
  const buscar = (fn: (b: Evento) => boolean) => eventos.findIndex((b, i) => i < base.length && !usados.has(i) && fn(b));
  const pares = new Map<Evento, number>();
  const anotar = (e: Evento, i: number) => { if (i >= 0) { usados.add(i); pares.set(e, i); } };
  // Primero lo seguro, para que un nombre parecido no se quede con el evento de otro.
  for (const e of otra) anotar(e, buscar((b) => b.id === e.id || (propia(b) !== "" && propia(b) === propia(e))));
  for (const e of otra) if (!pares.has(e)) anotar(e, buscar((b) => cerca(b, e) && mismoNombre(b.nombre, e.nombre)));

  for (const e of otra) {
    const i = pares.get(e);
    if (i === undefined) { eventos.push(e); continue; }
    const b = eventos[i];
    const cambia = e.hora !== "" && (e.dia !== b.dia || e.hora !== b.hora);
    eventos[i] = {
      ...b, ...(cambia ? { dia: e.dia, hora: e.hora, hasta: e.hasta } : { hasta: b.hasta || e.hasta }),
      lugar: b.lugar || e.lugar, link: propia(b) || !propia(e) ? b.link || e.link : e.link, ...(e.tipo && { tipo: e.tipo }),
    };
    if (e.id !== b.id) mismos.push([e.id, b.id]);
  }
  return { eventos: eventos.sort(enOrden), mismos };
}

/** Suma a las listas lo que dice la página de cada evento. `mismos` es como en `juntar`. */
export function completar(eventos: Evento[], { porId, sumados, repetidos = [] }: Detalles): { eventos: Evento[]; mismos: [string, string][] } {
  const sobran = new Map(repetidos.filter((r) => {
    const [sobra, queda] = [r.id, r.de].map((id) => eventos.find((e) => e.id === id));
    return sobra && queda && sobra.dia === queda.dia && sobra.link === r.link;
  }).map((r) => [r.id, r.de]));
  const todo = juntar(eventos.filter((e) => !sobran.has(e.id)), sumados);
  return {
    mismos: [...sobran, ...todo.mismos],
    eventos: todo.eventos.map((e) => {
      const { afiche, luma, horario } = porId[e.id] ?? {};
      return { ...e, ...(afiche && { afiche }), ...(luma && { link: luma }), ...(horario?.decia === e.hora && { hora: horario.hora, hasta: horario.hasta }) };
    }).sort(enOrden),
  };
}

export const esLuma = (link: string) => /^https:\/\/(www\.)?(luma\.com|lu\.ma)\//.test(link);
