"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { Yendo } from "./yendo";

const PAGINAS = [
  { href: "/gente", texto: "Gente" },
  { href: "/eventos", texto: "Eventos" },
  { href: "/reuniones", texto: "Reuniones" },
  { href: "/yo", texto: "Yo" },
];

export function Barra({ pendientes }: { pendientes: number }) {
  const ruta = usePathname();
  const router = useRouter();

  // Se va a WhatsApp y vuelve todo el tiempo: al volver, trae lo nuevo.
  useEffect(() => {
    let fue = 0;
    const alVolver = () => {
      if (document.hidden) fue = Date.now();
      else if (fue && Date.now() - fue > 5000) startTransition(() => router.refresh());
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [router]);

  return (
    <nav className="barra" aria-label="Principal">
      {PAGINAS.map((p) => (
        <Link key={p.href} href={p.href} aria-current={ruta.startsWith(p.href) ? "page" : undefined}>
          {p.texto}
          <Yendo />
          {p.href === "/reuniones" && pendientes > 0 && (
            <span className="contador">
              {pendientes}
              <span className="oculto"> por responder</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
