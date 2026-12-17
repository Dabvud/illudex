import { ultraVollbild, type GqlKarte } from "../src/daten/vollbild";

function karte(nr: number | string, id = "xy1"): GqlKarte {
  return { id: `${id}-${nr}`, localId: String(nr), dexId: null, set: { id, cardCount: { official: 146 } } };
}

test("Vor Schwert & Schild zählen der Schlussblock und Karten über der offiziellen Anzahl", () => {
  const block = [142, 143, 144, 145, 146, 147].map(n => karte(n));
  expect(ultraVollbild([karte(140), ...block])).toEqual(block);
  expect(ultraVollbild([karte(141), karte(142, "xy2"), ...block.slice(1)])).toEqual(block.slice(1));
});

test("Neue Sets und nicht numerische Kartennummern zählen immer", () => {
  const karten = [karte(1, "sv08"), karte(2, "swsh1"), karte(3, "me01"), karte("A1")];
  expect(ultraVollbild(karten)).toEqual(karten);
});
