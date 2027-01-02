"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Par } from "@/componentes/prismas";
import { fechaBorrado } from "@/lib/evento";

/** Tres pantallas: para qué es, qué se pide y quién lo ve. El paso va en la dirección, así «atrás» vuelve de a uno. */
export function Pasos({ sigue, conCorreo, conAvisos }: { sigue: { href: string; texto: string }; conCorreo: boolean; conAvisos: boolean }) {
  const pasos: { titulo: string; cuerpo: ReactNode }[] = [
    {
      titulo: "Para qué es esto",
      cuerpo: (
        <>
          <p>Para que en Punta Tech te encuentres con la gente que te sirve, y que a esa gente le sirva hablar con vos.</p>
          <p>Cargás qué buscás y qué ofrecés. Después ves con quién coincidís, le escribís por WhatsApp o quedan en juntarse 15 minutos, del 6 al 12 de enero.</p>
          <Par nombre="Otra persona" da={["inversion"]} doy={["producto"]} />
        </>
      ),
    },
    {
      titulo: "Qué te pedimos",
      cuerpo: (
        <>
          <dl>
            <div><dt>Tu nombre y qué hacés</dt><dd>Para que sepan quién sos. Si querés, sumás tu LinkedIn y de qué sabés.</dd></div>
            <div><dt>Qué buscás y qué ofrecés</dt><dd>Para mostrarte primero a quien coincide con vos.</dd></div>
            <div><dt>Qué días estás y a qué eventos vas</dt><dd>Para saber cuándo y dónde se pueden cruzar.</dd></div>
            <div><dt>A quién ya conocés, si querés</dt><dd>Lo marcás después. Así alguien en común te puede presentar.</dd></div>
            <div><dt>Tu WhatsApp</dt><dd>Para coordinar. Vos elegís quién lo ve.</dd></div>
            {conCorreo && <div><dt>Tu mail, si querés</dt><dd>{conAvisos ? "Para avisarte cuando te proponen una reunión, y que las confirmadas te lleguen al calendario." : "Para que las reuniones te lleguen al calendario."}</dd></div>}
          </dl>
          <p>Si entrás con Google, tomamos tu nombre y tu mail. Si además conectaste tu calendario, vemos qué horarios tenés ocupados, nunca con qué, para que te reserven solo cuando podés.</p>
        </>
      ),
    },
    {
      titulo: "Quién ve tus datos",
      cuerpo: (
        <>
          <dl>
            <div><dt>La gente que también cargó los suyos</dt><dd>Entra gente del grupo de Punta Tech y gente que invitó alguien de acá. Nadie más. Tu mail no lo ven.</dd></div>
            <div><dt>Bruno Ramos, que hace esta página</dt><dd>Guarda los datos para el grupo. No los vende ni los usa para publicidad.</dd></div>
            <div><dt>El {fechaBorrado()} se borra todo</dt><dd>Si querés borrar lo tuyo antes, lo hacés desde «Yo».</dd></div>
          </dl>
          <p><Link href="/privacidad">Leer la privacidad completa</Link></p>
        </>
      ),
    },
  ];

  const pedido = Number(useSearchParams().get("paso")) || 1;
  const paso = Math.min(Math.max(Math.trunc(pedido), 1), pasos.length);
  const titulo = useRef<HTMLHeadingElement>(null);
  const antes = useRef(paso);
  useEffect(() => {
    if (antes.current === paso) return;
    antes.current = paso;
    window.scrollTo(0, 0);
    titulo.current?.focus({ preventScroll: true });
  }, [paso]);

  const ir = (n: number) => window.history.pushState(null, "", `?paso=${n}`);
  const { titulo: texto, cuerpo } = pasos[paso - 1];
  return (
    <div className="alta pasos" data-de-a-una>
      <section>
        <header className="grano"><h1 ref={titulo} tabIndex={-1}>{texto}</h1></header>
        <div className="campos">{cuerpo}</div>
      </section>
      <div className="pie">
        {paso > 1 && <button type="button" className="boton claro" onClick={() => ir(paso - 1)}>Atrás</button>}
        {paso < pasos.length
          ? <button type="button" className="boton" onClick={() => ir(paso + 1)}>Seguir</button>
          : <Link href={sigue.href} className="boton">{sigue.texto}</Link>}
        <p className="avance">{paso} de {pasos.length}</p>
      </div>
    </div>
  );
}
