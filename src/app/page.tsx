import { Suspense } from "react";
import { Cielo } from "@/componentes/cielo";
import { Logo } from "@/componentes/logo";
import { Prismas } from "@/componentes/prismas";
import { conteo } from "@/lib/personas";
import { fechaBorrado } from "@/lib/evento";
import { agendaAlEntrar, entradaConGoogle } from "@/lib/google";
import { personaActual } from "@/lib/sesion";
import { connection } from "next/server";
import Link from "next/link";
import { Columnas } from "./columnas";
import { Entrar } from "./entrar";

export default function Inicio({ searchParams }: PageProps<"/">) {
  return (
    <main className="inicio">
      <Cielo />
      <section className="portada">
        <p className="marca"><Logo /></p>
        <h1>Con quién hablar en Punta Tech</h1>
        <p className="bajada">Contá qué buscás y qué ofrecés, y armá tus reuniones del 6 al 12 de enero.</p>
        <Suspense fallback={<span className="boton" aria-hidden="true">&nbsp;</span>}>
          <Entrada searchParams={searchParams} />
        </Suspense>
      </section>
      <Suspense fallback={<SinDatos />}>
        <Conteo />
      </Suspense>
      <section className="letra-chica">
        <p>Tus datos los ve solo la gente del grupo que también cargó los suyos. Tu número, solo quien vos elijas. Los borrás cuando quieras, y el {fechaBorrado()} se borra todo. <Link href="/privacidad">Privacidad</Link></p>
        <p>Es del grupo de WhatsApp de Punta Tech. No es el sitio oficial del evento.</p>
      </section>
    </main>
  );
}

const AVISOS: Record<string, string> = {
  error: "No pudimos entrar con Google. Probá de nuevo.",
  "sin-datos": "Con esa cuenta todavía no hay datos cargados. Entrá con el link del grupo, o poné el código.",
};

async function Entrada({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  if (await personaActual()) return <Link href="/gente" className="boton">Ver la gente</Link>;
  const { codigo, google, con } = await searchParams;
  return <Entrar codigo={typeof codigo === "string" ? codigo : ""} google={entradaConGoogle()} calendario={agendaAlEntrar()} aviso={AVISOS[String(google)] ?? (con ? "Entrá y te llevamos a esa agenda. Si es tu primera vez, primero cargás tus datos." : undefined)} />;
}

/** Mientras llegan los números, o cuando todavía no hay nadie. */
function SinDatos({ children }: { children?: string }) {
  return (
    <>
      <Prismas />
      <section className="abajo cuantos">{children && <h2>{children}</h2>}</section>
    </>
  );
}

/** Datos de verdad y sin nombres: cuánta gente hay de cada lado. */
async function Conteo() {
  await connection();
  const { total, temas } = await conteo();
  return total === 0 ? <SinDatos>Todavía no hay nadie. Empezá vos.</SinDatos> : <Columnas temas={temas} />;
}
