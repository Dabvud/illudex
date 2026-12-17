// Entwicklungsreihen aus der PokeAPI (wie pokedex.entwicklungsreihe in Bisasaldo, nur einmal für alle statt je Pokémon).

type Knoten = { species: { url: string }; evolves_to: Knoten[] };

/** Alle Pokédex-Nummern einer Kette einschließlich Verzweigungen (nur 1–1025). */
export function reiheAus(knoten: Knoten, nummern: number[] = []): number[] {
  const treffer = /\/(\d+)\/$/.exec(knoten.species.url);
  if (treffer && Number(treffer[1]) >= 1 && Number(treffer[1]) <= 1025) nummern.push(Number(treffer[1]));
  for (const kind of knoten.evolves_to) reiheAus(kind, nummern);
  return nummern;
}

async function hole<T>(url: string): Promise<T> {
  const antwort = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!antwort.ok) throw new Error(`PokeAPI ${antwort.status}: ${url}`);
  return antwort.json() as Promise<T>;
}

/** Pokédex-Nummer → ganze Reihe (sortiert); Pokémon ohne Entwicklung fehlen (gilt als nur es selbst).
 *  Höchstens 8 Abrufe gleichzeitig; ein Fehler bricht ab, damit keine halbe Datei entsteht. */
export async function baueReihen(): Promise<Record<number, number[]>> {
  const { results } = await hole<{ results: { url: string }[] }>("https://pokeapi.co/api/v2/evolution-chain?limit=10000");
  const reihen: Record<number, number[]> = {};
  const offen = [...results];
  try {
    await Promise.all(Array.from({ length: 8 }, async () => {
      for (let e = offen.shift(); e; e = offen.shift()) {
        const reihe = [...new Set(reiheAus((await hole<{ chain: Knoten }>(e.url)).chain))].sort((a, b) => a - b);
        if (reihe.length > 1) for (const dex of reihe) reihen[dex] = reihe;
      }
    }));
  } catch (fehler) {
    offen.length = 0; // übrige Abrufe nicht mehr starten
    throw new Error("Entwicklungsreihen (PokeAPI) konnten nicht geladen werden", { cause: fehler });
  }
  if (Object.keys(reihen).length < 500)
    throw new Error(`Entwicklungsreihen verdächtig wenige (${Object.keys(reihen).length}) – nichts geschrieben`);
  return reihen;
}
