import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Karte, SetInfo } from "../typen";
import { ladeAlle, ladeJson } from "../daten/laden";
import { sucheKarten, vorschlaege } from "../daten/suche";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

/** Kartensuche über alle Sets wie im Katalog von Bisasaldo; lädt suche.json erst beim ersten Tippen. */
export function KartenSuche(props: AnsichtProps) {
  const [frage, setFrage] = useState("");
  const [daten, setDaten] = useState<{ alle: Karte[]; sets: SetInfo[] } | null>(null);
  const [fehler, setFehler] = useState(false);
  const verzoegert = useDeferredValue(frage);
  const braucht = frage.trim() !== "";

  useEffect(() => {
    if (!braucht || daten || fehler) return; // nach Fehler erst beim nächsten Tippen neu versuchen
    Promise.all([ladeAlle(), ladeJson<SetInfo[]>("sets.json")])
      .then(([alle, sets]) => setDaten({ alle, sets }), () => setFehler(true));
  }, [braucht, daten, fehler]);

  const ergebnis = useMemo(() => daten && sucheKarten(daten.alle, daten.sets, verzoegert), [daten, verzoegert]);
  const tipps = useMemo(() => (daten ? vorschlaege(daten.alle, daten.sets, verzoegert) : []), [daten, verzoegert]);

  return (
    <section className="suche">
      <label className="suche-feld">Karten suchen
        <input type="search" placeholder="Pokémon, Trainer oder Karte suchen, z. B. N" autoComplete="off"
               list="suche-vorschlaege" value={frage} onChange={e => { setFrage(e.target.value); setFehler(false); }} />
      </label>
      <datalist id="suche-vorschlaege">
        {tipps.map(t => <option key={t.wert} value={t.wert} label={t.text} />)}
      </datalist>
      {braucht && (fehler ? <p className="leise">Suche gerade nicht verfügbar.</p>
        : !daten ? <p className="leise">Lädt …</p>
        : ergebnis && verzoegert.trim().length >= 2 && <>
          <KartenRaster karten={ergebnis.treffer} besitz={props.s.hat} umschalten={props.s.umschalten}
                        oeffnen={k => props.oeffnen(k, ergebnis.treffer)} />
          {ergebnis.mehr && <p className="leise suche-mehr">Mehr als 200 Treffer – genauer suchen</p>}
        </>)}
    </section>
  );
}
