import Link from "next/link";
import { Copiar } from "@/componentes/copiar";
import type { Persona } from "@/db/schema";
import { cerrarMiAgenda } from "@/app/acciones";
import { agendaDe, misLibres } from "@/lib/agendas";
import { DURACION_MIN, HORARIO } from "@/lib/evento";
import { entradaConGoogle } from "@/lib/google";
import { invitacionesActivas } from "@/lib/invitaciones";
import { corto } from "@/lib/personas";
import { FormularioAgenda } from "./formulario-agenda";

/** Abrir la agenda para que otra gente reserve, y el link para pasarla. */
export async function TuAgenda({ yo, sitio }: { yo: Persona; sitio: string }) {
  const agenda = await agendaDe(yo.id);
  if (!agenda || agenda.cortada) {
    return (
      <section className="tu-agenda grano" id="agenda">
        <div>
          <h2>Abrí tu agenda</h2>
          <p>La gente de acá te reserva {DURACION_MIN} minutos en un horario que tengas libre, sin preguntarte. Después lo siguen por WhatsApp.</p>
          {agenda && <p className="aviso" role="alert">Google dejó de decirnos qué horarios tenés libres, así que la cerramos. Abrila de nuevo.</p>}
        </div>
        <FormularioAgenda horario={agenda ?? HORARIO} google={entradaConGoogle()} abierta={false}>
          <p className="ayuda">
            {entradaConGoogle() && "Google nos dice qué horarios tenés ocupados, nunca con qué. "}
            Quien te reserva ve tu WhatsApp, y vos el suyo.{!yo.correo && invitacionesActivas() && " Cada reserva te llega por mail."}
          </p>
        </FormularioAgenda>
      </section>
    );
  }

  const dias = await misLibres(yo, agenda);
  const libres = dias?.reduce((n, d) => n + d.horas.length, 0) ?? 0;
  const link = `${sitio}/con/${corto(yo.id)}`;
  return (
    <section className="tu-agenda grano" id="agenda">
      <div>
        <h2>Tu agenda está abierta</h2>
        <p>
          De {agenda.desde} a {agenda.hasta}, <Link href="/yo">los días que estás</Link>.{" "}
          {dias === null ? "Ahora no podemos ver tu Google Calendar: hasta que vuelva, te proponen en vez de reservar."
            : libres === 0 ? "No te queda ningún horario libre."
            : libres === 1 ? "Te queda 1 horario libre." : `Te quedan ${libres} horarios libres.`}
        </p>
        <p className="ayuda">{agenda.permiso ? "Google nos dice qué horarios tenés ocupados, nunca con qué." : "No miramos tu calendario: solo tus reuniones de acá."}</p>
      </div>
      <div className="campos">
        <div className="campo">
          <h3>Tu link</h3>
          <p>Pasáselo a quien quieras y elige un horario. Si todavía no está en Uno a uno, con este link puede entrar y cargar sus datos.</p>
          <p className="link">{link.replace(/^https?:\/\//, "")}</p>
          <Copiar texto={link} siFalla="No se pudo copiar. Mantené apretado el link." />
        </div>
        <details>
          <summary>Cambiar o cerrar</summary>
          <FormularioAgenda horario={agenda} google={entradaConGoogle() && !agenda.permiso} abierta />
          <form action={cerrarMiAgenda}><button className="enlace">Cerrar mi agenda</button></form>
          <p className="ayuda">Si la cerrás, las reuniones que ya tenés siguen.</p>
        </details>
      </div>
    </section>
  );
}
