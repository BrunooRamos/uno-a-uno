"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Campo } from "@/componentes/campo";
import { useFormulario } from "@/componentes/use-formulario";
import { BUSQUEDAS, DIAS, DURACION_MIN, HASTAS, HORARIO, HORAS, MAX_TEMAS, TEMAS } from "@/lib/evento";
import { erroresPorCampo, esquemaHorario, esquemaPerfil } from "@/lib/validacion";
import { guardarPerfil } from "@/app/acciones";

type Datos = {
  nombre: string; hace: string; sabe: string[]; busco: string[]; ofrezco: string[]; dias: string[];
  linkedin: string; whatsapp: string; correo: string; contacto: "directo" | "aceptar"; novedades: boolean;
};

const TODOS = [
  { titulo: "¿Quién sos?", campos: ["nombre", "hace", "sabe", "linkedin"] },
  { titulo: "¿Qué buscás?", campos: ["busco"] },
  { titulo: "¿Qué ofrecés?", campos: ["ofrezco"] },
  { titulo: "¿Qué días estás?", campos: ["dias"] },
  { titulo: "¿Te pueden reservar?", campos: ["reservas", "desde", "hasta"] },
  { titulo: "¿Cómo te escriben?", campos: ["whatsapp", "correo", "contacto", "novedades"] },
] as const;

function leer(form: HTMLFormElement) {
  const fd = new FormData(form);
  return {
    ...Object.fromEntries(["nombre", "hace", "sabe", "linkedin", "whatsapp", "correo", "contacto"].map((k) => [k, fd.get(k) ?? ""])),
    busco: fd.getAll("busco"), ofrezco: fd.getAll("ofrezco"), dias: fd.getAll("dias"), novedades: fd.get("novedades") === "si",
  };
}

function Tintas({ nombre, elegidos, cambiar }: { nombre: "busco" | "ofrezco"; elegidos: string[]; cambiar: (t: string[]) => void }) {
  const opciones = nombre === "busco" ? BUSQUEDAS.map((t) => ({ id: t.id, texto: t.busco })) : TEMAS.map((t) => ({ id: t.id, texto: t.ofrezco }));
  // «No lo tengo claro» y lo demás se contradicen: entra uno y sale lo otro.
  const sumar = (id: string) => cambiar(id === "no-se" ? [id] : [...elegidos.filter((x) => x !== "no-se"), id]);
  return (
    <div className="tintas">
      {opciones.map((t) => {
        const puesto = elegidos.includes(t.id);
        return (
          <label key={t.id} className="tinta" data-tinta={t.id}>
            <input
              type="checkbox" name={nombre} value={t.id} checked={puesto}
              disabled={!puesto && t.id !== "no-se" && elegidos.length >= MAX_TEMAS}
              onChange={() => (puesto ? cambiar(elegidos.filter((x) => x !== t.id)) : sumar(t.id))}
            />
            <span>{t.texto}</span>
          </label>
        );
      })}
    </div>
  );
}

/**
 * La primera vez va de a una pregunta por pantalla. Para editar, todo junto.
 * `conAgenda` cuando conectó su calendario al entrar: se le pregunta si le pueden reservar. Después eso se cambia en Reuniones.
 */
export function Alta({ inicial, previo, conCorreo, conAvisos, conAgenda = false }: { inicial: Datos | null; previo?: Pick<Datos, "nombre" | "correo"> | null; conCorreo: boolean; conAvisos: boolean; conAgenda?: boolean }) {
  const { estado, enviando, formulario } = useFormulario(guardarPerfil);
  const [busco, setBusco] = useState(inicial?.busco ?? []);
  const [ofrezco, setOfrezco] = useState(inicial?.ofrezco ?? []);
  const [reservas, setReservas] = useState<"si" | "no" | null>(null);
  const [paso, setPaso] = useState(0);
  const [aviso, setAviso] = useState<{ campos: Record<string, string>; de?: object }>({ campos: {} });
  const ref = useRef<HTMLFormElement>(null);
  const deAUna = !inicial;
  const PASOS = TODOS.filter((p) => conAgenda || p.campos[0] !== "reservas");

  // Si el servidor rechaza algo, se vuelve a la pregunta que corresponde.
  if (estado.campos && aviso.de !== estado) {
    const campos = estado.campos;
    setAviso({ campos, de: estado });
    const donde = PASOS.findIndex((p) => p.campos.some((c) => campos[c]));
    if (deAUna && donde >= 0) setPaso(donde);
  }
  const errores = aviso.campos;

  // El botón «atrás» del teléfono vuelve una pregunta en vez de salir.
  useEffect(() => {
    if (!deAUna) return;
    const volver = (e: PopStateEvent) => setPaso(typeof e.state?.paso === "number" ? e.state.paso : 0);
    window.addEventListener("popstate", volver);
    return () => window.removeEventListener("popstate", volver);
  }, [deAUna]);

  useEffect(() => {
    if (Object.keys(errores).length === 0) return;
    const primero = ref.current?.querySelector<HTMLElement>('section:not([hidden]) [aria-invalid="true"], section:not([hidden]) .error');
    primero?.scrollIntoView({ block: "center" });
    if (primero instanceof HTMLInputElement || primero instanceof HTMLTextAreaElement) primero.focus({ preventScroll: true });
  }, [errores]);

  const revisar = (): boolean => {
    const fd = new FormData(ref.current!);
    const r = esquemaPerfil.safeParse(leer(ref.current!));
    const h = reservas === "si" ? esquemaHorario.safeParse({ desde: fd.get("desde"), hasta: fd.get("hasta") }) : null;
    const todos = {
      ...(r.error && erroresPorCampo(r.error)), ...(h?.error && erroresPorCampo(h.error)),
      ...(conAgenda && !reservas && { reservas: "Elegí una." }),
    };
    const campos = deAUna ? Object.fromEntries(Object.entries(todos).filter(([k]) => (PASOS[paso].campos as readonly string[]).includes(k))) : todos;
    setAviso({ campos, de: estado });
    return Object.keys(campos).length === 0;
  };
  const seguir = () => {
    if (!revisar()) return;
    window.history.pushState({ ...window.history.state, paso: paso + 1 }, "");
    setPaso(paso + 1);
    window.scrollTo(0, 0);
  };

  const ultimo = !deAUna || paso === PASOS.length - 1;
  const cuerpos: Record<(typeof TODOS)[number]["campos"][0], ReactNode> = {
    nombre: <div className="campos">
      <Campo id="nombre" etiqueta="Nombre y apellido" error={errores.nombre}>
        {(p) => <input {...p} defaultValue={inicial?.nombre ?? previo?.nombre} autoComplete="name" maxLength={80} enterKeyHint="next" />}
      </Campo>
      <Campo id="hace" etiqueta="Qué hacés, en una frase" error={errores.hace}>
        {(p) => <textarea {...p} defaultValue={inicial?.hace} rows={3} maxLength={140} placeholder="CTO de una startup de salud. Hacemos agentes para clínicas." />}
      </Campo>
      <Campo id="sabe" etiqueta="De qué sabés (opcional, hasta tres cosas)" error={errores.sabe}>
        {(p) => <input {...p} defaultValue={inicial?.sabe.join(", ")} maxLength={130} autoCapitalize="none" placeholder="fintech, ventas, datos clínicos" />}
      </Campo>
      <Campo id="linkedin" etiqueta="LinkedIn (opcional)" error={errores.linkedin}>
        {(p) => <input {...p} defaultValue={inicial?.linkedin} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="linkedin.com/in/tu-usuario" />}
      </Campo>
    </div>,
    busco: <Tintas nombre="busco" elegidos={busco} cambiar={setBusco} />,
    ofrezco: <Tintas nombre="ofrezco" elegidos={ofrezco} cambiar={setOfrezco} />,
    dias: <div className="dias">
      {DIAS.map((d) => (
        <label key={d.id} className="dia">
          <input type="checkbox" name="dias" value={d.id} defaultChecked={inicial?.dias.includes(d.id)} />
          <span><strong>{d.numero}</strong> {d.nombre}</span>
        </label>
      ))}
    </div>,
    reservas: <div className="campos">
      <p>Conectaste tu calendario. Vemos qué horarios tenés ocupados, nunca con qué.</p>
      <fieldset className="campo" aria-label="¿Te pueden reservar?">
        <label className="decision">
          <input type="radio" name="reservas" value="si" checked={reservas === "si"} onChange={() => setReservas("si")} />
          <span><strong>Sí, {DURACION_MIN} minutos donde tenga libre</strong> Queda confirmado sin preguntarte. Quien te reserva ve tu WhatsApp, y vos el suyo.</span>
        </label>
        <label className="decision">
          <input type="radio" name="reservas" value="no" checked={reservas === "no"} onChange={() => setReservas("no")} />
          <span><strong>No, que me propongan</strong> Vos aceptás o no cada reunión, y dejamos de ver tu calendario.</span>
        </label>
        {errores.reservas && <p className="error">{errores.reservas}</p>}
      </fieldset>
      {reservas === "si" && (
        <div className="de-a">
          <Campo id="desde" etiqueta="Desde las" error={errores.desde}>
            {(p) => <select {...p} defaultValue={HORARIO.desde}>{HORAS.map((h) => <option key={h}>{h}</option>)}</select>}
          </Campo>
          <Campo id="hasta" etiqueta="Hasta las" error={errores.hasta}>
            {(p) => <select {...p} defaultValue={HORARIO.hasta}>{HASTAS.map((h) => <option key={h}>{h}</option>)}</select>}
          </Campo>
        </div>
      )}
    </div>,
    whatsapp: <div className="campos">
      <Campo id="whatsapp" etiqueta="Tu WhatsApp, con código de país" error={errores.whatsapp}>
        {(p) => <input {...p} type="tel" defaultValue={inicial?.whatsapp} autoComplete="tel" placeholder="+598 99 123 456" />}
      </Campo>
      <fieldset className="campo">
        <legend>¿Quién lo ve?</legend>
        <label className="decision">
          <input type="radio" name="contacto" value="directo" defaultChecked={inicial?.contacto === "directo"} />
          <span><strong>Toda la gente de acá</strong> Te pueden escribir y avisarte cuando te proponen algo.</span>
        </label>
        <label className="decision">
          <input type="radio" name="contacto" value="aceptar" defaultChecked={inicial?.contacto === "aceptar"} />
          <span><strong>Solo con quien acepte reunirme</strong> {conAvisos ? "Dejá tu mail, así te avisamos cuando te proponen algo." : "Entrá cada tanto a Reuniones, que no mandamos avisos."}</span>
        </label>
        {errores.contacto && <p className="error">{errores.contacto}</p>}
      </fieldset>
      {conCorreo && (
        <Campo id="correo" etiqueta="Tu mail (opcional)" ayuda={`${conAvisos ? "Te avisamos cuando te proponen una reunión, y las confirmadas te llegan al calendario." : "Para que las reuniones confirmadas te lleguen al calendario."} La otra gente no lo ve.`} error={errores.correo}>
          {(p) => <input {...p} type="email" defaultValue={inicial?.correo ?? previo?.correo} autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="ana@empresa.com" />}
        </Campo>
      )}
      <label className="decision suelta">
        <input type="checkbox" name="novedades" value="si" defaultChecked={inicial?.novedades} />
        <span>Bruno Ramos, que hace esta página, me puede escribir después del evento, por WhatsApp o mail. Es opcional.</span>
      </label>
    </div>,
  };

  return (
    <form
      ref={ref} {...formulario} className="alta" data-de-a-una={deAUna || undefined} noValidate
      onSubmit={(e) => {
        if (!ultimo) {
          e.preventDefault();
          seguir();
        } else if (revisar()) formulario.onSubmit(e);
        else e.preventDefault();
      }}
    >
      {!deAUna && <h1 className="cartel grano">Tus datos</h1>}
      {PASOS.map((p, i) => {
        const Titulo = deAUna ? "h1" : "h2";
        const elige = p.campos[0] === "busco" || p.campos[0] === "ofrezco" || p.campos[0] === "dias";
        return (
          <section key={p.titulo} hidden={deAUna && i !== paso}>
            <header className={deAUna ? "grano" : undefined}>
              <Titulo>{p.titulo}</Titulo>
              {(p.campos[0] === "busco" || p.campos[0] === "ofrezco") && <p className="ayuda">Hasta {MAX_TEMAS}.</p>}
              {elige && errores[p.campos[0]] && <p className="error" role="alert">{errores[p.campos[0]]}</p>}
            </header>
            {cuerpos[p.campos[0]]}
          </section>
        );
      })}
      <div className="pie">
        {deAUna && paso > 0 && <button type="button" className="boton claro" onClick={() => window.history.back()}>Atrás</button>}
        <button className="boton" disabled={enviando}>
          {enviando ? "Guardando…" : !deAUna ? "Guardar" : ultimo ? "Listo" : "Seguir"}
        </button>
        {deAUna && <p className="avance">{paso + 1} de {PASOS.length}</p>}
        <p role="status" className={estado.error ? "error" : "ayuda"}>{!enviando && (estado.error ?? estado.listo)}</p>
      </div>
    </form>
  );
}
