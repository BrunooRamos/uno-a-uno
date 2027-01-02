import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findHost, HOSTS_CLOSE, howMany, openHosts } from "@/lib/hosts";
import { firstTopic, mostNeeded } from "@/lib/landing";
import { TEMAS } from "@/lib/evento";
import { ANTES } from "./base";

const host = (name: string) => ({ name, does: "Vendió una empresa.", askAbout: "cómo se vende", topic: "consejo" });
const THREE = ["Ana Paz", "José Nuñez", "Lola Mar"].map(host);

describe("hosts", () => {
  beforeEach(() => {
    vi.stubEnv("TEAM_WHATSAPP", "+598 99 000 001");
    vi.stubEnv("HOSTS", JSON.stringify(THREE));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("shows them from three on, each with a readable link", () => {
    expect(openHosts(ANTES).map((h) => h.id)).toEqual(["ana-paz", "jose-nunez", "lola-mar"]);
    expect(findHost("jose-nunez", ANTES)?.name).toBe("José Nuñez");
    expect(howMany(3)).toBe("Tres personas");
    vi.stubEnv("HOSTS", JSON.stringify(THREE.slice(1)));
    expect(openHosts(ANTES)).toEqual([]);
  });
  it("hides them after closing and without a number to write to", () => {
    expect(openHosts(HOSTS_CLOSE)).toEqual([]);
    vi.stubEnv("TEAM_WHATSAPP", "");
    expect(openHosts(ANTES)).toEqual([]);
  });
  it("hides them when the list is broken, instead of breaking the page", () => {
    for (const bad of ["", "[", "{}", JSON.stringify([...THREE, { name: "Sin Datos" }]), JSON.stringify([...THREE, host("ana paz")])]) {
      vi.stubEnv("HOSTS", bad);
      expect(openHosts(ANTES), bad).toEqual([]);
    }
  });
});

describe("landing topics", () => {
  const counts = (c: Record<string, [ofrecen: number, buscan: number]>) =>
    Object.fromEntries(TEMAS.map((t) => [t.id, { ofrecen: c[t.id]?.[0] ?? 0, buscan: c[t.id]?.[1] ?? 0 }]));
  it("opens with the most offered and asks for the most wanted among the short ones", () => {
    const c = counts({ consejo: [3, 0], producto: [1, 2], inversion: [0, 4] });
    expect([firstTopic(c), mostNeeded(c)]).toEqual(["consejo", "inversion"]);
  });
  it("opens with the ask when no topic has enough people", () => {
    expect(firstTopic(counts({ producto: [2, 0], socios: [0, 1] }))).toBe("socios");
  });
  it("asks for nothing when every topic has enough", () => {
    expect(mostNeeded(counts(Object.fromEntries(TEMAS.map((t) => [t.id, [3, 9]]))))).toBeNull();
  });
});
