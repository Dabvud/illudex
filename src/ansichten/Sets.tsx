import { Skelett } from "./Skelett";
import { tiefe, useOrt } from "../ort";
import { kartenText } from "../daten/reihe";
import { setKarten, summe } from "./sammlung/summen";
import { preis, usePreisStand } from "../daten/preise";
import { useEffect, useMemo, useState, useRef } from "react";
import type { Karte, SetInfo } from "../typen";
import { ladeAlle, ladeJson, ladeSet } from "../daten/laden";
import { kartenId } from "../sammlung/schluessel";
import { KartenRaster } from "./KartenRaster";
import type { AnsichtProps } from "./props";

const FILTER = ["Alle", "Fehlende", "Eigene"] as const;

export function useRuecksprung(id?: string) {
  const zuletzt = useRef<string>();
  useEffect(() => { zuletzt.current = id; }, [id]);
  return (ziel: string) => (button: HTMLButtonElement | null) => {
    if (button && zuletzt.current === ziel) {
      button.focus({ preventScroll: true });
      button.scrollIntoView?.({ block: "center" });
    }
  };
}

const ueber = (k: Karte, set: SetInfo) =>
  k.set === set.id && set.offiziell != null && /^\d+$/.test(k.nr) && Number(k.nr) > set.offiziell;

function gruppe(k: Karte, set: SetInfo) {
  if (ueber(k, set))
    return "über " + set.offiziell;
  if ((preis(k) ?? 0) >= 500) return (k.set === set.id ? "innerhalb" : k.set) + " ab 5 €";
}

function SetWert({ karten, set, hat }: { karten: Karte[]; set: SetInfo; hat: AnsichtProps["s"]["hat"] }) {
  const fehlt = karten.filter(k => !hat(k.id));
  const gruppen = new Map<string, Karte[]>();
  for (const k of karten) {
    const name = gruppe(k, set);
    if (!name) continue;
    if (!gruppen.has(name)) gruppen.set(name, []);
    gruppen.get(name)!.push(k);
  }
  return <p>{summe(karten).text("Set-Wert ~")} · noch {kartenText(fehlt.length)} · {summe(fehlt).text("Restkosten ~", true)}
    {gruppen.size > 0 && <><br /><small className="leise">{[...gruppen].map(([name, g]) =>
      name + ": " + kartenText(g.length) + ", " + summe(g).text("~")
    ).join(" · ")}</small></>}</p>;
}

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
  const [ort, gehe] = useOrt();
  const suche = ort.setsuche ?? "";
  const offen = sets?.find(s => s.teile.includes(ort.set));
  const fokus = useRuecksprung(offen?.id);
  const [alle, setAlle] = useState<Karte[]>();
  const braucht = !!ort.karte || (!offen && ort.sort === "wert");
  usePreisStand();
  useEffect(() => {
    if (braucht && !alle) ladeAlle().then(setAlle, () => setFehler(true));
  }, [braucht, alle, versuch]);
  const direkt = ort.karte && alle?.find(k => k.id === ort.karte);
  const ziel = direkt && sets?.find(s => s.teile.includes(direkt.set));
  useEffect(() => {
    if (direkt && ziel && alle) {
      gehe({ r: "katalog", m: "sets", set: ziel.id, karte: null, q: null, filter: null, trainer: null, thema: null }, true);
      props.oeffnen(direkt, alle.filter(k => ziel.teile.includes(k.set)));
    }
  }, [direkt, ziel, alle, gehe, props.oeffnen]);

  useEffect(() => {
    setFehler(false);
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setFehler(true));
  }, [versuch]);

  const zahl = useMemo(() => zaehleJeSet(sets ?? [], props.s.sammlung.besitz), [sets, props.s.sammlung.besitz]);

  if (offen && !ort.karte) return <SetKarten key={offen.id} set={offen} zurueck={() => tiefe() > 0 ? history.back() : gehe({ set: null, filter: null })} {...props} />;
  if (fehler) return <LadeFehler nochmal={() => setVersuch(v => v + 1)} />;
  if (!sets || (braucht && !alle)) return <Skelett />;

  const q = suche.trim().toLowerCase();
  const werte = new Map<string, ReturnType<typeof summe>>();
  if (ort.sort === "wert" && alle) {
    for (const { set, karten } of setKarten(alle, sets))
      werte.set(set.id, summe(karten.filter(k => !props.s.hat(k.id))));
  }
  const fortschritt = (s: SetInfo) => (zahl.get(s.id) ?? 0) / (s.anzahl || 1);
  const liste = sets.filter(s => (!ort.meine || zahl.has(s.id)) && (!q || s.name.toLowerCase().includes(q) || (s.kuerzel ?? "").toLowerCase().startsWith(q)))
    .sort((a,b) => {
      const name = a.name.localeCompare(b.name, "de");
      if (ort.sort === "name") return name;
      if (ort.sort === "wert") return (werte.get(a.id)?.sortierung ?? Infinity) - (werte.get(b.id)?.sortierung ?? Infinity) || name;
      if (ort.sort === "fortschritt") return fortschritt(b) - fortschritt(a) || name;
      return b.erschienen.localeCompare(a.erschienen) || name;
    });

  return (
    <div className="sets">
      <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          className="sets-suche" placeholder="Set oder Kürzel suchen …" aria-label="Set suchen"
             value={suche} onChange={e => gehe({ setsuche: e.target.value || null }, !!suche)} />
      {ort.karte && !ziel && <p role="alert">Karte nicht gefunden. <button onClick={() => gehe({ karte: null }, true)}>Alle Sets</button></p>}
      <div className="katalog-filter">
        <select aria-label="Sets sortieren" value={ort.sort ?? "datum"} onChange={e => gehe({ sort: e.target.value })}>
          <option value="datum">Datum</option><option value="wert">Fehlender Wert</option>
          <option value="fortschritt">Fortschritt</option><option value="name">Name</option>
        </select>
        <label><input type="checkbox" checked={!!ort.meine} onChange={e => gehe({ meine: e.target.checked ? "1" : null })} /> Nur meine Sets</label>
      </div>
      {!liste.length && <>
        <p className="leise">Kein passendes Set</p>
        <button type="button" onClick={() => gehe({ setsuche: null, meine: null }, true)}>Suche löschen</button>
      </>}
      <ul className="sets-liste">
            {liste.map(set => {
              const eigene = zahl.get(set.id) ?? 0;
              return (
                <li key={set.id}>
                  <button type="button" className={"sets-eintrag" + (set.anzahl > 0 && eigene >= set.anzahl ? " sets-komplett" : "")}
                          ref={fokus(set.id)} onClick={() => gehe({ set: set.id, karte: null })}>
                    <span className="sets-logo">{set.logo ? <img src={set.logo} alt="" loading="lazy" /> : <span className="sets-kuerzel" aria-hidden>{set.kuerzel || set.id}</span>}</span>
                    <strong className="sets-name">{set.name}</strong>
                    <small className="leise">{[set.kuerzel, set.erschienen.slice(0, 4), set.englisch && "nur Englisch"].filter(Boolean).join(" · ")}</small>
                    <span className="sets-zahl">{eigene} / {set.anzahl}</span>
                    {ort.sort === "wert" && <small>{werte.get(set.id)?.text("Fehlender Wert ", true)}</small>}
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
  const [{ filter = "Alle" }, gehe] = useOrt();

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
      {karten && <SetWert karten={karten} set={set} hat={s.hat} />}
      <div className="sets-filter" role="group" aria-label="Filter">
        {FILTER.map(f => (
          <button key={f} type="button" aria-pressed={f === filter} onClick={() => gehe({ filter: f }, true)}>{f}</button>
        ))}
      </div>
      {fehler ? <LadeFehler text="Set konnte nicht geladen werden" nochmal={() => setVersuch(v => v + 1)} />
        : !karten ? <Skelett />
        : <KartenRaster ohneFehlendeFilter setFilterZurueck={filter === "Alle" ? undefined : () => gehe({ filter: null }, true)}
            karten={sichtbar} besitz={s.hat} umschalten={s.umschalten} wunsch={s.wunsch} umschaltenWunsch={s.umschaltenWunsch} anzahl={s.anzahl} oeffnen={oeffnen} />}
    </div>
  );
}
