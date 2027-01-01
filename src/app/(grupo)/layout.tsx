import Link from "next/link";
import { Suspense } from "react";
import { Barra } from "@/componentes/barra";
import { Logo } from "@/componentes/logo";
import { porResponder } from "@/lib/reuniones";
import { personaActual } from "@/lib/sesion";

/** El menú vive acá para que no se vuelva a armar en cada cambio de página. */
export default function Grupo({ children }: LayoutProps<"/">) {
  return (
    <div className="pantalla">
      {/* Solo en pantalla ancha. El menú se apoya encima cuando llega, sin mover nada. */}
      <header className="tope"><Link href="/" className="marca"><Logo /></Link></header>
      <Suspense fallback={null}>
        <Menu />
      </Suspense>
      <main>{children}</main>
    </div>
  );
}

async function Menu() {
  const yo = await personaActual();
  return yo && <Barra pendientes={await porResponder(yo.id)} />;
}
