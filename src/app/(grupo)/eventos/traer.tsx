"use client";

import { traerDeGoogle, traerDeLuma } from "@/app/acciones";
import { Campo } from "@/componentes/campo";
import { BotonGoogle } from "@/componentes/google";
import { useFormulario } from "@/componentes/use-formulario";

/** Para no marcar a mano lo que ya está en Luma o en el calendario. */
export function Traer({ google }: { google: boolean }) {
  if (!google) return <DeLuma titulo="¿Ya te anotaste en Luma? Traé tus eventos" />;
  return (
    <section className="traer">
      <h3>¿Ya te anotaste en algunos?</h3>
      <p>Los buscamos en tu calendario del 6 al 12 y los marcamos. No guardamos nada más.</p>
      <form action={traerDeGoogle}><BotonGoogle>Traerlos de Google Calendar</BotonGoogle></form>
      <DeLuma titulo="Traerlos de Luma" />
    </section>
  );
}

function DeLuma({ titulo }: { titulo: string }) {
  const { estado, enviando, formulario } = useFormulario(traerDeLuma);
  return (
    <details className="de-luma">
      <summary>{titulo}</summary>
      <form {...formulario} className="campos" noValidate>
        <ol>
          <li>Abrí <a href="https://luma.com/settings" target="_blank" rel="noreferrer">los ajustes de Luma</a> y buscá «Calendar Syncing».</li>
          <li>Tocá «Add iCal Subscription» y copiá el link de cualquiera de los calendarios.</li>
        </ol>
        <Campo id="luma" etiqueta="Tu link de Luma" ayuda="Lo usamos una sola vez y no lo guardamos. Los eventos quedan en «Pienso ir», a la vista de la gente de acá." error={enviando ? undefined : estado.error}>
          {(p) => <input {...p} inputMode="url" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={2000} placeholder="webcal://api2.luma.com/ics/get?…" />}
        </Campo>
        <button className="boton claro" disabled={enviando}>{enviando ? "Buscando…" : "Traer mis eventos"}</button>
        <p role="status">{!enviando && estado.listo}</p>
      </form>
    </details>
  );
}
