import { describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { conocidos } from "@/db/schema";
import { losPresentan } from "@/lib/coincidencias";
import { conocer } from "@/lib/conocidos";
import { borrarPersona, directorio, verPersona } from "@/lib/personas";
import { pedirIntro } from "@/lib/saludo";
import { linkWhatsapp } from "@/lib/whatsapp";
import { conBase, persona } from "./base";

conBase();

const tres = async () => [await persona({ nombre: "Ana Paz" }), await persona({ nombre: "Nina Fogata", contacto: "directo" }), await persona({ nombre: "Lola Mar" })] as const;
const presentan = async (yo: Awaited<ReturnType<typeof persona>>, id: string) => (await verPersona(yo, id))!.presentan.map((z) => z.nombre);

describe("quién te presenta", () => {
  it("alguien que conoce a las dos partes, haya marcado quien haya marcado de mi lado", async () => {
    const [ana, nina, lola] = await tres();
    await conocer(nina.id, lola.id, true);
    expect(await presentan(ana, lola.id)).toEqual([]);
    await conocer(ana.id, nina.id, true);
    expect(await presentan(ana, lola.id)).toEqual(["Nina Fogata"]);
    await conocer(ana.id, nina.id, false);
    await conocer(nina.id, ana.id, true);
    expect(await presentan(ana, lola.id)).toEqual(["Nina Fogata"]);
    expect((await directorio(ana)).find((p) => p.id === lola.id)?.presentan).toEqual(["Nina Fogata"]);
  });
  it("no ofrece a quien no marcó a la persona, aunque la persona diga que se conocen", async () => {
    const [ana, nina, lola] = await tres();
    await conocer(ana.id, nina.id, true);
    await conocer(lola.id, nina.id, true);
    expect(await presentan(ana, lola.id)).toEqual([]);
  });
  it("si ya la conozco, no hace falta", async () => {
    const [ana, nina, lola] = await tres();
    for (const [a, b] of [[ana, nina], [nina, lola], [ana, lola]]) await conocer(a.id, b.id, true);
    const vista = await verPersona(ana, lola.id);
    expect([vista?.persona.conozco, vista?.presentan, vista?.persona.presentan]).toEqual([true, [], []]);
  });
  it("el número de quien presenta sale solo si lo muestra a todo el grupo, y nunca en la lista", async () => {
    const [ana, nina, lola] = await tres();
    const uma = await persona({ nombre: "Uma Sol", contacto: "aceptar" });
    for (const z of [nina, uma]) {
      await conocer(ana.id, z.id, true);
      await conocer(z.id, lola.id, true);
    }
    expect((await verPersona(ana, lola.id))?.presentan.map((z) => z.whatsapp)).toEqual([nina.whatsapp, null]);
    expect(JSON.stringify([await directorio(ana), (await verPersona(ana, lola.id))?.persona])).not.toMatch(/5989\d{7}/);
    expect(linkWhatsapp(null, "hola")).toBe("https://wa.me/?text=hola");
  });
  it("marcar dos veces, a una misma o a alguien que se fue no rompe, y al borrarse se va todo", async () => {
    const [ana, nina, lola] = await tres();
    await conocer(ana.id, nina.id, true);
    await conocer(ana.id, nina.id, true);
    await conocer(ana.id, ana.id, true);
    await conocer(nina.id, lola.id, true);
    await borrarPersona(lola.id);
    await conocer(ana.id, lola.id, true);
    expect(await getDb().$count(conocidos)).toBe(1);
    await borrarPersona(ana.id);
    expect(await getDb().$count(conocidos)).toBe(0);
  });
  it("lo dice en la lista y arma el mensaje con el motivo", () => {
    expect(losPresentan([])).toBe("");
    expect(losPresentan(["Nina Fogata"])).toBe("Nina Fogata los puede presentar.");
    expect(losPresentan(["Ana", "Beto", "Caro", "Dani"])).toBe("Ana, Beto y 2 más los pueden presentar.");
    expect(pedirIntro("Ana Paz", "Nina Fogata", "Lola Mar", { teSirve: ["inversion"], leServis: ["producto"], red: false, puntos: 4 }))
      .toBe("Hola Nina, soy Ana Paz. ¿Me presentás a Lola Mar? Vi en Uno a uno que se conocen. Te lo pido porque invierte, y yo busco inversión. También busca quien construya, y yo construyo producto.");
    expect(pedirIntro("Ana Paz", "Nina Fogata", "Lola Mar", { teSirve: [], leServis: [], red: true, puntos: 0.5 }))
      .toBe("Hola Nina, soy Ana Paz. ¿Me presentás a Lola Mar? Vi en Uno a uno que se conocen.");
  });
});
