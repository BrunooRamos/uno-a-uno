/** Personas inventadas para probar en local. Se niega a correr contra una base que no sea local. */
import { getDb } from "../src/db";
import { personas } from "../src/db/schema";
import { crearPersona } from "../src/lib/personas";
import type { DatosPerfil } from "../src/lib/validacion";

type Fila = [nombre: string, hace: string, busco: DatosPerfil["busco"], ofrezco: DatosPerfil["ofrezco"], dias: number[], contacto: DatosPerfil["contacto"]];
const T: Fila[] = [
  ["Agustina Ejemplo", "Invierto en etapas tempranas, sobre todo software para industrias aburridas.", ["producto", "socios"], ["inversion", "consejo"], [7, 8, 9, 10, 11], "directo"],
  ["Rodrigo de Prueba", "Fundador de Puertos. Software para depósitos en Uruguay y Paraguay.", ["inversion", "clientes"], ["producto"], [9, 10, 11, 12], "aceptar"],
  ["María José Inventada", "Diseño productos financieros. Dejé mi trabajo en noviembre.", ["socios"], ["equipo", "producto"], [6, 7, 8], "directo"],
  ["Ignacio Ficticio", "Abogado de startups: sociedades, rondas y contratos.", ["clientes"], ["consejo"], [10, 11, 12], "directo"],
  ["Tomás Imaginario", "Llevé una marca de cero a tres países.", ["consejo", "equipo"], ["clientes"], [8, 9, 10, 11], "aceptar"],
  ["Lucía Supuesta", "CTO. Hacemos agentes de IA para clínicas.", ["equipo", "inversion"], ["producto", "socios"], [6, 7, 8, 9, 10, 11, 12], "directo"],
  ["Federico Demo", "Tengo tres restaurantes y quiero abrir el cuarto en Brasil.", ["socios", "consejo"], ["clientes", "inversion"], [9, 10, 11], "directo"],
];

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgres://x").hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error("Los ejemplos son solo para la base local.");
  if ((await getDb().select({ id: personas.id }).from(personas).limit(1)).length) throw new Error("La base local ya tiene personas.");
  for (const [i, [nombre, hace, busco, ofrezco, dias, contacto]] of T.entries()) {
    const { token } = await crearPersona({
      nombre, hace, sabe: [], busco, ofrezco, contacto, novedades: false, linkedin: "", correo: "", whatsapp: `59890000${String(i).padStart(3, "0")}`,
      dias: dias.map((d) => `2027-01-${String(d).padStart(2, "0")}` as DatosPerfil["dias"][number]),
    });
    console.log(`${nombre}: http://localhost:3000/entrar/${token}`);
  }
  await getDb().$client.end();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
