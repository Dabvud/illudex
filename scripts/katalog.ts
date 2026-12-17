import type { Karte } from "../src/typen";
import { zuordnung } from "../src/daten/namen";
import namen from "../src/daten/pokemon_namen.json" with { type: "json" };

export type TrainerEintrag = { schluessel: string; name: string; bild: string | null; karten: string[] };
export type Thema = TrainerEintrag & {
  pokemon: { dex: number; name: string; symbol: string; typ: string; karten: string[] }[];
};

function eintrag(schluessel: string, name: string, gruppe: Karte[]): TrainerEintrag {
  // Ohne Preise und Datum hat das erste Vollbild in Katalogreihenfolge Vorrang.
  const titel = gruppe.find(k => k.vollbild && k.bild) ?? gruppe.find(k => k.bild);
  return { schluessel, name, bild: titel?.bild ?? null, karten: [...new Set(gruppe.map(k => k.id))] };
}

export function baueThemen(karten: Karte[]): Thema[] {
  const englisch: Record<string, string> = {
    eevee: "Evoli", vaporeon: "Aquana", jolteon: "Blitza", flareon: "Flamara", espeon: "Psiana",
    umbreon: "Nachtara", leafeon: "Folipurba", glaceon: "Glaziola", sylveon: "Feelinara",
  };
  const dexe = karten.map(k => zuordnung(k.name.replace(/\b[a-z]+\b/gi, wort => englisch[wort.toLowerCase()] ?? wort), null));
  function thema(key: string, name: string, typen: [number, string, string][]): Thema {
    const pokemon = typen.map(([dex, symbol, typ]) => ({
      dex, name: namen[dex - 1], symbol, typ,
      karten: karten.filter((_, i) => dexe[i].includes(dex)).map(k => k.id),
    }));
    const ids = new Set(pokemon.flatMap(p => p.karten));
    return { ...eintrag(key, name, karten.filter(k => ids.has(k.id))), pokemon };
  }
  return [
    thema("evoli", "Evoli & Entwicklungen", [
      [133, "⭐", "Normal"], [134, "💧", "Wasser"], [135, "⚡", "Elektro"], [136, "🔥", "Feuer"],
      [196, "🔮", "Psycho"], [197, "🌙", "Unlicht"], [470, "🍃", "Pflanze"], [471, "❄️", "Eis"], [700, "🎀", "Fee"],
    ]),
    thema("regis", "Regis", [
      [377, "🪨", "Gestein"], [378, "❄️", "Eis"], [379, "⚙️", "Stahl"],
      [486, "⭐", "Normal"], [894, "⚡", "Elektro"], [895, "🐉", "Drache"],
    ]),
  ];
}

function schluessel(name: string) {
  return name.trim().toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("ß", "ss")
    .replaceAll("’", "'").replace(/\s+/g, " ");
}

// Anders als Bisasaldo fehlen name_en und die Kartenform. Wir lesen den deutschen Genitiv
// (Ns, Achromas', Team Rockets) oder englisches 's und schließen Pokémon und Mechaniken aus.
const sperre = new Set(["professor", "boss", "hero", "trainer", "pokemon", "lady", "team", "rescue",
  "lucky", "mysterious", "adventurer", "black belt", "ciphermaniac", "emcee", "explorer", "ogre",
  "pokemon breeder", "skaters", "mc"]);
const alias = new Map([["rocket", "Team Rocket"], ["the rocket", "Team Rocket"],
  ["brock", "Rocko"], ["blaine", "Pyro"], ["steven", "Troy"]]);
const pokemonNamen = new Set(namen.map(schluessel));

function besitzer(name: string) {
  if (/^(Darkness|Großes|Dunkles|Helles|Schimmerndes|Antikes|Strahlendes|Fliegendes|Surfendes|Schwarzes|Weißes) /i.test(name)) return;
  const treffer = name.match(/^(.+?)(?:['’]s|(?<=[sxz])['’])\s+/iu)
    ?? name.match(/ von (.+)$/u) ?? name.match(/^((?:Team )?\p{L}+)s\s+/u);
  if (!treffer || !/\p{L}/u.test(treffer[1])) return;
  const text = treffer[1].trim();
  const key = schluessel(text);
  if (sperre.has(key) || pokemonNamen.has(key) || pokemonNamen.has(key + "s")) return;
  return alias.get(key) ?? text;
}

export function baueTrainer(karten: Karte[]): TrainerEintrag[] {
  const gruppen = new Map<string, { name: string; karten: Karte[] }>();
  for (const k of karten) {
    const name = besitzer(k.name.trim());
    if (!name) continue;
    const key = schluessel(name);
    if (!gruppen.has(key)) gruppen.set(key, { name, karten: [] });
    gruppen.get(key)!.karten.push(k);
  }
  for (const [key, gruppe] of gruppen) {
    // Ein Besitzer-Pokémon genügt, sonst zählen mindestens zwei verschiedene Kartennamen.
    if (!gruppe.karten.some(k => zuordnung(k.name, null).length)
      && new Set(gruppe.karten.map(k => schluessel(k.name))).size < 2) gruppen.delete(key);
  }
  for (const k of karten) {
    const name = schluessel(k.name);
    const key = name.match(/\(([^()]+)\)$/)?.[1] ?? name;
    gruppen.get(schluessel(alias.get(key) ?? key))?.karten.push(k);
  }
  return [...gruppen].map(([key, g]) => eintrag(key, g.name, g.karten))
    .sort((a, b) => b.karten.length - a.karten.length || a.name.localeCompare(b.name, "de"));
}
