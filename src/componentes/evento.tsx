"use client";

import Image from "next/image";
import { startTransition, useOptimistic, useState, type ReactNode } from "react";
import { pensarIr } from "@/app/acciones";
import { esLuma, type Evento } from "@/lib/agenda";
import { dia } from "@/lib/evento";

/** Un evento: cuándo, dónde, decir que pensás ir y anotarte en su página. `children` va entre los datos y los botones. */
export function FilaEvento({ e, voy, conDia, children }: { e: Evento; voy: boolean; conDia?: boolean; children?: ReactNode }) {
  const [marcado, marcar] = useOptimistic(voy);
  const [salio, setSalio] = useState(false);
  const cambiar = () => startTransition(async () => {
    marcar(!marcado);
    await pensarIr(e.id, !marcado);
  });
  const hora = e.hasta ? `${e.hora} a ${e.hasta}` : e.hora || (conDia ? "hora a confirmar" : "Hora a confirmar");
  return (
    <li className="evento">
      <div className="texto">
        <h3>{e.nombre}</h3>
        <p>{conDia && `${dia(e.dia)?.nombre} ${dia(e.dia)?.numero}, `}{hora}{e.lugar && `. ${e.lugar}`}{e.tipo && `. ${e.tipo === "fiesta" ? "Fiesta" : "Otro plan"}`}</p>
        {children}
      </div>
      {/* Decora: el nombre está al lado. Ya tiene el tamaño justo. */}
      <span className="afiche">{e.afiche && <Image src={`/afiches/${e.id}.webp`} alt="" width={360} height={360} unoptimized />}</span>
      <div className="ir">
        <button type="button" className="boton claro" aria-pressed={marcado} onClick={cambiar}>Pienso ir<span className="oculto"> a {e.nombre}</span></button>
        {e.link && (
          <a className="mas" target="_blank" rel="noreferrer" href={e.link} onClick={() => setSalio(true)}>{esLuma(e.link) ? "Anotarme en Luma" : "Ver la página"}<span className="oculto">: {e.nombre}</span></a>
        )}
      </div>
      {salio && !marcado && <p className="ayuda">¿Te anotaste? Tocá «Pienso ir» para que te encuentren ahí.</p>}
    </li>
  );
}
