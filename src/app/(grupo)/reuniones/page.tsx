import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlDia } from "@/componentes/al-dia";
import type { Persona } from "@/db/schema";
import { dia, DURACION_MIN, inicio } from "@/lib/evento";
import { invitacionesActivas } from "@/lib/invitaciones";
import { misReuniones, type ReunionVista } from "@/lib/reuniones";
import { exigirPersona, origen } from "@/lib/sesion";
import { A_COORDINAR } from "@/lib/validacion";
import { linkWhatsapp, primerNombre } from "@/lib/whatsapp";
import { Cancelar, Mover } from "./mover";
import { TuAgenda } from "./tu-agenda";

export const metadata: Metadata = { title: "Reuniones" };

export default function Reuniones({ searchParams }: PageProps<"/reuniones">) {
  return (
    <>
      <AlDia />
      <Suspense fallback={<h1 className="cartel grano">Reuniones</h1>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const cuando = (r: ReunionVista) => `el ${dia(r.dia)?.nombre.toLowerCase()} ${dia(r.dia)?.numero} a las ${r.hora}`;

/** El mensaje que ya sale escrito para la otra persona, según cómo se armó la reunión. */
function mensaje(r: ReunionVista, yo: string, sitio: string): string {
  const hola = `Hola ${primerNombre(r.otra.nombre)}, soy ${yo}`;
  const lugar = r.lugar === A_COORDINAR ? "" : `: ${r.lugar}`;
  const donde = lugar ? "" : " ¿Dónde te queda bien?";
  if (r.estado !== "aceptada") return `${hola} y también voy a Punta Tech. Te propuse juntarnos ${cuando(r)}${lugar}. Respondeme acá: ${sitio}/reuniones`;
  if (r.directa && r.mia) return `${hola} y también voy a Punta Tech. Te reservé ${DURACION_MIN} minutos en Uno a uno, ${cuando(r)}${lugar}. Es por esto: «${r.nota}».${donde}`;
  return `${hola}. Nos vemos ${cuando(r)}${lugar}.${donde}`;
}

const AVISOS: Record<string, string> = {
  abierta: "Listo, tu agenda está abierta. Abajo está tu link para pasar.",
  "sin-permiso": "Sin permiso no podemos saber cuándo estás libre. Podés abrir tu agenda sin Google.",
  error: "No pudimos conectar con Google. Probá de nuevo.",
};

/** Recién reservada o propuesta. Acá se corta la mitad de las veces: falta el «hola». */
function Nueva({ r, yo, sitio }: { r: ReunionVista; yo: Persona; sitio: string }) {
  const nombre = primerNombre(r.otra.nombre);
  return (
    <aside className="guardar" role="status">
      <p>{r.estado === "aceptada" ? `Listo, te juntás con ${nombre} ${cuando(r)}.` : `Le propusiste a ${nombre} juntarse ${cuando(r)}.${r.invitacion.suya ? " Le avisamos por mail." : ""}`}</p>
      {r.otra.whatsapp && <a target="_blank" rel="noreferrer" href={linkWhatsapp(r.otra.whatsapp, mensaje(r, yo.nombre, sitio))}>{r.estado === "aceptada" ? "Mandale un hola por WhatsApp" : r.invitacion.suya ? "Escribile también por WhatsApp" : "Avisale por WhatsApp"}</a>}
    </aside>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/reuniones">["searchParams"] }) {
  const yo = await exigirPersona();
  const [todas, sitio, { nueva: pedida, google }] = await Promise.all([misReuniones(yo.id), origen(), searchParams]);
  const nueva = todas.find((r) => r.id === pedida && r.mia && (r.estado === "aceptada" || r.estado === "pendiente"));
  const aviso = AVISOS[String(google)];
  const arriba = <>{nueva && <Nueva r={nueva} yo={yo} sitio={sitio} />}{aviso && <aside className="guardar" role="status"><p>{aviso}</p></aside>}</>;
  const tuAgenda = <Suspense fallback={null}><TuAgenda yo={yo} sitio={sitio} /></Suspense>;
  const ahora = new Date().getTime();
  const falta = (r: ReunionVista) => inicio(r.dia, r.hora).getTime() > ahora;
  const termino = (r: ReunionVista) => inicio(r.dia, r.hora).getTime() + DURACION_MIN * 60_000 <= ahora;
  const canceladas = todas.filter((r) => r.meCancelaron && falta(r));
  const recibidas = todas.filter((r) => r.estado === "pendiente" && !r.mia && falta(r));
  const confirmadas = todas.filter((r) => r.estado === "aceptada" && !termino(r));
  const enviadas = todas.filter((r) => r.mia && (r.estado === "pendiente" || r.estado === "rechazada") && falta(r));
  const anteriores = todas.filter((r) => r.estado === "aceptada" && termino(r));

  if (canceladas.length + recibidas.length + confirmadas.length + enviadas.length + anteriores.length === 0) {
    return (
      <>
        {arriba}
        <div className="vacio grano">
          <h1>Todavía no tenés reuniones</h1>
          <p>Elegí a alguien y escribile por WhatsApp, o quedá directo en un día y una hora.</p>
          <Link href="/gente" className="boton">Ver la gente</Link>
        </div>
        {tuAgenda}
      </>
    );
  }
  return (
    <>
      {arriba}
      <h1 className="cartel grano">Reuniones</h1>
      <Seccion titulo="Te cancelaron" reuniones={canceladas} yo={yo} sitio={sitio} />
      <Seccion titulo="Te propusieron" reuniones={recibidas} yo={yo} sitio={sitio} />
      <Seccion titulo="Confirmadas" reuniones={confirmadas} yo={yo} sitio={sitio} />
      {confirmadas.length > 0 && !yo.correo && invitacionesActivas() && (
        <p className="ayuda sugerencia"><Link href="/yo#correo">Poné tu mail</Link> y te llegan al calendario.</p>
      )}
      <Seccion titulo="Esperando respuesta" reuniones={enviadas} yo={yo} sitio={sitio} />
      <Seccion titulo="Ya se juntaron" reuniones={anteriores} yo={yo} sitio={sitio} pasadas />
      {tuAgenda}
    </>
  );
}

type Datos = { yo: Persona; sitio: string; pasadas?: boolean };

/** Llevan color las que piden algo de vos o van a pasar. El resto queda en papel. */
const color = (r: ReunionVista) => (r.estado === "aceptada" || (r.estado === "pendiente" && !r.mia) ? r.otra.ofrezco[0] : "papel");

function Seccion({ titulo, reuniones, ...datos }: Datos & { titulo: string; reuniones: ReunionVista[] }) {
  if (reuniones.length === 0) return null;
  return (
    <section className="seccion">
      <h2>{titulo}</h2>
      <ul>
        {reuniones.map((r) => (
          <li key={r.id}>
            <div className="reunion" data-tinta={datos.pasadas ? "papel" : color(r)} data-estado={r.estado}>
              <p className="cuando">
                <time dateTime={inicio(r.dia, r.hora).toISOString()}>{dia(r.dia)?.nombre} {dia(r.dia)?.numero}, {r.hora}</time>
              </p>
              <div className="datos">
                <h3><Link href={`/gente/${r.otra.id}`}>{r.otra.nombre}</Link></h3>
                <p>{r.lugar}</p>
                {r.nota && <p className="nota">«{r.nota}»</p>}
                {r.directa && !r.mia && r.estado === "aceptada" && <p>La reservó en tu agenda.</p>}
              </div>
              <div className="actos"><Acciones r={r} {...datos} /></div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Acciones({ r, yo, sitio, pasadas }: Datos & { r: ReunionVista }) {
  const nombre = primerNombre(r.otra.nombre);
  if (r.estado === "cancelada") return <p className="ayuda">{nombre} la canceló. <Link href={`/gente/${r.otra.id}`}>Proponerle otra</Link></p>;
  if (r.estado === "rechazada") return <p className="ayuda">{nombre} no puede. <Link href={`/gente/${r.otra.id}`}>Proponerle otro horario</Link></p>;
  if (r.estado === "pendiente" && !r.mia) {
    return <Mover id={r.id} opciones={[{ que: "aceptar", texto: "Aceptar", estilo: "boton" }, { que: "rechazar", texto: "No puedo", estilo: "boton claro" }]} />;
  }
  const texto = pasadas ? `Hola ${nombre}, soy ${yo.nombre}, de Punta Tech.` : mensaje(r, yo.nombre, sitio);
  return (
    <>
      {r.otra.whatsapp ? (
        <a className="boton" target="_blank" rel="noreferrer" href={linkWhatsapp(r.otra.whatsapp, texto)}>
          {r.estado === "aceptada" ? "Escribirle" : "Avisarle por WhatsApp"}
        </a>
      ) : (
        <p className="ayuda">{r.estado === "pendiente" && r.invitacion.suya ? `Le avisamos a ${nombre} por mail.` : `${nombre} la ve la próxima vez que entre.`}</p>
      )}
      {!pasadas && (
        <div className="enlaces">
          {r.invitacion.mia ? <p className="ayuda">Te mandamos la invitación por mail.</p> : r.estado === "aceptada" && <a href={`/reuniones/${r.id}/calendario`}>Agregar al calendario</a>}
          <Cancelar id={r.id} aviso={r.estado !== "aceptada" ? "" : r.invitacion.suya ? `A ${nombre} le llega el aviso por mail.` : `Avisale antes a ${nombre}. Acá lo ve recién cuando entra.`} />
        </div>
      )}
    </>
  );
}
