"use client";

import type { ReactNode } from "react";
import { Campo } from "@/componentes/campo";
import { BotonGoogle } from "@/componentes/google";
import { useFormulario } from "@/componentes/use-formulario";
import { guardarAgenda } from "@/app/acciones";
import { HASTAS, HORAS, type Horario } from "@/lib/evento";

export function FormularioAgenda({ horario, google, abierta, children }: { horario: Horario; google: boolean; abierta: boolean; children?: ReactNode }) {
  const { estado, enviando, formulario } = useFormulario(guardarAgenda);
  const campos = estado.campos ?? {};
  return (
    <form {...formulario} className="campos">
      <div className="de-a">
        <Campo id="desde" etiqueta="Desde las" error={campos.desde}>
          {(p) => <select {...p} defaultValue={horario.desde}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select>}
        </Campo>
        <Campo id="hasta" etiqueta="Hasta las" error={campos.hasta}>
          {(p) => <select {...p} defaultValue={horario.hasta}>{HASTAS.map((h) => <option key={h}>{h}</option>)}</select>}
        </Campo>
      </div>
      {estado.error && <p className="error" role="alert">{estado.error}</p>}
      {abierta && <button className="boton claro" disabled={enviando}>{enviando ? "Guardando…" : "Guardar"}</button>}
      {google && <BotonGoogle name="con" value="google" disabled={enviando}>Continuar con Google Calendar</BotonGoogle>}
      {!abierta && (google
        ? <button className="enlace" name="con" value="nada" disabled={enviando}>Abrirla sin Google</button>
        : <button className="boton" name="con" value="nada" disabled={enviando}>{enviando ? "Abriendo…" : "Abrir mi agenda"}</button>)}
      {abierta && <p role="status">{!enviando && estado.listo}</p>}
      {children}
    </form>
  );
}
