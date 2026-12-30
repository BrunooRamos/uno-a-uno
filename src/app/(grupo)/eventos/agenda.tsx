"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRef } from "react";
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

export function Agenda({ eventos, mios, estoy, van, primero, google }: { eventos: Evento[]; mios: string[]; estoy: string[]; van: Record<string, Alguien[]>; primero: string; google: boolean }) {
  const abajo = useRef<HTMLElement>(null);
  const pedido = useSearchParams().get("dia");
  const elegido = DIAS.some((d) => d.id === pedido) ? pedido! : primero;
  const delDia = eventos.filter((e) => e.dia === elegido);
  // Lo primero, mientras no tenga nada marcado. Después molesta menos abajo.
  const arriba = google && mios.length === 0;
  const ir = (id: string) => {
    window.history.replaceState(null, "", `/eventos?dia=${id}`);
    if (abajo.current && abajo.current.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  };
  return (
    <div className="gente">
      <section className="tablero">
        <Cielo />
        <h1>¿A qué vas?</h1>
        <Semana
          cuantos={Object.fromEntries(DIAS.map((d) => [d.id, eventos.filter((e) => e.dia === d.id).length]))}
          estoy={estoy} alto={105} elegido={elegido} enlace={(id) => `/eventos?dia=${id}`} alTocar={ir}
        />
      </section>
      <section className="abajo" ref={abajo}>
        {arriba && <Traer google={google} />}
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
        {!arriba && <Traer google={google} />}
        <p className="ayuda fuentes">
          Lista armada con <a href="https://puntatech2027.zelto.ai" target="_blank" rel="noreferrer">la agenda de Punta Tech Week</a> y <a href="https://www.tomisalerti.com/punta-tech" target="_blank" rel="noreferrer">la de @tomisalerti</a>. Los horarios pueden cambiar: confirmalos en la página de cada evento.
        </p>
      </section>
    </div>
  );
}
