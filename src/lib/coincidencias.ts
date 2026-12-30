import { tema } from "./evento";

type Perfil = { busco: string[]; ofrezco: string[] };

export type Coincidencia = {
  /** Lo que yo busco y la otra persona ofrece. */
  teSirve: string[];
  /** Lo que yo ofrezco y la otra persona busca. */
  leServis: string[];
  puntos: number;
};

export function coincidencia(yo: Perfil, otra: Perfil): Coincidencia {
  const teSirve = yo.busco.filter((t) => otra.ofrezco.includes(t));
  const leServis = yo.ofrezco.filter((t) => otra.busco.includes(t));
  // Que sirva para los dos lados vale más que muchas coincidencias de un solo lado.
  const mutua = teSirve.length > 0 && leServis.length > 0 ? 2 : 0;
  return { teSirve, leServis, puntos: teSirve.length + leServis.length + mutua };
}

export const lista = new Intl.ListFormat("es", { type: "conjunction" });
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Por qué conviene conocerse, dicho a quien mira. Vacío si no coinciden. */
export function motivos(c: Coincidencia): string[] {
  const de = (ids: string[], k: "hace" | "haces" | "algo") => lista.format(ids.flatMap((id) => tema(id)?.[k] ?? []));
  const salida: string[] = [];
  if (c.teSirve.length) salida.push(`${mayuscula(de(c.teSirve, "hace"))}, y vos buscás ${de(c.teSirve, "algo")}.`);
  if (c.leServis.length) salida.push(`Busca ${de(c.leServis, "algo")}, y vos ${de(c.leServis, "haces")}.`);
  return salida;
}

/** «Los dos piensan ir a AI Salon y a 2 eventos más.» Vacío si no coinciden en ninguno. */
export function coincidenEn(nombres: string[]): string {
  if (nombres.length === 0) return "";
  const [primero, ...resto] = nombres;
  if (resto.length === 0) return `Los dos piensan ir a ${primero}.`;
  return `Los dos piensan ir a ${primero} y a ${resto.length === 1 ? "otro evento" : `${resto.length} eventos más`}.`;
}
