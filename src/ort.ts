import { useCallback, useEffect, useState } from "react";

/** Ansichtszustand in der Adresse (?r=katalog&set=sv08 …), damit Browser-Zurück und Links funktionieren – wie in Bisasaldo.
 *  r = Reiter. Jede Ansicht nutzt eigene Schlüssel. setzeOrt(neu) übernimmt die übrigen Werte; null entfernt einen Schlüssel. */
export function useOrt(): [Record<string, string>, (neu: Record<string, string | null>, ersetzen?: boolean) => void] {
  const lies = () => Object.fromEntries(new URLSearchParams(location.search));
  const [ort, setOrt] = useState<Record<string, string>>(lies);
  useEffect(() => {
    const zurueck = () => setOrt(lies());
    addEventListener("popstate", zurueck);
    addEventListener("illudex-ort", zurueck);
    return () => { removeEventListener("popstate", zurueck); removeEventListener("illudex-ort", zurueck); };
  }, []);
  const setzeOrt = useCallback((neu: Record<string, string | null>, ersetzen = false) => {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(neu)) if (v === null) p.delete(k); else p.set(k, v);
    const url = location.pathname + (p.size ? "?" + p : "") + location.hash;
    if (ersetzen) history.replaceState(null, "", url); else history.pushState(null, "", url);
    dispatchEvent(new Event("illudex-ort")); // alle useOrt-Nutzer aktualisieren
  }, []);
  return [ort, setzeOrt];
}
