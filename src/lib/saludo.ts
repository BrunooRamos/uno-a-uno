import { lista, type Coincidencia } from "./coincidencias";
import { tema } from "./evento";
import { primerNombre } from "./whatsapp";

/**
 * El primer mensaje de WhatsApp, con el motivo para hablar. Se puede cambiar antes de mandarlo.
 * `evento` es uno al que piensan ir las dos personas, y `link` el de la agenda de quien escribe.
 */
export function saludo(yo: string, otra: string, c: Coincidencia, { evento, link }: { evento?: string; link?: string } = {}): string {
  const de = (ids: string[], k: "haces" | "hago" | "algo") => lista.format(ids.flatMap((id) => tema(id)?.[k] ?? []));
  const motivos = [
    c.teSirve.length > 0 && `${de(c.teSirve, "haces")}, y yo busco ${de(c.teSirve, "algo")}`,
    c.leServis.length > 0 && `buscás ${de(c.leServis, "algo")}, y yo ${de(c.leServis, "hago")}`,
  ].filter(Boolean);
  if (c.red && motivos.length === 0) motivos.push("los dos queremos ampliar la red");
  return [
    `Hola ${primerNombre(otra)}, soy ${yo} y también voy a Punta Tech.`,
    motivos.length ? `Vi en Uno a uno que ${motivos.join(". También ")}.` : "Te vi en Uno a uno.",
    evento ? `Los dos pensamos ir a ${evento}. ¿Nos vemos ahí?` : "¿Nos juntamos 15 minutos en Punta?",
    link && `Si te sirve, elegí un horario en mi agenda: ${link}`,
  ].filter(Boolean).join(" ");
}

/** Para quien conoce a las dos partes: a quién presentar y por qué. */
export function pedirIntro(yo: string, quien: string, otra: string, c: Coincidencia): string {
  const de = (ids: string[], k: "hace" | "hago" | "algo") => lista.format(ids.flatMap((id) => tema(id)?.[k] ?? []));
  const motivos = [
    c.teSirve.length > 0 && `${de(c.teSirve, "hace")}, y yo busco ${de(c.teSirve, "algo")}`,
    c.leServis.length > 0 && `busca ${de(c.leServis, "algo")}, y yo ${de(c.leServis, "hago")}`,
  ].filter(Boolean);
  return [
    `Hola ${primerNombre(quien)}, soy ${yo}. ¿Me presentás a ${otra}? Vi en Uno a uno que se conocen.`,
    motivos.length > 0 && `Te lo pido porque ${motivos.join(". También ")}.`,
  ].filter(Boolean).join(" ");
}
