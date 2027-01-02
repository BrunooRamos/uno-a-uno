"use client";

import { useEffect, useRef, useState } from "react";
import { Campo } from "@/componentes/campo";
import { useFormulario } from "@/componentes/use-formulario";
import { proponerReunion } from "@/app/acciones";
import type { Evento } from "@/lib/agenda";
import type { Dia } from "@/lib/agendas";
import { dia, DURACION_MIN } from "@/lib/evento";

type Datos = {
  para: string; nombre: string; dias: Dia[];
  /** Where the other person plans to go. `both` when you do too; those come first. */
  events: (Evento & { both: boolean })[];
  /** La otra persona abrió su agenda: se reserva y queda confirmada. Si no, se propone. */
  directa: boolean;
};

/** El botón, y abajo el formulario cuando lo tocan. `segundo` cuando lo primero es escribirle por WhatsApp. */
export function Juntarse({ segundo, ...datos }: Datos & { segundo: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const formulario = useRef<HTMLDivElement>(null);
  const mostrar = () => {
    formulario.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    formulario.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  useEffect(() => {
    if (abierto) mostrar();
  }, [abierto]);
  return (
    <>
      <button type="button" className={segundo ? "boton claro" : "boton"} aria-expanded={abierto} onClick={() => (abierto ? mostrar() : setAbierto(true))}>
        {datos.directa ? `Reservar ${DURACION_MIN} minutos` : "Proponer una reunión"}
      </button>
      {abierto && <div className="proponer" ref={formulario}><Proponer {...datos} /></div>}
    </>
  );
}

/** Someone may have marked half the agenda, and the day and time have to stay in sight. */
const FIRST_EVENTS = 3;

function Proponer({ para, nombre, dias, events, directa }: Datos) {
  const { estado, enviando, formulario } = useFormulario(proponerReunion);
  const [diaId, setDia] = useState(dias[0].id);
  const [hora, setHora] = useState("");
  const [lugar, setLugar] = useState("");
  const [allEvents, setAllEvents] = useState(false);
  const elegido = dias.find((d) => d.id === diaId) ?? dias[0];
  // Un evento al que va la otra persona resuelve el día, la hora y el lugar.
  const posibles = events.filter((e) => dias.some((d) => d.id === e.dia && d.horas.includes(e.hora)));
  const campos = estado.campos ?? {};
  return (
    <form {...formulario}>
      <h2 tabIndex={-1}>{DURACION_MIN} minutos con {nombre}</h2>
      <p>{directa ? `${nombre} abrió su agenda. La reserva queda confirmada en el momento, y cada uno ve el WhatsApp del otro.` : `${nombre} la tiene que aceptar.`}</p>
      <input type="hidden" name="para" value={para} />
      {directa && <input type="hidden" name="directa" value="si" />}
      {posibles.length > 0 && (
        <fieldset className="campo">
          <legend>Verse en un evento</legend>
          {(allEvents ? posibles : posibles.slice(0, FIRST_EVENTS)).map((e) => (
            <button key={e.id} type="button" className="decision" aria-pressed={elegido.id === e.dia && hora === e.hora && lugar === e.nombre.slice(0, 80)} onClick={() => { setDia(e.dia); setHora(e.hora); setLugar(e.nombre.slice(0, 80)); }}>
              <span><strong>{e.nombre}</strong> {dia(e.dia)?.nombre} {dia(e.dia)?.numero}, {e.hora}. {e.both ? "Los dos piensan ir." : `${nombre} piensa ir.`}</span>
            </button>
          ))}
          {!allEvents && posibles.length > FIRST_EVENTS && <button type="button" className="enlace" onClick={() => setAllEvents(true)}>Ver {posibles.length - FIRST_EVENTS} más</button>}
        </fieldset>
      )}
      <fieldset className="campo">
        <legend>Día</legend>
        <div className="cuadros">
          {dias.map((d) => (
            <label key={d.id}>
              <input type="radio" name="dia" value={d.id} checked={elegido.id === d.id} onChange={() => setDia(d.id)} />
              <span><strong>{d.numero}</strong> {d.nombre.slice(0, 3)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="campo">
        <legend>{directa ? `Horarios libres de ${nombre}` : "Hora"}</legend>
        <div className="horas">
          {elegido.horas.map((h) => (
            <label key={h}><input type="radio" name="hora" value={h} required checked={hora === h} onChange={() => setHora(h)} /><span>{h}</span></label>
          ))}
        </div>
        {campos.hora && <p className="error">{campos.hora}</p>}
      </fieldset>
      <Campo id="nota" etiqueta={directa ? "¿Para qué?" : "Mensaje (opcional)"} ayuda={directa ? `${nombre} lo lee antes de juntarse.` : undefined} error={campos.nota}>
        {(p) => <textarea {...p} rows={2} maxLength={280} required={directa} placeholder={directa ? "Quiero mostrarte lo que hacemos y que me digas qué falta" : `De qué querés hablar con ${nombre}`} />}
      </Campo>
      <Campo id="lugar" etiqueta="Lugar (opcional)" ayuda="Si no, lo arreglan por WhatsApp." error={campos.lugar}>
        {(p) => <input {...p} value={lugar} onChange={(e) => setLugar(e.target.value)} maxLength={80} placeholder="Un café, una playa, un evento" />}
      </Campo>
      {estado.error && <p className="error" role="alert">{estado.error}</p>}
      <button className="boton" disabled={enviando}>{enviando ? (directa ? "Reservando…" : "Enviando…") : directa ? "Reservar" : "Proponer"}</button>
    </form>
  );
}
