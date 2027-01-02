"use client";

import { useState } from "react";
import { Prismas } from "@/componentes/prismas";
import { tema, TEMAS } from "@/lib/evento";
import { firstTopic, hasEnough, mostNeeded, type Counts } from "@/lib/landing";
import { linkWhatsapp } from "@/lib/whatsapp";

/**
 * Las columnas de la portada y, abajo del corte, la que está levantada en números. Sin nombres: acá entra cualquiera.
 * Llevan número solo los temas con bastante gente. Los demás no dicen cuánta hay: piden que alguien la traiga.
 */
export function Columnas({ temas, invite }: { temas: Counts; invite: string | null }) {
  const [elegido, setElegido] = useState<string>(() => firstTopic(temas));
  const { buscan, ofrecen } = temas[elegido];
  const enough = hasEnough(temas, elegido);
  const needed = tema(enough ? (mostNeeded(temas) ?? "") : elegido);
  return (
    <>
      <Prismas cuantos={Object.fromEntries(TEMAS.filter((t) => hasEnough(temas, t.id)).map((t) => [t.id, temas[t.id].ofrecen]))} elegido={elegido} alTocar={setElegido} />
      <section className="abajo cuantos" aria-live="polite">
        <h2>{tema(elegido)?.nombre}</h2>
        {enough && <p>{ofrecen} ofrecen{buscan > 0 && `, ${buscan} ${buscan === 1 ? "busca" : "buscan"}`}.</p>}
        {needed && (
          <div className="needed">
            <p>Falta gente {needed.missing}. ¿Conocés a alguien?</p>
            {invite && <a className="boton claro" target="_blank" rel="noreferrer" href={linkWhatsapp(null, `Armamos una página para saber con quién hablar en Punta Tech, y falta gente ${needed.missing}. Si es lo tuyo, entrá acá: ${invite}`)}>Pasale el link por WhatsApp</a>}
          </div>
        )}
      </section>
    </>
  );
}
