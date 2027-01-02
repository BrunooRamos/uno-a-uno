import { Suspense } from "react";
import { Cielo } from "@/componentes/cielo";
import { Logo } from "@/componentes/logo";
import { Prismas } from "@/componentes/prismas";
import { conteo } from "@/lib/personas";
import { fechaBorrado } from "@/lib/evento";
import { agendaAlEntrar, entradaConGoogle } from "@/lib/google";
import { teamWhatsapp } from "@/lib/hosts";
import { inviteLink, personaActual, tieneAcceso } from "@/lib/sesion";
import { linkWhatsapp } from "@/lib/whatsapp";
import { connection } from "next/server";
import Link from "next/link";
import { Columnas } from "./columnas";
import { Entrar } from "./entrar";
import { Hosts, HostsLink } from "./hosts";

export default function Inicio({ searchParams }: PageProps<"/">) {
  return (
    <main className="inicio">
      <Cielo />
      <section className="portada">
        <p className="marca"><Logo /></p>
        <h1>Con quién hablar en Punta Tech</h1>
        <p className="bajada">Contá qué buscás y qué ofrecés, y armá tus reuniones del 6 al 12 de enero.</p>
        <Suspense fallback={null}><HostsLink /></Suspense>
        <Suspense fallback={<span className="boton" aria-hidden="true">&nbsp;</span>}>
          <Entrada searchParams={searchParams} />
        </Suspense>
      </section>
      <Suspense fallback={<SinDatos />}>
        <Conteo searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}><Hosts searchParams={searchParams} /></Suspense>
      <section className="letra-chica">
        <p>Tus datos los ve solo la gente que también cargó los suyos. Tu número, solo quien vos elijas. Los borrás cuando quieras, y el {fechaBorrado()} se borra todo. <Link href="/privacidad">Privacidad</Link></p>
        <p>La hace gente del grupo de WhatsApp de Punta Tech, y se entra con su link o con el de alguien que ya está. No es el sitio oficial del evento.</p>
      </section>
    </main>
  );
}

const AVISOS: Record<string, string> = {
  error: "No pudimos entrar con Google. Probá de nuevo.",
  "sin-datos": "Con esa cuenta todavía no hay datos cargados. Entrá con el link que te pasaron, o poné el código.",
};
const HEADING_TO: Record<string, string> = {
  alguien: "Entrá y te llevamos a esa agenda. Si es tu primera vez, primero cargás tus datos.",
  closed: "Ese link ya no funciona. Igual podés entrar y ver con quién te conviene hablar.",
  reuniones: "Entrá con Google o abrí tu link privado en este navegador, y te llevamos a tus reuniones.",
  yo: "Entrá con Google o abrí tu link privado en este navegador, y te llevamos a tus datos.",
  host: "Entrá y escribís tu pregunta. Si es tu primera vez, primero cargás tus datos.",
};

async function Entrada({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  if (await personaActual()) return <Link href="/gente" className="boton">Ver la gente</Link>;
  const { codigo, google, con } = await searchParams;
  const team = teamWhatsapp();
  return (
    <Entrar
      codigo={typeof codigo === "string" ? codigo : ""} google={entradaConGoogle()} calendario={agendaAlEntrar()} access={await tieneAcceso()}
      askForCode={team && linkWhatsapp(team, "Hola, quiero entrar a Uno a uno y no tengo el código. Soy ")}
      aviso={AVISOS[String(google)] ?? HEADING_TO[String(con)]}
    />
  );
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
async function Conteo({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const { codigo } = await searchParams;
  const [{ total, temas }, invite] = await Promise.all([conteo(), inviteLink(typeof codigo === "string" ? codigo : "")]);
  return total === 0 ? <SinDatos>Todavía no hay nadie. Empezá vos.</SinDatos> : <Columnas temas={temas} invite={invite} />;
}
