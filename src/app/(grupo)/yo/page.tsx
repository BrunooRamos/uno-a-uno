import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Copiar } from "@/componentes/copiar";
import { BotonGoogle } from "@/componentes/google";
import { fechaBorrado } from "@/lib/evento";
import { entradaConGoogle } from "@/lib/google";
import { invitacionesActivas } from "@/lib/invitaciones";
import { noticesActive } from "@/lib/notices";
import { cuentaDeGoogle, origen, personaActual, tieneAcceso, tokenActual } from "@/lib/sesion";
import { linkWhatsapp } from "@/lib/whatsapp";
import { borrarPerfil, salir, usarGoogle } from "@/app/acciones";
import { Alta } from "./alta";

export const metadata: Metadata = { title: "Yo" };

export default function Yo({ searchParams }: PageProps<"/yo">) {
  return (
    <Suspense fallback={null}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/yo">["searchParams"] }) {
  const yo = await personaActual();
  if (!yo) {
    if (!(await tieneAcceso())) redirect("/");
    const cuenta = await cuentaDeGoogle();
    return <Alta inicial={null} previo={cuenta && { nombre: cuenta.nombre, correo: cuenta.correo }} conAgenda={Boolean(cuenta?.permiso)} conCorreo={invitacionesActivas()} conAvisos={noticesActive()} />;
  }
  const { google } = await searchParams;
  const link = `${await origen()}/entrar/${await tokenActual()}`;
  return (
    <>
      <Alta
        conCorreo={invitacionesActivas()} conAvisos={noticesActive()}
        inicial={{
          nombre: yo.nombre, hace: yo.hace, sabe: yo.sabe, busco: yo.busco, ofrezco: yo.ofrezco, dias: yo.dias, linkedin: yo.linkedin,
          whatsapp: `+${yo.whatsapp}`, correo: yo.correo, contacto: yo.contacto, novedades: yo.novedades,
        }}
      />
      <section className="cuenta">
        {yo.google ? (
          <>
            <h2>Tu cuenta</h2>
            <p>Entrás con Google, desde cualquier teléfono o computadora.</p>
          </>
        ) : (
          <>
        <h2>Tu link privado</h2>
        <p>Abre tus datos sin contraseña en cualquier teléfono o computadora. No lo compartas.</p>
        <a className="boton claro" target="_blank" rel="noreferrer" href={linkWhatsapp(yo.whatsapp, `Mi link privado de Uno a uno (no compartir): ${link}`)}>
          Mandármelo por WhatsApp
        </a>
        <Copiar texto={link} />
        {entradaConGoogle() && (
          <form action={usarGoogle} className="con-google">
            <p>O entrá con Google y olvidate del link.</p>
            <BotonGoogle>Continuar con Google</BotonGoogle>
            {google === "de-otra" && <p className="error" role="alert">Esa cuenta de Google ya tiene otros datos cargados.</p>}
          </form>
        )}
          </>
        )}
        <Link href="/como-funciona" className="mas">Cómo funciona Uno a uno</Link>
        <form action={salir}><button className="enlace">Salir</button></form>
        <details>
          <summary>Borrar mis datos</summary>
          <p>Se borran tus datos y tus reuniones, también para la otra persona. No se puede deshacer. Si no lo hacés, se borra todo el {fechaBorrado()}.</p>
          <form action={borrarPerfil}><button className="boton claro">Borrar todo</button></form>
        </details>
      </section>
    </>
  );
}
