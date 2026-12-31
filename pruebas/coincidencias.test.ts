import { describe, expect, it } from "vitest";
import { coincidencia, motivos, queBusca } from "@/lib/coincidencias";

const entre = (yo: { busco: string[]; ofrezco: string[] }, otra: { busco: string[]; ofrezco: string[] }) => motivos(coincidencia(yo, otra));

describe("motivos", () => {
  const yo = { busco: ["inversion"], ofrezco: ["producto"] };
  it("pone primero lo que me sirve y después lo que doy", () => {
    expect(entre(yo, { busco: ["producto"], ofrezco: ["consejo", "inversion"] })).toEqual([
      "Invierte, y vos buscás inversión.",
      "Busca quien construya, y vos construís producto.",
    ]);
  });
  it("sin nada en común no inventa un motivo", () => {
    expect(entre(yo, { busco: ["clientes"], ofrezco: ["consejo"] })).toEqual([]);
  });
  it("el mismo tema puede ir para los dos lados", () => {
    const socios = { busco: ["socios"], ofrezco: ["socios"] };
    expect(entre(socios, socios)).toHaveLength(2);
  });
  it("ampliar la red coincide con quien también la busca, y pesa menos que lo concreto", () => {
    const red = { busco: ["red"], ofrezco: ["producto"] };
    expect(entre(red, { busco: ["red"], ofrezco: ["consejo"] })).toEqual(["Los dos quieren ampliar su red."]);
    expect(entre(red, { busco: ["no-se"], ofrezco: ["consejo"] })).toEqual([]);
    expect(coincidencia(red, red).puntos).toBeLessThan(coincidencia(red, { busco: ["producto"], ofrezco: ["consejo"] }).puntos);
  });
  it("dice qué busca cada persona, aunque no lo tenga claro", () => {
    expect(queBusca(["inversion", "red"])).toBe("Busca inversión y ampliar su red.");
    expect(queBusca(["no-se"])).toBe("Todavía no tiene claro qué busca.");
  });
});
