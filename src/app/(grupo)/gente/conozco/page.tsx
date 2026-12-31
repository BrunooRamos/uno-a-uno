import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cielo } from "@/componentes/cielo";
import { directorio } from "@/lib/personas";
import { exigirPersona } from "@/lib/sesion";
import { FilaConocida } from "../conocemos";

export const metadata: Metadata = { title: "A quién conozco" };

export default function PaginaConozco() {
  return (
    <div className="gente conozco">
      <section className="tablero"><Cielo /><h1>¿A quién conocés?</h1></section>
      <section className="abajo"><Suspense fallback={null}><Contenido /></Suspense></section>
    </div>
  );
}

async function Contenido() {
  const personas = await directorio(await exigirPersona());
  // Por nombre: el orden no cambia al ir marcando.
  personas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return (
    <>
      <p>Si alguien que marcás conoce a la persona con la que querés hablar, le podés pedir que los presente. Y quien te conozca te lo puede pedir a vos. Se guarda solo.</p>
      <ul className="conocidas">
        {personas.map((p) => <li key={p.id}><FilaConocida id={p.id} nombre={p.nombre} hace={p.hace} conozco={p.conozco} /></li>)}
      </ul>
      {personas.length === 0 && <p>Todavía no hay nadie más.</p>}
      <Link href="/gente" className="boton">Ver la gente</Link>
    </>
  );
}
