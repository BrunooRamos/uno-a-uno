import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Fragment, Suspense } from "react";
import type { Persona } from "@/db/schema";
import type { Evento } from "@/lib/agenda";
import { agendaDe, libresEntre } from "@/lib/agendas";
import { lista, queBusca } from "@/lib/coincidencias";
import { DIAS, inicio, tema } from "@/lib/evento";
import { agenda } from "@/lib/eventos";
import { corto, verPersona, type PersonaPublica } from "@/lib/personas";
import { atBookingLimit, misReuniones } from "@/lib/reuniones";
import { pedirIntro, saludo } from "@/lib/saludo";
import { exigirPersona, origen } from "@/lib/sesion";
import { linkWhatsapp, primerNombre } from "@/lib/whatsapp";
import { FilaEvento } from "@/componentes/evento";
import { AlToque } from "../al-toque";
import { Conocemos } from "../conocemos";
import { Ficha } from "../ficha";
import { Juntarse } from "../proponer";

export const metadata: Metadata = { title: "Gente" };

export default function PaginaPersona({ params }: PageProps<"/gente/[id]">) {
  return (
    <Suspense fallback={<AlToque />}>
      <Contenido params={params} />
    </Suspense>
  );
}

/** Aparte, porque puede tener que preguntarle a Google qué horarios quedan libres. */
async function Reunirse({ yo, p, events, segundo }: { yo: Persona; p: PersonaPublica; events: (Evento & { both: boolean })[]; segundo: boolean }) {
  const [{ directa: open, dias }, full] = await Promise.all([libresEntre(yo, p), atBookingLimit(yo.id, p.id)]);
  const directa = open && !full;
  if (dias.length > 0) return <Juntarse para={p.id} nombre={primerNombre(p.nombre)} dias={dias} events={events} directa={directa} segundo={segundo} />;
  return <p>{yo.dias.some((d) => p.dias.includes(d)) ? "No les queda ningún horario libre en común." : "No coinciden en ningún día."} <Link href="/yo">Cambiar mis días</Link></p>;
}

async function Contenido({ params }: { params: PageProps<"/gente/[id]">["params"] }) {
  const yo = await exigirPersona();
  const { id } = await params;
  if (id === yo.id) redirect("/yo");
  const [vista, reuniones, todos, mia, sitio] = await Promise.all([verPersona(yo, id), misReuniones(yo.id), agenda(), agendaDe(yo.id), origen()]);
  if (!vista) notFound();

  const { persona: p, whatsapp, presentan } = vista;
  const ahora = new Date();
  const nombre = primerNombre(p.nombre);
  const abierta = reuniones.find((r) => r.otra.id === p.id && (r.estado === "aceptada" || (r.estado === "pendiente" && inicio(r.dia, r.hora) > ahora)));

  // Los que ya empezaron no se muestran: ya no sirven para encontrarse.
  const eventos = todos.filter((e) => p.eventos.includes(e.id) && inicio(e.dia, e.hora || "23:59") > ahora);
  const comunes = eventos.filter((e) => p.comunes.includes(e.id));
  const texto = saludo(yo.nombre, p.nombre, p.coincide, { evento: comunes[0]?.nombre, link: mia && !mia.cortada ? `${sitio}/con/${corto(yo.id)}` : undefined });
  const coinciden = DIAS.filter((d) => yo.dias.includes(d.id) && p.dias.includes(d.id)).map((d) => String(d.numero));

  const intro = (z: (typeof presentan)[number]) => ({ target: "_blank", rel: "noreferrer", href: linkWhatsapp(z.whatsapp, pedirIntro(yo.nombre, z.nombre, p.nombre, p.coincide)) });
  const [puente, ...otros] = presentan;

  return (
    <Ficha
      p={p}
      comunes={comunes}
      actos={
        <>
          {abierta && (
            <p>
              {abierta.estado === "aceptada" ? "Ya tienen una reunión." : abierta.mia ? "Ya le propusiste una reunión." : `${nombre} te propuso una reunión.`}{" "}
              <Link href="/reuniones">Ver reuniones</Link>
            </p>
          )}
          {whatsapp && <a className="boton" target="_blank" rel="noreferrer" href={linkWhatsapp(whatsapp, texto)}>Escribirle por WhatsApp</a>}
          {puente && <a className={whatsapp ? "boton claro" : "boton"} {...intro(puente)}>Pedirle a {primerNombre(puente.nombre)} que nos presente</a>}
          {otros.length > 0 && <p>También podés pedirle a {otros.slice(0, 3).map((z, i) => <Fragment key={z.id}>{i > 0 && " o a "}<a {...intro(z)}>{z.nombre}</a></Fragment>)}.</p>}
          {!abierta && (
            <Suspense fallback={<span className={whatsapp || puente ? "boton claro" : "boton"} aria-hidden="true">&nbsp;</span>}>
              <Reunirse yo={yo} p={p} events={[...comunes.map((e) => ({ ...e, both: true })), ...eventos.filter((e) => !comunes.includes(e)).map((e) => ({ ...e, both: false }))]} segundo={whatsapp !== null || Boolean(puente)} />
            </Suspense>
          )}
          {!whatsapp && <p>Vas a ver su WhatsApp cuando tengan una reunión confirmada.</p>}
          <Conocemos id={p.id} nombre={nombre} conozco={p.conozco} />
        </>
      }
      datos={
        <>
          {eventos.length > 0 && (
            <section>
              <h2>Piensa ir a</h2>
              <ul className="lista">{eventos.map((e) => <FilaEvento key={e.id} e={e} voy={yo.eventos.includes(e.id)} conDia />)}</ul>
            </section>
          )}
          <div className="semana" aria-hidden="true">
            {DIAS.map((d) => (
              <span key={d.id} data-va={p.dias.includes(d.id) ? (yo.dias.includes(d.id) ? "juntos" : "sin-vos") : undefined}><b>{d.numero}</b>{d.nombre.slice(0, 3)}</span>
            ))}
          </div>
          <p className="oculto">Está en Punta el {lista.format(DIAS.filter((d) => p.dias.includes(d.id)).map((d) => String(d.numero)))}.</p>
          {coinciden.length > 0 && <p>Coinciden el {lista.format(coinciden)}.</p>}
          <p>{nombre} {lista.format(p.ofrezco.flatMap((id) => tema(id)?.hace ?? []))}. {queBusca(p.busco)}</p>
          {p.linkedin && <p><a target="_blank" rel="noreferrer" href={p.linkedin}>Ver su LinkedIn</a>{!p.conozco && p.linkedin.includes("/in/") && ". Ahí ves si tienen contactos en común."}</p>}
        </>
      }
    />
  );
}
