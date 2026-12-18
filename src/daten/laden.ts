import type { Karte } from "../typen";

const puffer = new Map<string, Promise<unknown>>();

/** Datei aus public/daten/, einmal je Sitzung geladen. */
export function ladeJson<T>(pfad: string): Promise<T> {
  if (!puffer.has(pfad)) {
    const holen = () => fetch(import.meta.env.BASE_URL + "daten/" + pfad).then(r => {
      if (!r.ok) throw new Error(`Daten fehlen: ${pfad}`);
      return r.json();
    });
    // Ein zweiter Versuch: direkt nach einem Update kann ein Abruf beim Wechsel des Service Workers scheitern
    const p = holen().catch(() => new Promise(r => setTimeout(r, 800)).then(holen));
    p.catch(() => puffer.delete(pfad)); // nächster Versuch darf neu laden
    puffer.set(pfad, p);
  }
  return puffer.get(pfad) as Promise<T>;
}

export const ladeSet = (id: string) => ladeJson<Karte[]>(`set/${encodeURIComponent(id)}.json`);
export const ladeAlle = () => ladeJson<Karte[]>("suche.json");

/** Nur für Tests. */
export const leerePuffer = () => puffer.clear();

export const bildKlein = (k: Pick<Karte, "bild">) => (k.bild ? k.bild + "/low.webp" : null);
export const bildGross = (k: Pick<Karte, "bild">) => (k.bild ? k.bild + "/high.webp" : null);
