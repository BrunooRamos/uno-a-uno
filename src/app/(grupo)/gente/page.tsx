import type { Metadata } from "next";
import { Suspense } from "react";
import { agenda } from "@/lib/eventos";
import { directorio } from "@/lib/personas";
import { exigirPersona, origen, tokenActual } from "@/lib/sesion";
import { linkWhatsapp } from "@/lib/whatsapp";
import { Gente } from "./gente";
import { Tablero } from "./tablero";

export const metadata: Metadata = { title: "Gente" };

export default function PaginaGente() {
  return (
    <Suspense fallback={<div className="gente"><Tablero /><section className="abajo" /></div>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const yo = await exigirPersona();
  // Quien entra con Google no necesita guardar nada para volver.
  const link = yo.google ? null : `${await origen()}/entrar/${await tokenActual()}`;
  const [personas, todos] = await Promise.all([directorio(yo), agenda()]);
  return (
    <Gente
      yo={yo.id}
      personas={personas}
      eventos={todos.filter((e) => personas.some((p) => p.eventos.includes(e.id)))}
      mios={yo.eventos}
      guardarLink={link && linkWhatsapp(yo.whatsapp, `Mi link privado de Uno a uno (no compartir): ${link}`)}
    />
  );
}
