import type { Karte, SetInfo } from "../typen";

const GRENZE = 200;

/** Wie pokedex.suchtext in Bisasaldo: Groß/Klein und Akzente egal. */
export const suchtext = (text: string) => text.toLowerCase().replaceAll("ß", "ss").normalize("NFKD").replace(/\p{M}/gu, "");

/** „070“, „70“, „070/165“ sind dieselbe Nummer; „TG03“ = „tg3“. */
const nummer = (nr: string) => suchtext(nr.split("/")[0]).replace(/^([a-z]*)0+(?=\d)/, "$1");

// Teil-ID (auch Galerie) → Hauptset, damit Kürzel und Erscheinungsdatum für alle Teile gelten.
const jeTeil = (sets: SetInfo[]) => new Map(sets.flatMap(s => s.teile.map(t => [t, s] as const)));

// Einmal je Kartenliste normalisieren: sonst ~250 ms je Tastendruck bei 21 000 Karten.
const puffer = new WeakMap<Karte[], { name: string; nr: string }[]>();
function index(alle: Karte[]) {
  if (!puffer.has(alle)) puffer.set(alle, alle.map(k => ({ name: suchtext(k.name), nr: nummer(k.nr) })));
  return puffer.get(alle)!;
}

/** Jedes Wort muss passen: im Kartennamen, als Set-Kürzel („CRZ“) oder als Nummer („199“). Neueste Sets zuerst. */
export function sucheKarten(alle: Karte[], sets: SetInfo[], frage: string, passt?: (k: Karte) => boolean): { treffer: Karte[]; mehr: boolean } {
  const q = suchtext(frage.trim());
  if (q.length < 2) return { treffer: [], mehr: false };
  const woerter = q.split(/\s+/);
  const set = jeTeil(sets);
  const kuerzel = new Map([...set].map(([t, s]) => [t, suchtext(s.kuerzel ?? "")]));
  const nummern = woerter.map(nummer);
  const ziel = woerter.length >= 2 && /^[a-z]*\d+[a-z]*$/.test(nummern[1])
    ? sets.find(s => [s.kuerzel, s.id, s.name].some(t => t && suchtext(t) === woerter[0]))
    : undefined;
  const n = index(alle);
  const treffer = alle.filter((k, i) => {
    if (ziel && (set.get(k.set) !== ziel || n[i].nr !== nummern[1])) return false;
    return woerter.every((w, j) => (ziel && j < 2) ||
      n[i].name.includes(w) || kuerzel.get(k.set) === w || n[i].nr === nummern[j]) && (!passt || passt(k));
  });
  const datum = (k: Karte) => set.get(k.set)?.erschienen ?? "";
  treffer.sort((a, b) => datum(b).localeCompare(datum(a)) || a.set.localeCompare(b.set)
    || a.nr.localeCompare(b.nr, "de", { numeric: true }));
  return { treffer: treffer.slice(0, GRENZE), mehr: treffer.length > GRENZE };
}

/** Bis 8 Vorschläge: Sets (Wert = Kürzel) und Kartennamen, die mit dem Getippten an einem Wortanfang beginnen. */
export function vorschlaege(alle: Karte[], sets: SetInfo[], frage: string): { wert: string; text: string }[] {
  const q = suchtext(frage.trim());
  if (!q) return [];
  const wortanfang = (t: string) => suchtext(t).split(/[\s\-–]+/).some(w => w.startsWith(q));
  const setTreffer = sets.filter(s => s.kuerzel && (wortanfang(s.name) || suchtext(s.kuerzel).startsWith(q)))
    .slice(0, 3).map(s => ({ wert: s.kuerzel!, text: `${s.kuerzel} – ${s.name}` }));
  const n = index(alle);
  const kartenNamen = [...new Set(alle.filter((_, i) => n[i].name.startsWith(q) || n[i].name.includes(" " + q)).map(k => k.name))]
    .sort((a, b) => a.length - b.length || a.localeCompare(b, "de")).slice(0, 8 - setTreffer.length)
    .map(name => ({ wert: name, text: name }));
  return [...setTreffer, ...kartenNamen];
}
