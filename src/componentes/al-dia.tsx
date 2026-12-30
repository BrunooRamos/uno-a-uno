"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef } from "react";

/** Al volver a una página guardada, la muestra enseguida y trae lo nuevo por detrás. */
export function AlDia() {
  const router = useRouter();
  const primera = useRef(true);
  useEffect(() => {
    // Next deja la página escondida al irse: este efecto corre de nuevo cada vez que vuelve a verse.
    if (primera.current) primera.current = false;
    else startTransition(() => router.refresh());
  }, [router]);
  return null;
}
