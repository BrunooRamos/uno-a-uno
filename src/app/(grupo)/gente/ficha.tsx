"use client";

import type { ReactNode } from "react";
import { Par } from "@/componentes/prismas";
import type { Evento } from "@/lib/agenda";
import { coincidenEn, lista, losPresentan, motivos } from "@/lib/coincidencias";
import type { PersonaPublica } from "@/lib/personas";
import { primerNombre } from "@/lib/whatsapp";

/**
 * Una persona, con su columna al lado de la tuya y abajo por qué conviene hablar.
 * Sin `actos` es lo que se muestra al toque, mientras llega el resto.
 */
export function Ficha({ p, comunes = [], actos, datos }: { p: PersonaPublica; comunes?: Evento[]; actos?: ReactNode; datos?: ReactNode }) {
  const nombre = primerNombre(p.nombre);
  const porque = [...motivos(p.coincide), coincidenEn(comunes.map((e) => e.nombre)), losPresentan(p.presentan)].filter(Boolean);
  const red = p.coincide.red ? ["red"] : [];
  return (
    <article className="ficha">
      <header className="quien grano">
        <div>
          <h1>{p.nombre}</h1>
          <p>{p.hace}</p>
          {p.sabe.length > 0 && <p>Sabe de {lista.format(p.sabe)}.</p>}
        </div>
        <Par nombre={nombre} da={[...p.coincide.teSirve, ...red]} doy={[...p.coincide.leServis, ...red]} />
      </header>
      <div className="abajo">
        <div className="porque">
          {porque.length > 0 ? porque.map((m) => <p key={m}>{m}</p>) : <p>No buscan lo mismo, pero pueden juntarse igual.</p>}
        </div>
        <div className="actos">{actos}</div>
        <div className="datos">{datos}</div>
      </div>
    </article>
  );
}
