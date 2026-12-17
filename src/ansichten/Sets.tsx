import { useEffect, useMemo, useState } from "react";
import type { Karte, SetInfo } from "../typen";
import { ladeJson, ladeSet } from "../daten/laden";
import { kartenId } from "../sammlung/schluessel";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

const FILTER = ["Alle", "Fehlende", "Eigene"] as const;
type Filter = (typeof FILTER)[number];

/** Eigene Karten je Set aus den Besitz-Schlüsseln, ohne Set-Dateien zu laden. */
export function zaehleJeSet(sets: SetInfo[], besitz: Record<string, unknown>): Map<string, number> {
  // Teil-ID → Kachel (Galerien zählen beim Hauptset); längster Präfix zuerst, damit „sv06.5-…“ nicht bei „sv06“ landet.
  const kachel = new Map(sets.flatMap(s => (s.teile ?? [s.id]).map(t => [t, s.id] as const)));
  const ids = [...kachel.keys()].sort((a, b) => b.length - a.length);
  const zahl = new Map<string, number>();
  for (const schluessel of Object.keys(besitz)) {
    const id = kartenId(schluessel);
    const teil = ids.find(s => id.startsWith(s + "-"));
    if (teil) zahl.set(kachel.get(teil)!, (zahl.get(kachel.get(teil)!) ?? 0) + 1);
  }
  return zahl;
}

export function Sets(props: AnsichtProps) {
  const [sets, setSets] = useState<SetInfo[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [suche, setSuche] = useState("");
  const [offen, setOffen] = useState<SetInfo | null>(null);

  useEffect(() => {
    setFehler(false);
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setFehler(true));
  }, [versuch]);

  const zahl = useMemo(() => zaehleJeSet(sets ?? [], props.s.sammlung.besitz), [sets, props.s.sammlung.besitz]);

  if (offen) return <SetKarten set={offen} zurueck={() => setOffen(null)} {...props} />;
  if (fehler) return <LadeFehler nochmal={() => setVersuch(v => v + 1)} />;
  if (!sets) return <p className="leise">Lädt …</p>;

  const q = suche.trim().toLowerCase();
  const liste = sets.filter(s => !q || s.name.toLowerCase().includes(q) || (s.kuerzel ?? "").toLowerCase().startsWith(q));

  return (
    <div className="sets">
      <input type="search" className="sets-suche" placeholder="Set oder Kürzel suchen …" aria-label="Set suchen"
             value={suche} onChange={e => setSuche(e.target.value)} />
      {!liste.length && <p className="leise">Kein Set gefunden.</p>}
      <ul className="sets-liste">
            {liste.map(set => {
              const eigene = zahl.get(set.id) ?? 0;
              return (
                <li key={set.id}>
                  <button type="button" className={"sets-eintrag" + (set.anzahl > 0 && eigene >= set.anzahl ? " sets-komplett" : "")}
                          onClick={() => setOffen(set)}>
                    <span className="sets-logo">{set.logo ? <img src={set.logo} alt="" loading="lazy" /> : null}</span>
                    <strong className="sets-name">{set.name}</strong>
                    <small className="leise">{[set.kuerzel, set.erschienen.slice(0, 4), set.englisch && "nur Englisch"].filter(Boolean).join(" · ")}</small>
                    <span className="sets-zahl">{eigene} / {set.anzahl}</span>
                    <span className="sets-balken" aria-hidden><span style={{ width: `${Math.min(100, (eigene / (set.anzahl || 1)) * 100)}%` }} /></span>
                  </button>
                </li>
              );
            })}
      </ul>
    </div>
  );
}

function LadeFehler({ nochmal, text = "Sets konnten nicht geladen werden" }: { nochmal: () => void; text?: string }) {
  return (
    <div className="fehler" role="alert">
      {text} <button type="button" onClick={nochmal}>Nochmal</button>
    </div>
  );
}

function SetKarten({ set, zurueck, s, oeffnen }: AnsichtProps & { set: SetInfo; zurueck: () => void }) {
  const [karten, setKarten] = useState<Karte[] | null>(null);
  const [fehler, setFehler] = useState(false);
  const [versuch, setVersuch] = useState(0);
  const [filter, setFilter] = useState<Filter>("Alle");

  useEffect(() => {
    setFehler(false);
    setKarten(null);
    ladeSet(set.id).then(setKarten, () => setFehler(true));
  }, [set.id, versuch]);

  const eigene = karten?.filter(k => s.hat(k.id)).length ?? 0;
  const sichtbar = (karten ?? []).filter(k => filter === "Alle" || (filter === "Eigene") === s.hat(k.id));

  return (
    <div className="sets-detail">
      <div className="sets-kopf">
        <button type="button" onClick={zurueck}>← Alle Sets</button>
        <h2>{set.name}</h2>
        {karten && <span className="sets-zahl">{eigene} / {karten.length}</span>}
      </div>
      <div className="sets-filter" role="group" aria-label="Filter">
        {FILTER.map(f => (
          <button key={f} type="button" aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {fehler ? <LadeFehler text="Set konnte nicht geladen werden" nochmal={() => setVersuch(v => v + 1)} />
        : !karten ? <p className="leise">Lädt …</p>
        : <KartenRaster karten={sichtbar} besitz={s.hat} umschalten={s.umschalten} oeffnen={oeffnen} />}
    </div>
  );
}
