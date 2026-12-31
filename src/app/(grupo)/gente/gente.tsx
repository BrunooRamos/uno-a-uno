"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Yendo } from "@/componentes/yendo";
import { FilaEvento } from "@/componentes/evento";
import type { Evento } from "@/lib/agenda";
import { coincidenEn, lista, losPresentan, motivos } from "@/lib/coincidencias";
import { busqueda, tema, TEMAS } from "@/lib/evento";
import { guardeLink, linkGuardado, memoria } from "@/lib/memoria";
import type { PersonaPublica } from "@/lib/personas";
import { Tablero } from "./tablero";

const plano = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const buscable = (p: PersonaPublica, nombres: Map<string, string>) =>
  plano([p.nombre, p.hace, ...p.sabe, ...p.eventos.map((e) => nombres.get(e)), ...p.busco.map((t) => busqueda(t)?.algo), ...p.ofrezco.map((t) => tema(t)?.hace)].join(" "));

const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};

/** Aparece hasta que la persona guarda su link o lo descarta. Es la única forma de volver a entrar. */
function GuardarLink({ href, yo }: { href: string; yo: string }) {
  const listo = useSyncExternalStore(suscribir, () => linkGuardado(yo), () => true);
  if (listo) return null;
  const cerrar = () => {
    guardeLink(yo);
    oyentes.forEach((f) => f());
  };
  return (
    <aside className="guardar">
      <p>Guardate tu link para volver a entrar.</p>
      <a href={href} target="_blank" rel="noreferrer" onClick={cerrar}>Mandármelo por WhatsApp</a>
      <button type="button" onClick={cerrar}>Ahora no</button>
    </aside>
  );
}

export function Gente({ yo, personas, eventos, mios, guardarLink }: { yo: string; personas: PersonaPublica[]; eventos: Evento[]; mios: string[]; guardarLink: string | null }) {
  const [texto, setTexto] = useState("");
  const consulta = useDeferredValue(texto);
  const abajo = useRef<HTMLElement>(null);
  const direccion = useSearchParams();
  const abierto = TEMAS.find((t) => t.id === direccion.get("tema"));
  const lado = direccion.get("lado") === "buscan" ? "buscan" : "ofrecen";
  const evento = eventos.find((e) => e.id === direccion.get("evento"));
  const nombres = useMemo(() => new Map(eventos.map((e) => [e.id, e.nombre])), [eventos]);
  const indice = useMemo(() => personas.map((p) => ({ p, t: buscable(p, nombres) })), [personas, nombres]);
  const visibles = useMemo(() => {
    if (abierto) return personas.filter((p) => p[lado === "buscan" ? "busco" : "ofrezco"].includes(abierto.id));
    if (evento) return personas.filter((p) => p.eventos.includes(evento.id));
    const palabras = plano(consulta).split(/\s+/).filter(Boolean);
    return indice.filter(({ t }) => palabras.every((w) => t.includes(w))).map(({ p }) => p);
  }, [personas, indice, consulta, abierto, lado, evento]);

  if (personas.length === 0) {
    return (
      <div className="vacio grano">
        <h1>Llegaste antes que nadie</h1>
        <p>A medida que la gente cargue sus datos, va a aparecer acá. Pasá el link en el grupo.</p>
        {guardarLink && <GuardarLink href={guardarLink} yo={yo} />}
      </div>
    );
  }

  const conocidas = personas.filter((p) => p.conozco).length;
  const cuantos = (clave: "busco" | "ofrezco", id: string) => personas.filter((p) => p[clave].includes(id)).length;
  // El tema va en la dirección, así el botón «atrás» del teléfono vuelve a la lista entera.
  const ir = (href: string) => {
    if (abierto || evento) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
    // Con las columnas fijas al costado, la lista puede haber quedado por la mitad.
    if (abajo.current && abajo.current.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  };

  return (
    <>
      {guardarLink && <GuardarLink href={guardarLink} yo={yo} />}
      <div className="gente" data-evento={evento ? "" : undefined}>
        <Tablero
          cuantos={Object.fromEntries(TEMAS.map((t) => [t.id, cuantos("ofrezco", t.id)]))}
          elegido={abierto?.id}
          alTocar={(id) => ir(id === abierto?.id ? "/gente" : `/gente?tema=${id}`)}
        />
        <section className="abajo" ref={abajo}>
          {abierto ? (
            <div className="elegido">
              <h2>{abierto.nombre}</h2>
              <button type="button" className="mas" onClick={() => ir("/gente")}>Ver a todos</button>
              <div className="partes" role="group" aria-label={abierto.nombre}>
                {([["ofrecen", "ofrezco"], ["buscan", "busco"]] as const).map(([cual, clave]) => {
                  const n = cuantos(clave, abierto.id);
                  return (
                    <button key={cual} type="button" aria-pressed={lado === cual} onClick={() => ir(`/gente?tema=${abierto.id}${cual === "buscan" ? "&lado=buscan" : ""}`)}>
                      {n} {n === 1 ? cual.slice(0, -1) : cual}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : evento ? (
            <>
              <div className="elegido">
                <h2>{visibles.length === 1 ? "Quién piensa ir" : "Quiénes piensan ir"}</h2>
                <button type="button" className="mas" onClick={() => ir("/gente")}>Ver a todos</button>
              </div>
              <ul className="lista del-evento"><FilaEvento e={evento} voy={mios.includes(evento.id)} conDia /></ul>
            </>
          ) : (
            <div className="buscar" role="search">
              <h2>Toda la gente</h2>
              <input type="search" aria-label="Buscar por nombre o por lo que hace" placeholder="Buscar" value={texto} onChange={(e) => setTexto(e.target.value)} enterKeyHint="search" />
              <p>{conocidas > 0 ? `Marcaste que conocés a ${conocidas}.` : "¿Ya conocés a alguien? Marcalo y te decimos quién te puede presentar al resto."} <Link href="/gente/conozco">{conocidas > 0 ? "Marcar a más gente" : "Marcar a quién conozco"}</Link></p>
            </div>
          )}
          <p className="oculto" role="status">{visibles.length === 1 ? "1 persona" : `${visibles.length} personas`}</p>
          {visibles.length === 0 && (
            <div className="nada">
              <p>{abierto ? `Nadie ${lado === "buscan" ? "busca" : "ofrece"} esto todavía.` : "Nadie con eso por ahora."}</p>
              {!abierto && <button type="button" className="boton claro" onClick={() => setTexto("")}>Ver a todos</button>}
            </div>
          )}
          <ul className="lista">
            {visibles.map((p) => (
              <li key={p.id}>
                <Link href={`/gente/${p.id}`} className="persona" onClick={() => { memoria.tocada = p; }}>
                  <Yendo />
                  <h3>{p.nombre}</h3>
                  <div>
                    <p>{p.hace}</p>
                    {p.sabe.length > 0 && <p>Sabe de {lista.format(p.sabe)}.</p>}
                    {[...motivos(p.coincide).slice(0, 1), coincidenEn(p.comunes.flatMap((e) => nombres.get(e) ?? []))].filter(Boolean).map((m) => <p key={m} className="motivo"><span>{m}</span></p>)}
                    {p.presentan.length > 0 && <p className="con-agenda">{losPresentan(p.presentan)}</p>}
                    {p.abierta && <p className="con-agenda">Tiene la agenda abierta</p>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
