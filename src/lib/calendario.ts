import { DURACION_MIN, inicio } from "./evento";

const escapar = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");

/** RFC 5545 corta las líneas a 75 bytes; se cuenta en bytes para no partir una tilde. */
function plegar(linea: string): string {
  let salida = "";
  let bytes = 0;
  for (const c of linea) {
    const n = Buffer.byteLength(c);
    if (bytes + n > 73) {
      salida += "\r\n ";
      bytes = 0;
    }
    salida += c;
    bytes += n;
  }
  return salida;
}

export function ics(r: { id: string; dia: string; hora: string; lugar: string; nota: string }, con: string, ahora = new Date()): string {
  const desde = inicio(r.dia, r.hora);
  const hasta = new Date(desde.getTime() + DURACION_MIN * 60_000);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Uno a uno//ES", "BEGIN:VEVENT",
    `UID:${r.id}@uno-a-uno`, `DTSTAMP:${utc(ahora)}`, `DTSTART:${utc(desde)}`, `DTEND:${utc(hasta)}`,
    `SUMMARY:${escapar(`Reunión con ${con}`)}`, `LOCATION:${escapar(r.lugar)}`,
    ...(r.nota ? [`DESCRIPTION:${escapar(r.nota)}`] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(plegar).join("\r\n");
}
