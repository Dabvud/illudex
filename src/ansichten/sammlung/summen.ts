import { euro, preis } from "../../daten/preise";
import type { Karte, SetInfo } from "../../typen";

export function summe(karten: Karte[], menge?: (id: string) => number) {
  let cent = 0, ohne = 0;
  for (const k of karten) {
    const p = preis(k);
    if (p == null) ohne++;
    else cent += p * (menge ? menge(k.id) : 1);
  }
  const unbekannt = ohne > 0 && ohne === karten.length;
  return {
    cent,
    sortierung: unbekannt ? Infinity : cent,
    text: (prefix: string, fehlt = false) => unbekannt
      ? (fehlt ? "Restkosten unbekannt" : "Wert unbekannt")
      : prefix + euro(cent) + (ohne ? " · " + ohne + " ohne Preis" : ""),
  };
}

export function setKarten(alle: Karte[], sets: SetInfo[]) {
  const teile = new Map<string, Karte[]>();
  for (const k of alle) {
    if (!teile.has(k.set)) teile.set(k.set, []);
    teile.get(k.set)!.push(k);
  }
  return sets.map(set => ({ set, karten: set.teile.flatMap(t => teile.get(t) ?? []) }));
}
