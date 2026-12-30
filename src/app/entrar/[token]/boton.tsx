"use client";

import { useFormStatus } from "react-dom";
import { guardeLink } from "@/lib/memoria";

/** Quien entra con su link ya lo tiene: no hace falta pedirle que lo guarde. */
export function BotonEntrar({ id }: { id: string }) {
  const { pending } = useFormStatus();
  return <button className="boton" disabled={pending} onClick={() => guardeLink(id)}>{pending ? "Entrando…" : "Entrar"}</button>;
}
