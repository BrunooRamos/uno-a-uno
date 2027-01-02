import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { findHost } from "@/lib/hosts";
import { personaPorCorto } from "@/lib/personas";
import { darAcceso, grantAccess, guardarHacia, personaActual } from "@/lib/sesion";

/**
 * El link que cada persona comparte para que le reserven, y el de cada host de la portada. A quien todavía no entró, lo lleva después de entrar.
 * El de una persona además deja registrarse: vale como invitación. El de un host está a la vista de cualquiera, así que necesita el código.
 */
export async function GET(req: NextRequest, { params }: RouteContext<"/con/[id]">) {
  const { id: short } = await params;
  const yo = await personaActual();
  // The links in the notice mails, which often open in a browser where the person has not signed in.
  if (short === "reuniones" || short === "yo") {
    if (yo) redirect(`/${short}`);
    await guardarHacia(short);
    redirect(`/?con=${short}`);
  }
  // Everything that is not a person's short id is a host, even one that already closed: the code still has to work, and the page has to say so.
  if (!/^[0-9a-f]{8}$/.test(short)) {
    const host = findHost(short);
    if (yo) redirect(host ? `/hosts/${host.id}` : "/hosts/closed");
    if (host) await guardarHacia(host.id);
    await darAcceso(req.nextUrl.searchParams.get("codigo") ?? "");
    redirect(host ? "/?con=host" : "/?con=closed");
  }
  const id = await personaPorCorto(short);
  if (yo) redirect(!id ? "/gente" : id === yo.id ? "/reuniones" : `/gente/${id}`);
  if (!id) redirect("/?con=closed");
  // Afuera no se dice de quién es el link.
  await guardarHacia(id);
  await grantAccess();
  redirect("/?con=alguien");
}
