import type { Metadata } from "next";
import { Suspense } from "react";
import { invitacionesActivas } from "@/lib/invitaciones";
import { noticesActive } from "@/lib/notices";
import { personaActual, tieneAcceso } from "@/lib/sesion";
import { Pasos } from "./pasos";

export const metadata: Metadata = { title: "Cómo funciona" };

/** Lo primero que ve quien entra por primera vez, antes de cargar sus datos. Después queda a mano en «Yo». */
export default function ComoFunciona() {
  return (
    <Suspense fallback={null}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const sigue = (await personaActual())
    ? { href: "/gente", texto: "Ver la gente" }
    : (await tieneAcceso())
      ? { href: "/yo", texto: "Cargar mis datos" }
      : { href: "/", texto: "Ir al inicio" };
  return <Pasos sigue={sigue} conCorreo={invitacionesActivas()} conAvisos={noticesActive()} />;
}
