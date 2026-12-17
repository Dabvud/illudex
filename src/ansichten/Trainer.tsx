import { useOrt } from "../ort";
import { useRuecksprung } from "./Sets";
import { useEffect, useState } from "react";
import type { Thema, TrainerEintrag } from "../../scripts/katalog";
import { bildKlein, ladeAlle, ladeJson } from "../daten/laden";
import type { Karte } from "../typen";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

type Eintrag = TrainerEintrag & Partial<Pick<Thema, "pokemon">>;

export function Trainer(props: AnsichtProps) {
  return <Katalog {...props} datei="trainer.json" />;
}

export function Katalog({ datei, s, oeffnen }: AnsichtProps & { datei: "trainer.json" | "themen.json" }) {
  const [liste, setListe] = useState<Eintrag[]>();
  const [karten, setKarten] = useState(new Map<string, Karte>());
  const [fehler, setFehler] = useState(false);
  const [ort, gehe] = useOrt();
  const key = datei === "trainer.json" ? "trainer" : "thema";
  const auswahl = liste?.find(e => e.schluessel === ort[key]);
  const fokus = useRuecksprung(auswahl?.schluessel);
  const dex = ort.dex ? Number(ort.dex) : undefined;
  const titel = datei === "trainer.json" ? "Trainer" : "Themen";

  useEffect(() => {
    Promise.all([ladeJson<Eintrag[]>(datei), ladeAlle()]).then(([daten, alle]) => {
      setKarten(new Map(alle.map(k => [k.id, k])));
      setListe(daten);
    }).catch(() => setFehler(true));
  }, [datei]);

  if (fehler) return <p className="fehler" role="alert">{titel} konnten nicht geladen werden.</p>;
  if (!liste) return <p className="leise">{titel} werden geladen …</p>;
  if (!liste.length) return <p className="leise">Keine {titel} gefunden.</p>;
  if (!auswahl) return (
    <ul className="sets-liste" aria-label={titel}>
      {liste.map(e => {
        const bild = bildKlein(e);
        return <li key={e.schluessel}>
          <button type="button" className="sets-eintrag katalog-kachel" ref={fokus(e.schluessel)} onClick={() => gehe({ [key]: e.schluessel })}>
            {bild && <img src={bild} alt="" loading="lazy" />}
            <strong>{e.name}</strong>
            <small className="leise">{e.karten.length} {e.karten.length === 1 ? "Karte" : "Karten"}</small>
          </button>
        </li>;
      })}
    </ul>
  );

  const ids = auswahl.pokemon?.find(p => p.dex === dex)?.karten ?? auswahl.karten;
  return <>
    <div className="sets-kopf">
      <button type="button" onClick={() => gehe({ [key]: null, dex: null })}>
        ← Zurück zu allen {titel === "Trainer" ? "Trainern" : "Themen"}
      </button>
      <h2>{auswahl.name}</h2>
    </div>
    {auswahl.pokemon && <div id="themaPokemon" className="katalog-filter" role="group" aria-label="Pokémon im Thema filtern">
      <button type="button" aria-pressed={dex === undefined} onClick={() => gehe({ dex: null })}>Alle ({auswahl.karten.length})</button>
      {auswahl.pokemon.map(p => <button type="button" key={p.dex} aria-pressed={dex === p.dex}
        onClick={() => gehe({ dex: String(p.dex) })}>
        {p.name} <span role="img" aria-label={p.typ} title={p.typ}>{p.symbol}</span> ({p.karten.length})
      </button>)}
    </div>}
    <KartenRaster karten={ids.flatMap(id => karten.get(id) ?? [])}
      besitz={s.hat} umschalten={s.umschalten} wunsch={s.wunsch} umschaltenWunsch={s.umschaltenWunsch} anzahl={s.anzahl} oeffnen={oeffnen} />
  </>;
}
