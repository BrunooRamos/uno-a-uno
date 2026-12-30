"use client";

import { useState } from "react";
import { useFormulario } from "@/componentes/use-formulario";
import { moverReunion } from "@/app/acciones";

type Opcion = { que: "aceptar" | "rechazar" | "cancelar"; texto: string; estilo: string };

export function Mover({ id, opciones }: { id: string; opciones: Opcion[] }) {
  const { estado, enviando, formulario } = useFormulario(moverReunion);
  return (
    <form {...formulario} className="mover">
      <input type="hidden" name="id" value={id} />
      {opciones.map((o) => <button key={o.que} name="que" value={o.que} className={o.estilo} disabled={enviando}>{o.texto}</button>)}
      {estado.error && <p className="error" role="alert">{estado.error}</p>}
    </form>
  );
}

/** Dos toques, porque el primero puede ser sin querer. */
export function Cancelar({ id, aviso }: { id: string; aviso: string }) {
  const [seguro, setSeguro] = useState(false);
  if (!seguro) return <button type="button" className="enlace" onClick={() => setSeguro(true)}>Cancelar</button>;
  return (
    <div className="seguro" role="group" aria-label="Cancelar la reunión">
      {aviso && <p>{aviso}</p>}
      <Mover id={id} opciones={[{ que: "cancelar", texto: "Sí, cancelar", estilo: "boton claro" }]} />
      <button type="button" className="enlace" autoFocus onClick={() => setSeguro(false)}>No, dejarla</button>
    </div>
  );
}
