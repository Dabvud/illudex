import { kartenId, kartenSchluessel, nameSchluessel } from "../src/sammlung/schluessel";

test("Name: Groß/Klein und Leerzeichen egal, Sonderzeichen raus", () => {
  expect(nameSchluessel("  Max Müller ")).toBe("max-müller");
  expect(nameSchluessel("max müller")).toBe("max-müller");
  expect(nameSchluessel("a.b#c$[d]/e")).toBe("abcde");
  expect(nameSchluessel("   ")).toBeNull();
  expect(nameSchluessel("x".repeat(31))).toHaveLength(30);
});

test("Karten-ID mit Punkt wird gültiger Schlüssel und zurück", () => {
  const s = kartenSchluessel("sv06.5-090");
  expect(s).not.toContain(".");
  expect(kartenId(s)).toBe("sv06.5-090");
  expect(kartenId(kartenSchluessel("swsh12.5gg-GG01"))).toBe("swsh12.5gg-GG01");
});
