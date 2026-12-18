import { useEffect, useState } from "react";
import type { Karte } from "../typen";

// Live-Preise nach „Preise aktualisieren“ (Cardmarket über TCGdex, kein eBay); überdecken die Wochendaten bis zum Neuladen.
const live = new Map<string, { cent?: number; cent30?: number }>();
const centAus = (w: unknown) => (typeof w === "number" && w > 0 ? Math.round(w * 100) : undefined);

/** Marktpreis in Cent wie Bisasaldo (avg7, sonst trend, sonst avg30); undefined = unbekannt. */
export const preis = (k: Karte) => (live.has(k.id) ? live.get(k.id)!.cent : k.cent);
export const preis30 = (k: Karte) => (live.has(k.id) ? live.get(k.id)!.cent30 : k.cent30);
const EURO = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }); // einmal bauen: toLocaleString je Aufruf kostete Sekunden
export const euro = (cent: number | undefined) => (cent === undefined ? "–" : EURO.format(cent / 100));

/** Holt aktuelle Cardmarket-Preise für die Karten (höchstens 8 gleichzeitig); meldet Fortschritt. */
export async function aktualisierePreise(karten: Karte[], fortschritt?: (fertig: number, gesamt: number) => void) {
  let fertig = 0, erfolgreich = 0;
  const offen = [...karten];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let k = offen.shift(); k; k = offen.shift()) {
      try {
        const sprache = k.bild?.includes("/en/") ? "en" : "de";
        const r = await fetch(`https://api.tcgdex.net/v2/${sprache}/cards/${encodeURIComponent(k.id)}`);
        const cm = r.ok ? (await r.json()).pricing?.cardmarket : undefined;
        const cent = centAus(cm?.avg7) ?? centAus(cm?.trend) ?? centAus(cm?.avg30);
        if (cent !== undefined) {
          live.set(k.id, { cent, cent30: centAus(cm.avg30) });
          erfolgreich++;
        }
      } catch { /* Karte behält ihren Wochenpreis */ }
      fortschritt?.(++fertig, karten.length);
    }
  }));
  dispatchEvent(new Event("illudex-preise"));
  return erfolgreich;
}

/** Neu rendern, sobald Live-Preise eingetroffen sind. */
export function usePreisStand() {
  const [stand, setStand] = useState(0);
  useEffect(() => {
    const neu = () => setStand(s => s + 1);
    addEventListener("illudex-preise", neu);
    return () => removeEventListener("illudex-preise", neu);
  }, []);
  return stand;
}
