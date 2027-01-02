"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { abrirAgenda, agendaDe, cambiarHorario, cerrarAgenda, reservar } from "@/lib/agendas";
import { lista } from "@/lib/coincidencias";
import { conocer } from "@/lib/conocidos";
import { agenda } from "@/lib/eventos";
import { calendarioConGoogle, devolverPermiso, entradaConGoogle } from "@/lib/google";
import { desinvitar, invitacionesActivas, invitar, reinvitar } from "@/lib/invitaciones";
import { eventosDeLuma } from "@/lib/luma";
import { actualizarPersona, borrarPersona, crearPersona, GoogleRepetido, marcarEvento, personaPorToken, verPersona, WhatsappRepetido } from "@/lib/personas";
import { notify } from "@/lib/notices";
import { cancelar, confirmadas, NoSePuede, proponer, responder } from "@/lib/reuniones";
import {
  abrirSesion,
  adondeIba,
  cerrarSesion,
  cuentaDeGoogle,
  darAcceso,
  exigirPersona,
  irAGoogle,
  olvidarCuenta,
  origen,
  personaActual,
  tieneAcceso,
} from "@/lib/sesion";
import { erroresPorCampo, esquemaHorario, esquemaPerfil, esquemaPropuesta } from "@/lib/validacion";

export type Estado = { error?: string; campos?: Record<string, string>; listo?: string };

/** Vacía lo que el teléfono tenga guardado de cualquier página, para que se vea lo que acaba de cambiar. */
const alDia = () => revalidatePath("/", "layout");

const cadena = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

export async function entrar(_: Estado, fd: FormData): Promise<Estado> {
  const google = fd.get("con") === "google" && entradaConGoogle();
  // Sin código, con Google solo entra quien ya tiene sus datos cargados (ver entrar/google/route.ts).
  if (google && !cadena(fd, "codigo").trim()) redirect(await irAGoogle("entrar"));
  // Whoever came through a personal link already has access and no code to type.
  const resultado = (await tieneAcceso()) ? "ok" : await darAcceso(cadena(fd, "codigo"));
  if (resultado === "sin-configurar") return { error: "Todavía no está abierto. Avisale a quien compartió el link." };
  if (resultado === "incorrecto") return { error: "Ese código no es. Copialo tal como te lo pasaron." };
  if (google) redirect(await irAGoogle("entrar"));
  const anterior = await cuentaDeGoogle();
  if (anterior?.permiso) await devolverPermiso(anterior.permiso);
  await olvidarCuenta();
  redirect((await personaActual()) ? await adondeIba("/gente") : "/como-funciona");
}

/** Para quien ya tiene sus datos y quiere entrar con Google de ahora en más. */
export async function usarGoogle(): Promise<void> {
  await exigirPersona();
  if (entradaConGoogle()) redirect(await irAGoogle("entrar"));
}

export async function traerDeGoogle(): Promise<void> {
  const yo = await exigirPersona();
  if (calendarioConGoogle()) redirect(await irAGoogle("calendario", yo.correo));
}

export async function guardarPerfil(_: Estado, fd: FormData): Promise<Estado> {
  const yo = await personaActual();
  if (!yo && !(await tieneAcceso())) return { error: "Entrá de nuevo con el link que te pasaron para crear tu perfil." };

  const datos = esquemaPerfil.safeParse({
    nombre: cadena(fd, "nombre"),
    hace: cadena(fd, "hace"),
    sabe: cadena(fd, "sabe"),
    busco: fd.getAll("busco"),
    ofrezco: fd.getAll("ofrezco"),
    dias: fd.getAll("dias"),
    linkedin: cadena(fd, "linkedin"),
    whatsapp: cadena(fd, "whatsapp"),
    // Si las invitaciones están apagadas el campo no se muestra, y no hay que perder lo que ya puso.
    correo: fd.has("correo") ? cadena(fd, "correo") : (yo?.correo ?? ""),
    contacto: cadena(fd, "contacto"),
    novedades: fd.get("novedades") === "si",
  });
  if (!datos.success) return { error: "Revisá los campos marcados.", campos: erroresPorCampo(datos.error) };

  // Si conectó su calendario al entrar, acá dice si le pueden reservar y a qué horas.
  const cuenta = yo ? null : await cuentaDeGoogle();
  const horario = cuenta?.permiso && fd.get("reservas") === "si" ? esquemaHorario.safeParse({ desde: cadena(fd, "desde"), hasta: cadena(fd, "hasta") }) : null;
  if (horario?.error) return { error: "Revisá los campos marcados.", campos: erroresPorCampo(horario.error) };
  if (horario && !datos.data.correo && invitacionesActivas()) {
    return { error: "Revisá los campos marcados.", campos: { correo: "Ponelo así te llegan las reservas, o volvé y elegí que te propongan." } };
  }

  try {
    if (yo) {
      // Si saca un día, salen también los eventos de ese día.
      const dias = new Map((await agenda()).map((e) => [e.id, e.dia]));
      const eventos = yo.eventos.filter((id) => !dias.has(id) || (datos.data.dias as string[]).includes(dias.get(id)!));
      await actualizarPersona(yo.id, { ...datos.data, eventos });
      if (datos.data.correo !== yo.correo) await reinvitar(yo.id, await origen());
    } else {
      const { id, token } = await crearPersona(datos.data, cuenta?.sub);
      await abrirSesion(token);
      await olvidarCuenta();
      if (cuenta?.permiso) {
        // Sus datos ya están: si esto falla, la abre después en Reuniones.
        await (horario ? abrirAgenda(id, horario.data, cuenta.permiso) : devolverPermiso(cuenta.permiso)).catch((e: Error) => console.error("No se abrió la agenda al registrarse:", e.message));
      }
    }
  } catch (e) {
    if (e instanceof GoogleRepetido) return { error: "Ya hay datos cargados con esa cuenta de Google. Volvé al inicio y entrá con Google." };
    if (!(e instanceof WhatsappRepetido)) throw e;
    return {
      error: "Revisá los campos marcados.",
      campos: { whatsapp: "Ya hay un perfil con este número. Si es tuyo, entrá como la primera vez: con tu link privado o con esa cuenta de Google." },
    };
  }
  alDia();
  if (!yo) redirect(await adondeIba("/eventos?nuevo=si"));
  return { listo: "Guardado." };
}

/** «Pienso ir». No anota a nadie en el evento: eso pasa en la página de cada uno. */
export async function pensarIr(id: string, va: boolean): Promise<void> {
  const yo = await exigirPersona();
  const evento = (await agenda()).find((e) => e.id === id);
  if (!evento) return;
  await marcarEvento(yo.id, evento, va === true);
  alDia();
}

/** «Nos conocemos». Con eso, quien marca se ofrece a presentar a esa persona. */
export async function marcarConocida(id: string, si: boolean): Promise<void> {
  const yo = await exigirPersona();
  if (!z.uuid().safeParse(id).success) return;
  await conocer(yo.id, id, si === true);
  alDia();
}

/** Marca «Pienso ir» en los eventos de la semana en los que ya se anotó en Luma. No desmarca nada. */
export async function traerDeLuma(_: Estado, fd: FormData): Promise<Estado> {
  const yo = await exigirPersona();
  let suyos;
  try {
    suyos = await eventosDeLuma(cadena(fd, "luma").slice(0, 2000), await agenda());
  } catch (e) {
    if (e instanceof NoSePuede) return { error: e.message };
    throw e;
  }
  if (suyos.length === 0) return { listo: "Ninguno de tus eventos de Luma está en la agenda de la semana." };
  const nuevos = suyos.filter((e) => !yo.eventos.includes(e.id));
  if (nuevos.length === 0) return { listo: "Ya los tenías todos marcados." };
  for (const e of nuevos) await marcarEvento(yo.id, e, true);
  alDia();
  return { listo: `Marcamos ${lista.format(nuevos.map((e) => e.nombre))}.` };
}

export async function entrarConLink(token: string): Promise<void> {
  if (!(await personaPorToken(token))) redirect("/");
  await abrirSesion(token);
  alDia();
  redirect(await adondeIba("/gente"));
}

export async function salir(): Promise<void> {
  await cerrarSesion();
  alDia();
  redirect("/");
}

export async function borrarPerfil(): Promise<void> {
  const yo = await exigirPersona();
  const citas = await confirmadas(yo.id);
  await cerrarAgenda(yo.id);
  await borrarPersona(yo.id);
  await desinvitar(citas);
  await cerrarSesion();
  alDia();
  redirect("/");
}

export async function proponerReunion(_: Estado, fd: FormData): Promise<Estado> {
  const yo = await exigirPersona();
  const datos = esquemaPropuesta.safeParse({
    para: cadena(fd, "para"),
    dia: cadena(fd, "dia"),
    hora: cadena(fd, "hora"),
    lugar: cadena(fd, "lugar"),
    nota: cadena(fd, "nota"),
  });
  if (!datos.success) return { error: "Revisá los campos marcados.", campos: erroresPorCampo(datos.error) };
  const directa = fd.get("directa") === "si";
  let id: string;
  try {
    if (directa) {
      const otra = await verPersona(yo, datos.data.para);
      if (!otra) throw new NoSePuede("Esa persona ya no está en el directorio.");
      id = await reservar(yo, otra.persona, datos.data);
      await invitar(id, await origen());
    } else {
      id = await proponer(yo.id, datos.data);
      await notify("proposed", id, await origen());
    }
  } catch (e) {
    if (!(e instanceof NoSePuede)) throw e;
    // Si le ganaron el horario o cerró la agenda, el formulario se actualiza con lo que queda.
    if (directa) alDia();
    return { error: e.message };
  }
  alDia();
  redirect(`/reuniones?nueva=${id}`);
}

/** Abre la agenda o le cambia el horario. Con Google, primero va a pedir el permiso y termina en entrar/google/route.ts. */
export async function guardarAgenda(_: Estado, fd: FormData): Promise<Estado> {
  const yo = await exigirPersona();
  const horario = esquemaHorario.safeParse({ desde: cadena(fd, "desde"), hasta: cadena(fd, "hasta") });
  if (!horario.success) return { error: "Revisá el horario.", campos: erroresPorCampo(horario.error) };
  const con = cadena(fd, "con");
  if (con === "google" && entradaConGoogle()) redirect(await irAGoogle("agenda", yo.correo, horario.data));
  if (con === "nada") {
    if (!yo.correo && invitacionesActivas()) return { error: "Primero poné tu mail en «Yo»: ahí te llega cada reserva." };
    await abrirAgenda(yo.id, horario.data, null);
  } else {
    if (!(await agendaDe(yo.id))) return { error: "Tu agenda está cerrada. Abrila de nuevo." };
    await cambiarHorario(yo.id, horario.data);
  }
  alDia();
  return { listo: "Guardado." };
}

export async function cerrarMiAgenda(): Promise<void> {
  const yo = await exigirPersona();
  await cerrarAgenda(yo.id);
  alDia();
}

export async function moverReunion(_: Estado, fd: FormData): Promise<Estado> {
  const yo = await exigirPersona();
  const datos = z
    .object({ id: z.uuid(), que: z.enum(["aceptar", "rechazar", "cancelar"]) })
    .safeParse({ id: cadena(fd, "id"), que: cadena(fd, "que") });
  if (!datos.success) return { error: "No encontramos esa reunión." };
  try {
    const { id, que } = datos.data;
    if (que === "cancelar") {
      const cita = await cancelar(yo.id, id);
      if (cita) await desinvitar([cita]);
      else await notify("withdrawn", id, await origen());
    } else {
      await responder(yo.id, id, que === "aceptar");
      if (que === "aceptar") await invitar(id, await origen());
      else await notify("declined", id, await origen());
    }
  } catch (e) {
    if (e instanceof NoSePuede) return { error: e.message };
    throw e;
  }
  alDia();
  return {};
}
