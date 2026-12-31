"use client";

import { startTransition, useOptimistic } from "react";
import { marcarConocida } from "@/app/acciones";

function useConozco(id: string, conozco: boolean) {
  const [marcado, marcar] = useOptimistic(conozco);
  const cambiar = () => startTransition(async () => {
    marcar(!marcado);
    await marcarConocida(id, !marcado);
  });
  return [marcado, cambiar] as const;
}

/** En la página de una persona. */
export function Conocemos({ id, nombre, conozco }: { id: string; nombre: string; conozco: boolean }) {
  const [marcado, cambiar] = useConozco(id, conozco);
  return (
    <div className="ir">
      <button type="button" className="boton claro" aria-pressed={marcado} onClick={cambiar}>Nos conocemos</button>
      {marcado && <p className="ayuda">Quien te conozca a vos va a ver que le podés presentar a {nombre}.</p>}
    </div>
  );
}

/** Un renglón de la lista para marcar a varias personas de una vez. */
export function FilaConocida({ id, nombre, hace, conozco }: { id: string; nombre: string; hace: string; conozco: boolean }) {
  const [marcado, cambiar] = useConozco(id, conozco);
  return (
    <label className="decision">
      <input type="checkbox" checked={marcado} onChange={cambiar} />
      <span><strong>{nombre}</strong> {hace}</span>
    </label>
  );
}
