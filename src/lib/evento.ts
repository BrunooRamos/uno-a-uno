/** Todo lo que cambia de una edición a otra vive acá. */
export const DIAS = [
  { id: "2027-01-06", nombre: "Miércoles", numero: 6 },
  { id: "2027-01-07", nombre: "Jueves", numero: 7 },
  { id: "2027-01-08", nombre: "Viernes", numero: 8 },
  { id: "2027-01-09", nombre: "Sábado", numero: 9 },
  { id: "2027-01-10", nombre: "Domingo", numero: 10 },
  { id: "2027-01-11", nombre: "Lunes", numero: 11 },
  { id: "2027-01-12", nombre: "Martes", numero: 12 },
] as const;

/** 30 días después del último día se borra todo (ver limpieza.ts). Está prometido en la página de privacidad. */
export const BORRADO = "2027-02-11";
export const fechaBorrado = (idioma = "es-UY") =>
  new Intl.DateTimeFormat(idioma, { day: "numeric", month: "long", year: "numeric", timeZone: "America/Montevideo" }).format(inicio(BORRADO, "12:00"));

/** Va casi todo el mundo, así que coincidir ahí no dice nada. */
export const EVENTO_PRINCIPAL = "main-event";

/** Las reuniones duran 15 minutos y empiezan cada media hora: queda tiempo para llegar a la que sigue. */
export const DURACION_MIN = 15;

const reloj = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** De 9:00 a 20:30, cada media hora. */
export const HORAS = Array.from({ length: 24 }, (_, i) => reloj(9 * 60 + i * 30));

/** Entre qué horas se puede reservar en una agenda abierta. `hasta` no se incluye. */
export type Horario = { desde: string; hasta: string };
export const HASTAS = [...HORAS.slice(1), "21:00"];
export const HORARIO: Horario = { desde: "10:00", hasta: "19:00" };

/**
 * Los colores de cada tema están en globals.css, por `id`. `nombre` es la palabra grande y la de las columnas.
 * `busco` y `ofrezco` son la misma cosa vista de cada lado. El resto arma frases: «invierte, y vos buscás inversión», «Falta gente que invierta».
 */
export const TEMAS = [
  { id: "inversion", nombre: "Inversión", busco: "Inversión", ofrezco: "Invierto", hace: "invierte", haces: "invertís", hago: "invierto", missing: "que invierta", algo: "inversión" },
  { id: "clientes", nombre: "Clientes", busco: "Clientes", ofrezco: "Presento clientes", hace: "presenta clientes", haces: "presentás clientes", hago: "presento clientes", missing: "que presente clientes", algo: "clientes" },
  { id: "socios", nombre: "Socios", busco: "Socio o socia", ofrezco: "Me asocio", hace: "se asocia", haces: "te asociás", hago: "me asocio", missing: "que quiera asociarse", algo: "un socio o una socia" },
  { id: "equipo", nombre: "Equipo", busco: "Gente para mi equipo", ofrezco: "Me sumo a un equipo", hace: "se suma a un equipo", haces: "te sumás a un equipo", hago: "me sumo a un equipo", missing: "que quiera sumarse a un equipo", algo: "gente para el equipo" },
  { id: "producto", nombre: "Producto", busco: "Quien lo construya", ofrezco: "Construyo producto", hace: "construye producto", haces: "construís producto", hago: "construyo producto", missing: "que construya producto", algo: "quien construya" },
  { id: "consejo", nombre: "Consejo", busco: "Consejo", ofrezco: "Comparto know how", hace: "comparte know how", haces: "compartís know how", hago: "comparto know how", missing: "que comparta know how", algo: "consejo" },
] as const;

/**
 * Lo genérico: se busca, pero no se ofrece, así que no tiene columna.
 * `red` coincide con quien también la busca. `no-se` va sola: elegirla saca las demás.
 */
export const BUSQUEDAS = [
  ...TEMAS,
  { id: "red", busco: "Ampliar mi red", algo: "ampliar su red" },
  { id: "no-se", busco: "No lo tengo claro", algo: "" },
] as const;

export type TemaId = (typeof TEMAS)[number]["id"];
export const MAX_TEMAS = 3;

export const tema = (id: string) => TEMAS.find((t) => t.id === id);
export const busqueda = (id: string) => BUSQUEDAS.find((t) => t.id === id);
export const dia = (id: string) => DIAS.find((d) => d.id === id);

/** Uruguay es UTC-3 todo el año. */
export const inicio = (diaId: string, hora: string) => new Date(`${diaId}T${hora}:00-03:00`);
/** «2027-01-09 11:00» en Uruguay. Ordena igual que las fechas, así se compara directo en la base. */
export const momento = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 16).replace("T", " ");
