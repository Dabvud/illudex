import { ladeJson } from "./laden";

/** Pokédex-Nummern je Generation (wie GENERATIONEN in Bisasaldo). */
export const GENERATIONEN = [[1, 151], [152, 251], [252, 386], [387, 493], [494, 649], [650, 721], [722, 809], [810, 905], [906, 1025]] as const;
export const sprite = (dex: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${dex}.png`;
export const dexText = (dex: number) => "#" + String(dex).padStart(3, "0");
/** Wie sammlung.ILLUDEX_ANS_ENDE: Victini (#494) ans Ende von Gen 5, nach Genesect (#649). */
export const dexRang = (dex: number) => (dex === 494 ? 649.5 : dex);
export const inGen = (dex: number, gen: number) => !gen || (dex >= GENERATIONEN[gen - 1][0] && dex <= GENERATIONEN[gen - 1][1]);
export const kartenText = (n: number) => (n === 1 ? "1 Karte" : `${n} Karten`);
export const suchtext = (t: string) => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Ganze Entwicklungsreihe (public/daten/reihen.json aus scripts/pokeapi.ts); ohne Eintrag nur das Pokémon selbst. */
export const ladeReihe = (dex: number) =>
  ladeJson<Record<string, number[]>>("reihen.json").then(r => r[dex] ?? [dex]);

/** Illudex-Reihenfolge: Victini (494) steht am Ende von Gen 5. */
export const illudexReihenfolge = (dex: number): number => (dex === 494 ? 649.5 : dex);
