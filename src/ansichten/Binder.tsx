import { Skelett } from "./Skelett";
import { useEffect, useMemo, useState } from "react";
import type { BinderSeite, Karte } from "../typen";
import { bildKlein, ladeAlle } from "../daten/laden";
import { FEHLER_SPEICHERN } from "../sammlung/useSammlung";
import type { AnsichtProps } from "./props";

import { suchtext } from "../daten/suche";
import { useOrt } from "../ort";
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
  const [frage, setFrage] = useState("");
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

  const fachWaehlen = (i: number | null) => { setFach(i); setSuchen(i !== null && !seite?.faecher[i]); setFrage(""); };
  const fachSetzen = (wert: string | null) => {
    if (!aktiv || fach === null) return;
    const faecher = [...aktiv[1].faecher];
    faecher[fach] = wert;
    speichern(aktiv[0], { ...aktiv[1], faecher });
    fachWaehlen(null);
  };

  const treffer = useMemo(() => {
    const q = suchtext(frage.trim());
    if (q.length < 2 || !alle) return [];
    // mehrere Wörter: „pikachu 58“ oder „glurak sv03“ grenzt gleichnamige Karten ein
    const woerter = q.split(/\s+/);
    const passend = alle.filter(k => { const t = suchtext(`${k.name} ${k.nr} ${k.set}`); return woerter.every(w => t.includes(w)); });
    return [...passend.filter(k => s.hat(k.id)), ...passend.filter(k => !s.hat(k.id))].slice(0, 40);
  }, [frage, alle, s]);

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
    setAktivId(null); setEingabe(null); fachWaehlen(null);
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
                  onClick={() => { setAktivId(id); setEingabe(null); fachWaehlen(null); }}>{sz.name}</button>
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
                      onClick={() => fachWaehlen(fach === i ? null : i)}>
                {!id ? <span aria-hidden>+</span>
                  : bild ? <img src={bild} alt="" loading="lazy" />
                  : <span className="binder-platzhalter">{k ? k.name : id}</span>}
                {id && s.hat(id) && <span className="haken" aria-hidden>✓</span>}
              </button>
            </li>
          );
        })}
      </ol>

      {fach !== null && gewaehlt && !suchen && (
        <div className="binder-aktionen">
          <button type="button" onClick={() => setSuchen(true)}>Ersetzen</button>
          <button type="button" onClick={() => fachSetzen(null)}>Fach leeren</button>
          <button type="button" disabled={!gewaehlteKarte} onClick={() => gewaehlteKarte && oeffnen(gewaehlteKarte)}>Groß ansehen</button>
        </div>
      )}
      {fach !== null && suchen && (
        <div className="binder-suche">
          <label>Karte für Fach {fach + 1} suchen
            <input type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          autoFocus value={frage} placeholder="Name, auch mit Nummer: Pikachu 58" onChange={e => setFrage(e.target.value)} />
          </label>
          {ladeFehler && <p className="leise">Kartenliste konnte nicht geladen werden.</p>}
          {!alle && !ladeFehler && <Skelett />}
          {alle && frage.trim().length >= 2 && !treffer.length && <p className="leise">Keine Treffer.</p>}
          <ul className="binder-treffer" aria-label="Treffer">
            {treffer.map(k => {
              const bild = bildKlein(k);
              return (
                <li key={k.id}>
                  <button type="button" onClick={() => fachSetzen(k.id)}>
                    {bild ? <img src={bild} alt="" loading="lazy" /> : <span className="binder-ohne-bild" />}
                    <span>{k.name} <small>{k.set} {k.nr}</small></span>
                    {s.hat(k.id) && <span className="binder-haken" aria-label="im Besitz">✓</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => fachWaehlen(null)}>Abbrechen</button>
        </div>
      )}
    </section>
  );
}
