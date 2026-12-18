import { Skelett } from "./Skelett";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BinderSeite, Karte, SetInfo } from "../typen";
import { bildKlein, ladeAlle, ladeJson } from "../daten/laden";
import { FEHLER_SPEICHERN } from "../sammlung/useSammlung";
import type { AnsichtProps } from "./props";

import { preis } from "../daten/preise";
import { sucheKarten } from "../daten/suche";
import { tiefe, useOrt } from "../ort";
import { MeineKarten } from "./binder/MeineKarten";
import { Listen } from "./binder/Listen";
import "../stil/binder.css";
const leereFaecher = () => Array<string | null>(9).fill(null);

type Eingabe = { art: "neu" | "umbenennen"; text: string } | { art: "loeschen" } | null;

export function Binder(props: AnsichtProps) {
  const [ort, setzeOrt] = useOrt();
  const bereich = ort.b === "seiten" || ort.b === "listen" ? ort.b : "karten";
  return <>
    <nav className="binder-wahl" aria-label="Binder">
      {Object.entries({ karten: "Meine Karten", seiten: "Meine Seiten", listen: "Listen" }).map(([id, titel]) =>
        <button key={id} aria-pressed={bereich === id} onClick={() => {
          if (bereich !== id) setzeOrt({ b: id, bs: null, liste: null });
        }}>{titel}</button>)}
    </nav>
    {bereich === "seiten" ? <MeineSeiten {...props} /> : bereich === "listen" ? <Listen {...props} /> : <MeineKarten {...props} />}
  </>;
}

function MeineSeiten({ name, speicher, s, oeffnen }: AnsichtProps) {
  const seiten = Object.entries(s.sammlung.seiten).sort(([a], [b]) => a.localeCompare(b));
  const [{ bs: aktivId }, setzeOrt] = useOrt();
  const setAktivId = (bs: string | null) => setzeOrt({ bs });
  const [eingabe, setEingabe] = useState<Eingabe>(null);
  const [fach, setFach] = useState<number | null>(null);
  const [suchen, setSuchen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [schreibt, setSchreibt] = useState(false);
  const [alle, setAlle] = useState<Karte[] | null>(null);
  const [ladeFehler, setLadeFehler] = useState(false);

  useEffect(() => {
    let aktiv = true;
    ladeAlle().then(k => aktiv && setAlle(k), () => aktiv && setLadeFehler(true));
    return () => { aktiv = false; };
  }, []);
  const nachId = useMemo(() => new Map((alle ?? []).map(k => [k.id, k])), [alle]);

  const aktiv = seiten.find(([id]) => id === aktivId) ?? seiten[0];
  const seite = aktiv?.[1];
  useEffect(() => { setFach(null); setEingabe(null); }, [aktiv?.[0]]);

  const speichern = (id: string, neu: BinderSeite) =>
    speicher.speichereSeite(name, id, neu).catch(() => s.setFehler(FEHLER_SPEICHERN));

  const offen = fach !== null;
  useEffect(() => {
    if (!offen) return;
    const blatt = dialog.current!;
    if (blatt.showModal) blatt.showModal();
    else blatt.open = true;
    blatt.querySelector("input")?.focus();
    const zu = () => setFach(null);
    const taste = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); history.back(); } };
    addEventListener("keydown", taste);
    addEventListener("popstate", zu);
    return () => {
      removeEventListener("keydown", taste);
      removeEventListener("popstate", zu);
      blatt.close?.();
    };
  }, [offen]);

  const fachWaehlen = (i: number) => {
    // „Ansehen“ übernimmt denselben Verlaufseintrag im Kartendialog.
    history.pushState({ tiefe: tiefe() + 1, dialog: true }, "", location.href);
    setFach(i);
    setSuchen(!seite.faecher[i]);
  };
  const fachSetzen = async (wert: string | null) => {
    if (!aktiv || fach === null || schreibt) return;
    const blatt = dialog.current;
    const faecher = [...seite.faecher];
    faecher[fach] = wert;
    setSchreibt(true);
    try {
      await speicher.speichereSeite(name, aktiv[0], { ...seite, faecher });
      if (blatt !== dialog.current) return;
      const frei = faecher.indexOf(null, fach + 1);
      const weiter = frei < 0 ? faecher.indexOf(null) : frei;
      if (wert && weiter >= 0) setFach(weiter);
      else history.back();
    } catch {
      s.setFehler(FEHLER_SPEICHERN);
    } finally {
      setSchreibt(false);
    }
  };

  const eingabeBestaetigen = () => {
    if (!eingabe || eingabe.art === "loeschen") return;
    const text = eingabe.text.trim();
    if (!text) return;
    if (eingabe.art === "neu") {
      const id = Date.now().toString(36);
      speichern(id, { name: text, faecher: leereFaecher() });
      setAktivId(id);
    } else if (aktiv) speichern(aktiv[0], { ...aktiv[1], name: text });
    setEingabe(null);
  };
  const loeschen = () => {
    if (aktiv) speicher.loescheSeite(name, aktiv[0]).catch(() => s.setFehler(FEHLER_SPEICHERN));
    setAktivId(null); setEingabe(null);
  };

  const namensFeld = eingabe && eingabe.art !== "loeschen" && (
    <form className="binder-eingabe" onSubmit={e => { e.preventDefault(); eingabeBestaetigen(); }}>
      <label>{eingabe.art === "neu" ? "Name der neuen Seite" : "Neuer Name"}
        <input autoFocus maxLength={40} value={eingabe.text} onChange={e => setEingabe({ ...eingabe, text: e.target.value })} />
      </label>
      <button type="submit" disabled={!eingabe.text.trim()}>{eingabe.art === "neu" ? "Anlegen" : "Speichern"}</button>
      <button type="button" onClick={() => setEingabe(null)}>Abbrechen</button>
    </form>
  );
  const neueSeite = () => setEingabe({ art: "neu", text: `Seite ${seiten.length + 1}` });

  if (!aktiv || !seite) return (
    <section className="binder">
      <p className="leise">Noch keine Binderseite. Lege eine Seite an und fülle die 9 Fächer mit Karten.</p>
      {namensFeld || <button type="button" onClick={neueSeite}>Erste Seite anlegen</button>}
    </section>
  );

  const belegt = seite.faecher.filter(Boolean) as string[];
  const eigene = belegt.filter(id => s.hat(id)).length;
  const gewaehlt = fach !== null ? seite.faecher[fach] : null;
  const gewaehlteKarte = gewaehlt ? nachId.get(gewaehlt) : undefined;

  return (
    <section className="binder">
      <div className="binder-seiten" role="group" aria-label="Binderseiten">
        {seiten.map(([id, sz]) => (
          <button key={id} type="button" aria-pressed={id === aktiv[0]}
                  onClick={() => { setAktivId(id); setEingabe(null); }}>{sz.name}</button>
        ))}
      </div>
      <div className="binder-werkzeug">
        <button type="button" onClick={neueSeite}>Neue Seite</button>
        <button type="button" onClick={() => setEingabe({ art: "umbenennen", text: seite.name })}>Umbenennen</button>
        <button type="button" onClick={() => setEingabe({ art: "loeschen" })}>Löschen</button>
      </div>
      {namensFeld}
      {eingabe?.art === "loeschen" && (
        <div className="binder-rueckfrage" role="alertdialog" aria-label="Seite löschen?">
          <span>„{seite.name}“ wirklich löschen?</span>
          <button type="button" className="binder-gefahr" onClick={loeschen}>Ja, löschen</button>
          <button type="button" onClick={() => setEingabe(null)}>Abbrechen</button>
        </div>
      )}

      <h2 className="binder-kopf">{seite.name} <small>{belegt.length}/9 belegt · {eigene} eigene</small></h2>
      <ol className="binder-raster">
        {seite.faecher.map((id, i) => {
          const k = id ? nachId.get(id) : undefined;
          const bild = k && bildKlein(k);
          return (
            <li key={i}>
              <button type="button" aria-label={id ? `Fach ${i + 1}: ${k?.name ?? id}` : `Fach ${i + 1}: leer`}
                      className={"binder-fach" + (id ? "" : " binder-leer") + (id && s.hat(id) ? " binder-eigen" : "") + (fach === i ? " binder-aktiv" : "")}
                      onClick={() => fachWaehlen(i)}>
                {!id ? <span aria-hidden>+</span>
                  : bild ? <img src={bild} alt="" loading="lazy" />
                  : <span className="binder-platzhalter">{k ? k.name : id}</span>}
                {id && s.hat(id) && <span className="haken" aria-hidden>✓</span>}
              </button>
            </li>
          );
        })}
      </ol>

      {fach !== null && (
        <dialog ref={dialog} className="binder-auswahl" role="dialog"
                aria-label={suchen ? `Karte für Fach ${fach + 1} wählen` : `Fach ${fach + 1}`}
                onCancel={e => { e.preventDefault(); history.back(); }}>
          <div className="binder-aktionen">
            <strong aria-live="polite" aria-atomic="true">Fach {fach + 1} von 9</strong>
            <button type="button" onClick={() => history.back()}>Fertig</button>
          </div>
          {s.fehler && <p role="alert">{s.fehler}</p>}
          {suchen ? <Kartenauswahl alle={alle} ladeFehler={ladeFehler} hat={s.hat} belegt={belegt}
                                  schreibt={schreibt} einsetzen={fachSetzen} /> : (
            <div className="binder-aktionen">
              <button type="button" disabled={!gewaehlteKarte} onClick={() => {
                if (gewaehlteKarte) { setFach(null); oeffnen(gewaehlteKarte); }
              }}>Ansehen</button>
              <button type="button" onClick={() => setSuchen(true)}>Ersetzen</button>
              <button type="button" disabled={schreibt} onClick={() => fachSetzen(null)}>Leeren</button>
            </div>
          )}
        </dialog>
      )}
    </section>
  );
}

function Kartenauswahl({ alle, ladeFehler, hat, belegt, schreibt, einsetzen }: {
  alle: Karte[] | null; ladeFehler: boolean; hat: (id: string) => boolean;
  belegt: string[]; schreibt: boolean; einsetzen: (id: string) => void;
}) {
  const [sets, setSets] = useState<SetInfo[]>([]);
  const [frage, setFrage] = useState("");
  const [alleZeigen, setAlleZeigen] = useState(false);
  const [limit, setLimit] = useState(60);
  useEffect(() => { ladeJson<SetInfo[]>("sets.json").then(setSets, () => setSets([])); }, []);
  const teile = useMemo(() => new Map(sets.flatMap(s => s.teile.map(t => [t, s] as const))), [sets]);
  const treffer = useMemo(() => {
    if (!alle) return [];
    const eigen = (k: Karte) => hat(k.id);
    if (frage.trim()) {
      const liste = sucheKarten(alle, sets, frage, alleZeigen ? undefined : eigen).treffer;
      return liste.sort((a, b) => Number(eigen(b)) - Number(eigen(a)));
    }
    const datum = (k: Karte) => teile.get(k.set)?.erschienen ?? "";
    const eigene = alle.filter(eigen).sort((a, b) => datum(b).localeCompare(datum(a)) || (preis(b) ?? 0) - (preis(a) ?? 0));
    return alleZeigen ? eigene.concat(alle.filter(k => !eigen(k))) : eigene;
  }, [alle, sets, teile, frage, alleZeigen, hat]);

  return <>
    <div className="binder-aktionen">
      <input type="search" aria-label="Karten suchen" placeholder="Name oder MEW 199" autoFocus autoComplete="off"
             value={frage} onChange={e => { setFrage(e.target.value); setLimit(60); }} />
      <button type="button" aria-pressed={alleZeigen} onClick={() => { setAlleZeigen(!alleZeigen); setLimit(60); }}>Alle Karten</button>
    </div>
    {ladeFehler && <p className="leise">Kartenliste konnte nicht geladen werden.</p>}
    {!alle && !ladeFehler && <Skelett />}
    {alle && !treffer.length && <p className="leise">{alleZeigen ? "Keine Treffer." : "Keine eigenen Karten gefunden."}</p>}
    <ul className="binder-vorschau" aria-label="Treffer" key={frage + alleZeigen}>
      {treffer.slice(0, limit).map(k => {
        const bild = bildKlein(k);
        const liegt = belegt.includes(k.id);
        return <li key={k.id}>
          <button type="button" disabled={liegt || schreibt} onClick={() => einsetzen(k.id)}>
            {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="binder-ohne-bild" />}
            <span>{k.name} <small>{teile.get(k.set)?.kuerzel ?? k.set} {k.nr}</small></span>
            {hat(k.id) && <span className="haken" aria-label="im Besitz">✓</span>}
            {liegt && <small>liegt schon hier</small>}
          </button>
        </li>;
      })}
      {treffer.length > limit && <li><button type="button" onClick={() => setLimit(limit + 60)}>Mehr anzeigen</button></li>}
    </ul>
  </>;
}
