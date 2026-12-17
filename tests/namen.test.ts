import { dexAusName, illudexReihenfolge, zuordnung } from "../src/daten/namen";

test("Nur ganze Pokémon-Namen zählen, unabhängig von Akzenten und Großschreibung", () => {
  expect(dexAusName("Proto-Groudon EX")).toBe(383);
  expect(dexAusName("Glurak-ex")).toBe(6);
  expect(dexAusName("GLÚRAK")).toBe(6);
  expect(dexAusName("Mewtu")).toBe(150);
  expect(dexAusName("Gluraks")).toBeNull();
});

test("Gültige dexId haben Vorrang, sonst zählen alle Tag-Team-Partner", () => {
  expect(zuordnung("Glurak & Bisasam-GX", null)).toEqual([6, 1]);
  expect(zuordnung("x", [25])).toEqual([25]);
  expect(zuordnung("Glurak", [25, 0, 25, 9999, 1])).toEqual([25, 1]);
  expect(zuordnung("Glurak", [])).toEqual([6]);
});

test("Victini steht am Ende der fünften Generation", () => {
  expect([494, 650, 649].sort((a, b) => illudexReihenfolge(a) - illudexReihenfolge(b))).toEqual([649, 494, 650]);
});
