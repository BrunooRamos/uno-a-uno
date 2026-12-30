"use client";

import { Cielo } from "@/componentes/cielo";
import { Prismas } from "@/componentes/prismas";

/** Las columnas arriba de la lista. Cada una filtra por su tema, y la elegida queda levantada. */
export function Tablero({ cuantos, elegido, alTocar }: { cuantos?: Record<string, number>; elegido?: string; alTocar?: (id: string) => void }) {
  return (
    <section className="tablero">
      <Cielo />
      <h1>¿Qué necesitás?</h1>
      <Prismas cuantos={cuantos} alto={105} elegido={elegido} enlace={(id) => (id === elegido ? "/gente" : `/gente?tema=${id}`)} alTocar={alTocar} />
    </section>
  );
}
