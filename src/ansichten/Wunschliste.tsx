import { Skelett } from "./Skelett";
import { useEffect, useMemo, useState } from "react";
import type { Karte } from "../typen";
import { ladeAlle } from "../daten/laden";
import { summe } from "./sammlung/summen";
import { usePreisStand } from "../daten/preise";
import { kartenText } from "../daten/reihe";
import { gehe } from "../ort";
import { kartenId } from "../sammlung/schluessel";
import { Kacheln } from "./Illudex";
import type { AnsichtProps } from "./props";
import "../stil/pokedex.css";

/** Wunschliste wie im Katalog von Bisasaldo, ohne eBay: alle ♡-Karten, Summe der noch fehlenden, ♥ entfernt. */
export function Wunschliste({ s, oeffnen }: AnsichtProps) {
  usePreisStand();
  const [alle, setAlle] = useState<Karte[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  useEffect(() => {
    setFehler(false);
    ladeAlle().then(setAlle, () => setFehler(true));
  }, [versuch]);
  const ids = useMemo(() => new Set(Object.keys(s.sammlung.wunsch).map(kartenId)), [s.sammlung.wunsch]);
  // Reihenfolge wie suche.json: neueste Sets zuerst, im Set nach Nummer
  const karten = useMemo(() => (alle ?? []).filter(k => ids.has(k.id)), [alle, ids]);

  if (fehler) return <p className="fehler">Wunschliste konnte nicht geladen werden. <button onClick={() => setVersuch(v => v + 1)}>Nochmal</button></p>;
  if (!alle) return <Skelett />;
  if (!karten.length) return <>
    <p className="leise">Noch keine Wünsche – tippe ♡ unter einer Karte.</p>
    <button onClick={() => gehe("?r=illudex")}>Zum Illudex</button>
  </>;

  const fehlt = karten.filter(k => !s.hat(k.id));
  const besessen = karten.length - fehlt.length;
  return (
    <section>
      <p className="illu-werte">{kartenText(karten.length)} · {summe(fehlt).text("fehlt noch ~", true)}
        {besessen > 0 && <span className="leise"> · {besessen} schon im Besitz (✓)</span>}</p>
      <Kacheln karten={karten} s={s} oeffnen={oeffnen} herz={() => true} />
    </section>
  );
}
