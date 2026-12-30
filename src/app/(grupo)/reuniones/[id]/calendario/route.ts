import { ics } from "@/lib/calendario";
import { misReuniones } from "@/lib/reuniones";
import { personaActual } from "@/lib/sesion";

export async function GET(_: Request, { params }: RouteContext<"/reuniones/[id]/calendario">) {
  const yo = await personaActual();
  const { id } = await params;
  const r = yo && (await misReuniones(yo.id)).find((x) => x.id === id && x.estado === "aceptada");
  if (!r) return new Response("No encontramos esa reunión.", { status: 404 });
  return new Response(ics(r, r.otra.nombre), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="reunion.ics"', "Cache-Control": "private, no-store" },
  });
}
