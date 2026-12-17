import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { illudexReihenfolge, zuordnung } from "../src/daten/namen.ts";
import namen from "../src/daten/pokemon_namen.json" with { type: "json" };
import { ultraVollbild, type GqlKarte } from "../src/daten/vollbild.ts";
import type { IlludexEintrag, Karte, SetInfo } from "../src/typen.ts";

const seltenheiten = [
  "Illustration rare", "Special illustration rare", "Hyper rare", "Mega Hyper Rare",
  "Secret Rare", "Shiny Ultra Rare", "Shiny rare V", "Shiny rare VMAX", "Ultra Rare",
];
const galerien = ["swsh9tg", "swsh10tg", "swsh11tg", "swsh12tg", "swsh12.5gg"];

type DeSet = {
  name: string;
  serie: { name: string };
  releaseDate: string;
  logo?: string;
  cards: { id: string; localId: string; name: string; image?: string }[];
};

async function abruf<T>(pfad: string, query?: string): Promise<T> {
  for (let versuch = 0; ; versuch++) {
    try {
      const antwort = await fetch(`https://api.tcgdex.net/v2/${pfad}`, {
        signal: AbortSignal.timeout(30000),
        ...(query && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) }),
      });
      if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
      const json = await antwort.json();
      if (json.errors?.length) throw new Error(JSON.stringify(json.errors));
      return query ? json.data : json;
    } catch (fehler) {
      if (versuch === 3) throw new Error(query ?? pfad, { cause: fehler });
      await pause(1000 * (versuch + 1));
    }
  }
}

async function parallel<T, U>(liste: T[], laden: (wert: T) => Promise<U>): Promise<U[]> {
  const ergebnis: U[] = [];
  const aufgaben = liste.entries();
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (const [i, wert] of aufgaben) ergebnis[i] = await laden(wert);
  }));
  return ergebnis;
}

async function seltenheit(name: string) {
  const alle: GqlKarte[] = [];
  for (let page = 1; ; page++) {
    const { cards } = await abruf<{ cards: GqlKarte[] }>("graphql",
      `{ cards(filters: {rarity: "${name}"}, pagination: {page: ${page}, count: 100})
        { id localId dexId set { id cardCount { official } } } }`);
    alle.push(...cards);
    if (cards.length < 100) return name === "Ultra Rare" ? ultraVollbild(alle) : alle;
  }
}

const liste = await abruf<{ id: string }[]>("de/sets");
const sets = await parallel(liste, async ({ id }) => {
  if (!/^[\w-][\w.-]*$/.test(id)) throw new Error(`Ungültige Set-ID: ${id}`);
  const set = await abruf<DeSet>(`de/sets/${id}`);
  const info: SetInfo = {
    id, name: set.name, serie: set.serie.name, erschienen: set.releaseDate,
    logo: set.logo ? set.logo + ".webp" : null, anzahl: set.cards.length,
  };
  const karten: Karte[] = set.cards.map(k => ({
    id: k.id, nr: k.localId, name: k.name, bild: k.image ?? null, set: id,
  }));
  return { info, karten };
});
sets.sort((a, b) => b.info.erschienen.localeCompare(a.info.erschienen));
const suche = sets.flatMap(s => s.karten);
const deutsch = new Map(suche.map(k => [k.id, k]));

const vollbilder = await parallel(seltenheiten, seltenheit);
const galerieKarten = await parallel(galerien, async id => {
  const { set } = await abruf<{ set: { cards: Pick<GqlKarte, "id" | "dexId">[] } }>("graphql",
    `{ set(id: "${id}") { cards { id localId dexId } } }`);
  return set.cards;
});
const gruppen = new Map<number, Set<string>>(); // Karten-IDs je Pokémon
for (const { id, dexId } of [...vollbilder.flat(), ...galerieKarten.flat()]) {
  const karte = deutsch.get(id);
  if (karte === undefined) continue;
  for (const dex of zuordnung(karte.name, dexId)) {
    if (!gruppen.has(dex)) gruppen.set(dex, new Set());
    gruppen.get(dex)!.add(id);
  }
}
const illudex: IlludexEintrag[] = Array.from(gruppen, ([dex, ids]) => ({
  dex, name: namen[dex - 1], karten: [...ids].map(id => deutsch.get(id)!),
}));
illudex.sort((a, b) => illudexReihenfolge(a.dex) - illudexReihenfolge(b.dex));

function speichern(pfad: string, daten: unknown) {
  return writeFile(`public/daten/${pfad}.json`, JSON.stringify(daten));
}

if (sets.length < 100 || suche.length < 10000 || illudex.length < 500)
  throw new Error(`Datenpaket verdächtig klein (${sets.length} Sets, ${suche.length} Karten, ${illudex.length} Pokémon) – nichts geschrieben`);
await mkdir("public/daten/set", { recursive: true });
for (const { info, karten } of sets) await speichern(`set/${info.id}`, karten);
await speichern("sets", sets.map(s => s.info));
await speichern("illudex", illudex);
await speichern("suche", suche);
