import { describe, expect, it } from "vitest";
import { coincidencia, motivos } from "@/lib/coincidencias";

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
});
