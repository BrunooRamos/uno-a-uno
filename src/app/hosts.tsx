import { connection } from "next/server";
import { howMany, HOSTS_CLOSE, openHosts, SEATS_PER_HOST } from "@/lib/hosts";
import { DURACION_MIN } from "@/lib/evento";
import { primerNombre } from "@/lib/whatsapp";

const closes = new Intl.DateTimeFormat("es-UY", { weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Montevideo" });
function closingTime() {
  const part = Object.fromEntries(closes.formatToParts(HOSTS_CLOSE).map((p) => [p.type, p.value]));
  return `${part.weekday} ${part.day} a las ${part.hour}:${part.minute}`;
}

/** The people on the landing who give 30 minutes. They are the only names shown without signing in, and they agreed to it. */
export async function Hosts({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const hosts = openHosts();
  if (hosts.length === 0) return null;
  const { codigo } = await searchParams;
  // The code travels along, so whoever came with it is not asked for it again.
  const query = typeof codigo === "string" && codigo ? `?${new URLSearchParams({ codigo })}` : "";
  return (
    <section className="hosts grano" id="hosts">
      <header>
        <h2>{howMany(hosts.length)} ponen media hora. Vos ponés la pregunta.</h2>
        <p>Son {hosts.length * SEATS_PER_HOST} lugares de {DURACION_MIN} minutos. Elige cada persona, por la pregunta y no por orden de llegada. Cierra el {closingTime()}.</p>
      </header>
      <ul>
        {hosts.map((h) => (
          <li key={h.id} data-tinta={h.topic}>
            <h3>{h.name}</h3>
            <p>{h.does}</p>
            <p>Preguntale {h.askAbout}.</p>
            {/* A plain link: the address is a route that sets cookies, and it must not be prefetched. */}
            <a className="boton" href={`/con/${h.id}${query}`}>Preguntarle a {primerNombre(h.name)}</a>
          </li>
        ))}
      </ul>
      <p>Las personas de esta sección aceptaron aparecer acá.</p>
    </section>
  );
}

/** Points to the section, which on a phone sits below the fold. */
export async function HostsLink() {
  await connection();
  const hosts = openHosts();
  return hosts.length > 0 && <a className="mas" href="#hosts">{howMany(hosts.length)} ponen media hora. Ver quiénes</a>;
}
