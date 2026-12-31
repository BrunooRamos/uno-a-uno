import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cielo } from "@/componentes/cielo";
import { inicio, momento } from "@/lib/evento";
import { agendaDe } from "@/lib/agendas";
import { agenda } from "@/lib/eventos";
import { calendarioConGoogle } from "@/lib/google";
import { directorio } from "@/lib/personas";
import { exigirPersona } from "@/lib/sesion";
import { Agenda } from "./agenda";

export const metadata: Metadata = { title: "Eventos" };

export default function PaginaEventos({ searchParams }: PageProps<"/eventos">) {
  return (
    <Suspense fallback={<div className="gente"><section className="tablero"><Cielo /><h1>¿A qué vas?</h1></section><section className="abajo" /></div>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/eventos">["searchParams"] }) {
  const yo = await exigirPersona();
  const [todos, gente, { nuevo, traidos, google }] = await Promise.all([agenda(), directorio(yo), searchParams]);
  const hoy = momento(new Date()).slice(0, 10);
  // Arranca en hoy, o en el primer día que la persona está.
  const quedan = todos.filter((e) => e.dia >= hoy);
  const primero = quedan.find((e) => yo.dias.includes(e.dia)) ?? quedan[0] ?? todos[0];
  const van = Object.fromEntries(todos.map((e) => [e.id, gente.filter((p) => p.eventos.includes(e.id)).map((p) => ({ id: p.id, nombre: p.nombre }))]));
  const ahora = new Date().getTime();
  return (
    <>
      {nuevo && (
        <aside className="guardar terminaste">
          <h2>Listo, ya estás</h2>
          <p>La gente ya te puede encontrar. Marcar a qué eventos pensás ir es opcional.</p>
          <Link href="/gente" className="boton">Ver la gente</Link>
          <Link href="/reuniones#agenda">{(await agendaDe(yo.id)) ? "Mi agenda y mi link" : "Abrir mi agenda"}</Link>
        </aside>
      )}
      {(traidos || google) && (
        <aside className="guardar" role="status">
          <p>{google === "sin-permiso" ? "Sin permiso no podemos ver tu calendario. Podés marcarlos a mano."
            : google ? "No pudimos leer tu calendario. Probá de nuevo en un rato."
            : traidos === "0" ? "No encontramos eventos nuevos de la agenda en tu calendario."
            : traidos === "1" ? "Trajimos 1 evento de tu calendario." : `Trajimos ${Number(traidos) || 0} eventos de tu calendario.`}</p>
        </aside>
      )}
      <Agenda
        eventos={todos.filter((e) => inicio(e.dia, "23:59").getTime() > ahora)}
        mios={yo.eventos} estoy={yo.dias} van={van} primero={primero?.dia ?? ""} google={calendarioConGoogle()} nuevo={Boolean(nuevo)}
      />
    </>
  );
}
