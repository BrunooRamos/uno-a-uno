import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { personaPorToken } from "@/lib/personas";
import { entrarConLink } from "@/app/acciones";
import { BotonEntrar } from "./boton";

export const metadata: Metadata = { title: "Entrar" };

export default function Entrar({ params }: PageProps<"/entrar/[token]">) {
  return (
    <main>
      <Suspense fallback={null}>
        <Contenido params={params} />
      </Suspense>
    </main>
  );
}

async function Contenido({ params }: { params: PageProps<"/entrar/[token]">["params"] }) {
  const { token } = await params;
  const p = await personaPorToken(token);
  if (!p) {
    return (
      <div className="vacio grano">
        <h1>Este link no abre nada</h1>
        <p>Puede estar cortado, o los datos se borraron. Copialo entero, o entrá de nuevo con el link que te pasaron.</p>
        <Link href="/" className="boton">Ir al inicio</Link>
      </div>
    );
  }
  return (
    <form className="vacio grano" action={entrarConLink.bind(null, token)}>
      <h1>{p.nombre}</h1>
      <p>{p.hace}</p>
      <BotonEntrar id={p.id} />
    </form>
  );
}
