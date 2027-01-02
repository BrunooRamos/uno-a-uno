import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Persona } from "@/db/schema";
import type { Horario } from "./evento";
import { abrirSello, pedirAGoogle, sellar, type Cuenta, type Para, type Pedido } from "./google";
import { borrarSesion, crearSesion, DIAS_SESION, personaPorToken } from "./personas";

const SESION = "uno_sesion";
const ACCESO = "uno_acceso";
const opciones = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * DIAS_SESION,
} as const;

/** El código del grupo, o null si no está bien configurado. Sin código no entra nadie. */
function codigoGrupo(): string | null {
  const c = process.env.CODIGO_GRUPO?.trim().toLowerCase();
  return c && c.length >= 8 ? c : null;
}

const firma = (codigo: string) => createHmac("sha256", codigo).update("acceso-al-directorio").digest("hex");
const iguales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function darAcceso(entrada: string): Promise<"ok" | "incorrecto" | "sin-configurar"> {
  if (!codigoGrupo()) return "sin-configurar";
  if (!isGroupCode(entrada)) return "incorrecto";
  await grantAccess();
  return "ok";
}

/** Comparing signatures instead of texts avoids leaking the length of the code. */
function isGroupCode(input: string): boolean {
  const code = codigoGrupo();
  return code !== null && iguales(firma(input.trim().toLowerCase()), firma(code));
}

/** Lets this browser sign up. Called with the right code, or when someone arrives through a member's personal link. */
export async function grantAccess(): Promise<void> {
  const code = codigoGrupo();
  if (code) (await cookies()).set(ACCESO, firma(code), opciones);
}

/** The link that lets someone new in, only for whoever could already get in. Null for the rest. */
export async function inviteLink(typedCode: string): Promise<string | null> {
  const code = codigoGrupo();
  if (!code || !(isGroupCode(typedCode) || (await tieneAcceso()) || (await personaActual()))) return null;
  return `${await origen()}/?${new URLSearchParams({ codigo: code })}`;
}

export async function tieneAcceso(): Promise<boolean> {
  const valor = (await cookies()).get(ACCESO)?.value;
  const codigo = codigoGrupo();
  return Boolean(valor && codigo && iguales(valor, firma(codigo)));
}

export async function abrirSesion(token: string): Promise<void> {
  (await cookies()).set(SESION, token, opciones);
}

export async function abrirSesionDe(personaId: string): Promise<void> {
  await abrirSesion(await crearSesion(personaId));
}

export async function cerrarSesion(): Promise<void> {
  const token = await tokenActual();
  if (token) await borrarSesion(token);
  (await cookies()).delete(SESION);
}

const PEDIDO = "uno_pedido";
const CUENTA = "uno_cuenta";
export const vueltaDeGoogle = async () => `${await origen()}/entrar/google`;

/** Prepara la ida a Google. La cookie prueba, a la vuelta, que la ida salió de este mismo navegador. */
export async function irAGoogle(para: Para, correo?: string, horario?: Horario): Promise<string> {
  const { url, pedido } = pedirAGoogle(para, await vueltaDeGoogle(), correo);
  (await cookies()).set(PEDIDO, JSON.stringify({ ...pedido, horario }), { ...opciones, maxAge: 600 });
  return url;
}
export async function cerrarPedido(): Promise<Pedido | null> {
  const caja = await cookies();
  const valor = caja.get(PEDIDO)?.value;
  caja.delete(PEDIDO);
  try {
    return valor ? (JSON.parse(valor) as Pedido) : null;
  } catch {
    return null;
  }
}

const HACIA = "uno_hacia";
/** Tocó el link de alguien sin haber entrado: se guarda para llevarla ahí cuando entre. Es el id de una persona, el de un host, «reuniones» o «yo». */
export async function guardarHacia(id: string): Promise<void> {
  (await cookies()).set(HACIA, id, { ...opciones, maxAge: 60 * 60 * 24 });
}
export async function adondeIba(siNo: string): Promise<string> {
  const caja = await cookies();
  const id = caja.get(HACIA)?.value;
  if (!id) return siNo;
  caja.delete(HACIA);
  if (id === "reuniones" || id === "yo") return `/${id}`;
  if (/^[0-9a-f-]{36}$/.test(id)) return `/gente/${id}`;
  // If that host closed in the meantime, the page says so.
  return /^[a-z0-9-]+$/.test(id) ? `/hosts/${id}` : siNo;
}

/** La cuenta con la que entró, hasta que termine de cargar sus datos. */
export async function guardarCuenta(c: Cuenta): Promise<void> {
  (await cookies()).set(CUENTA, sellar(c), { ...opciones, maxAge: 3600 });
}
export const cuentaDeGoogle = async (): Promise<Cuenta | null> => abrirSello((await cookies()).get(CUENTA)?.value);
export async function olvidarCuenta(): Promise<void> {
  (await cookies()).delete(CUENTA);
}

export async function tokenActual(): Promise<string | null> {
  return (await cookies()).get(SESION)?.value ?? null;
}

export const personaActual = cache(async (): Promise<Persona | null> => {
  const token = await tokenActual();
  return token ? personaPorToken(token) : null;
});

export async function exigirPersona(): Promise<Persona> {
  return (await personaActual()) ?? redirect("/");
}

/** Dirección pública del sitio, para armar links que se mandan por WhatsApp. */
export async function origen(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
