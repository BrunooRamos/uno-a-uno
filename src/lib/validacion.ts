import { z } from "zod";
import { BUSQUEDAS, DIAS, HASTAS, HORAS, MAX_TEMAS, TEMAS } from "./evento";

/** Devuelve solo dígitos con código de país (formato wa.me), o null si no se puede saber cuál es. */
export function normalizarWhatsapp(entrada: string): string | null {
  const limpio = entrada.trim().replace(/[\s().-]/g, "");
  let digitos: string;
  if (/^\+\d+$/.test(limpio)) digitos = limpio.slice(1);
  else if (/^00\d+$/.test(limpio)) digitos = limpio.slice(2);
  else if (/^09\d{7}$/.test(limpio)) digitos = `598${limpio.slice(1)}`;
  else if (/^5989\d{7}$/.test(limpio)) digitos = limpio;
  else return null;

  // +598 099... es un error común: el 0 no va después del código de país.
  digitos = digitos.replace(/^59809/, "5989");
  // Los celulares argentinos llevan un 9 después del 54 en WhatsApp.
  if (/^54[1-8]\d{9}$/.test(digitos)) digitos = `549${digitos.slice(2)}`;
  return /^[1-9]\d{7,14}$/.test(digitos) ? digitos : null;
}

/** Acepta el link completo, sin https, o solo el usuario. Vacío es válido. */
export function normalizarLinkedin(entrada: string): string | null {
  const texto = entrada.trim();
  if (!texto) return "";
  const usuario = /^@?([\p{L}\p{N}_-]{3,100})$/u.exec(texto);
  if (usuario) return `https://www.linkedin.com/in/${encodeURIComponent(usuario[1])}`;
  try {
    const url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
    const host = url.hostname.toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    const ruta = /^\/(in|company)\/([^/]+)/.exec(url.pathname);
    return ruta ? `https://www.linkedin.com/${ruta[1]}/${ruta[2]}` : null;
  } catch {
    return null;
  }
}

const ids = <T extends string>(lista: readonly { id: T }[]) => lista.map((x) => x.id) as [T, ...T[]];
const unicos = <T>(xs: T[]) => [...new Set(xs)];
const texto = (max: number) => z.string().trim().max(max, `Usá hasta ${max} caracteres.`);

const temas = <T extends string>(lista: readonly { id: T }[], falta: string) =>
  z.array(z.enum(ids(lista))).transform(unicos).pipe(
    z.array(z.enum(ids(lista))).min(1, falta).max(MAX_TEMAS, `Elegí hasta ${MAX_TEMAS}.`),
  );

export const MAX_SABE = 3;
/** «Fintech, ventas» → ["Fintech", "ventas"]. Vacío es válido. */
const sabe = z.string().max(300, "Más corto, por favor.").transform((v, ctx) => {
  const vistas = new Map(v.split(/[,;\n]/).map((s) => s.replace(/\s+/g, " ").trim().replace(/\.$/, "")).filter(Boolean).map((s) => [s.toLowerCase(), s]));
  const cosas = [...vistas.values()];
  const error = cosas.length > MAX_SABE ? `Poné hasta ${MAX_SABE}, separadas por comas.` : cosas.some((s) => s.length > 40) ? "Más corto: hasta 40 letras cada una, separadas por comas." : "";
  if (!error) return cosas;
  ctx.addIssue({ code: "custom", message: error });
  return z.NEVER;
});

export const esquemaPerfil = z.object({
  nombre: texto(80).min(2, "Escribí tu nombre y apellido."),
  hace: texto(140).min(3, "Contá en una frase qué hacés."),
  sabe,
  busco: temas(BUSQUEDAS, "Elegí al menos una."),
  ofrezco: temas(TEMAS, "Elegí al menos una."),
  dias: z.array(z.enum(ids(DIAS))).min(1, "Marcá al menos un día.").transform((d) => unicos(d).sort()),
  linkedin: z.string().max(300).transform((v, ctx) => {
    const r = normalizarLinkedin(v);
    if (r === null) {
      ctx.addIssue({ code: "custom", message: "Pegá el link de tu perfil de LinkedIn." });
      return z.NEVER;
    }
    return r;
  }),
  whatsapp: z.string().max(40).transform((v, ctx) => {
    const r = normalizarWhatsapp(v);
    if (!r) {
      ctx.addIssue({ code: "custom", message: "Escribilo con código de país, por ejemplo +54 9 11 2345 6789." });
      return z.NEVER;
    }
    return r;
  }),
  /** Opcional. Solo para las invitaciones de calendario. */
  correo: z.string().trim().toLowerCase().max(254, "Revisá el mail.").refine((v) => !v || z.email().safeParse(v).success, "Revisá el mail. Por ejemplo: ana@empresa.com."),
  contacto: z.enum(["directo", "aceptar"], "Elegí quién puede ver tu WhatsApp."),
  /** Permiso para que Bruno escriba después del evento. Es aparte y puede ser que no. */
  novedades: z.boolean(),
});
export type DatosPerfil = z.infer<typeof esquemaPerfil>;

/** El lugar, cuando todavía no lo eligieron. */
export const A_COORDINAR = "Lugar a coordinar";

export const esquemaPropuesta = z.object({
  para: z.uuid("No encontramos a esa persona."),
  dia: z.enum(ids(DIAS), "Elegí un día."),
  hora: z.string().refine((h) => HORAS.includes(h), "Elegí una hora."),
  lugar: texto(80).transform((v) => v || A_COORDINAR),
  nota: texto(280),
});
export type DatosPropuesta = z.infer<typeof esquemaPropuesta>;

export const esquemaHorario = z.object({
  desde: z.string().refine((h) => HORAS.includes(h), "Elegí una hora."),
  hasta: z.string().refine((h) => HASTAS.includes(h), "Elegí una hora."),
}).refine((h) => h.desde < h.hasta, { path: ["hasta"], message: "Tiene que ser más tarde." });

/** Primer mensaje de error de cada campo. */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const i of error.issues) salida[String(i.path[0])] ??= i.message;
  return salida;
}
