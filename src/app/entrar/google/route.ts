import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { abrirAgenda } from "@/lib/agendas";
import { HORARIO } from "@/lib/evento";
import { agenda } from "@/lib/eventos";
import { agendaAlEntrar, canjear, eventosDeGoogle } from "@/lib/google";
import { reinvitar } from "@/lib/invitaciones";
import { marcarEvento, personaPorGoogle, ponerCorreo, vincularGoogle } from "@/lib/personas";
import { abrirSesionDe, adondeIba, cerrarPedido, cuentaDeGoogle, guardarCuenta, irAGoogle, origen, personaActual, tieneAcceso, vueltaDeGoogle } from "@/lib/sesion";
import { esquemaHorario } from "@/lib/validacion";

/** Acá vuelve Google. Según quién sea y qué pidió: entra, trae sus eventos, abre su agenda, o es nueva: conecta su calendario, ve cómo funciona y carga sus datos. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const pedido = await cerrarPedido();
  const yo = await personaActual();
  // Recién entró por primera vez y ahora vuelve de decidir si conecta su calendario. Diga lo que diga, sigue con sus datos.
  const nueva = !yo && pedido?.para === "agenda" ? await cuentaDeGoogle() : null;
  const inicio = !yo ? "/" : pedido?.para === "agenda" ? "/reuniones" : "/eventos";
  if (!pedido || q.get("state") !== pedido.estado) redirect(nueva ? "/como-funciona" : `${inicio}?google=error`);
  const code = q.get("code");
  if (!code && nueva) redirect("/como-funciona");
  if (!code) redirect(pedido.para === "entrar" ? inicio : `${inicio}?google=sin-permiso`);

  const r = await canjear(code, pedido.verificador, await vueltaDeGoogle()).catch((e: Error) => void console.error(e.message));
  if (nueva) {
    if (r?.permiso) await guardarCuenta({ ...nueva, permiso: r.permiso });
    redirect("/como-funciona");
  }
  if (!r) redirect(`${inicio}?google=error`);
  if (pedido.para === "calendario") {
    if (!yo) redirect("/");
    if (!r.leeCalendario) redirect("/eventos?google=sin-permiso");
    const suyos = await agenda().then((a) => eventosDeGoogle(r.acceso, a)).catch((e: Error) => void console.error(e.message));
    if (!suyos) redirect("/eventos?google=error");
    const nuevos = suyos.filter((e) => !yo.eventos.includes(e.id));
    for (const e of nuevos) await marcarEvento(yo.id, e, true);
    redirect(`/eventos?traidos=${nuevos.length}${nuevos[0] ? `&dia=${nuevos[0].dia}` : ""}`);
  }

  if (pedido.para === "agenda") {
    if (!yo) redirect("/");
    if (!r.permiso) redirect("/reuniones?google=sin-permiso");
    const horario = esquemaHorario.safeParse(pedido.horario);
    await abrirAgenda(yo.id, horario.success ? horario.data : HORARIO, r.permiso);
    // Las reservas llegan por mail. Si no puso el suyo, sirve el de la cuenta que acaba de conectar.
    if (!yo.correo && r.cuenta?.correo) {
      await ponerCorreo(yo.id, r.cuenta.correo);
      await reinvitar(yo.id, await origen());
    }
    redirect("/reuniones?google=abierta");
  }

  if (!r.cuenta) redirect(`${inicio}?google=error`);
  const duena = await personaPorGoogle(r.cuenta.sub);
  if (yo) {
    if (duena && duena.id !== yo.id) redirect("/yo?google=de-otra");
    if (!duena) await vincularGoogle(yo.id, r.cuenta.sub);
    redirect("/yo?google=listo");
  }
  if (duena) {
    await abrirSesionDe(duena.id);
    redirect(await adondeIba("/gente"));
  }
  if (!(await tieneAcceso())) redirect("/?google=sin-datos");
  await guardarCuenta(r.cuenta);
  redirect(agendaAlEntrar() ? await irAGoogle("agenda", r.cuenta.correo) : "/como-funciona");
}
