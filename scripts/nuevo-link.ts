/** Para quien perdió su link privado. El anterior deja de funcionar. Uso: pnpm nuevo-link "+598 99 123 456" https://sitio */
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { personas } from "../src/db/schema";
import { hashToken, nuevoToken } from "../src/lib/personas";
import { normalizarWhatsapp } from "../src/lib/validacion";

async function main() {
  const [numero, sitio = "http://localhost:3000"] = process.argv.slice(2);
  const whatsapp = normalizarWhatsapp(numero ?? "");
  if (!whatsapp) throw new Error("Pasá el WhatsApp con código de país.");
  const token = nuevoToken();
  const [p] = await getDb()
    .update(personas)
    .set({ tokenHash: hashToken(token) })
    .where(eq(personas.whatsapp, whatsapp))
    .returning({ nombre: personas.nombre });
  await getDb().$client.end();
  if (!p) throw new Error("No hay ningún perfil con ese número.");
  console.log(`${p.nombre}: ${sitio.replace(/\/$/, "")}/entrar/${token}`);
  console.log("Mandáselo solo a ese mismo número.");
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
