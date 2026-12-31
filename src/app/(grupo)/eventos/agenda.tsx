"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef, type MouseEvent } from "react";
import { Cielo } from "@/componentes/cielo";
import { FilaEvento } from "@/componentes/evento";
import { Semana } from "@/componentes/prismas";
import type { Evento } from "@/lib/agenda";
import { lista } from "@/lib/coincidencias";
import { dia, DIAS } from "@/lib/evento";
import { Traer } from "./traer";

type Alguien = { id: string; nombre: string };

/** Quiénes piensan ir. Hasta dos con nombre, y el resto en el link. */
function Quienes({ evento, gente }: { evento: string; gente: Alguien[] }) {
  if (gente.length === 0) return null;
  const nombres = gente.length <= 3 ? gente.map((p) => p.nombre) : [...gente.slice(0, 2).map((p) => p.nombre), `${gente.length - 2} más`];
  return <p><Link href={`/gente?evento=${evento}`}>{gente.length === 1 ? "Piensa" : "Piensan"} ir {lista.format(nombres)}</Link></p>;
}

export function Agenda({ eventos, mios, estoy, van, primero, google, nuevo }: { eventos: Evento[]; mios: string[]; estoy: string[]; van: Record<string, Alguien[]>; primero: string; google: boolean; nuevo: boolean }) {
  const abajo = useRef<HTMLElement>(null);
  const pedido = useSearchParams().get("dia");
  const elegido = DIAS.some((d) => d.id === pedido) ? pedido! : primero;
  const delDia = eventos.filter((e) => e.dia === elegido);
  // Lo primero, mientras no tenga nada marcado. Después molesta menos abajo.
  const arriba = google && mios.length === 0;
  const cuantos = Object.fromEntries(DIAS.map((d) => [d.id, eventos.filter((e) => e.dia === d.id).length]));
  const sigue = DIAS.find((d) => d.id > elegido && estoy.includes(d.id) && cuantos[d.id] > 0);
  // `nuevo` se queda en la dirección: marcar un evento vuelve a pedir la página, y el cierre del registro no tiene que desaparecer.
  const enlace = (id: string) => `/eventos?${nuevo ? "nuevo=si&" : ""}dia=${id}`;
  const ir = (id: string) => {
    window.history.replaceState(null, "", enlace(id));
    if (abajo.current && abajo.current.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  };
  const tocar = (e: MouseEvent, id: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    ir(id);
  };
  return (
    <div className="gente">
      <section className="tablero">
        <Cielo />
        <h1>¿A qué vas?</h1>
        <Semana
          cuantos={cuantos} estoy={estoy} alto={105} elegido={elegido} enlace={enlace} alTocar={ir}
        />
      </section>
      <section className="abajo" ref={abajo}>
        {arriba && <Traer google={google} />}
        {/* En pantalla ancha las columnas quedan lejos de la lista, y no se nota que cambian el día. */}
        <nav className="cuadros" aria-label="Días">
          {DIAS.map((d) => (
            <a key={d.id} href={enlace(d.id)} aria-current={d.id === elegido || undefined} aria-label={`${d.nombre} ${d.numero}`} data-estoy={estoy.includes(d.id) || undefined} onClick={(e) => tocar(e, d.id)}>
              <span><strong>{d.numero}</strong> {d.nombre.slice(0, 3)}</span>
            </a>
          ))}
        </nav>
        <div className="elegido">
          <h2>{dia(elegido)?.nombre} {dia(elegido)?.numero}</h2>
          <p role="status">{delDia.length} {delDia.length === 1 ? "evento" : "eventos"}</p>
          <p className="ayuda">Lo que marques lo ve la gente de acá. Para entrar, anotate en la página de cada evento.</p>
        </div>
        {delDia.length === 0 ? <p>No hay eventos cargados para este día.</p> : (
          <ul className="lista">
            {delDia.map((e) => <FilaEvento key={e.id} e={e} voy={mios.includes(e.id)}><Quienes evento={e.id} gente={van[e.id] ?? []} /></FilaEvento>)}
          </ul>
        )}
        {(sigue || nuevo) && (
          <div className="sigue">
            {sigue && <a className="boton claro" href={enlace(sigue.id)} onClick={(e) => tocar(e, sigue.id)}>Ver el {sigue.nombre.toLowerCase()} {sigue.numero}</a>}
            {nuevo && <Link className="boton" href="/gente">Ver la gente</Link>}
          </div>
        )}
        {!arriba && <Traer google={google} />}
        <p className="ayuda fuentes">
          Lista armada con <a href="https://puntatech2027.zelto.ai" target="_blank" rel="noreferrer">la agenda de Punta Tech Week</a> y <a href="https://www.tomisalerti.com/punta-tech" target="_blank" rel="noreferrer">la de @tomisalerti</a>. Los horarios pueden cambiar: confirmalos en la página de cada evento.
        </p>
      </section>
    </div>
  );
}
