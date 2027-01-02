import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DURACION_MIN } from "@/lib/evento";
import { findHost, teamWhatsapp } from "@/lib/hosts";
import { exigirPersona } from "@/lib/sesion";
import { primerNombre } from "@/lib/whatsapp";
import { Question } from "./question";

export const metadata: Metadata = { title: "Tu pregunta" };

export default function HostPage({ params }: PageProps<"/hosts/[id]">) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/hosts/[id]">["params"] }) {
  const me = await exigirPersona();
  const host = findHost((await params).id);
  const team = teamWhatsapp();
  if (!host || !team) {
    return (
      <div className="vacio grano">
        <h1>Ya no se puede preguntar</h1>
        <p>Cerraron las preguntas para esta persona. Mirá con quién más te conviene hablar.</p>
        <Link href="/gente" className="boton">Ver la gente</Link>
      </div>
    );
  }
  const first = primerNombre(host.name);
  return (
    <>
      <h1 className="cartel grano">Tu pregunta para {first}</h1>
      <div className="campos host-question">
        <div>
          <p><strong>{host.name}.</strong> {host.does}</p>
          <p>Preguntale {host.askAbout}.</p>
          <p>{first} lee las preguntas y elige con quién habla {DURACION_MIN} minutos. Elegí a una sola persona para preguntarle.</p>
        </div>
        <Question me={me.nombre} host={host.name} team={team} />
      </div>
    </>
  );
}
