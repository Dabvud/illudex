import { Skelett } from "../Skelett";
import { useEffect, useMemo, useState } from "react";
import { bildKlein, ladeAlle, ladeJson } from "../../daten/laden";
import { sucheKarten } from "../../daten/suche";
import { summe } from "../sammlung/summen";
import { usePreisStand } from "../../daten/preise";
import { useOrt } from "../../ort";
import { kartenSchluessel } from "../../sammlung/schluessel";
import type { Karte, SetInfo } from "../../typen";
import type { AnsichtProps } from "../props";

export function Listen({ s, oeffnen }: AnsichtProps) {
  const [ort, setzeOrt] = useOrt();
  const listen = Object.entries(s.sammlung.listen);
  const aktiv = listen.find(([id]) => id === ort.liste) ?? listen[0];
  const [id, liste] = aktiv ?? [];
  const [aktion, setAktion] = useState<"neu" | "umbenennen" | "löschen" | null>(null);
  const [name, setName] = useState("");
  const [frage, setFrage] = useState("");
  const [alle, setAlle] = useState<Karte[] | null>(null);
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [fehler, setFehler] = useState(false);
  usePreisStand();
  useEffect(() => {
    ladeAlle().then(setAlle, () => setFehler(true));
    ladeJson<SetInfo[]>("sets.json").then(setSets, () => setSets([]));
  }, []);
  useEffect(() => { setAktion(null); setName(""); setFrage(""); }, [id]);
  const neu = !liste || aktion === "neu";
  const { treffer, mehr } = useMemo(() => sucheKarten(alle ?? [], sets, frage), [alle, sets, frage]);
  const karten = useMemo(() => liste && alle ? alle.filter(k => liste.karten[kartenSchluessel(k.id)]) : [], [alle, liste]);
  const eigene = karten.filter(k => s.hat(k.id));
  const fehlt = karten.filter(k => !s.hat(k.id));
  const aendern = (k: Karte, hinzu: boolean) => s.setze(["listen", id, "karten", kartenSchluessel(k.id)], hinzu || null);

  return <section className="binder-auto">
    <div className="binder-werkzeug">
      {listen.map(([key, l]) => <button key={key} aria-pressed={key === id}
        onClick={() => setzeOrt({ liste: key })}>{l.name} ({Object.keys(l.karten).length})</button>)}
      <button onClick={() => { setAktion("neu"); setName(""); }}>+ Neue Liste</button>
    </div>
    {!liste ? <span className="leise">Noch keine Listen – leg deine erste an</span> :
      <div className="binder-werkzeug">
        <button onClick={() => { setAktion("umbenennen"); setName(liste.name); }}>Umbenennen</button>
        <button className={aktion === "löschen" ? "binder-gefahr" : ""} onClick={() => {
          if (aktion !== "löschen") return setAktion("löschen");
          s.setze(["listen", id], null);
          setzeOrt({ liste: null }, true);
          setAktion(null);
        }}>{aktion === "löschen" ? "Wirklich löschen? Nochmal tippen" : "Löschen"}</button>
        {aktion === "löschen" && <button onClick={() => setAktion(null)}>Abbrechen</button>}
      </div>}
    {(neu || aktion === "umbenennen") && <form className="binder-eingabe" onSubmit={e => {
      e.preventDefault();
      if (!name.trim()) return;
      const key = neu ? crypto.randomUUID() : id;
      s.setze(["listen", key, "name"], name.trim());
      if (neu) setzeOrt({ liste: key });
      setAktion(null);
      setName("");
    }}>
      <label>Name<input required maxLength={40} placeholder="z. B. Tauschordner" value={name} onChange={e => setName(e.target.value)} /></label>
      <button disabled={!name.trim()}>{neu ? "Anlegen" : "Speichern"}</button>
      {liste && <button type="button" onClick={() => setAktion(null)}>Abbrechen</button>}
    </form>}
    {fehler && <p role="alert">Kartenliste konnte nicht geladen werden.</p>}
    {!fehler && !alle && <Skelett />}
    {liste && alle && <>
      <strong>{liste.name}: {eigene.length}/{karten.length} · {summe(eigene, s.anzahl).text("Wert ~")}
        {fehlt.length > 0 && " · " + summe(fehlt).text("fehlt noch ~", true)}</strong>
      {!karten.length && <p>Noch keine Karten. Suche eine Karte und tippe auf +.</p>}
      <div className="binder-suche">
        <label>Karte hinzufügen<input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          placeholder="Name oder Set + Nummer, z. B. MEW 199" value={frage} onChange={e => setFrage(e.target.value)} /></label>
        {frage.trim().length >= 2 && <ul className="binder-treffer" aria-label="Treffer">
          {treffer.map(k => {
            const bild = bildKlein(k), drin = !!liste.karten[kartenSchluessel(k.id)];
            return <li key={k.id}><button aria-pressed={drin} onClick={() => aendern(k, !drin)}>
              {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="binder-ohne-bild" />}
              <span>{k.name} <small>{k.set} {k.nr}</small></span>{drin ? "✓" : "+"}
            </button></li>;
          })}
          {!treffer.length && <li>Keine Treffer. Prüfe Setkürzel und Nummer.</li>}
          {mehr && <li>Mehr als 200 Treffer – genauer suchen</li>}
        </ul>}
      </div>
      <ul className="raster" aria-label={liste.name}>
        {karten.map(k => {
          const bild = bildKlein(k);
          return <li key={k.id}>
            <button className={"binder-fach " + (s.hat(k.id) ? "binder-eigen" : "binder-fehlt")}
              aria-label={k.name + " " + k.nr + " groß ansehen"} onClick={() => oeffnen(k, karten)}>
              {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="binder-platzhalter">{k.name} {k.nr}</span>}
              {s.anzahl(k.id) > 1 && <span className="binder-anzahl">{s.anzahl(k.id)}×</span>}
              {!s.hat(k.id) && <span className="binder-anzahl">Fehlt</span>}
            </button>
            <button className="binder-entfernen" aria-label={k.name + " " + k.nr + " aus Liste entfernen"}
              onClick={() => aendern(k, false)}>Entfernen</button>
          </li>;
        })}
      </ul>
    </>}
  </section>;
}
