import namen from "./pokemon_namen.json" with { type: "json" };

function suchtext(text: string) {
  return text.toLowerCase().replaceAll("ß", "ss").normalize("NFKD").replace(/\p{M}/gu, "");
}

const index = namen.map((name, i) => {
  const text = suchtext(name);
  const literal = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return { dex: i + 1, laenge: text.length, muster: new RegExp(`(?<![\\p{L}\\p{N}_])${literal}(?![\\p{L}\\p{N}_])`, "u") };
}).sort((a, b) => b.laenge - a.laenge);

export function dexAusName(name: string): number | null {
  const text = suchtext(name);
  return index.find(e => e.muster.test(text))?.dex ?? null;
}

export function zuordnung(name: string, dexId: number[] | null): number[] {
  const ids = dexId?.filter(d => Number.isInteger(d) && d >= 1 && d <= namen.length);
  if (ids?.length) return [...new Set(ids)];
  return [...new Set(name.split("&").map(dexAusName).filter(d => d !== null))];
}

export function illudexReihenfolge(dex: number): number {
  return dex === 494 ? 649.5 : dex;
}
