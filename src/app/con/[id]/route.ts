import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { personaPorCorto } from "@/lib/personas";
import { guardarHacia, personaActual } from "@/lib/sesion";

/** El link que cada persona comparte para que le reserven. A quien todavía no entró, lo lleva después de entrar. */
export async function GET(_: NextRequest, { params }: RouteContext<"/con/[id]">) {
  const id = await personaPorCorto((await params).id);
  const yo = await personaActual();
  if (yo) redirect(!id ? "/gente" : id === yo.id ? "/reuniones" : `/gente/${id}`);
  // Afuera no se dice si ese link es de alguien.
  if (id) await guardarHacia(id);
  redirect("/?con=alguien");
}
