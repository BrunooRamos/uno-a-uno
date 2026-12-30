"use client";

import { useState } from "react";
import { Prismas } from "@/componentes/prismas";
import { tema, TEMAS } from "@/lib/evento";

type Cuenta = Record<string, { buscan: number; ofrecen: number }>;

/** Las columnas de la portada y, abajo del corte, la que está levantada en números. Sin nombres: acá entra cualquiera. */
export function Columnas({ temas }: { temas: Cuenta }) {
  const [elegido, setElegido] = useState<string>(() => TEMAS.reduce((a, b) => (temas[b.id].ofrecen > temas[a.id].ofrecen ? b : a)).id);
  const { buscan, ofrecen } = temas[elegido];
  return (
    <>
      <Prismas cuantos={Object.fromEntries(TEMAS.map((t) => [t.id, temas[t.id].ofrecen]))} elegido={elegido} alTocar={setElegido} />
      <section className="abajo cuantos" aria-live="polite">
        <h2>{tema(elegido)?.nombre}</h2>
        <p>{ofrecen} {ofrecen === 1 ? "ofrece" : "ofrecen"}, {buscan} {buscan === 1 ? "busca" : "buscan"}.</p>
      </section>
    </>
  );
}
