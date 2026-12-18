import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { illudexReihenfolge, zuordnung } from "../src/daten/namen.ts";
import namen from "../src/daten/pokemon_namen.json" with { type: "json" };
import { ultraVollbild, type GqlKarte } from "../src/daten/vollbild.ts";
import { baueThemen, baueTrainer } from "./katalog.ts";
import { baueReihen } from "./pokeapi.ts";
import type { IlludexEintrag, Karte, SetInfo } from "../src/typen.ts";

const seltenheiten = [
  "Illustration rare", "Special illustration rare", "Hyper rare", "Mega Hyper Rare",
  "Secret Rare", "Shiny Ultra Rare", "Shiny rare V", "Shiny rare VMAX", "Ultra Rare",
];
const galerien = ["swsh9tg", "swsh10tg", "swsh11tg", "swsh12tg", "swsh12.5gg"];
// wie Bisasaldo (sammlung.UNTERSETS): Untersets ohne eigene Kachel, Karten beim Hauptset
const UNTERSETS: Record<string, string> = { "30th-c": "30th", cel25cc: "cel25", swsh12tg: "swsh12", swsh9tg: "swsh9",
  swsh10tg: "swsh10", swsh11tg: "swsh11", "swsh12.5gg": "swsh12.5" };

type DeSet = {
  name: string;
  serie: { id: string; name: string };
  abbreviation?: { official?: string };
  cardCount?: { official?: number };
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

async function parallel<T, U>(liste: T[], laden: (wert: T) => Promise<U>, breite = 6): Promise<U[]> {
  const ergebnis: U[] = [];
  const aufgaben = liste.entries();
  await Promise.all(Array.from({ length: breite }, async () => {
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

const reihen = await baueReihen(); // PokeAPI-Fehler bricht ab, bevor etwas geschrieben wird
const liste = await abruf<{ id: string }[]>("de/sets");
// deutsches Logo bevorzugt, sonst englisches (wie Bisasaldo)
const enListe = await abruf<{ id: string; logo?: string }[]>("en/sets");
const enLogos = new Map(enListe.filter(s => s.logo).map(s => [s.id, s.logo!]));
// Sets, die es nur auf Englisch gibt (Base Set 2, Gym, POP …), stehen in Bisasaldo auch in der Liste.
const deIds = new Set(liste.map(s => s.id));
const nurEnglisch = enListe.filter(s => !deIds.has(s.id)).map(s => ({ id: s.id, englisch: true as const }));
const sets = await parallel([...liste, ...nurEnglisch], async ({ id, englisch }: { id: string; englisch?: true }) => {
  if (!/^[\w-][\w.-]*$/.test(id)) throw new Error(`Ungültige Set-ID: ${id}`);
  const set = await abruf<DeSet>(`${englisch ? "en" : "de"}/sets/${id}`);
  const info: SetInfo = {
    id, name: set.name, serie: set.serie.name, erschienen: set.releaseDate,
    logo: (set.logo ?? enLogos.get(id)) ? (set.logo ?? enLogos.get(id)) + ".webp" : null, anzahl: set.cards.length,
    kuerzel: set.abbreviation?.official ?? null, teile: [id], ...(englisch && { englisch }),
    ...(set.cardCount?.official && { offiziell: set.cardCount.official }),
  };
  const karten: Karte[] = set.cards.map(k => ({
    id: k.id, nr: k.localId, name: k.name, bild: k.image ?? null, set: id,
  }));
  return { info, karten, pocket: set.serie.id === "tcgp" }; // Pocket = Handyspiel, keine echten Karten
});
sets.sort((a, b) => b.info.erschienen.localeCompare(a.info.erschienen));
const suche = sets.filter(s => !s.pocket).flatMap(s => s.karten);
for (const [unter, haupt] of Object.entries(UNTERSETS)) {
  const u = sets.find(s => s.info.id === unter), h = sets.find(s => s.info.id === haupt);
  if (!u || !h) continue;
  h.karten.push(...u.karten);
  h.info.anzahl += u.info.anzahl;
  h.info.teile.push(unter);
}
const kacheln = sets.filter(s => !s.pocket && !(s.info.id in UNTERSETS) && s.info.anzahl > 0);
const englischeIds = new Set(nurEnglisch.map(s => s.id));

// Fehlende Bilder wie Bisasaldo: erst das englische Bild derselben Karte, dann Ersatzpfade der Galerien (sammlung.BILDPFAD)
const BILDPFAD: Record<string, string> = { swsh9tg: "swsh/swsh9", swsh10tg: "swsh/swsh10", swsh11tg: "swsh/swsh11",
  swsh12tg: "swsh/swsh12", "swsh12.5gg": "swsh/swsh12.5", "swsh4.5sv": "swsh/swsh4.5", sma: "sm/sma" };
const ohneBild = sets.filter(s => !s.pocket && s.karten.some(k => !k.bild));
await parallel(ohneBild, async s => {
  for (const teil of new Set(s.karten.filter(k => !k.bild).map(k => k.set))) {
    let en = new Map<string, string>();
    try {
      en = new Map((await abruf<{ cards: { id: string; image?: string }[] }>(`en/sets/${teil}`)).cards
        .filter(k => k.image).map(k => [k.id, k.image!]));
    } catch { /* Set gibt es englisch nicht */ }
    for (const k of s.karten) if (!k.bild && k.set === teil)
      k.bild = en.get(k.id) ?? (BILDPFAD[teil] ? `https://assets.tcgdex.net/en/${BILDPFAD[teil]}/${k.nr}` : null);
  }
});
console.log(`Ohne Bild: ${suche.length ? sets.flatMap(s => s.karten).filter(k => !k.bild).length : 0}`);

// Details je Karte (Seltenheit, Pokédex, Cardmarket-Preis) – TCGdex hat dafür keine Sammelabfrage.
type Detail = { rarity?: string; dexId?: number[]; pricing?: { cardmarket?: Record<string, number | null> } };
const cent = (cm: Record<string, number | null> | undefined, feld: string) => {
  const w = cm?.[feld];
  return typeof w === "number" && w > 0 ? Math.round(w * 100) : undefined;
};
let ohneDetails = 0;
await parallel(suche, async k => {
  let d: Detail;
  try {
    const antwort = await fetch(`https://api.tcgdex.net/v2/${englischeIds.has(k.set) ? "en" : "de"}/cards/${encodeURIComponent(k.id)}`,
      { signal: AbortSignal.timeout(30000) });
    if (!antwort.ok) throw new Error(String(antwort.status));
    d = await antwort.json();
  } catch {
    ohneDetails++; // einzelne Karte ohne Details ist kein Abbruchgrund
    return;
  }
  const cm = d.pricing?.cardmarket;
  if (d.rarity) k.selten = d.rarity;
  if (d.dexId?.length) k.dex = d.dexId;
  const preis = cent(cm, "avg7") ?? cent(cm, "trend") ?? cent(cm, "avg30");
  if (preis) k.cent = preis;
  const p30 = cent(cm, "avg30");
  if (p30) k.cent30 = p30;
}, 16);
console.log(`Details: ${suche.length - ohneDetails}/${suche.length}, mit Preis: ${suche.filter(k => k.cent).length}`);
if (ohneDetails > suche.length / 10) throw new Error(`Zu viele Karten ohne Details: ${ohneDetails}`);
// Illudex bleibt bei deutschen Karten
const deutsch = new Map(suche.filter(k => !englischeIds.has(k.set)).map(k => [k.id, k]));

const vollbilder = await parallel(seltenheiten, seltenheit);
const galerieKarten = await parallel(galerien, async id => {
  const { set } = await abruf<{ set: { cards: Pick<GqlKarte, "id" | "dexId">[] } }>("graphql",
    `{ set(id: "${id}") { cards { id localId dexId } } }`);
  return set.cards;
});
// „Nur Vollbild“ wie Bisasaldo: Vollbild-Seltenheiten, Galerien, dazu alle V/VMAX/VSTAR/V-UNION (Nutzerwunsch dort)
const vollbildIds = new Set([...vollbilder.flat(), ...galerieKarten.flat()].map(k => k.id));
for (const k of suche) if (vollbildIds.has(k.id) || /[- ](V|VMAX|VSTAR|V-UNION)$/.test(k.name)) k.vollbild = true;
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
for (const { info, karten } of kacheln) await speichern(`set/${info.id}`, karten);
await speichern("sets", kacheln.map(s => s.info));
await speichern("illudex", illudex);
// Bulk-Felder vorberechnet (~90 KB statt der 3,5-MB-Suche): der Illudex-Start braucht sie sofort
const mitVollbild = new Set(illudex.map(e => e.dex)), bulk = new Map<number, Karte[]>();
for (const k of suche) for (const d of k.dex ?? []) if (!mitVollbild.has(d) && d <= namen.length) bulk.set(d, [...(bulk.get(d) ?? []), k]);
await speichern("bulk", [...bulk].map(([dex, karten]) => ({ dex, karten })));
await speichern("suche", suche);
await speichern("themen", baueThemen(suche));
await speichern("trainer", baueTrainer(suche));
await speichern("reihen", reihen);
